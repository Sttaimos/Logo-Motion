import React, { useRef, useState } from 'react';
import { Image as ImageIcon, PenTool, Trash2, Type, Upload } from 'lucide-react';
import {
  BUILTIN_FONTS,
  BuiltinFont,
  PresetCategory,
  STUDIO_PRESETS,
  StudioConfig,
  StudioPreset,
} from '../engine/config';
import { TYPO_SHAPES, TypoFillMode, TypoShape } from '../engine/typoArt';

interface LeftSourcePanelProps {
  config: StudioConfig;
  activePresetId: string | null;
  logoPreviewUrl: string | null;
  logoFileName: string;
  onPatchConfig: (patch: Partial<StudioConfig>) => void;
  onApplyPreset: (preset: StudioPreset) => void;
  onUploadLogo: (file: File) => void;
  onClearLogo: () => void;
  onUploadFont: (file: File) => void;
  onClearCustomFont: () => void;
  onOpenFontStudio: () => void;
}

const TYPO_FILL_MODES: { id: TypoFillMode; label: string }[] = [
  { id: 'fill', label: 'Relleno' },
  { id: 'contour', label: 'Contorno' },
  { id: 'rings', label: 'Anillos' },
];

const PRESET_CATEGORIES: { id: PresetCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: '3d', label: '3D' },
  { id: 'classic', label: 'Clásico' },
  { id: 'kinetic', label: 'Cinético' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'liquid', label: 'Líquido' },
  { id: 'pattern', label: 'Patrones' },
];

export const LeftSourcePanel: React.FC<LeftSourcePanelProps> = ({
  config,
  activePresetId,
  logoPreviewUrl,
  logoFileName,
  onPatchConfig,
  onApplyPreset,
  onUploadLogo,
  onClearLogo,
  onUploadFont,
  onClearCustomFont,
  onOpenFontStudio,
}) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('all');

  const lineCount = config.text.split('\n').length;
  const filteredPresets =
    presetCategory === 'all'
      ? STUDIO_PRESETS
      : STUDIO_PRESETS.filter((p) => p.category === presetCategory);

  return (
    <aside
      aria-label="Entrada y estilos"
      className="w-full lg:w-[276px] xl:w-[292px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#141519] flex flex-col lg:overflow-y-auto studio-scroll"
    >
      {/* Input Mode Segmented Control */}
      <div className="p-4 border-b border-white/[0.08]">
        <p className="text-xs font-medium text-[#969aa6] mb-2.5">Identidad de entrada</p>
        <div
          role="tablist"
          aria-label="Tipo de contenido"
          className="grid grid-cols-2 gap-1 p-1 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={config.source === 'text'}
            onClick={() => onPatchConfig({ source: 'text' })}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              config.source === 'text'
                ? 'bg-[#23262f] text-[#f5f2eb]'
                : 'text-[#8c909c] hover:text-[#d5d2ca]'
            }`}
          >
            <Type className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Texto</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={config.source === 'logo'}
            onClick={() => onPatchConfig({ source: 'logo' })}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              config.source === 'logo'
                ? 'bg-[#23262f] text-[#f5f2eb]'
                : 'text-[#8c909c] hover:text-[#d5d2ca]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Logotipo</span>
          </button>
        </div>

        {/* Text Mode Controls */}
        {config.source === 'text' ? (
          <div className="mt-4 space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="stage-text-input" className="text-xs font-medium text-[#c8c4bc]">
                  Texto en pantalla
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#7f838f]">
                  {config.text.length}/160 · {lineCount}/6 líneas
                </span>
              </div>
              <textarea
                id="stage-text-input"
                rows={3}
                maxLength={160}
                value={config.text}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.split('\n').length <= 6) {
                    onPatchConfig({ text: val });
                  }
                }}
                placeholder="Escribe el nombre o título..."
                className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-sm text-[#f5f2eb] placeholder-[#606470] resize-none leading-snug"
              />
            </div>

            <div>
              <label htmlFor="font-family-select" className="block text-xs font-medium text-[#c8c4bc] mb-1.5">
                Tipografía
              </label>
              {config.useCustomFont && config.customFontLabel ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#1d2028] border border-[#e59938]/40">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#f5f2eb] truncate">
                      {config.customFontLabel}
                    </p>
                    <p className="text-[11px] text-[#969aa6]">Fuente personalizada activa</p>
                  </div>
                  <button
                    type="button"
                    onClick={onClearCustomFont}
                    aria-label="Quitar fuente personalizada"
                    className="p-1.5 text-[#969aa6] hover:text-[#f5f2eb] rounded-md hover:bg-white/[0.06] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <select
                  id="font-family-select"
                  value={config.font}
                  onChange={(e) =>
                    onPatchConfig({ font: e.target.value as BuiltinFont, useCustomFont: false })
                  }
                  className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
                >
                  {BUILTIN_FONTS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#141519]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-2 gap-2 mt-2">
                <input
                  ref={fontInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadFont(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fontInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium text-[#d5d2ca] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Subir TTF</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFontStudio}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium text-[#e59938] bg-[#e59938]/10 hover:bg-[#e59938]/18 border border-[#e59938]/30 rounded-lg transition-colors whitespace-nowrap"
                >
                  <PenTool className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Diseñar TTF</span>
                </button>
              </div>
            </div>

            {/* Typographic Art / Calligram Selector */}
            <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="typo-shape-select" className="text-xs font-medium text-[#c8c4bc]">
                  Arte tipográfico
                </label>
                <span className="text-[10px] text-[#7f838f]">Caligrama</span>
              </div>
              <select
                id="typo-shape-select"
                value={config.typo_shape}
                onChange={(e) => onPatchConfig({ typo_shape: e.target.value as TypoShape })}
                className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-3 py-2 text-xs text-[#f5f2eb]"
              >
                {TYPO_SHAPES.map((shape) => (
                  <option key={shape.id} value={shape.id} className="bg-[#141519]">
                    {shape.label}
                  </option>
                ))}
              </select>

              {config.typo_shape !== 'none' && (
                <div className="space-y-2.5 pt-1">
                  <div
                    role="radiogroup"
                    aria-label="Modo de caligrama"
                    className="grid grid-cols-3 gap-1 p-0.5 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
                  >
                    {TYPO_FILL_MODES.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        role="radio"
                        aria-checked={config.typo_fill_mode === mode.id}
                        onClick={() => onPatchConfig({ typo_fill_mode: mode.id })}
                        className={`py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          config.typo_fill_mode === mode.id
                            ? 'bg-[#23262f] text-[#f5f2eb]'
                            : 'text-[#8c909c] hover:text-[#d5d2ca]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-[#969aa6] mb-1">
                      <label htmlFor="typo-density-slider">Densidad de texto</label>
                      <span className="font-mono tabular-nums text-[#d5d2ca]">
                        {config.typo_density}%
                      </span>
                    </div>
                    <input
                      id="typo-density-slider"
                      type="range"
                      min={10}
                      max={100}
                      step={1}
                      value={config.typo_density}
                      onChange={(e) => onPatchConfig({ typo_density: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-2 text-xs text-[#c8c4bc] cursor-pointer">
                    <span>Contorno de silueta</span>
                    <input
                      type="checkbox"
                      checked={config.typo_outline}
                      onChange={(e) => onPatchConfig({ typo_outline: e.target.checked })}
                      className="w-4 h-4 accent-[#e59938] rounded cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Logo Mode Controls */
          <div className="mt-4 space-y-3.5">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Seleccionar archivo de logotipo"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLogo(file);
                e.target.value = '';
              }}
            />

            {logoPreviewUrl ? (
              <div className="space-y-3">
                <div className="relative rounded-lg border border-white/[0.09] bg-[#0d0e11] p-3 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-md bg-[repeating-conic-gradient(#1f222a_0%_25%,#14161c_0%_50%)] bg-[length:10px_10px] flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={logoPreviewUrl}
                      alt="Vista previa del logotipo cargado"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#f5f2eb] truncate">{logoFileName}</p>
                    <p className="text-[11px] text-[#8c909c]">Proporción y alpha conservados</p>
                  </div>
                  <button
                    type="button"
                    onClick={onClearLogo}
                    aria-label="Eliminar logotipo"
                    className="p-1.5 text-[#8c909c] hover:text-red-400 rounded-md hover:bg-white/[0.06] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full py-2 px-3 text-xs font-medium text-[#d5d2ca] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors"
                >
                  Cambiar logotipo
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-white/20 hover:border-[#e59938]/70 bg-[#0d0e11] hover:bg-[#16181f] px-4 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#e59938]"
              >
                <Upload className="w-5 h-5 mx-auto mb-2 text-[#e59938]" aria-hidden="true" />
                <span className="block text-xs font-medium text-[#f5f2eb]">
                  Importar logotipo
                </span>
                <span className="block text-[11px] text-[#8c909c] mt-1">
                  PNG transparente, JPEG o WebP
                </span>
              </button>
            )}

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center justify-between gap-2 text-xs text-[#c8c4bc] cursor-pointer">
                <span>Quitar fondo uniforme</span>
                <input
                  type="checkbox"
                  checked={config.logo_remove_bg}
                  onChange={(e) => onPatchConfig({ logo_remove_bg: e.target.checked })}
                  className="w-4 h-4 accent-[#e59938] rounded cursor-pointer"
                />
              </label>

              {config.logo_remove_bg && (
                <div>
                  <div className="flex justify-between text-[11px] text-[#969aa6] mb-1">
                    <label htmlFor="logo-threshold-slider">Tolerancia de fondo</label>
                    <span className="font-mono tabular-nums text-[#d5d2ca]">
                      {config.logo_threshold}
                    </span>
                  </div>
                  <input
                    id="logo-threshold-slider"
                    type="range"
                    min={0}
                    max={180}
                    step={1}
                    value={config.logo_threshold}
                    onChange={(e) => onPatchConfig({ logo_threshold: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              )}

              <label className="flex items-center justify-between gap-2 text-xs text-[#c8c4bc] cursor-pointer">
                <span>Convertir en silueta de color</span>
                <input
                  type="checkbox"
                  checked={config.logo_tint}
                  onChange={(e) => onPatchConfig({ logo_tint: e.target.checked })}
                  className="w-4 h-4 accent-[#e59938] rounded cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Presets Section */}
      <div className="p-4 flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-medium text-[#969aa6]">Estilos rápidos</h2>
          <span className="text-[11px] font-mono tabular-nums text-[#6d717d]">
            {filteredPresets.length} presets
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Filtrar presets por categoría"
          className="grid grid-cols-4 gap-1 p-1 mb-3 bg-[#0d0e11] rounded-lg border border-white/[0.06]"
        >
          {PRESET_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={presetCategory === cat.id}
              onClick={() => setPresetCategory(cat.id)}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                cat.id === 'all' ? 'col-span-2' : ''
              } ${
                presetCategory === cat.id
                  ? 'bg-[#23262f] text-[#f5f2eb]'
                  : 'text-[#8c909c] hover:text-[#d5d2ca]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
          {filteredPresets.map((preset) => {
            const active = activePresetId === preset.id;
            const fxCount = preset.patch.effects?.length ?? 0;
            const is3d = Boolean(preset.patch.mode_3d && preset.patch.mode_3d !== 'none');
            const metaText = is3d
              ? fxCount > 0
                ? `3D · ${fxCount} fx`
                : '3D'
              : fxCount > 0
              ? `${fxCount} fx`
              : '';
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                aria-label={`Preset ${preset.name}: ${preset.subtitle}`}
                onClick={() => onApplyPreset(preset)}
                className={`group text-left p-2.5 rounded-lg border transition-colors flex items-center gap-3 ${
                  active
                    ? 'bg-[#1e2028] border-[#e59938]/60'
                    : 'bg-[#101115] border-white/[0.06] hover:border-white/[0.16] hover:bg-[#171920]'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-md shrink-0 border border-white/10"
                  style={{
                    background: `linear-gradient(135deg, ${preset.swatches[0]} 0%, ${preset.swatches[1]} 55%, ${preset.swatches[2]} 100%)`,
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <p className="text-xs font-semibold text-[#f5f2eb] truncate">{preset.name}</p>
                    {metaText && (
                      <span className="text-[10px] font-mono tabular-nums text-[#7f838f] shrink-0">
                        {metaText}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8c909c] truncate mt-0.5">{preset.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
