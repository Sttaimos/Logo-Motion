import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpegStatic from 'ffmpeg-static';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const EXPORT_ROOT = path.join(os.tmpdir(), 'logo-motion-studio-exports');
fsSync.mkdirSync(EXPORT_ROOT, { recursive: true });

function resolveFfmpegBinary(): string | null {
  const candidates: string[] = [];
  if (typeof ffmpegStatic === 'string' && ffmpegStatic.length > 0) {
    candidates.push(ffmpegStatic);
  }
  candidates.push('ffmpeg');

  for (const bin of candidates) {
    if (bin !== 'ffmpeg') {
      try {
        if (!fsSync.existsSync(bin)) continue;
        fsSync.chmodSync(bin, 0o755);
      } catch {
        // ignore chmod errors on read-only filesystems
      }
    }
    const res = spawnSync(bin, ['-version'], { stdio: 'ignore' });
    if (res.status === 0) {
      return bin;
    }
  }
  return null;
}

const FFMPEG_BIN = resolveFfmpegBinary();
const HAS_FFMPEG = FFMPEG_BIN !== null;

interface ExportJob {
  id: string;
  dir: string;
  format: 'mp4' | 'gif';
  quality: 'standard' | 'hd2x';
  frameExt: 'jpg' | 'png';
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  receivedFrames: number;
  receivedIndices: Set<number>;
  status: 'uploading' | 'encoding' | 'done' | 'cancelled' | 'error';
  stageProgress: number;
  errorMessage: string | null;
  outputPath: string;
  audioPath: string | null;
  audioOffset: number;
  bytes: number;
  createdAt: number;
  lastActivityAt: number;
  activeProc: ChildProcess | null;
}

const jobs = new Map<string, ExportJob>();
const JOB_ID_RE = /^[a-f0-9]{24}$/;

function runFfmpeg(job: ExportJob, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    if (job.status === 'cancelled') {
      reject(new Error('Exportación cancelada.'));
      return;
    }
    if (!FFMPEG_BIN) {
      reject(new Error('FFmpeg no está disponible en el servidor.'));
      return;
    }
    const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    job.activeProc = proc;
    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString('utf8');
    });
    proc.on('error', (err) => {
      job.activeProc = null;
      reject(err);
    });
    proc.on('close', (code) => {
      job.activeProc = null;
      if (job.status === 'cancelled') {
        reject(new Error('Exportación cancelada.'));
        return;
      }
      if (code !== 0) {
        reject(new Error(`FFmpeg falló (código ${code}): ${stderr.trim().slice(-300)}`));
        return;
      }
      resolve();
    });
  });
}

async function cleanupJobDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // ignore cleanup failures
  }
}

// Cleanup stale temp exports (> 30 min) and abandoned uploads (> 5 min idle) periodically
setInterval(() => {
  const now = Date.now();
  const doneCutoff = now - 30 * 60 * 1000;
  const uploadIdleCutoff = now - 5 * 60 * 1000;
  for (const [id, job] of jobs.entries()) {
    const expiredDone =
      job.status !== 'encoding' && job.status !== 'uploading' && job.createdAt < doneCutoff;
    const abandonedUpload = job.status === 'uploading' && job.lastActivityAt < uploadIdleCutoff;
    if (expiredDone || abandonedUpload) {
      jobs.delete(id);
      void cleanupJobDir(job.dir);
    }
  }
}, 2 * 60 * 1000).unref();

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ffmpeg: HAS_FFMPEG });
  });

  app.post('/api/export/start', express.json({ limit: '64kb' }), async (req, res) => {
    if (!HAS_FFMPEG) {
      res.status(503).json({ error: 'FFmpeg no está disponible en el servidor.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const format = body.format === 'gif' ? 'gif' : body.format === 'mp4' ? 'mp4' : null;
    const quality = body.quality === 'hd2x' ? 'hd2x' : 'standard';
    const frameExt: 'jpg' | 'png' = body.frameFormat === 'jpg' ? 'jpg' : 'png';
    const width = Number(body.width);
    const height = Number(body.height);
    const fps = Number(body.fps);
    const totalFrames = Number(body.totalFrames);

    if (!format) {
      res.status(400).json({ error: 'Formato inválido (usa mp4 o gif).' });
      return;
    }
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 320 ||
      width > 3840 ||
      height < 320 ||
      height > 3840 ||
      width % 2 !== 0 ||
      height % 2 !== 0 ||
      width * height > 3840 * 2160
    ) {
      res.status(400).json({ error: 'Resolución inválida (par, entre 320 y 3840 px, máx. 4K).' });
      return;
    }
    if (!Number.isInteger(fps) || fps < 10 || fps > 60) {
      res.status(400).json({ error: 'FPS fuera de rango (10–60).' });
      return;
    }
    if (!Number.isInteger(totalFrames) || totalFrames < 1 || totalFrames > 900) {
      res.status(400).json({ error: 'Número de fotogramas inválido.' });
      return;
    }
    if (format === 'gif' && (width * height > 1280 * 720 || fps > 30)) {
      res.status(400).json({ error: 'GIF admite máximo 921,600 píxeles y 30 FPS.' });
      return;
    }
    if (width * height * totalFrames > 10_000_000_000) {
      res.status(400).json({ error: 'Carga de render demasiado grande.' });
      return;
    }

    const activeCount = Array.from(jobs.values()).filter(
      (j) => j.status === 'uploading' || j.status === 'encoding'
    ).length;
    if (activeCount >= 3) {
      res.status(429).json({ error: 'Hay demasiadas exportaciones activas; espera un momento.' });
      return;
    }

    const id = crypto.randomBytes(12).toString('hex');
    const dir = path.join(EXPORT_ROOT, id);
    await fs.mkdir(dir, { recursive: true });

    const now = Date.now();
    const job: ExportJob = {
      id,
      dir,
      format,
      quality,
      frameExt,
      width,
      height,
      fps,
      totalFrames,
      receivedFrames: 0,
      receivedIndices: new Set<number>(),
      status: 'uploading',
      stageProgress: 0,
      errorMessage: null,
      outputPath: path.join(dir, `output.${format}`),
      audioPath: null,
      audioOffset: 0,
      bytes: 0,
      createdAt: now,
      lastActivityAt: now,
      activeProc: null,
    };
    jobs.set(id, job);
    res.json({ id });
  });

  const ALLOWED_AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm']);
  app.post(
    '/api/export/:id/audio',
    express.raw({ type: () => true, limit: '32mb' }),
    async (req, res) => {
      try {
        const { id } = req.params;
        if (!JOB_ID_RE.test(id)) {
          res.status(404).json({ error: 'Trabajo inexistente.' });
          return;
        }
        const job = jobs.get(id);
        if (!job) {
          res.status(404).json({ error: 'Trabajo inexistente.' });
          return;
        }
        if (job.status !== 'uploading' || job.format !== 'mp4') {
          res.status(400).json({ error: 'Este trabajo no admite pista de audio.' });
          return;
        }
        const buf = req.body as Buffer;
        if (!Buffer.isBuffer(buf) || buf.length < 32) {
          res.status(400).json({ error: 'Archivo de audio vacío.' });
          return;
        }
        const rawExt = String(req.query.ext ?? 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
        const ext = ALLOWED_AUDIO_EXTS.has(rawExt) ? rawExt : 'mp3';
        const offsetRaw = Number(req.query.offset ?? 0);
        const safeOffset = Number.isFinite(offsetRaw) ? Math.max(0, Math.min(3600, offsetRaw)) : 0;

        const audioPath = path.join(job.dir, `audio.${ext}`);
        await fs.writeFile(audioPath, buf);
        job.audioPath = audioPath;
        job.audioOffset = safeOffset;
        job.lastActivityAt = Date.now();
        res.json({ ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error guardando pista de audio.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/export/:id/frame/:index',
    express.raw({ type: () => true, limit: '32mb' }),
    async (req, res) => {
      try {
        const { id, index: indexStr } = req.params;
        if (!JOB_ID_RE.test(id)) {
          res.status(404).json({ error: 'Trabajo inexistente.' });
          return;
        }
        const job = jobs.get(id);
        if (!job) {
          res.status(404).json({ error: 'Trabajo inexistente.' });
          return;
        }
        if (job.status === 'cancelled') {
          res.status(409).json({ error: 'Exportación cancelada.' });
          return;
        }
        if (job.status !== 'uploading') {
          res.status(400).json({ error: 'El trabajo no acepta más fotogramas.' });
          return;
        }

        const index = Number(indexStr);
        if (!Number.isInteger(index) || index < 0 || index >= job.totalFrames) {
          res.status(400).json({ error: 'Índice de fotograma inválido.' });
          return;
        }

        const buf = req.body as Buffer;
        if (!Buffer.isBuffer(buf) || buf.length < 32) {
          res.status(400).json({ error: 'Datos de fotograma vacíos.' });
          return;
        }

        const fileName = `frame_${String(index).padStart(5, '0')}.${job.frameExt}`;
        await fs.writeFile(path.join(job.dir, fileName), buf);
        job.receivedIndices.add(index);
        job.receivedFrames = job.receivedIndices.size;
        job.lastActivityAt = Date.now();
        res.json({ ok: true, received: job.receivedFrames });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error guardando fotograma en servidor.';
        res.status(500).json({ error: msg });
      }
    }
  );

  async function encodeExportJob(job: ExportJob): Promise<void> {
    const inputPattern = path.join(job.dir, `frame_%05d.${job.frameExt}`);
    job.status = 'encoding';
    job.stageProgress = job.format === 'gif' ? 82 : 88;
    job.errorMessage = null;
    job.lastActivityAt = Date.now();

    try {
      if (job.format === 'mp4') {
        const crf = job.quality === 'hd2x' ? '15' : '17';
        const durationSec = Math.max(0.2, job.totalFrames / job.fps);
        const ffArgs: string[] = [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-framerate',
          String(job.fps),
          '-start_number',
          '0',
          '-i',
          inputPattern,
        ];

        if (job.audioPath && fsSync.existsSync(job.audioPath)) {
          ffArgs.push(
            '-ss',
            job.audioOffset.toFixed(3),
            '-t',
            durationSec.toFixed(3),
            '-i',
            job.audioPath,
            '-map',
            '0:v:0',
            '-map',
            '1:a:0',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-ar',
            '48000',
            '-shortest'
          );
        } else {
          ffArgs.push('-an');
        }

        ffArgs.push(
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          crf,
          '-pix_fmt',
          'yuv420p',
          '-color_primaries',
          'bt709',
          '-color_trc',
          'bt709',
          '-colorspace',
          'bt709',
          '-movflags',
          '+faststart',
          job.outputPath
        );
        await runFfmpeg(job, ffArgs);
      } else {
        const palettePath = path.join(job.dir, 'palette.png');
        await runFfmpeg(job, [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-framerate',
          String(job.fps),
          '-start_number',
          '0',
          '-i',
          inputPattern,
          '-vf',
          'palettegen=max_colors=256:stats_mode=full',
          '-frames:v',
          '1',
          palettePath,
        ]);
        job.stageProgress = 91;
        job.lastActivityAt = Date.now();
        await runFfmpeg(job, [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-framerate',
          String(job.fps),
          '-start_number',
          '0',
          '-i',
          inputPattern,
          '-i',
          palettePath,
          '-lavfi',
          'paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
          '-gifflags',
          '+transdiff',
          '-loop',
          '0',
          job.outputPath,
        ]);
      }

      // Remove intermediate frame files, audio & palette, keep final file for download
      const entries = await fs.readdir(job.dir);
      await Promise.all(
        entries
          .filter(
            (name) =>
              name.startsWith('frame_') || name.startsWith('audio.') || name === 'palette.png'
          )
          .map((name) => fs.unlink(path.join(job.dir, name)).catch(() => undefined))
      );

      const stat = await fs.stat(job.outputPath);
      job.bytes = stat.size;
      job.status = 'done';
      job.stageProgress = 98;
      job.lastActivityAt = Date.now();
    } catch (err) {
      const wasCancelled = (job.status as ExportJob['status']) === 'cancelled';
      const message = err instanceof Error ? err.message : 'Error al codificar el archivo final.';
      if (!wasCancelled) {
        job.status = 'error';
        job.errorMessage = message;
      }
      await cleanupJobDir(job.dir);
      throw err;
    }
  }

  app.post('/api/export/:id/finish', async (req, res) => {
    const { id } = req.params;
    if (!JOB_ID_RE.test(id)) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    const job = jobs.get(id);
    if (!job) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    if (job.status === 'cancelled') {
      res.status(409).json({ error: 'Exportación cancelada.' });
      return;
    }
    if (job.receivedFrames === 0) {
      res.status(400).json({ error: 'No se recibieron fotogramas para codificar.' });
      return;
    }

    // Async mode: kick off FFmpeg in background and return immediately so reverse proxies never time out
    if (req.query.async === '1') {
      if (job.status === 'uploading') {
        job.status = 'encoding';
        job.stageProgress = job.format === 'gif' ? 82 : 88;
        void encodeExportJob(job).catch(() => undefined);
      }
      res.status(202).json({
        id: job.id,
        format: job.format,
        status: job.status,
        progress: job.stageProgress,
      });
      return;
    }

    try {
      await encodeExportJob(job);

      if (req.query.binary === '1') {
        const mime = job.format === 'mp4' ? 'video/mp4' : 'image/gif';
        const safeName =
          typeof req.query.name === 'string'
            ? req.query.name.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'logo-motion'
            : 'logo-motion';
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Length', String(job.bytes));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.${job.format}"`);
        res.sendFile(job.outputPath, () => {
          jobs.delete(job.id);
          void cleanupJobDir(job.dir);
        });
        return;
      }

      res.json({
        id: job.id,
        format: job.format,
        bytes: job.bytes,
        downloadUrl: `/api/export/${job.id}/file`,
      });
    } catch (err) {
      const wasCancelled = (job.status as ExportJob['status']) === 'cancelled';
      const message = err instanceof Error ? err.message : 'Error al codificar.';
      res.status(wasCancelled ? 409 : 500).json({ error: message });
    }
  });

  app.get('/api/export/:id/status', (req, res) => {
    const { id } = req.params;
    if (!JOB_ID_RE.test(id)) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    const job = jobs.get(id);
    if (!job) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      id: job.id,
      format: job.format,
      status: job.status,
      bytes: job.bytes,
      progress: job.stageProgress,
      error: job.errorMessage,
    });
  });

  app.post('/api/export/:id/cleanup', async (req, res) => {
    const { id } = req.params;
    if (!JOB_ID_RE.test(id)) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    const job = jobs.get(id);
    if (job && job.status === 'done') {
      jobs.delete(id);
      await cleanupJobDir(job.dir);
    }
    res.json({ ok: true });
  });

  app.post('/api/export/:id/cancel', async (req, res) => {
    const { id } = req.params;
    if (!JOB_ID_RE.test(id)) {
      res.status(404).json({ error: 'Trabajo inexistente.' });
      return;
    }
    const job = jobs.get(id);
    if (!job) {
      res.json({ ok: true });
      return;
    }
    job.status = 'cancelled';
    if (job.activeProc) {
      job.activeProc.kill('SIGKILL');
      job.activeProc = null;
    }
    await cleanupJobDir(job.dir);
    jobs.delete(id);
    res.json({ ok: true });
  });

  app.get('/api/export/:id/file', (req, res) => {
    const { id } = req.params;
    if (!JOB_ID_RE.test(id)) {
      res.status(404).send('Archivo no encontrado.');
      return;
    }
    const job = jobs.get(id);
    if (!job || job.status !== 'done' || !fsSync.existsSync(job.outputPath)) {
      res.status(404).send('El archivo de exportación no está listo o expiró.');
      return;
    }
    const mime = job.format === 'mp4' ? 'video/mp4' : 'image/gif';
    const inline = req.query.inline === '1';
    const safeName =
      typeof req.query.name === 'string'
        ? req.query.name.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'logo-motion'
        : 'logo-motion';

    const totalSize = job.bytes || fsSync.statSync(job.outputPath).size;
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Accept-Ranges', 'bytes');

    // Support HTTP Range requests so large GIFs / 4K MP4s download in safe chunks below proxy size limits
    const rangeHeader = req.headers.range;
    if (rangeHeader && typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
        if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start <= end && start < totalSize) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          res.setHeader('Content-Length', String(end - start + 1));
          const stream = fsSync.createReadStream(job.outputPath, { start, end });
          stream.on('error', () => {
            if (!res.headersSent) res.status(500).end();
            else res.end();
          });
          stream.pipe(res);
          return;
        }
      }
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }

    if (!inline) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.${job.format}"`);
    }
    res.setHeader('Content-Length', String(totalSize));
    res.sendFile(job.outputPath);
  });

  // Always return JSON for /api errors (e.g., 413 PayloadTooLargeError) instead of HTML
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const e = err as { status?: number; statusCode?: number; type?: string; message?: string };
    const status = e.status || e.statusCode || (e.type === 'entity.too.large' ? 413 : 500);
    const message =
      status === 413
        ? 'El fotograma excede el tamaño máximo permitido por el servidor.'
        : e.message || 'Error interno en la API de exportación.';
    res.status(status).json({ error: message });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    // HMR is disabled in this preview environment; serve a minimal /@vite/client
    // module without WebSocket transport so CSS injection works without WS errors.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return { data: {}, accept: noop, dispose: noop, prune: noop, invalidate: noop, on: noop, off: noop, send: noop };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Logo Motion Studio listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
