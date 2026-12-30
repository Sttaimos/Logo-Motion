import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  DEFAULT_CONFIG,
  ExportFormat,
  STUDIO_PRESETS,
  StudioConfig,
  StudioPreset,
  normalizeConfig,
  parseProjectJson,
  serializeProject,
} from './engine/config';
import { ExportProgress, ExportResult, runStudioExport } from './engine/exporter';
import { AnalyzedAudioTrack, analyzePcmToEnvelope } from './engine/audioEngine';
import {
  MAX_IMAGE_LAYERS,
  PreviewQuality,
  addImageLayer,
  createImageLayer,
  duplicateImageLayer,
  removeImageLayer,
} from './engine/editorialMedia';
import { TopBar } from './components/TopBar';
import { LeftSourcePanel } from './components/LeftSourcePanel';
import { StagePreview } from './components/StagePreview';
import { InspectorPanel } from './components/InspectorPanel';
import { FontStudioModal } from './components/FontStudioModal';

const STORAGE_KEY = 'logo-motion-studio-draft-v1';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mime: string): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) throw new Error('Data URL inválido.');
  const b64 = dataUrl.slice(comma + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('La imagen no pudo decodificarse. Usa PNG, JPEG o WebP.'));
    img.src = src;
  });
}

/**
 * Downscales large uploaded photos once to ≤1280px for feather-light real-time preview
 * while preserving the original full-resolution HTMLImageElement for MP4/GIF/PNG export.
 */
function createPreviewMipmap(
  img: HTMLImageElement,
  maxDim = 1280
): HTMLImageElement | HTMLCanvasElement {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (Math.max(nw, nh) <= maxDim) return img;
  const ratio = maxDim / Math.max(nw, nh);
  const cw = Math.max(2, Math.round(nw * ratio));
  const ch = Math.max(2, Math.round(nh * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cw, ch);
  return canvas;
}

interface Notice {
  kind: 'info' | 'error';
  message: string;
}

export default function App() {
  const [projectName, setProjectName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { projectName?: string };
        if (parsed.projectName) return parsed.projectName;
      }
    } catch {
      // ignore storage errors
    }
    return 'Visual Escenario';
  });

  const [config, setConfig] = useState<StudioConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { config?: Record<string, unknown> };
        if (parsed.config) {
          const restored = normalizeConfig({ ...parsed.config, source: 'text', useCustomFont: false });
          return restored;
        }
      }
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_CONFIG };
  });

  const [activePresetId, setActivePresetId] = useState<string | null>('orange_pulse');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => config.text_layers[0]?.id ?? null
  );
  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp4');

  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoFileName, setLogoFileName] = useState<string>('');

  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [bgPreviewImage, setBgPreviewImage] = useState<HTMLImageElement | HTMLCanvasElement | null>(
    null
  );
  const [bgImageDataUrl, setBgImageDataUrl] = useState<string | null>(null);
  const [bgImageName, setBgImageName] = useState<string>('');

  const [textMaskImage, setTextMaskImage] = useState<HTMLImageElement | null>(null);
  const [textMaskPreviewImage, setTextMaskPreviewImage] = useState<
    HTMLImageElement | HTMLCanvasElement | null
  >(null);
  const [textMaskDataUrl, setTextMaskDataUrl] = useState<string | null>(null);
  const [textMaskName, setTextMaskName] = useState<string>('');

  const [imageAssets, setImageAssets] = useState<Record<string, HTMLImageElement>>({});
  const [imagePreviewAssets, setImagePreviewAssets] = useState<
    Record<string, HTMLImageElement | HTMLCanvasElement>
  >({});
  const [imageLayerDataUrls, setImageLayerDataUrls] = useState<Record<string, string>>({});

  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>('auto');

  const [customFontFamily, setCustomFontFamily] = useState<string | null>(null);
  const [customFontDataUrl, setCustomFontDataUrl] = useState<string | null>(null);
  const [fontVersion, setFontVersion] = useState(0);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>('');
  const [audioTrack, setAudioTrack] = useState<AnalyzedAudioTrack | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const audioPcmRef = useRef<{ mono: Float32Array; sampleRate: number } | null>(null);

  const [isFontStudioOpen, setIsFontStudioOpen] = useState(false);
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  // Check server FFmpeg capability once at boot
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.includes('application/json')) return { ffmpeg: false };
        return (await r.json()) as { ffmpeg?: boolean };
      })
      .then((data) => {
        if (active) setFfmpegAvailable(Boolean(data.ffmpeg));
      })
      .catch(() => {
        if (active) setFfmpegAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Revoke local browser-exported Blob URLs when replaced or unmounted
  useEffect(() => {
    return () => {
      if (exportResult?.isLocalBlob && exportResult.downloadUrl.startsWith('blob:')) {
        URL.revokeObjectURL(exportResult.downloadUrl);
      }
    };
  }, [exportResult]);

  // Revoke audio ObjectURL on replace or unmount
  useEffect(() => {
    return () => {
      if (audioUrl && audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Re-slice analyzed audio bands instantly when clip offset or loop duration changes
  useEffect(() => {
    const pcm = audioPcmRef.current;
    if (!pcm) return;
    const analyzed = analyzePcmToEnvelope(
      pcm.mono,
      pcm.sampleRate,
      config.audio_offset,
      config.duration,
      Math.max(90, Math.min(360, config.duration * 30)),
      96
    );
    setAudioTrack(analyzed);
  }, [config.audio_offset, config.duration]);

  // Re-trigger canvas render once Google Fonts finish loading
  useEffect(() => {
    let mounted = true;
    document.fonts?.ready.then(() => {
      if (mounted) setFontVersion((v) => v + 1);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist lightweight draft config in localStorage (omit transient uploaded media assets)
  useEffect(() => {
    try {
      const safeMaskSource =
        config.text_mask_source === 'custom' || config.text_mask_source === 'bg_image'
          ? 'none'
          : config.text_mask_source;
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          projectName,
          config: {
            ...config,
            useCustomFont: false,
            image_layers: [],
            text_mask_source: safeMaskSource,
          },
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [projectName, config]);

  // Auto-dismiss info notices
  useEffect(() => {
    if (!notice || notice.kind === 'error') return;
    const t = setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  const handlePatchConfig = useCallback((patch: Partial<StudioConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    setActivePresetId(null);
    setExportResult(null);
    setExportError(null);
  }, []);

  const handleApplyPreset = useCallback((preset: StudioPreset) => {
    const presetLayers = preset.patch.text_layers
      ? preset.patch.text_layers.map((l) => ({ ...l }))
      : null;
    const isCalligramPreset = Boolean(preset.patch.typo_shape && preset.patch.typo_shape !== 'none');

    setConfig((prev) => ({
      ...prev,
      ...(presetLayers ? { source: 'text' as const } : {}),
      typo_shape: 'none',
      typo_fill_mode: DEFAULT_CONFIG.typo_fill_mode,
      typo_density: DEFAULT_CONFIG.typo_density,
      typo_outline: false,
      text_slant: 0,
      mode_3d: 'none',
      material_3d: DEFAULT_CONFIG.material_3d,
      spin_3d: DEFAULT_CONFIG.spin_3d,
      tilt_3d: DEFAULT_CONFIG.tilt_3d,
      repeat_3d: DEFAULT_CONFIG.repeat_3d,
      scale_3d: DEFAULT_CONFIG.scale_3d,
      bloom: 0,
      halation: 0,
      color_grade: 'none',
      audio_mode: 'off',
      text_mask_source: 'none',
      text_mask_mode: DEFAULT_CONFIG.text_mask_mode,
      text_mask_fit: DEFAULT_CONFIG.text_mask_fit,
      text_mask_scale: DEFAULT_CONFIG.text_mask_scale,
      text_mask_x: DEFAULT_CONFIG.text_mask_x,
      text_mask_y: DEFAULT_CONFIG.text_mask_y,
      text_mask_rotation: DEFAULT_CONFIG.text_mask_rotation,
      text_mask_opacity: DEFAULT_CONFIG.text_mask_opacity,
      text_mask_motion: DEFAULT_CONFIG.text_mask_motion,
      text_mask_matte_color: DEFAULT_CONFIG.text_mask_matte_color,
      ...preset.patch,
      text_layers: presetLayers ?? (isCalligramPreset ? [] : prev.text_layers),
      effects: (preset.patch.effects ?? []).map((layer) => ({ ...layer })),
    }));
    if (presetLayers) {
      setSelectedLayerId(presetLayers[0]?.id ?? null);
    } else if (isCalligramPreset) {
      setSelectedLayerId(null);
    }
    setActivePresetId(preset.id);
    setExportResult(null);
    setExportError(null);
  }, []);

  const handleResetInspector = useCallback(() => {
    const defaultPreset = STUDIO_PRESETS[0];
    setConfig((prev) => ({
      ...DEFAULT_CONFIG,
      text: prev.text,
      source: prev.source,
      width: prev.width,
      height: prev.height,
      fps: prev.fps,
      duration: prev.duration,
      export_quality: prev.export_quality,
      useCustomFont: prev.useCustomFont,
      customFontLabel: prev.customFontLabel,
      ...defaultPreset.patch,
      text_layers: [],
      logo_overlay_enabled: false,
      effects: [],
    }));
    setSelectedLayerId(null);
    setActivePresetId(defaultPreset.id);
    setExportResult(null);
  }, []);

  const registerFontBuffer = useCallback(async (buffer: ArrayBuffer, label: string) => {
    const family = `StageCustomFont_${Date.now()}`;
    const face = new FontFace(family, buffer.slice(0));
    await face.load();
    document.fonts.add(face);
    setCustomFontFamily(family);
    setCustomFontDataUrl(arrayBufferToDataUrl(buffer, 'font/ttf'));
    setConfig((prev) => ({
      ...prev,
      useCustomFont: true,
      customFontLabel: label.slice(0, 48),
      source: 'text',
    }));
    setFontVersion((v) => v + 1);
  }, []);

  const handleUploadLogo = useCallback(async (file: File) => {
    setNotice(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ kind: 'error', message: 'El logotipo supera el límite de 20 MB.' });
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ kind: 'error', message: 'Formato no compatible. Usa PNG, JPEG o WebP.' });
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      if (img.naturalWidth * img.naturalHeight > 24_000_000) {
        throw new Error('La imagen supera el máximo de 24 megapíxeles.');
      }
      setLogoImage(img);
      setLogoDataUrl(dataUrl);
      setLogoFileName(file.name);
      setConfig((prev) => ({ ...prev, source: 'logo' }));
      setExportResult(null);
      setNotice({ kind: 'info', message: `Logotipo "${file.name}" cargado correctamente.` });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar el logotipo.',
      });
    }
  }, []);

  const handleClearLogo = useCallback(() => {
    setLogoImage(null);
    setLogoDataUrl(null);
    setLogoFileName('');
    setConfig((prev) => ({ ...prev, logo_overlay_enabled: false }));
    setSelectedLayerId((cur) => (cur === '__logo__' ? null : cur));
    setExportResult(null);
  }, []);

  const handleUploadBgImage = useCallback(async (file: File) => {
    setNotice(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ kind: 'error', message: 'La imagen de fondo supera el límite de 20 MB.' });
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ kind: 'error', message: 'Formato no compatible. Usa PNG, JPEG o WebP.' });
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      if (img.naturalWidth * img.naturalHeight > 24_000_000) {
        throw new Error('La imagen supera el máximo de 24 megapíxeles.');
      }
      setBgImage(img);
      setBgPreviewImage(createPreviewMipmap(img, 1280));
      setBgImageDataUrl(dataUrl);
      setBgImageName(file.name);
      setExportResult(null);
      setNotice({ kind: 'info', message: `Fondo "${file.name}" cargado (HD intacto al exportar).` });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar la imagen de fondo.',
      });
    }
  }, []);

  const handleClearBgImage = useCallback(() => {
    setBgImage(null);
    setBgPreviewImage(null);
    setBgImageDataUrl(null);
    setBgImageName('');
    setExportResult(null);
  }, []);

  const handleUploadTextMaskImage = useCallback(async (file: File) => {
    setNotice(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ kind: 'error', message: 'La imagen de máscara supera el límite de 20 MB.' });
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ kind: 'error', message: 'Formato no compatible. Usa PNG, JPEG o WebP.' });
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      if (img.naturalWidth * img.naturalHeight > 24_000_000) {
        throw new Error('La imagen supera el máximo de 24 megapíxeles.');
      }
      setTextMaskImage(img);
      setTextMaskPreviewImage(createPreviewMipmap(img, 1280));
      setTextMaskDataUrl(dataUrl);
      setTextMaskName(file.name);
      setConfig((prev) => ({
        ...prev,
        text_mask_source: 'custom',
        fill_min: Math.max(prev.fill_min, 85),
        fill_max: 100,
      }));
      setExportResult(null);
      setNotice({
        kind: 'info',
        message: `Máscara "${file.name}" aplicada dentro del texto (HD intacto al exportar).`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar la imagen de máscara.',
      });
    }
  }, []);

  const handleClearTextMaskImage = useCallback(() => {
    setTextMaskImage(null);
    setTextMaskPreviewImage(null);
    setTextMaskDataUrl(null);
    setTextMaskName('');
    setConfig((prev) =>
      prev.text_mask_source === 'custom' ? { ...prev, text_mask_source: 'none' } : prev
    );
    setExportResult(null);
  }, []);

  const handleUploadImageLayer = useCallback(async (file: File) => {
    setNotice(null);
    if (configRef.current.image_layers.length >= MAX_IMAGE_LAYERS) {
      setNotice({
        kind: 'error',
        message: `Límite de ${MAX_IMAGE_LAYERS} imágenes en lienzo alcanzado.`,
      });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ kind: 'error', message: 'La imagen supera el límite de 20 MB.' });
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ kind: 'error', message: 'Formato no compatible. Usa PNG, JPEG o WebP.' });
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageElement(dataUrl);
      if (img.naturalWidth * img.naturalHeight > 24_000_000) {
        throw new Error('La imagen supera el máximo de 24 megapíxeles.');
      }
      if (configRef.current.image_layers.length >= MAX_IMAGE_LAYERS) {
        setNotice({
          kind: 'error',
          message: `Límite de ${MAX_IMAGE_LAYERS} imágenes en lienzo alcanzado.`,
        });
        return;
      }
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Imagen';
      const newLayer = createImageLayer(cleanName, {
        x: 50,
        y: 50,
        scale: 38,
        z: 'front',
      });
      const mip = createPreviewMipmap(img, 1280);

      setImageAssets((prev) => ({ ...prev, [newLayer.id]: img }));
      setImagePreviewAssets((prev) => ({ ...prev, [newLayer.id]: mip }));
      setImageLayerDataUrls((prev) => ({ ...prev, [newLayer.id]: dataUrl }));
      setConfig((prev) => ({
        ...prev,
        image_layers: addImageLayer(prev.image_layers, newLayer),
      }));
      setSelectedLayerId(`img:${newLayer.id}`);
      setExportResult(null);
      setNotice({ kind: 'info', message: `Imagen "${cleanName}" añadida al lienzo.` });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar la imagen.',
      });
    }
  }, []);

  const handleDuplicateImageLayer = useCallback((id: string) => {
    const res = duplicateImageLayer(configRef.current.image_layers, id);
    if (!res.createdId) return;
    const cid = res.createdId;
    setImageAssets((prev) => (prev[id] ? { ...prev, [cid]: prev[id] } : prev));
    setImagePreviewAssets((prev) => (prev[id] ? { ...prev, [cid]: prev[id] } : prev));
    setImageLayerDataUrls((prev) => (prev[id] ? { ...prev, [cid]: prev[id] } : prev));
    setConfig((prev) => ({ ...prev, image_layers: res.layers }));
    setSelectedLayerId(`img:${cid}`);
    setExportResult(null);
  }, []);

  const handleRemoveImageLayer = useCallback((id: string) => {
    setConfig((prev) => ({
      ...prev,
      image_layers: removeImageLayer(prev.image_layers, id),
    }));
    setImageAssets((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setImagePreviewAssets((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setImageLayerDataUrls((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSelectedLayerId((cur) => (cur === `img:${id}` ? null : cur));
    setExportResult(null);
  }, []);

  const handleUploadAudio = useCallback(
    async (file: File) => {
      setNotice(null);
      if (file.size > 25 * 1024 * 1024) {
        setNotice({ kind: 'error', message: 'La pista de audio supera el límite de 25 MB.' });
        return;
      }
      setAudioBusy(true);
      try {
        const buffer = await file.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioCtx();
        let decoded: AudioBuffer;
        try {
          decoded = await audioCtx.decodeAudioData(buffer.slice(0));
        } finally {
          await audioCtx.close().catch(() => undefined);
        }

        const len = decoded.length;
        const channels = decoded.numberOfChannels;
        const mono = new Float32Array(len);
        for (let ch = 0; ch < channels; ch++) {
          const chData = decoded.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            mono[i] += chData[i] / channels;
          }
        }

        audioPcmRef.current = { mono, sampleRate: decoded.sampleRate };
        const analyzed = analyzePcmToEnvelope(
          mono,
          decoded.sampleRate,
          0,
          config.duration,
          Math.max(90, Math.min(360, config.duration * 30)),
          96
        );

        const nextUrl = URL.createObjectURL(file);
        setAudioFile(file);
        setAudioUrl(nextUrl);
        setAudioFileName(file.name);
        setAudioTrack(analyzed);
        setConfig((prev) => ({ ...prev, audio_mode: 'track', audio_offset: 0 }));
        setExportResult(null);
        setNotice({ kind: 'info', message: `Audio "${file.name}" analizado y sincronizado.` });
      } catch (err) {
        setNotice({
          kind: 'error',
          message:
            err instanceof Error
              ? `No se pudo decodificar el audio: ${err.message}`
              : 'Formato de audio no compatible.',
        });
      } finally {
        setAudioBusy(false);
      }
    },
    [config.duration]
  );

  const handleClearAudio = useCallback(() => {
    audioPcmRef.current = null;
    setAudioFile(null);
    setAudioUrl(null);
    setAudioFileName('');
    setAudioTrack(null);
    setConfig((prev) => ({ ...prev, audio_mode: 'off', audio_offset: 0 }));
    setExportResult(null);
  }, []);

  const handleUploadFont = useCallback(
    async (file: File) => {
      setNotice(null);
      if (file.size > MAX_UPLOAD_BYTES) {
        setNotice({ kind: 'error', message: 'La fuente supera el límite de 20 MB.' });
        return;
      }
      try {
        const buffer = await file.arrayBuffer();
        await registerFontBuffer(buffer, file.name);
        setNotice({ kind: 'info', message: `Fuente "${file.name}" aplicada.` });
      } catch {
        setNotice({
          kind: 'error',
          message: 'No se pudo cargar la tipografía. Comprueba que sea un archivo TTF/OTF válido.',
        });
      }
    },
    [registerFontBuffer]
  );

  const handleClearCustomFont = useCallback(() => {
    setCustomFontFamily(null);
    setCustomFontDataUrl(null);
    setConfig((prev) => ({ ...prev, useCustomFont: false, customFontLabel: '' }));
  }, []);

  const handleSaveProject = useCallback(() => {
    try {
      const validCfg = normalizeConfig(config);
      const savedImageLayerAssets: Record<string, string> = {};
      for (const layer of validCfg.image_layers) {
        if (imageLayerDataUrls[layer.id]) {
          savedImageLayerAssets[layer.id] = imageLayerDataUrls[layer.id];
        }
      }
      const json = serializeProject({
        schema: 1,
        name: projectName.trim() || 'Visual Escenario',
        config: validCfg,
        assets: {
          ...(logoDataUrl ? { logoDataUrl, logoName: logoFileName || 'logo.png' } : {}),
          ...(customFontDataUrl
            ? { fontDataUrl: customFontDataUrl, fontName: validCfg.customFontLabel || 'custom.ttf' }
            : {}),
          ...(bgImageDataUrl
            ? { bgImageDataUrl, bgImageName: bgImageName || 'fondo.png' }
            : {}),
          ...(textMaskDataUrl
            ? { textMaskDataUrl, textMaskName: textMaskName || 'mascara.png' }
            : {}),
          ...(Object.keys(savedImageLayerAssets).length > 0
            ? { imageLayerAssets: savedImageLayerAssets }
            : {}),
        },
      });
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        (projectName.trim() || 'logo-motion')
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-|-$/g, '') || 'logo-motion';
      a.href = url;
      a.download = `${slug}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice({ kind: 'info', message: 'Proyecto JSON guardado con ajustes y recursos.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'No se pudo guardar el proyecto.',
      });
    }
  }, [
    config,
    projectName,
    logoDataUrl,
    logoFileName,
    customFontDataUrl,
    bgImageDataUrl,
    bgImageName,
    textMaskDataUrl,
    textMaskName,
    imageLayerDataUrls,
  ]);

  const handleOpenProjectFile = useCallback(async (file: File) => {
    setNotice(null);
    try {
      const text = await file.text();
      const project = parseProjectJson(text);

      // Validate embedded assets BEFORE mutating current working project
      let nextLogoImg: HTMLImageElement | null = null;
      if (project.assets.logoDataUrl) {
        nextLogoImg = await loadImageElement(project.assets.logoDataUrl);
      }

      let nextBgImg: HTMLImageElement | null = null;
      if (project.assets.bgImageDataUrl) {
        nextBgImg = await loadImageElement(project.assets.bgImageDataUrl);
      }

      let nextTextMaskImg: HTMLImageElement | null = null;
      if (project.assets.textMaskDataUrl) {
        nextTextMaskImg = await loadImageElement(project.assets.textMaskDataUrl);
      }

      const nextImgAssets: Record<string, HTMLImageElement> = {};
      const nextImgPreviewAssets: Record<string, HTMLImageElement | HTMLCanvasElement> = {};
      const nextImgDataUrls: Record<string, string> = {};
      if (project.assets.imageLayerAssets) {
        for (const [id, dataUrl] of Object.entries(project.assets.imageLayerAssets)) {
          const decoded = await loadImageElement(dataUrl);
          nextImgAssets[id] = decoded;
          nextImgPreviewAssets[id] = createPreviewMipmap(decoded, 1280);
          nextImgDataUrls[id] = dataUrl;
        }
      }

      let nextFontFamily: string | null = null;
      if (project.assets.fontDataUrl) {
        const buf = dataUrlToArrayBuffer(project.assets.fontDataUrl);
        const fam = `StageImportedFont_${Date.now()}`;
        const face = new FontFace(fam, buf);
        await face.load();
        document.fonts.add(face);
        nextFontFamily = fam;
      }

      setProjectName(project.name);
      setLogoImage(nextLogoImg);
      setLogoDataUrl(project.assets.logoDataUrl ?? null);
      setLogoFileName(project.assets.logoName ?? '');
      setBgImage(nextBgImg);
      setBgPreviewImage(nextBgImg ? createPreviewMipmap(nextBgImg, 1280) : null);
      setBgImageDataUrl(project.assets.bgImageDataUrl ?? null);
      setBgImageName(project.assets.bgImageName ?? '');
      setTextMaskImage(nextTextMaskImg);
      setTextMaskPreviewImage(nextTextMaskImg ? createPreviewMipmap(nextTextMaskImg, 1280) : null);
      setTextMaskDataUrl(project.assets.textMaskDataUrl ?? null);
      setTextMaskName(project.assets.textMaskName ?? '');
      setImageAssets(nextImgAssets);
      setImagePreviewAssets(nextImgPreviewAssets);
      setImageLayerDataUrls(nextImgDataUrls);
      setCustomFontFamily(nextFontFamily);
      setCustomFontDataUrl(project.assets.fontDataUrl ?? null);
      setConfig({
        ...project.config,
        useCustomFont: Boolean(nextFontFamily && project.config.useCustomFont),
      });
      setSelectedLayerId(project.config.text_layers[0]?.id ?? null);
      setActivePresetId(null);
      setExportResult(null);
      setExportError(null);
      setFontVersion((v) => v + 1);
      setNotice({ kind: 'info', message: `Proyecto "${project.name}" abierto correctamente.` });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Archivo de proyecto inválido o corrupto.',
      });
    }
  }, []);

  const handleStartExport = useCallback(async () => {
    if (isExporting) return;
    setExportError(null);
    setExportResult(null);
    setIsExporting(true);
    setExportProgress({
      stage: 'rendering',
      percent: 0,
      frame: 0,
      totalFrames: config.duration * config.fps,
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await runStudioExport({
        config,
        format: exportFormat,
        projectName,
        logoImage,
        bgImage,
        textMaskImage,
        imageAssets,
        customFontFamily,
        audioTrack,
        audioFile,
        signal: controller.signal,
        onProgress: setExportProgress,
        preferBrowser: ffmpegAvailable === false,
      });
      setExportResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportError('Exportación cancelada.');
      } else {
        setExportError(err instanceof Error ? err.message : 'Error durante la exportación.');
      }
    } finally {
      abortControllerRef.current = null;
      setIsExporting(false);
      setExportProgress(null);
    }
  }, [
    isExporting,
    config,
    exportFormat,
    projectName,
    logoImage,
    bgImage,
    textMaskImage,
    imageAssets,
    customFontFamily,
    audioTrack,
    audioFile,
    ffmpegAvailable,
  ]);

  const handleCancelExport = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0d0e11] text-[#f2efe9] overflow-x-hidden lg:overflow-hidden">
      <TopBar
        projectName={projectName}
        onProjectNameChange={setProjectName}
        onOpenProjectFile={handleOpenProjectFile}
        onSaveProject={handleSaveProject}
        onOpenFontStudio={() => setIsFontStudioOpen(true)}
        onTriggerExport={handleStartExport}
        isExporting={isExporting}
      />

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`px-4 sm:px-6 py-2 text-xs flex items-center justify-between gap-3 border-b shrink-0 ${
            notice.kind === 'error'
              ? 'bg-red-950/60 border-red-500/30 text-red-200'
              : 'bg-emerald-950/50 border-emerald-500/25 text-emerald-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {notice.kind === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Cerrar aviso"
            className="p-0.5 hover:opacity-80"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <LeftSourcePanel
          config={config}
          activePresetId={activePresetId}
          selectedLayerId={selectedLayerId}
          logoPreviewUrl={logoDataUrl}
          logoFileName={logoFileName}
          imageLayerPreviews={imageLayerDataUrls}
          onSelectLayer={setSelectedLayerId}
          onPatchConfig={handlePatchConfig}
          onApplyPreset={handleApplyPreset}
          onUploadLogo={handleUploadLogo}
          onClearLogo={handleClearLogo}
          onUploadImageLayer={handleUploadImageLayer}
          onDuplicateImageLayer={handleDuplicateImageLayer}
          onRemoveImageLayer={handleRemoveImageLayer}
          onUploadFont={handleUploadFont}
          onClearCustomFont={handleClearCustomFont}
          onOpenFontStudio={() => setIsFontStudioOpen(true)}
        />

        <StagePreview
          config={config}
          logoImage={logoImage}
          bgImage={bgImage}
          bgPreviewImage={bgPreviewImage}
          textMaskImage={textMaskImage}
          textMaskPreviewImage={textMaskPreviewImage}
          imageAssets={imageAssets}
          imagePreviewAssets={imagePreviewAssets}
          previewQuality={previewQuality}
          onPreviewQualityChange={setPreviewQuality}
          customFontFamily={customFontFamily}
          audioTrack={audioTrack}
          audioUrl={audioUrl}
          audioMuted={audioMuted}
          onToggleAudioMute={() => setAudioMuted((m) => !m)}
          fontVersion={fontVersion}
          selectedLayerId={selectedLayerId}
          onSelectLayer={setSelectedLayerId}
          exportFormat={exportFormat}
          onExportFormatChange={(fmt) => {
            setExportFormat(fmt);
            setExportResult(null);
            setExportError(null);
          }}
          onPatchConfig={handlePatchConfig}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportResult={exportResult}
          exportError={exportError}
          ffmpegAvailable={ffmpegAvailable}
        />

        <InspectorPanel
          config={config}
          selectedLayerId={selectedLayerId}
          hasCombinedLogo={Boolean(logoDataUrl && config.logo_overlay_enabled)}
          bgImagePreviewUrl={bgImageDataUrl}
          bgImageName={bgImageName}
          textMaskPreviewUrl={textMaskDataUrl}
          textMaskName={textMaskName}
          audioTrack={audioTrack}
          audioFileName={audioFileName}
          audioBusy={audioBusy}
          audioMuted={audioMuted}
          onSelectLayer={setSelectedLayerId}
          onPatchConfig={handlePatchConfig}
          onResetInspector={handleResetInspector}
          onUploadBgImage={handleUploadBgImage}
          onClearBgImage={handleClearBgImage}
          onUploadTextMaskImage={handleUploadTextMaskImage}
          onClearTextMaskImage={handleClearTextMaskImage}
          onUploadAudio={handleUploadAudio}
          onClearAudio={handleClearAudio}
          onToggleAudioMute={() => setAudioMuted((m) => !m)}
        />
      </div>

      <FontStudioModal
        isOpen={isFontStudioOpen}
        onClose={() => setIsFontStudioOpen(false)}
        onApplyCompiledFont={async ({ buffer, familyName }) => {
          await registerFontBuffer(buffer, familyName);
          setNotice({ kind: 'info', message: `Tipografía "${familyName}" aplicada al escenario.` });
        }}
      />
    </div>
  );
}
