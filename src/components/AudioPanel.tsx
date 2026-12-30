import React, { useMemo, useRef } from 'react';
import { Music, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import type { StudioConfig } from '../engine/config';
import {
  AUDIO_GROOVES,
  AnalyzedAudioTrack,
  AudioGroove,
  AudioMode,
  computePeriodicBeatCount,
  evaluateBpmEnvelope,
} from '../engine/audioEngine';

interface AudioPanelProps {
  config: StudioConfig;
  audioTrack: AnalyzedAudioTrack | null;
  audioFileName: string;
  audioBusy: boolean;
  audioMuted: boolean;
  onPatchConfig: (patch: Partial<StudioConfig>) => void;
  onUploadAudio: (file: File) => void;
  onClearAudio: () => void;
  onToggleAudioMute: () => void;
}

interface MiniSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
}

const MiniSlider: React.FC<MiniSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2 text-xs">
      <label htmlFor={id} className="text-[#c8c4bc]">
        {label}
      </label>
      <span className="font-mono tabular-nums text-[11px] text-[#f5f2eb]">
        {step < 1 ? value.toFixed(1) : value}
        {suffix}
      </span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);

function formatSec(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export const AudioPanel: React.FC<AudioPanelProps> = ({
  config,
  audioTrack,
  audioFileName,
  audioBusy,
  audioMuted,
  onPatchConfig,
  onUploadAudio,
  onClearAudio,
  onToggleAudioMute,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const bpmPreviewBars = useMemo(() => {
    if (config.audio_mode !== 'bpm') return [];
    const count = 32;
    const out: { bass: number; mid: number; treble: number }[] = [];
    for (let i = 0; i < count; i++) {
      const f = evaluateBpmEnvelope(
        i / count,
        config.audio_bpm,
        config.duration,
        config.audio_groove,
        config.audio_smoothing
      );
      out.push({ bass: f.bass, mid: f.mid, treble: f.treble });
    }
    return out;
  }, [
    config.audio_mode,
    config.audio_bpm,
    config.duration,
    config.audio_groove,
    config.audio_smoothing,
  ]);

  const beatCount = useMemo(
    () => computePeriodicBeatCount(config.audio_bpm, config.duration),
    [config.audio_bpm, config.duration]
  );

  const maxOffset = audioTrack
    ? Math.max(0, Math.round((audioTrack.trackDuration - 0.5) * 10) / 10)
    : 0;

  const handleWaveformClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!audioTrack || audioTrack.trackDuration <= 0.2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const nextOffset =
      Math.round(Math.min(maxOffset, frac * audioTrack.trackDuration) * 10) / 10;
    onPatchConfig({ audio_offset: nextOffset });
  };

  const clipStartPct =
    audioTrack && audioTrack.trackDuration > 0
      ? Math.min(100, (config.audio_offset / audioTrack.trackDuration) * 100)
      : 0;
  const clipWidthPct =
    audioTrack && audioTrack.trackDuration > 0
      ? Math.min(100 - clipStartPct, (config.duration / audioTrack.trackDuration) * 100)
      : 100;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <span className="block text-xs font-medium text-[#f5f2eb]">Motor audio-reactivo</span>
        <div
          role="radiogroup"
          aria-label="Modo audio-reactivo"
          className="grid grid-cols-3 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.08]"
        >
          {(
            [
              { id: 'off', label: 'Apagado' },
              { id: 'bpm', label: 'Pulso BPM' },
              { id: 'track', label: 'Pista' },
            ] as { id: AudioMode; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              data-testid={`audio-mode-${opt.id}`}
              aria-checked={config.audio_mode === opt.id}
              onClick={() => onPatchConfig({ audio_mode: opt.id })}
              className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                config.audio_mode === opt.id
                  ? opt.id === 'off'
                    ? 'bg-[#23262f] text-[#f5f2eb]'
                    : 'bg-[#e59938]/20 text-[#f5d3a3]'
                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {config.audio_mode === 'off' && (
        <p className="text-xs text-[#8c909c] leading-relaxed">
          Activa <strong className="text-[#d5d2ca] font-medium">Pulso BPM</strong> para sincronizar
          el visual a un ritmo constante sin archivo, o carga una{' '}
          <strong className="text-[#d5d2ca] font-medium">Pista</strong> MP3/WAV para reaccionar a tu
          música real e incluir el audio en el MP4.
        </p>
      )}

      {config.audio_mode === 'bpm' && (
        <div className="space-y-3.5 pt-2 border-t border-white/[0.07]">
          <MiniSlider
            id="slider-audio-bpm"
            label="Tempo (BPM)"
            value={config.audio_bpm}
            min={60}
            max={180}
            step={1}
            suffix=" BPM"
            onChange={(audio_bpm) => onPatchConfig({ audio_bpm })}
          />

          <div className="space-y-1.5">
            <label htmlFor="audio-groove-select" className="block text-xs text-[#c8c4bc]">
              Patrón rítmico
            </label>
            <select
              id="audio-groove-select"
              value={config.audio_groove}
              onChange={(e) => onPatchConfig({ audio_groove: e.target.value as AudioGroove })}
              className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
            >
              {AUDIO_GROOVES.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#141519]">
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg bg-[#0d0e11] border border-white/[0.07] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8c909c]">
              <span>Curva del loop</span>
              <span>{beatCount} pulsos exactos</span>
            </div>
            <div
              aria-hidden="true"
              className="h-10 flex items-end gap-[2px] pt-1"
            >
              {bpmPreviewBars.map((b, idx) => (
                <div key={idx} className="flex-1 h-full flex flex-col justify-end gap-[1px]">
                  <div
                    className="w-full rounded-t-[1px] bg-[#38bdf8]/70"
                    style={{ height: `${Math.max(4, Math.round(b.treble * 28))}%` }}
                  />
                  <div
                    className="w-full rounded-t-[1px] bg-[#e59938]"
                    style={{ height: `${Math.max(8, Math.round(b.bass * 68))}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {config.audio_mode === 'track' && (
        <div className="space-y-3 pt-2 border-t border-white/[0.07]">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            data-testid="audio-file-input"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadAudio(file);
              e.target.value = '';
            }}
          />

          {!audioTrack ? (
            <button
              type="button"
              disabled={audioBusy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 px-3 rounded-lg border border-dashed border-white/[0.16] hover:border-[#e59938]/60 bg-[#0d0e11] text-xs text-[#d5d2ca] hover:text-[#f5f2eb] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5 text-[#e59938]" aria-hidden="true" />
              <span>{audioBusy ? 'Analizando frecuencias…' : 'Cargar pista MP3 / WAV / OGG'}</span>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg bg-[#0d0e11] border border-white/[0.08] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-[#e59938] shrink-0" aria-hidden="true" />
                    <span
                      data-testid="audio-track-name"
                      className="text-xs font-medium text-[#f5f2eb] truncate"
                      title={audioFileName}
                    >
                      {audioFileName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleAudioMute}
                      aria-label={audioMuted ? 'Activar sonido de vista previa' : 'Silenciar vista previa'}
                      className="p-1 rounded bg-[#1a1c23] hover:bg-[#252833] text-[#c8c4bc] hover:text-[#f5f2eb]"
                    >
                      {audioMuted ? (
                        <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#e59938]" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Cambiar pista de audio"
                      title="Cambiar pista"
                      className="p-1 rounded bg-[#1a1c23] hover:bg-[#252833] text-[#c8c4bc] hover:text-[#f5f2eb]"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onClearAudio}
                      aria-label="Quitar pista de audio"
                      title="Quitar pista"
                      className="p-1 rounded bg-[#1a1c23] hover:bg-red-500/20 text-[#969aa6] hover:text-red-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Clickable Full-Track Waveform Scrubber */}
                <button
                  type="button"
                  data-testid="audio-waveform-scrubber"
                  onClick={handleWaveformClick}
                  aria-label="Seleccionar inicio del clip en la forma de onda"
                  title="Haz clic para mover el inicio del clip"
                  className="relative w-full h-12 rounded bg-[#14161c] border border-white/[0.06] overflow-hidden flex items-center px-1 gap-[1px] cursor-pointer"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 bg-[#e59938]/20 border-x border-[#e59938]/80"
                    style={{
                      left: `${clipStartPct}%`,
                      width: `${Math.max(2, clipWidthPct)}%`,
                    }}
                  />
                  {audioTrack.waveform.map((amp, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="flex-1 bg-[#c8c4bc]/65 rounded-full"
                      style={{ height: `${Math.max(10, Math.round(amp * 86))}%` }}
                    />
                  ))}
                </button>

                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8c909c]">
                  <span>
                    Clip: {formatSec(config.audio_offset)} –{' '}
                    {formatSec(Math.min(audioTrack.trackDuration, config.audio_offset + config.duration))}
                  </span>
                  <span>Total {formatSec(audioTrack.trackDuration)}</span>
                </div>
              </div>

              {maxOffset > 0 && (
                <MiniSlider
                  id="slider-audio-offset"
                  label="Inicio del clip"
                  value={Math.min(maxOffset, config.audio_offset)}
                  min={0}
                  max={maxOffset}
                  step={0.1}
                  suffix=" s"
                  onChange={(audio_offset) => onPatchConfig({ audio_offset })}
                />
              )}

              <label className="flex items-center justify-between gap-2 text-xs text-[#c8c4bc] cursor-pointer select-none">
                <span>Incluir pista en MP4 exportado</span>
                <input
                  id="checkbox-audio-mp4"
                  type="checkbox"
                  checked={config.audio_include_in_mp4}
                  onChange={(e) => onPatchConfig({ audio_include_in_mp4: e.target.checked })}
                  className="accent-[#e59938] w-4 h-4 rounded"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {config.audio_mode !== 'off' && (
        <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
          <p className="text-xs font-medium text-[#f5f2eb]">Respuesta visual</p>
          <MiniSlider
            id="slider-audio-sensitivity"
            label="Sensibilidad general"
            value={config.audio_sensitivity}
            min={0}
            max={100}
            suffix="%"
            onChange={(audio_sensitivity) => onPatchConfig({ audio_sensitivity })}
          />
          <MiniSlider
            id="slider-audio-smoothing"
            label="Suavizado musical"
            value={config.audio_smoothing}
            min={0}
            max={95}
            suffix="%"
            onChange={(audio_smoothing) => onPatchConfig({ audio_smoothing })}
          />
          <MiniSlider
            id="slider-audio-scale"
            label="Golpe de graves (escala / 3D)"
            value={config.audio_target_scale}
            min={0}
            max={100}
            suffix="%"
            onChange={(audio_target_scale) => onPatchConfig({ audio_target_scale })}
          />
          <MiniSlider
            id="slider-audio-glow"
            label="Pulso en luz y Bloom HDR"
            value={config.audio_target_glow}
            min={0}
            max={100}
            suffix="%"
            onChange={(audio_target_glow) => onPatchConfig({ audio_target_glow })}
          />
          <MiniSlider
            id="slider-audio-effects"
            label="Agudos en stack de efectos"
            value={config.audio_target_effects}
            min={0}
            max={100}
            suffix="%"
            onChange={(audio_target_effects) => onPatchConfig({ audio_target_effects })}
          />
        </div>
      )}
    </div>
  );
};
