import React, { useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  BackgroundMode,
  DEFAULT_CONFIG,
  StudioConfig,
  TextAlign,
  TextCase,
} from '../engine/config';
import { EffectStackPanel } from './EffectStackPanel';
import { MATERIALS_3D, MODES_3D } from '../engine/scene3dMath';
import { updateTextLayer } from '../engine/layers';
import {
  COLOR_GRADES,
  ColorGradePreset,
  SHADER_BACKGROUNDS,
  isShaderBackground,
} from '../engine/hdMath';
import {
  BgImageFit,
  IMAGE_BLEND_OPTIONS,
  ImageBlendMode,
} from '../engine/editorialMedia';
import {
  TEXT_MASK_MODE_OPTIONS,
  TEXT_MASK_SOURCE_OPTIONS,
  TextMaskFit,
  TextMaskMode,
  TextMaskSource,
} from '../engine/textMask';
import type { AnalyzedAudioTrack } from '../engine/audioEngine';
import { AudioPanel } from './AudioPanel';

interface InspectorPanelProps {
  config: StudioConfig;
  selectedLayerId: string | null;
  hasCombinedLogo: boolean;
  bgImagePreviewUrl: string | null;
  bgImageName: string;
  textMaskPreviewUrl: string | null;
  textMaskName: string;
  audioTrack: AnalyzedAudioTrack | null;
  audioFileName: string;
  audioBusy: boolean;
  audioMuted: boolean;
  onSelectLayer: (id: string | null) => void;
  onPatchConfig: (patch: Partial<StudioConfig>) => void;
  onResetInspector: () => void;
  onUploadBgImage: (file: File) => void;
  onClearBgImage: () => void;
  onUploadTextMaskImage: (file: File) => void;
  onClearTextMaskImage: () => void;
  onUploadAudio: (file: File) => void;
  onClearAudio: () => void;
  onToggleAudioMute: () => void;
}

type InspectorTab = 'efectos' | '3d' | 'identidad' | 'fondo' | 'audio' | 'movimiento' | 'composicion';

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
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

interface ColorRowProps {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
}

const ColorRow: React.FC<ColorRowProps> = ({ id, label, value, onChange }) => (
  <div className="flex items-center justify-between gap-3">
    <label htmlFor={id} className="text-xs text-[#c8c4bc]">
      {label}
    </label>
    <div className="flex items-center gap-2">
      <span className="font-mono text-[11px] text-[#8c909c] uppercase">{value}</span>
      <input
        id={id}
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-7 h-7 rounded-md border border-white/15 bg-transparent cursor-pointer p-0.5"
      />
    </div>
  </div>
);

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'efectos', label: 'Efectos' },
  { id: '3d', label: '3D' },
  { id: 'identidad', label: 'Estilo' },
  { id: 'fondo', label: 'Fondo' },
  { id: 'audio', label: 'Audio' },
  { id: 'movimiento', label: 'Ritmo' },
  { id: 'composicion', label: 'Ajuste' },
];

const BG_MODES: { value: BackgroundMode; label: string }[] = [
  { value: 'tornasol', label: 'Tornasol' },
  ...SHADER_BACKGROUNDS.map((s) => ({ value: s.id as BackgroundMode, label: s.label })),
  { value: 'gradient', label: 'Degradado' },
  { value: 'solid', label: 'Sólido' },
  { value: 'black', label: 'Negro puro' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  selectedLayerId,
  hasCombinedLogo,
  bgImagePreviewUrl,
  bgImageName,
  textMaskPreviewUrl,
  textMaskName,
  audioTrack,
  audioFileName,
  audioBusy,
  audioMuted,
  onSelectLayer,
  onPatchConfig,
  onResetInspector,
  onUploadBgImage,
  onClearBgImage,
  onUploadTextMaskImage,
  onClearTextMaskImage,
  onUploadAudio,
  onClearAudio,
  onToggleAudioMute,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('efectos');
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const textMaskFileInputRef = useRef<HTMLInputElement>(null);
  const isMultiLayer = config.source === 'text' && config.text_layers.length > 0;
  const isLogoSelected = config.source === 'text' && hasCombinedLogo && selectedLayerId === '__logo__';
  const activeTextLayer =
    isMultiLayer && !isLogoSelected
      ? config.text_layers.find((l) => l.id === selectedLayerId) ?? config.text_layers[0] ?? null
      : null;

  return (
    <aside
      aria-label="Inspector de propiedades"
      className="w-full lg:w-[304px] xl:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#141519] flex flex-col lg:overflow-hidden"
    >
      <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-medium text-[#969aa6]">Inspector visual</h2>
          <button
            type="button"
            onClick={onResetInspector}
            className="inline-flex items-center gap-1 text-[11px] text-[#8c909c] hover:text-[#f5f2eb] transition-colors"
            title="Restablecer parámetros visuales"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Restablecer</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Categorías del inspector"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[22%] py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap text-center ${
                activeTab === tab.id
                  ? 'bg-[#23262f] text-[#f5f2eb]'
                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-5 flex-1 lg:overflow-y-auto studio-scroll">
        {activeTab === 'efectos' && (
          <EffectStackPanel
            effects={config.effects}
            onChange={(effects) => onPatchConfig({ effects })}
          />
        )}

        {activeTab === '3d' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-[#f5f2eb]">Objeto 3D escénico</p>
                <span className="text-[11px] font-mono text-[#7f838f]">
                  {config.mode_3d === 'none' ? '2D' : 'WebGL'}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Objeto 3D"
                className="grid grid-cols-2 gap-1.5"
              >
                {MODES_3D.map((item) => {
                  const selected = config.mode_3d === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onPatchConfig({ mode_3d: item.id })}
                      className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-[#1e2028] border-[#e59938]/60 text-[#f5f2eb]'
                          : 'bg-[#101115] border-white/[0.06] text-[#a7abb6] hover:border-white/[0.16] hover:text-[#f5f2eb]'
                      }`}
                    >
                      <span className="block text-xs font-medium truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#8c909c] mt-2 leading-relaxed">
                {MODES_3D.find((m) => m.id === config.mode_3d)?.description}
              </p>
            </div>

            {config.mode_3d !== 'none' ? (
              <>
                <div className="pt-4 border-t border-white/[0.07] space-y-2">
                  <span className="block text-xs font-medium text-[#f5f2eb]">Acabado PBR</span>
                  <div
                    role="radiogroup"
                    aria-label="Material 3D"
                    className="grid grid-cols-4 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                  >
                    {MATERIALS_3D.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        role="radio"
                        aria-checked={config.material_3d === mat.id}
                        onClick={() => onPatchConfig({ material_3d: mat.id })}
                        className={`py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          config.material_3d === mat.id
                            ? 'bg-[#23262f] text-[#f5f2eb]'
                            : 'text-[#8c909c] hover:text-[#d5d2ca]'
                        }`}
                      >
                        {mat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
                  <div className="space-y-1.5">
                    <span className="block text-xs text-[#c8c4bc]">Ciclos de giro por loop</span>
                    <div
                      role="radiogroup"
                      aria-label="Ciclos de giro 3D"
                      className="grid grid-cols-4 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                    >
                      {[1, 2, 3, 4].map((cycles) => (
                        <button
                          key={cycles}
                          type="button"
                          role="radio"
                          aria-checked={config.spin_3d === cycles}
                          onClick={() => onPatchConfig({ spin_3d: cycles })}
                          className={`py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors ${
                            config.spin_3d === cycles
                              ? 'bg-[#23262f] text-[#f5f2eb]'
                              : 'text-[#8c909c] hover:text-[#d5d2ca]'
                          }`}
                        >
                          {cycles}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    id="slider-tilt-3d"
                    label="Inclinación axial"
                    value={config.tilt_3d}
                    min={-45}
                    max={45}
                    step={1}
                    suffix="°"
                    onChange={(tilt_3d) => onPatchConfig({ tilt_3d })}
                  />

                  <SliderRow
                    id="slider-scale-3d"
                    label="Escala del objeto 3D"
                    value={config.scale_3d}
                    min={50}
                    max={160}
                    step={1}
                    suffix="%"
                    onChange={(scale_3d) => onPatchConfig({ scale_3d })}
                  />

                  {(config.mode_3d === 'sphere' ||
                    config.mode_3d === 'cylinder' ||
                    config.mode_3d === 'torus' ||
                    config.mode_3d === 'ribbon') && (
                    <SliderRow
                      id="slider-repeat-3d"
                      label="Repetición en superficie"
                      value={config.repeat_3d}
                      min={1}
                      max={6}
                      step={1}
                      suffix="×"
                      onChange={(repeat_3d) => onPatchConfig({ repeat_3d })}
                    />
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-[#8c909c] leading-relaxed pt-2 border-t border-white/[0.07]">
                Proyecta tu texto, logotipo o caligrama sobre geometría 3D iluminada con bucle exacto
                compatible con exportación MP4 y GIF.
              </p>
            )}
          </div>
        )}

        {activeTab === 'identidad' && (
          <>
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#f5f2eb]">Colores y contorno</p>
              <ColorRow
                id="color-fill"
                label="Color interior"
                value={config.color}
                onChange={(color) => onPatchConfig({ color })}
              />
              <ColorRow
                id="color-outline"
                label="Color de contorno"
                value={config.outline_color}
                onChange={(outline_color) => onPatchConfig({ outline_color })}
              />
              <SliderRow
                id="slider-thickness"
                label="Grosor del contorno"
                value={config.thickness}
                min={0}
                max={12}
                step={0.5}
                suffix=" px"
                onChange={(thickness) => onPatchConfig({ thickness })}
              />
            </div>

            {/* Text Masking / Clipping Mask */}
            <div
              className="pt-4 border-t border-white/[0.07] space-y-3"
              data-testid="text-mask-section"
            >
              <input
                ref={textMaskFileInputRef}
                type="file"
                data-testid="text-mask-file-input"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Subir imagen para máscara de texto"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadTextMaskImage(file);
                  e.target.value = '';
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#f5f2eb]">
                  Máscara de texto (Clipping Mask)
                </p>
                {config.text_mask_source !== 'none' && (
                  <button
                    type="button"
                    onClick={() =>
                      onPatchConfig({
                        text_mask_source: 'none',
                        text_mask_mode: DEFAULT_CONFIG.text_mask_mode,
                        text_mask_scale: DEFAULT_CONFIG.text_mask_scale,
                        text_mask_x: DEFAULT_CONFIG.text_mask_x,
                        text_mask_y: DEFAULT_CONFIG.text_mask_y,
                        text_mask_rotation: DEFAULT_CONFIG.text_mask_rotation,
                        text_mask_opacity: DEFAULT_CONFIG.text_mask_opacity,
                        text_mask_motion: DEFAULT_CONFIG.text_mask_motion,
                        text_mask_matte_color: DEFAULT_CONFIG.text_mask_matte_color,
                      })
                    }
                    className="text-[11px] text-[#8c909c] hover:text-[#f5f2eb] transition-colors"
                  >
                    Quitar
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="text-mask-source-select"
                  className="block text-[11px] text-[#969aa6]"
                >
                  Relleno recortado
                </label>
                <select
                  id="text-mask-source-select"
                  data-testid="text-mask-source-select"
                  value={config.text_mask_source}
                  onChange={(e) => {
                    const nextSource = e.target.value as TextMaskSource;
                    onPatchConfig({
                      text_mask_source: nextSource,
                      ...(nextSource !== 'none' && config.fill_min < 80
                        ? { fill_min: 100, fill_max: 100 }
                        : {}),
                    });
                  }}
                  className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
                >
                  {TEXT_MASK_SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#141519]">
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#8c909c] leading-snug">
                  {TEXT_MASK_SOURCE_OPTIONS.find((o) => o.id === config.text_mask_source)
                    ?.description}
                </p>
              </div>

              {config.text_mask_source !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] text-[#969aa6]">Modo de máscara</span>
                    <div
                      role="radiogroup"
                      aria-label="Modo de máscara de texto"
                      className="grid grid-cols-2 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                    >
                      {TEXT_MASK_MODE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          data-testid={`text-mask-mode-${opt.id}`}
                          aria-checked={config.text_mask_mode === opt.id}
                          onClick={() => onPatchConfig({ text_mask_mode: opt.id as TextMaskMode })}
                          className={`py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                            config.text_mask_mode === opt.id
                              ? 'bg-[#23262f] text-[#f5f2eb]'
                              : 'text-[#8c909c] hover:text-[#d5d2ca]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {config.text_mask_source === 'custom' && (
                    <div>
                      {textMaskPreviewUrl ? (
                        <div className="rounded-lg border border-white/[0.09] bg-[#0d0e11] p-2.5 flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-md bg-[#181a22] border border-white/10 overflow-hidden shrink-0">
                            <img
                              src={textMaskPreviewUrl}
                              alt="Textura para máscara de texto"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#f5f2eb] truncate">
                              {textMaskName || 'Imagen de máscara'}
                            </p>
                            <button
                              type="button"
                              onClick={() => textMaskFileInputRef.current?.click()}
                              className="text-[11px] text-[#e59938] hover:underline mt-0.5"
                            >
                              Cambiar imagen
                            </button>
                          </div>
                          <button
                            type="button"
                            data-testid="clear-text-mask-btn"
                            onClick={onClearTextMaskImage}
                            aria-label="Quitar imagen de máscara"
                            className="p-1.5 text-[#8c909c] hover:text-red-400 rounded-md hover:bg-white/[0.06] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid="upload-text-mask-btn"
                          onClick={() => textMaskFileInputRef.current?.click()}
                          className="w-full rounded-lg border border-dashed border-white/18 hover:border-[#e59938]/70 bg-[#0d0e11] hover:bg-[#16181f] px-3 py-3.5 text-center transition-colors flex flex-col items-center gap-1"
                        >
                          <div className="flex items-center gap-1.5 text-[#e59938]">
                            <ImageIcon className="w-4 h-4" aria-hidden="true" />
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          </div>
                          <span className="text-xs font-medium text-[#f5f2eb]">
                            Subir foto o textura para las letras
                          </span>
                          <span className="text-[11px] text-[#7f838f]">PNG, JPEG o WebP</span>
                        </button>
                      )}
                    </div>
                  )}

                  {config.text_mask_source === 'bg_image' && !bgImagePreviewUrl && (
                    <div className="rounded-lg border border-[#e59938]/25 bg-[#e59938]/[0.06] p-2.5 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-[#d5d2ca] leading-snug">
                        Aún no hay fotografía de fondo cargada.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('fondo')}
                        className="px-2 py-1 text-[11px] font-medium text-[#f0b45d] bg-[#e59938]/15 hover:bg-[#e59938]/25 rounded-md whitespace-nowrap shrink-0"
                      >
                        Ir a Fondo
                      </button>
                    </div>
                  )}

                  {config.text_mask_mode === 'knockout' && (
                    <div className="space-y-2.5 rounded-lg border border-white/[0.07] bg-[#0e0f13] p-2.5">
                      <ColorRow
                        id="color-text-mask-matte"
                        label="Placa editorial"
                        value={config.text_mask_matte_color}
                        onChange={(text_mask_matte_color) =>
                          onPatchConfig({ text_mask_matte_color })
                        }
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPatchConfig({ text_mask_matte_color: '#111012' })}
                          className="py-1 px-2 text-[11px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                        >
                          Obsidiana
                        </button>
                        <button
                          type="button"
                          onClick={() => onPatchConfig({ text_mask_matte_color: '#f1ebe0' })}
                          className="py-1 px-2 text-[11px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                        >
                          Alabastro
                        </button>
                      </div>
                    </div>
                  )}

                  <SliderRow
                    id="slider-text-mask-opacity"
                    label={
                      config.text_mask_mode === 'knockout'
                        ? 'Opacidad de placa'
                        : 'Intensidad de máscara'
                    }
                    value={config.text_mask_opacity}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(text_mask_opacity) => onPatchConfig({ text_mask_opacity })}
                  />

                  {!(config.text_mask_mode === 'knockout' && config.text_mask_source === 'backdrop') && (
                    <>
                      {(config.text_mask_source === 'custom' ||
                        config.text_mask_source === 'bg_image') && (
                        <div className="space-y-1">
                          <span className="block text-[11px] text-[#969aa6]">Ajuste de imagen</span>
                          <div
                            role="radiogroup"
                            aria-label="Ajuste de imagen de máscara"
                            className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]"
                          >
                            {(
                              [
                                { id: 'cover', label: 'Cubrir' },
                                { id: 'contain', label: 'Contener' },
                              ] as { id: TextMaskFit; label: string }[]
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={config.text_mask_fit === opt.id}
                                onClick={() => onPatchConfig({ text_mask_fit: opt.id })}
                                className={`py-1 text-[10px] font-medium rounded transition-colors ${
                                  config.text_mask_fit === opt.id
                                    ? 'bg-[#23262f] text-[#f5f2eb]'
                                    : 'text-[#8c909c] hover:text-[#d5d2ca]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <SliderRow
                        id="slider-text-mask-scale"
                        label="Zoom interno"
                        value={config.text_mask_scale}
                        min={50}
                        max={250}
                        suffix="%"
                        onChange={(text_mask_scale) => onPatchConfig({ text_mask_scale })}
                      />

                      {config.text_mask_source !== 'gradient_flow' && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <SliderRow
                            id="slider-text-mask-x"
                            label="Encuadre X"
                            value={config.text_mask_x}
                            min={0}
                            max={100}
                            suffix="%"
                            onChange={(text_mask_x) => onPatchConfig({ text_mask_x })}
                          />
                          <SliderRow
                            id="slider-text-mask-y"
                            label="Encuadre Y"
                            value={config.text_mask_y}
                            min={0}
                            max={100}
                            suffix="%"
                            onChange={(text_mask_y) => onPatchConfig({ text_mask_y })}
                          />
                        </div>
                      )}

                      <SliderRow
                        id="slider-text-mask-rot"
                        label="Ángulo de textura"
                        value={config.text_mask_rotation}
                        min={-180}
                        max={180}
                        suffix="°"
                        onChange={(text_mask_rotation) => onPatchConfig({ text_mask_rotation })}
                      />

                      <SliderRow
                        id="slider-text-mask-motion"
                        label="Movimiento interno (loop)"
                        value={config.text_mask_motion}
                        min={0}
                        max={100}
                        suffix="%"
                        onChange={(text_mask_motion) => onPatchConfig({ text_mask_motion })}
                      />
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
              <p className="text-xs font-medium text-[#f5f2eb]">Transición contorno → relleno</p>
              <SliderRow
                id="slider-fill-min"
                label="Relleno mínimo"
                value={config.fill_min}
                min={0}
                max={100}
                suffix="%"
                onChange={(fill_min) =>
                  onPatchConfig({
                    fill_min,
                    fill_max: Math.max(fill_min, config.fill_max),
                  })
                }
              />
              <SliderRow
                id="slider-fill-max"
                label="Relleno máximo"
                value={config.fill_max}
                min={0}
                max={100}
                suffix="%"
                onChange={(fill_max) =>
                  onPatchConfig({
                    fill_max,
                    fill_min: Math.min(config.fill_min, fill_max),
                  })
                }
              />
              <SliderRow
                id="slider-fill-cycles"
                label="Ciclos de relleno por loop"
                value={config.fill_cycles}
                min={1}
                max={4}
                step={1}
                onChange={(fill_cycles) => onPatchConfig({ fill_cycles })}
              />
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
              <p className="text-xs font-medium text-[#f5f2eb]">Luminosidad y volumen</p>
              <SliderRow
                id="slider-glow"
                label="Halo luminoso"
                value={config.glow}
                min={0}
                max={100}
                suffix="%"
                onChange={(glow) => onPatchConfig({ glow })}
              />
              <SliderRow
                id="slider-depth"
                label="Profundidad 2D"
                value={config.depth}
                min={0}
                max={24}
                suffix=" px"
                onChange={(depth) => onPatchConfig({ depth })}
              />
            </div>
          </>
        )}

        {activeTab === 'fondo' && (
          <>
            <div className="space-y-3">
              <label htmlFor="bg-mode-select" className="block text-xs font-medium text-[#f5f2eb]">
                Modo de fondo
              </label>
              <select
                id="bg-mode-select"
                value={config.background}
                onChange={(e) => onPatchConfig({ background: e.target.value as BackgroundMode })}
                className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
              >
                {BG_MODES.map((m) => (
                  <option key={m.value} value={m.value} className="bg-[#141519]">
                    {m.label}
                  </option>
                ))}
              </select>

              {config.background !== 'black' && (
                <div className="space-y-2.5 pt-1">
                  <ColorRow
                    id="color-bg-a"
                    label="Color base"
                    value={config.bg_a}
                    onChange={(bg_a) => onPatchConfig({ bg_a })}
                  />
                  {(config.background === 'tornasol' ||
                    config.background === 'gradient' ||
                    isShaderBackground(config.background)) && (
                    <ColorRow
                      id="color-bg-b"
                      label="Luz principal"
                      value={config.bg_b}
                      onChange={(bg_b) => onPatchConfig({ bg_b })}
                    />
                  )}
                  {(config.background === 'tornasol' || isShaderBackground(config.background)) && (
                    <ColorRow
                      id="color-bg-c"
                      label={
                        isShaderBackground(config.background)
                          ? 'Acento secundario'
                          : 'Reflejo tornasol'
                      }
                      value={config.bg_c}
                      onChange={(bg_c) => onPatchConfig({ bg_c })}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Custom Background Photo Upload & Manipulation */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3" data-testid="bg-image-section">
              <input
                ref={bgFileInputRef}
                type="file"
                data-testid="bg-image-file-input"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Subir fotografía o textura de fondo"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadBgImage(file);
                  e.target.value = '';
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#f5f2eb]">Imagen de fondo</p>
                {bgImagePreviewUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onPatchConfig({
                        bg_image_x: 50,
                        bg_image_y: 50,
                        bg_image_scale: 100,
                        bg_image_rotation: 0,
                        bg_image_blur: 0,
                        bg_image_scrim: 30,
                        bg_image_opacity: 100,
                        bg_image_motion: 18,
                      })
                    }
                    className="text-[11px] text-[#8c909c] hover:text-[#f5f2eb] transition-colors"
                  >
                    Restablecer foto
                  </button>
                )}
              </div>

              {bgImagePreviewUrl ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-white/[0.09] bg-[#0d0e11] p-2.5 flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-md bg-[#181a22] border border-white/10 overflow-hidden shrink-0">
                      <img
                        src={bgImagePreviewUrl}
                        alt="Fondo personalizado"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#f5f2eb] truncate">
                        {bgImageName || 'Fondo cargado'}
                      </p>
                      <button
                        type="button"
                        onClick={() => bgFileInputRef.current?.click()}
                        className="text-[11px] text-[#e59938] hover:underline mt-0.5"
                      >
                        Cambiar imagen
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid="clear-bg-image-btn"
                      onClick={onClearBgImage}
                      aria-label="Quitar imagen de fondo"
                      className="p-1.5 text-[#8c909c] hover:text-red-400 rounded-md hover:bg-white/[0.06] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Fit & Blend */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#969aa6]">Ajuste</span>
                      <div
                        role="radiogroup"
                        aria-label="Ajuste de imagen de fondo"
                        className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]"
                      >
                        {(
                          [
                            { id: 'cover', label: 'Cubrir' },
                            { id: 'contain', label: 'Contener' },
                          ] as { id: BgImageFit; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={config.bg_image_fit === opt.id}
                            onClick={() => onPatchConfig({ bg_image_fit: opt.id })}
                            className={`py-1 text-[10px] font-medium rounded transition-colors ${
                              config.bg_image_fit === opt.id
                                ? 'bg-[#23262f] text-[#f5f2eb]'
                                : 'text-[#8c909c] hover:text-[#d5d2ca]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="bg-blend-select" className="block text-[11px] text-[#969aa6]">
                        Fusión
                      </label>
                      <select
                        id="bg-blend-select"
                        value={config.bg_image_blend}
                        onChange={(e) =>
                          onPatchConfig({ bg_image_blend: e.target.value as ImageBlendMode })
                        }
                        className="w-full rounded-md bg-[#0d0e11] border border-white/[0.09] px-2 py-1 text-[11px] text-[#f5f2eb]"
                      >
                        {IMAGE_BLEND_OPTIONS.map((b) => (
                          <option key={b.id} value={b.id} className="bg-[#141519]">
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <SliderRow
                    id="slider-bg-zoom"
                    label="Zoom de foto"
                    value={config.bg_image_scale}
                    min={50}
                    max={250}
                    suffix="%"
                    onChange={(bg_image_scale) => onPatchConfig({ bg_image_scale })}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <SliderRow
                      id="slider-bg-x"
                      label="Encuadre X"
                      value={config.bg_image_x}
                      min={0}
                      max={100}
                      suffix="%"
                      onChange={(bg_image_x) => onPatchConfig({ bg_image_x })}
                    />
                    <SliderRow
                      id="slider-bg-y"
                      label="Encuadre Y"
                      value={config.bg_image_y}
                      min={0}
                      max={100}
                      suffix="%"
                      onChange={(bg_image_y) => onPatchConfig({ bg_image_y })}
                    />
                  </div>
                  <SliderRow
                    id="slider-bg-rot"
                    label="Rotación de foto"
                    value={config.bg_image_rotation}
                    min={-180}
                    max={180}
                    suffix="°"
                    onChange={(bg_image_rotation) => onPatchConfig({ bg_image_rotation })}
                  />
                  <SliderRow
                    id="slider-bg-blur"
                    label="Desenfoque de fondo"
                    value={config.bg_image_blur}
                    min={0}
                    max={24}
                    suffix=" px"
                    onChange={(bg_image_blur) => onPatchConfig({ bg_image_blur })}
                  />
                  <SliderRow
                    id="slider-bg-scrim"
                    label="Velo de contraste"
                    value={config.bg_image_scrim}
                    min={0}
                    max={90}
                    suffix="%"
                    onChange={(bg_image_scrim) => onPatchConfig({ bg_image_scrim })}
                  />
                  <SliderRow
                    id="slider-bg-opacity"
                    label="Opacidad de foto"
                    value={config.bg_image_opacity}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(bg_image_opacity) => onPatchConfig({ bg_image_opacity })}
                  />
                  <SliderRow
                    id="slider-bg-motion"
                    label="Movimiento Ken Burns"
                    value={config.bg_image_motion}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(bg_image_motion) => onPatchConfig({ bg_image_motion })}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="upload-bg-image-btn"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="w-full rounded-lg border border-dashed border-white/18 hover:border-[#e59938]/70 bg-[#0d0e11] hover:bg-[#16181f] px-3 py-4 text-center transition-colors flex flex-col items-center gap-1.5"
                >
                  <div className="flex items-center gap-1.5 text-[#e59938]">
                    <ImageIcon className="w-4 h-4" aria-hidden="true" />
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-medium text-[#f5f2eb]">
                    Subir fotografía o textura de fondo
                  </span>
                  <span className="text-[11px] text-[#7f838f]">
                    PNG, JPEG o WebP · Con Ken Burns y velo
                  </span>
                </button>
              )}
            </div>

            {(config.background === 'tornasol' ||
              config.background === 'gradient' ||
              isShaderBackground(config.background)) && (
              <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
                <p className="text-xs font-medium text-[#f5f2eb]">Luz y atmósfera</p>
                {(config.background === 'tornasol' || isShaderBackground(config.background)) && (
                  <SliderRow
                    id="slider-shimmer"
                    label={
                      isShaderBackground(config.background)
                        ? 'Intensidad de textura GPU'
                        : 'Intensidad tornasol'
                    }
                    value={config.shimmer}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(shimmer) => onPatchConfig({ shimmer })}
                  />
                )}
                <SliderRow
                  id="slider-light"
                  label="Haz diagonal"
                  value={config.light}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(light) => onPatchConfig({ light })}
                />
                <SliderRow
                  id="slider-light-speed"
                  label="Ciclos de luz por loop"
                  value={config.light_speed}
                  min={1}
                  max={4}
                  step={1}
                  onChange={(light_speed) => onPatchConfig({ light_speed })}
                />
                <SliderRow
                  id="slider-vignette"
                  label="Viñeta"
                  value={config.vignette}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(vignette) => onPatchConfig({ vignette })}
                />
                <SliderRow
                  id="slider-grain"
                  label="Grano fílmico coherente"
                  value={config.grain}
                  min={0}
                  max={40}
                  onChange={(grain) => onPatchConfig({ grain })}
                />
                <SliderRow
                  id="slider-particles"
                  label="Partículas flotantes"
                  value={config.particles}
                  min={0}
                  max={80}
                  onChange={(particles) => onPatchConfig({ particles })}
                />
              </div>
            )}

            <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
              <p className="text-xs font-medium text-[#f5f2eb]">Acabado HD Cinematográfico</p>
              <SliderRow
                id="slider-bloom"
                label="Bloom óptico HDR"
                value={config.bloom}
                min={0}
                max={100}
                suffix="%"
                onChange={(bloom) => onPatchConfig({ bloom })}
              />
              <SliderRow
                id="slider-halation"
                label="Halación fílmica 35mm"
                value={config.halation}
                min={0}
                max={100}
                suffix="%"
                onChange={(halation) => onPatchConfig({ halation })}
              />
              <div className="space-y-1.5">
                <label htmlFor="color-grade-select" className="block text-xs text-[#c8c4bc]">
                  Gradación de color
                </label>
                <select
                  id="color-grade-select"
                  data-testid="color-grade-select"
                  value={config.color_grade}
                  onChange={(e) =>
                    onPatchConfig({ color_grade: e.target.value as ColorGradePreset })
                  }
                  className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
                >
                  {COLOR_GRADES.map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#141519]">
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        {activeTab === 'audio' && (
          <AudioPanel
            config={config}
            audioTrack={audioTrack}
            audioFileName={audioFileName}
            audioBusy={audioBusy}
            audioMuted={audioMuted}
            onPatchConfig={onPatchConfig}
            onUploadAudio={onUploadAudio}
            onClearAudio={onClearAudio}
            onToggleAudioMute={onToggleAudioMute}
          />
        )}

        {activeTab === 'movimiento' && (
          <div className="space-y-4">
            <p className="text-xs text-[#969aa6] leading-relaxed">
              Todas las oscilaciones completan ciclos enteros por duración para garantizar un loop
              continuo sin salto.
            </p>
            <SliderRow
              id="slider-drift"
              label="Flotación orbital"
              value={config.drift}
              min={0}
              max={50}
              suffix=" px"
              onChange={(drift) => onPatchConfig({ drift })}
            />
            <SliderRow
              id="slider-pulse"
              label="Respiración (escala)"
              value={config.pulse}
              min={0}
              max={6}
              step={0.1}
              suffix="%"
              onChange={(pulse) => onPatchConfig({ pulse })}
            />
            <SliderRow
              id="slider-tilt"
              label="Inclinación oscilante"
              value={config.tilt}
              min={-12}
              max={12}
              step={0.5}
              suffix="°"
              onChange={(tilt) => onPatchConfig({ tilt })}
            />
            <SliderRow
              id="slider-cycles"
              label="Ciclos de movimiento"
              value={config.cycles}
              min={1}
              max={4}
              step={1}
              onChange={(cycles) => onPatchConfig({ cycles })}
            />
            <div className="pt-3 border-t border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="seed-input" className="text-xs text-[#c8c4bc]">
                  Semilla determinista
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="seed-input"
                    type="number"
                    min={0}
                    max={999999}
                    value={config.seed}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(999999, Math.round(Number(e.target.value) || 0)));
                      onPatchConfig({ seed: val });
                    }}
                    className="w-24 rounded-md bg-[#0d0e11] border border-white/[0.09] px-2 py-1 text-right font-mono tabular-nums text-xs text-[#f5f2eb]"
                  />
                  <button
                    type="button"
                    onClick={() => onPatchConfig({ seed: Math.floor(Math.random() * 99999) })}
                    className="px-2 py-1 text-[11px] bg-[#1c1e25] hover:bg-[#262933] text-[#d5d2ca] rounded-md border border-white/[0.08]"
                  >
                    Azar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'composicion' && (
          <div className="space-y-4">
            {(isMultiLayer || isLogoSelected) ? (
              <>
                {/* Active Layer Selector for Per-Layer Adjustments */}
                <div className="rounded-lg border border-[#e59938]/30 bg-[#e59938]/[0.06] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="ajuste-layer-select"
                      className="text-[11px] font-medium text-[#f0b45d]"
                    >
                      Ajustes por capa
                    </label>
                    <span className="text-[10px] font-mono tabular-nums text-[#969aa6]">
                      {config.text_layers.length}{' '}
                      {config.text_layers.length === 1 ? 'capa' : 'capas'}
                    </span>
                  </div>
                  <select
                    id="ajuste-layer-select"
                    data-testid="ajuste-layer-select"
                    value={isLogoSelected ? '__logo__' : activeTextLayer?.id ?? ''}
                    onChange={(e) => onSelectLayer(e.target.value || null)}
                    className="w-full rounded-md bg-[#0d0e11] border border-white/[0.1] focus:border-[#e59938]/70 focus:outline-none px-2.5 py-1.5 text-xs text-[#f5f2eb]"
                  >
                    {config.text_layers.map((layer, idx) => (
                      <option key={layer.id} value={layer.id} className="bg-[#141519]">
                        {idx + 1}. {layer.text.replace(/\n/g, ' / ').slice(0, 32)}
                      </option>
                    ))}
                    {hasCombinedLogo && (
                      <option value="__logo__" className="bg-[#141519]">
                        Logotipo combinado
                      </option>
                    )}
                  </select>
                </div>

                {isLogoSelected ? (
                  <>
                    <SliderRow
                      id="slider-logo-scale"
                      label="Tamaño del logotipo"
                      value={config.logo_scale}
                      min={8}
                      max={95}
                      suffix="%"
                      onChange={(logo_scale) => onPatchConfig({ logo_scale })}
                    />
                    <SliderRow
                      id="slider-logo-x"
                      label="Posición horizontal (X)"
                      value={Math.round(config.logo_x)}
                      min={5}
                      max={95}
                      suffix="%"
                      onChange={(logo_x) => onPatchConfig({ logo_x })}
                    />
                    <SliderRow
                      id="slider-logo-y"
                      label="Posición vertical (Y)"
                      value={Math.round(config.logo_y)}
                      min={5}
                      max={95}
                      suffix="%"
                      onChange={(logo_y) => onPatchConfig({ logo_y })}
                    />
                    <SliderRow
                      id="slider-logo-rot"
                      label="Rotación"
                      value={config.logo_rotation}
                      min={-180}
                      max={180}
                      suffix="°"
                      onChange={(logo_rotation) => onPatchConfig({ logo_rotation })}
                    />
                    <div className="pt-3 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() =>
                          onPatchConfig({ logo_x: 50, logo_y: 50, logo_rotation: 0 })
                        }
                        className="w-full py-2 text-xs font-medium text-[#c8c4bc] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors"
                      >
                        Centrar logotipo
                      </button>
                    </div>
                  </>
                ) : activeTextLayer ? (
                  <>
                    <SliderRow
                      id="slider-scale"
                      label="Tamaño en cuadro"
                      value={activeTextLayer.scale}
                      min={8}
                      max={95}
                      suffix="%"
                      onChange={(scale) =>
                        onPatchConfig({
                          text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                            scale,
                          }),
                        })
                      }
                    />
                    <SliderRow
                      id="slider-pos-x"
                      label="Posición horizontal (X)"
                      value={Math.round(activeTextLayer.x)}
                      min={5}
                      max={95}
                      suffix="%"
                      onChange={(x) =>
                        onPatchConfig({
                          text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                            x,
                          }),
                        })
                      }
                    />
                    <SliderRow
                      id="slider-pos-y"
                      label="Posición vertical (Y)"
                      value={Math.round(activeTextLayer.y)}
                      min={5}
                      max={95}
                      suffix="%"
                      onChange={(y) =>
                        onPatchConfig({
                          text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                            y,
                          }),
                        })
                      }
                    />
                    <SliderRow
                      id="slider-layer-rot"
                      label="Rotación"
                      value={activeTextLayer.rotation}
                      min={-180}
                      max={180}
                      suffix="°"
                      onChange={(rotation) =>
                        onPatchConfig({
                          text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                            rotation,
                          }),
                        })
                      }
                    />

                    <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
                      <p className="text-xs font-medium text-[#f5f2eb]">Tipografía y espaciado</p>

                      <div className="space-y-1.5">
                        <span className="block text-xs text-[#c8c4bc]">Caja de texto</span>
                        <div
                          role="radiogroup"
                          aria-label="Transformación de mayúsculas"
                          className="grid grid-cols-3 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                        >
                          {(
                            [
                              { id: 'none', label: 'Original' },
                              { id: 'upper', label: 'MAYÚS' },
                              { id: 'lower', label: 'minús' },
                            ] as { id: TextCase; label: string }[]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={activeTextLayer.textCase === opt.id}
                              onClick={() =>
                                onPatchConfig({
                                  text_layers: updateTextLayer(
                                    config.text_layers,
                                    activeTextLayer.id,
                                    { textCase: opt.id }
                                  ),
                                })
                              }
                              className={`py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                                activeTextLayer.textCase === opt.id
                                  ? 'bg-[#23262f] text-[#f5f2eb]'
                                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1.5">
                          <span className="block text-xs text-[#c8c4bc]">Alineación</span>
                          <div
                            role="radiogroup"
                            aria-label="Alineación del texto"
                            className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                          >
                            {(
                              [
                                { id: 'left', label: 'Izq' },
                                { id: 'center', label: 'Cen' },
                                { id: 'right', label: 'Der' },
                              ] as { id: TextAlign; label: string }[]
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={activeTextLayer.textAlign === opt.id}
                                onClick={() =>
                                  onPatchConfig({
                                    text_layers: updateTextLayer(
                                      config.text_layers,
                                      activeTextLayer.id,
                                      { textAlign: opt.id }
                                    ),
                                  })
                                }
                                className={`py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                                  activeTextLayer.textAlign === opt.id
                                    ? 'bg-[#23262f] text-[#f5f2eb]'
                                    : 'text-[#8c909c] hover:text-[#d5d2ca]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="block text-xs text-[#c8c4bc]">Peso</span>
                          <div
                            role="radiogroup"
                            aria-label="Peso tipográfico"
                            className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                          >
                            {[400, 700, 900].map((w) => (
                              <button
                                key={w}
                                type="button"
                                role="radio"
                                aria-checked={activeTextLayer.weight === w}
                                onClick={() =>
                                  onPatchConfig({
                                    text_layers: updateTextLayer(
                                      config.text_layers,
                                      activeTextLayer.id,
                                      { weight: w }
                                    ),
                                  })
                                }
                                className={`py-1 text-[10px] font-mono tabular-nums rounded transition-colors ${
                                  activeTextLayer.weight === w
                                    ? 'bg-[#23262f] text-[#f5f2eb]'
                                    : 'text-[#8c909c] hover:text-[#d5d2ca]'
                                }`}
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <SliderRow
                        id="slider-text-slant"
                        label="Inclinación tipográfica"
                        value={activeTextLayer.slant}
                        min={-20}
                        max={20}
                        step={1}
                        suffix="°"
                        onChange={(slant) =>
                          onPatchConfig({
                            text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                              slant,
                            }),
                          })
                        }
                      />

                      <SliderRow
                        id="slider-tracking"
                        label="Tracking entre letras"
                        value={activeTextLayer.tracking}
                        min={-12}
                        max={40}
                        suffix="%"
                        onChange={(tracking) =>
                          onPatchConfig({
                            text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                              tracking,
                            }),
                          })
                        }
                      />

                      <SliderRow
                        id="slider-line-gap"
                        label="Interlineado"
                        value={activeTextLayer.lineGap}
                        min={-30}
                        max={60}
                        suffix="%"
                        onChange={(lineGap) =>
                          onPatchConfig({
                            text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                              lineGap,
                            }),
                          })
                        }
                      />
                    </div>

                    <div className="pt-3 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() =>
                          onPatchConfig({
                            text_layers: updateTextLayer(config.text_layers, activeTextLayer.id, {
                              x: 50,
                              y: 50,
                              rotation: 0,
                              tracking: 0,
                              lineGap: -8,
                              slant: 0,
                              textAlign: 'center',
                            }),
                          })
                        }
                        className="w-full py-2 text-xs font-medium text-[#c8c4bc] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors"
                      >
                        Restablecer ajuste de esta capa
                      </button>
                    </div>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <SliderRow
                  id="slider-scale"
                  label="Tamaño en cuadro"
                  value={config.scale}
                  min={10}
                  max={95}
                  suffix="%"
                  onChange={(scale) => onPatchConfig({ scale })}
                />
                <SliderRow
                  id="slider-pos-x"
                  label="Posición horizontal (X)"
                  value={config.x}
                  min={10}
                  max={90}
                  suffix="%"
                  onChange={(x) => onPatchConfig({ x })}
                />
                <SliderRow
                  id="slider-pos-y"
                  label="Posición vertical (Y)"
                  value={config.y}
                  min={10}
                  max={90}
                  suffix="%"
                  onChange={(y) => onPatchConfig({ y })}
                />
                {config.source === 'text' && (
                  <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
                    <p className="text-xs font-medium text-[#f5f2eb]">Tipografía y espaciado</p>

                    <div className="space-y-1.5">
                      <span className="block text-xs text-[#c8c4bc]">Caja de texto</span>
                      <div
                        role="radiogroup"
                        aria-label="Transformación de mayúsculas"
                        className="grid grid-cols-3 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                      >
                        {(
                          [
                            { id: 'none', label: 'Original' },
                            { id: 'upper', label: 'MAYÚS' },
                            { id: 'lower', label: 'minús' },
                          ] as { id: TextCase; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={config.text_case === opt.id}
                            onClick={() => onPatchConfig({ text_case: opt.id })}
                            className={`py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                              config.text_case === opt.id
                                ? 'bg-[#23262f] text-[#f5f2eb]'
                                : 'text-[#8c909c] hover:text-[#d5d2ca]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <span className="block text-xs text-[#c8c4bc]">Alineación</span>
                        <div
                          role="radiogroup"
                          aria-label="Alineación del texto"
                          className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                        >
                          {(
                            [
                              { id: 'left', label: 'Izq' },
                              { id: 'center', label: 'Cen' },
                              { id: 'right', label: 'Der' },
                            ] as { id: TextAlign; label: string }[]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={config.text_align === opt.id}
                              onClick={() => onPatchConfig({ text_align: opt.id })}
                              className={`py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                                config.text_align === opt.id
                                  ? 'bg-[#23262f] text-[#f5f2eb]'
                                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-xs text-[#c8c4bc]">Peso</span>
                        <div
                          role="radiogroup"
                          aria-label="Peso tipográfico"
                          className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                        >
                          {[400, 700, 900].map((w) => (
                            <button
                              key={w}
                              type="button"
                              role="radio"
                              aria-checked={config.text_weight === w}
                              onClick={() => onPatchConfig({ text_weight: w })}
                              className={`py-1 text-[10px] font-mono tabular-nums rounded transition-colors ${
                                config.text_weight === w
                                  ? 'bg-[#23262f] text-[#f5f2eb]'
                                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
                              }`}
                            >
                              {w}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <SliderRow
                      id="slider-text-slant"
                      label="Inclinación tipográfica"
                      value={config.text_slant}
                      min={-20}
                      max={20}
                      step={1}
                      suffix="°"
                      onChange={(text_slant) => onPatchConfig({ text_slant })}
                    />

                    <SliderRow
                      id="slider-tracking"
                      label="Tracking entre letras"
                      value={config.tracking}
                      min={-12}
                      max={40}
                      suffix="%"
                      onChange={(tracking) => onPatchConfig({ tracking })}
                    />
                    <SliderRow
                      id="slider-line-gap"
                      label="Interlineado"
                      value={config.line_gap}
                      min={-30}
                      max={60}
                      suffix="%"
                      onChange={(line_gap) => onPatchConfig({ line_gap })}
                    />
                  </div>
                )}
                <div className="pt-3 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() =>
                      onPatchConfig({
                        scale: DEFAULT_CONFIG.scale,
                        x: 50,
                        y: 50,
                        tracking: 0,
                        line_gap: -8,
                        text_slant: 0,
                        text_align: 'center',
                      })
                    }
                    className="w-full py-2 text-xs font-medium text-[#c8c4bc] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors"
                  >
                    Centrar composición
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
