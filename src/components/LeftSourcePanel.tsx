import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  PenTool,
  Plus,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_FONTS,
  BuiltinFont,
  PresetCategory,
  STUDIO_PRESETS,
  StudioConfig,
  StudioPreset,
  TextCase,
} from '../engine/config';
import {
  MAX_TEXT_LAYERS,
  addTextLayer,
  duplicateTextLayer,
  moveTextLayer,
  removeTextLayer,
  splitTextIntoLayers,
  updateTextLayer,
} from '../engine/layers';
import { TYPO_SHAPES, TypoFillMode, TypoShape } from '../engine/typoArt';
import {
  IMAGE_BLEND_OPTIONS,
  IMAGE_MASK_OPTIONS,
  ImageBlendMode,
  ImageMaskShape,
  MAX_IMAGE_LAYERS,
  reorderImageLayer,
  updateImageLayer,
} from '../engine/editorialMedia';

interface LeftSourcePanelProps {
  config: StudioConfig;
  activePresetId: string | null;
  selectedLayerId: string | null;
  logoPreviewUrl: string | null;
  logoFileName: string;
  imageLayerPreviews: Record<string, string>;
  onSelectLayer: (id: string | null) => void;
  onPatchConfig: (patch: Partial<StudioConfig>) => void;
  onApplyPreset: (preset: StudioPreset) => void;
  onUploadLogo: (file: File) => void;
  onClearLogo: () => void;
  onUploadImageLayer: (file: File) => void;
  onDuplicateImageLayer: (id: string) => void;
  onRemoveImageLayer: (id: string) => void;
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
  { id: 'editorial', label: 'Editorial' },
  { id: '3d', label: '3D' },
  { id: 'classic', label: 'Clásico' },
  { id: 'kinetic', label: 'Cinético' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'liquid', label: 'Líquido' },
  { id: 'pattern', label: 'Patrones' },
];

const LAYER_WEIGHTS = [
  { value: 400, label: 'Reg' },
  { value: 700, label: 'Bold' },
  { value: 900, label: 'Black' },
];

const LAYER_CASES: { value: TextCase; label: string }[] = [
  { value: 'none', label: 'Orig' },
  { value: 'upper', label: 'MAY' },
  { value: 'lower', label: 'min' },
];

export const LeftSourcePanel: React.FC<LeftSourcePanelProps> = ({
  config,
  activePresetId,
  selectedLayerId,
  logoPreviewUrl,
  logoFileName,
  imageLayerPreviews,
  onSelectLayer,
  onPatchConfig,
  onApplyPreset,
  onUploadLogo,
  onClearLogo,
  onUploadImageLayer,
  onDuplicateImageLayer,
  onRemoveImageLayer,
  onUploadFont,
  onClearCustomFont,
  onOpenFontStudio,
}) => {
  const asideRef = useRef<HTMLElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const imageLayerInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('all');

  const lineCount = config.text.split('\n').length;
  const isMultiLayer = config.text_layers.length > 0;
  const selectedTextLayer = isMultiLayer
    ? config.text_layers.find((l) => l.id === selectedLayerId) ?? null
    : null;
  const selectedImageLayer = selectedLayerId?.startsWith('img:')
    ? config.image_layers.find((l) => `img:${l.id}` === selectedLayerId) ?? null
    : null;
  const hasCombinedLogo = Boolean(logoPreviewUrl && config.logo_overlay_enabled);

  const filteredPresets =
    presetCategory === 'all'
      ? STUDIO_PRESETS
      : STUDIO_PRESETS.filter((p) => p.category === presetCategory);

  const handleSplitWords = () => {
    const layers = splitTextIntoLayers(config);
    onPatchConfig({
      text_layers: layers,
      typo_shape: 'none',
    });
    onSelectLayer(layers[0]?.id ?? null);
  };

  const handleMergeLayers = () => {
    const merged = config.text_layers
      .map((l) => l.text.trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, 160);
    onPatchConfig({
      text: merged || config.text || 'TEXTO',
      text_layers: [],
    });
    onSelectLayer(null);
  };

  const handleAddLayer = () => {
    const { layers, created } = addTextLayer(config.text_layers, {
      font: config.font,
      color: config.color,
      outlineColor: config.outline_color,
      thickness: config.thickness,
    });
    if (created) {
      onPatchConfig({ text_layers: layers });
      onSelectLayer(created.id);
    }
  };

  return (
    <aside
      ref={asideRef}
      aria-label="Entrada y estilos"
      className="w-full lg:w-[276px] xl:w-[292px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#141519] flex flex-col lg:overflow-y-auto studio-scroll"
    >
      {/* Hidden shared font file input */}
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
            {!isMultiLayer ? (
              <>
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
                  <button
                    type="button"
                    data-testid="split-words-btn"
                    onClick={handleSplitWords}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium text-[#f0b45d] bg-[#e59938]/10 hover:bg-[#e59938]/18 border border-[#e59938]/30 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Separar por palabras (Capas)</span>
                  </button>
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
              </>
            ) : (
              /* Independent Per-Word Layers Mode */
              <div className="space-y-3" data-testid="layers-panel">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-medium text-[#f5f2eb]">Capas de texto</span>
                    <span className="text-[11px] font-mono tabular-nums text-[#7f838f]">
                      {config.text_layers.length}/{MAX_TEXT_LAYERS}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="add-text-layer-btn"
                      disabled={config.text_layers.length >= MAX_TEXT_LAYERS}
                      onClick={handleAddLayer}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#f0b45d] bg-[#e59938]/12 hover:bg-[#e59938]/20 border border-[#e59938]/30 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Capa</span>
                    </button>
                    <button
                      type="button"
                      data-testid="merge-layers-btn"
                      onClick={handleMergeLayers}
                      title="Unir todas las capas en un solo bloque de texto"
                      className="px-2 py-1 text-[11px] font-medium text-[#a7abb6] hover:text-[#f5f2eb] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-md transition-colors whitespace-nowrap"
                    >
                      Unir
                    </button>
                  </div>
                </div>

                {/* Layer Stack List */}
                <div className="space-y-1 max-h-40 overflow-y-auto studio-scroll pr-0.5" role="list" aria-label="Lista de capas">
                  {config.text_layers.map((layer, idx) => {
                    const isSelected = selectedLayerId === layer.id;
                    return (
                      <div
                        key={layer.id}
                        role="listitem"
                        data-testid={`layer-row-${layer.id}`}
                        className={`flex items-center gap-1 px-1.5 py-1.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-[#1e2028] border-[#e59938]/60'
                            : 'bg-[#0e0f13] border-white/[0.06] hover:border-white/[0.15]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, layer.id, {
                                visible: !layer.visible,
                              }),
                            })
                          }
                          aria-label={layer.visible ? `Ocultar ${layer.text}` : `Mostrar ${layer.text}`}
                          className={`p-1 rounded transition-colors shrink-0 ${
                            layer.visible ? 'text-[#c8c4bc] hover:text-white' : 'text-[#5b5f6b]'
                          }`}
                        >
                          {layer.visible ? (
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectLayer(layer.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-1.5 py-0.5"
                        >
                          <span
                            aria-hidden="true"
                            className="w-2.5 h-2.5 rounded-[2px] border border-white/20 shrink-0"
                            style={{ backgroundColor: layer.color }}
                          />
                          <span
                            className={`text-xs truncate ${
                              layer.visible ? 'text-[#f5f2eb] font-medium' : 'text-[#6d717d] line-through'
                            }`}
                          >
                            {layer.text}
                          </span>
                        </button>

                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              onPatchConfig({
                                text_layers: moveTextLayer(config.text_layers, layer.id, -1),
                              })
                            }
                            aria-label={`Subir capa ${layer.text}`}
                            className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                          >
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.text_layers.length - 1}
                            onClick={() =>
                              onPatchConfig({
                                text_layers: moveTextLayer(config.text_layers, layer.id, 1),
                              })
                            }
                            aria-label={`Bajar capa ${layer.text}`}
                            className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                          >
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={config.text_layers.length >= MAX_TEXT_LAYERS}
                            onClick={() => {
                              const { layers, created } = duplicateTextLayer(
                                config.text_layers,
                                layer.id
                              );
                              if (created) {
                                onPatchConfig({ text_layers: layers });
                                onSelectLayer(created.id);
                              }
                            }}
                            aria-label={`Duplicar capa ${layer.text}`}
                            className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                          >
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = removeTextLayer(config.text_layers, layer.id);
                              onPatchConfig({ text_layers: next });
                              if (selectedLayerId === layer.id) {
                                onSelectLayer(next[0]?.id ?? null);
                              }
                            }}
                            aria-label={`Eliminar capa ${layer.text}`}
                            className="p-0.5 text-[#8c909c] hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {hasCombinedLogo && (
                    <div
                      role="listitem"
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border transition-colors ${
                        selectedLayerId === '__logo__'
                          ? 'bg-[#1e2028] border-[#e59938]/60'
                          : 'bg-[#0e0f13] border-white/[0.06] hover:border-white/[0.15]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectLayer('__logo__')}
                        className="flex-1 min-w-0 text-left flex items-center gap-2"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#e59938] shrink-0" aria-hidden="true" />
                        <span className="text-xs text-[#f5f2eb] font-medium truncate">
                          Logotipo ({config.logo_z === 'front' ? 'Frente' : 'Detrás'})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onPatchConfig({ logo_overlay_enabled: false });
                          if (selectedLayerId === '__logo__') {
                            onSelectLayer(config.text_layers[0]?.id ?? null);
                          }
                        }}
                        aria-label="Ocultar logotipo combinado"
                        className="p-0.5 text-[#8c909c] hover:text-red-400"
                      >
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Selected Text Layer Controls */}
                {selectedTextLayer ? (
                  <div
                    data-testid="selected-layer-inspector"
                    className="rounded-lg border border-white/[0.08] bg-[#101115] p-2.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#e59938]">
                        Editando capa
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[#8c909c]">
                        X {Math.round(selectedTextLayer.x)}% · Y {Math.round(selectedTextLayer.y)}%
                      </span>
                    </div>

                    <div>
                      <label htmlFor="layer-text-input" className="block text-[11px] text-[#969aa6] mb-1">
                        Palabra o frase
                      </label>
                      <textarea
                        id="layer-text-input"
                        rows={2}
                        maxLength={100}
                        value={selectedTextLayer.text}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.split('\n').length <= 4) {
                            onPatchConfig({
                              text_layers: updateTextLayer(
                                config.text_layers,
                                selectedTextLayer.id,
                                { text: val }
                              ),
                            });
                          }
                        }}
                        className="w-full rounded-md bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-2.5 py-1.5 text-xs text-[#f5f2eb] resize-none leading-snug"
                      />
                    </div>

                    <div>
                      <label htmlFor="layer-font-select" className="block text-[11px] text-[#969aa6] mb-1">
                        Tipografía
                      </label>
                      <select
                        id="layer-font-select"
                        value={selectedTextLayer.font}
                        disabled={selectedTextLayer.useCustomFont && Boolean(config.customFontLabel)}
                        onChange={(e) =>
                          onPatchConfig({
                            text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                              font: e.target.value as BuiltinFont,
                              useCustomFont: false,
                            }),
                          })
                        }
                        className="w-full rounded-md bg-[#0d0e11] border border-white/[0.09] focus:border-[#e59938]/70 focus:outline-none px-2.5 py-1.5 text-xs text-[#f5f2eb] disabled:opacity-50"
                      >
                        {BUILTIN_FONTS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-[#141519]">
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {config.customFontLabel && (
                        <label className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#c8c4bc] cursor-pointer">
                          <span className="truncate">Usar TTF: {config.customFontLabel}</span>
                          <input
                            type="checkbox"
                            checked={selectedTextLayer.useCustomFont}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { useCustomFont: e.target.checked }
                                ),
                              })
                            }
                            className="w-3.5 h-3.5 accent-[#e59938] rounded cursor-pointer shrink-0"
                          />
                        </label>
                      )}
                    </div>

                    {/* Layer Colors */}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="block text-[11px] text-[#969aa6] mb-1">Relleno</span>
                        <div className="flex items-center gap-1.5 rounded-md bg-[#0d0e11] border border-white/[0.08] px-1.5 py-1">
                          <input
                            type="color"
                            aria-label="Color de relleno de capa"
                            value={selectedTextLayer.color}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { color: e.target.value }
                                ),
                              })
                            }
                            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <span className="text-[10px] font-mono uppercase text-[#c8c4bc] truncate">
                            {selectedTextLayer.color}
                          </span>
                        </div>
                      </label>
                      <label className="block">
                        <span className="block text-[11px] text-[#969aa6] mb-1">Contorno</span>
                        <div className="flex items-center gap-1.5 rounded-md bg-[#0d0e11] border border-white/[0.08] px-1.5 py-1">
                          <input
                            type="color"
                            aria-label="Color de contorno de capa"
                            value={selectedTextLayer.outlineColor}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { outlineColor: e.target.value }
                                ),
                              })
                            }
                            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                          />
                          <span className="text-[10px] font-mono uppercase text-[#c8c4bc] truncate">
                            {selectedTextLayer.outlineColor}
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* Weight & Case */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]">
                        {LAYER_WEIGHTS.map((w) => (
                          <button
                            key={w.value}
                            type="button"
                            onClick={() =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { weight: w.value }
                                ),
                              })
                            }
                            className={`py-1 text-[10px] font-medium rounded transition-colors ${
                              selectedTextLayer.weight === w.value
                                ? 'bg-[#23262f] text-[#f5f2eb]'
                                : 'text-[#8c909c] hover:text-[#d5d2ca]'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]">
                        {LAYER_CASES.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { textCase: c.value }
                                ),
                              })
                            }
                            className={`py-1 text-[10px] font-medium rounded transition-colors ${
                              selectedTextLayer.textCase === c.value
                                ? 'bg-[#23262f] text-[#f5f2eb]'
                                : 'text-[#8c909c] hover:text-[#d5d2ca]'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Layer Numeric Sliders */}
                    <div className="space-y-2 pt-0.5">
                      <div>
                        <div className="flex justify-between text-[11px] text-[#969aa6] mb-0.5">
                          <label htmlFor="layer-scale-slider">Tamaño</label>
                          <span className="font-mono tabular-nums text-[#f5f2eb]">
                            {selectedTextLayer.scale}%
                          </span>
                        </div>
                        <input
                          id="layer-scale-slider"
                          type="range"
                          min={8}
                          max={95}
                          step={1}
                          value={selectedTextLayer.scale}
                          onChange={(e) =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                                scale: Number(e.target.value),
                              }),
                            })
                          }
                          className="w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] text-[#969aa6] mb-0.5">
                          <label htmlFor="layer-rotation-slider">Rotación</label>
                          <span className="font-mono tabular-nums text-[#f5f2eb]">
                            {selectedTextLayer.rotation}°
                          </span>
                        </div>
                        <input
                          id="layer-rotation-slider"
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={selectedTextLayer.rotation}
                          onChange={(e) =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                                rotation: Number(e.target.value),
                              }),
                            })
                          }
                          className="w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] text-[#969aa6] mb-0.5">
                          <label htmlFor="layer-thickness-slider">Contorno</label>
                          <span className="font-mono tabular-nums text-[#f5f2eb]">
                            {selectedTextLayer.thickness} px
                          </span>
                        </div>
                        <input
                          id="layer-thickness-slider"
                          type="range"
                          min={0}
                          max={12}
                          step={0.5}
                          value={selectedTextLayer.thickness}
                          onChange={(e) =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                                thickness: Number(e.target.value),
                              }),
                            })
                          }
                          className="w-full"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                            <label htmlFor="layer-tracking-slider">Tracking</label>
                            <span className="font-mono tabular-nums text-[#d5d2ca]">
                              {selectedTextLayer.tracking}%
                            </span>
                          </div>
                          <input
                            id="layer-tracking-slider"
                            type="range"
                            min={-12}
                            max={40}
                            step={1}
                            value={selectedTextLayer.tracking}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { tracking: Number(e.target.value) }
                                ),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                            <label htmlFor="layer-slant-slider">Inclinación</label>
                            <span className="font-mono tabular-nums text-[#d5d2ca]">
                              {selectedTextLayer.slant}°
                            </span>
                          </div>
                          <input
                            id="layer-slant-slider"
                            type="range"
                            min={-20}
                            max={20}
                            step={1}
                            value={selectedTextLayer.slant}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { slant: Number(e.target.value) }
                                ),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                          <label htmlFor="layer-linegap-slider">Interlineado</label>
                          <span className="font-mono tabular-nums text-[#d5d2ca]">
                            {selectedTextLayer.lineGap}%
                          </span>
                        </div>
                        <input
                          id="layer-linegap-slider"
                          type="range"
                          min={-30}
                          max={60}
                          step={1}
                          value={selectedTextLayer.lineGap}
                          onChange={(e) =>
                            onPatchConfig({
                              text_layers: updateTextLayer(
                                config.text_layers,
                                selectedTextLayer.id,
                                { lineGap: Number(e.target.value) }
                              ),
                            })
                          }
                          className="w-full"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                            <label htmlFor="layer-opacity-slider">Opacidad</label>
                            <span className="font-mono tabular-nums text-[#d5d2ca]">
                              {selectedTextLayer.opacity}%
                            </span>
                          </div>
                          <input
                            id="layer-opacity-slider"
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={selectedTextLayer.opacity}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { opacity: Number(e.target.value) }
                                ),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                            <label htmlFor="layer-phase-slider">Desfase</label>
                            <span className="font-mono tabular-nums text-[#d5d2ca]">
                              {selectedTextLayer.phaseOffset}%
                            </span>
                          </div>
                          <input
                            id="layer-phase-slider"
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={selectedTextLayer.phaseOffset}
                            onChange={(e) =>
                              onPatchConfig({
                                text_layers: updateTextLayer(
                                  config.text_layers,
                                  selectedTextLayer.id,
                                  { phaseOffset: Number(e.target.value) }
                                ),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                                x: 50,
                              }),
                            })
                          }
                          className="py-1 px-2 text-[11px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                        >
                          Centrar X
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onPatchConfig({
                              text_layers: updateTextLayer(config.text_layers, selectedTextLayer.id, {
                                y: 50,
                              }),
                            })
                          }
                          className="py-1 px-2 text-[11px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                        >
                          Centrar Y
                        </button>
                      </div>
                    </div>
                  </div>
                ) : selectedLayerId !== '__logo__' ? (
                  <p className="text-[11px] text-[#8c909c] px-1">
                    Haz clic en una palabra en el lienzo o en la lista para editarla y arrastrarla.
                  </p>
                ) : null}

                {/* Quick TTF Upload / Studio Row in Multi-Layer Mode */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fontInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium text-[#d5d2ca] bg-[#1c1e25] hover:bg-[#252832] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Subir TTF</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenFontStudio}
                    className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium text-[#e59938] bg-[#e59938]/10 hover:bg-[#e59938]/18 border border-[#e59938]/30 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <PenTool className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Diseñar TTF</span>
                  </button>
                </div>
              </div>
            )}

            {/* Combined Logo Overlay Controls (Visible in Text Mode whenever enabled) */}
            {hasCombinedLogo && (
              <div className="rounded-lg border border-white/[0.08] bg-[#101115] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectLayer('__logo__')}
                    className="text-[11px] font-medium text-[#e59938] hover:underline"
                  >
                    Logotipo combinado
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPatchConfig({ logo_overlay_enabled: false });
                      if (selectedLayerId === '__logo__') onSelectLayer(null);
                    }}
                    className="text-[10px] text-[#8c909c] hover:text-red-400"
                  >
                    Ocultar
                  </button>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Orden del logotipo"
                  className="grid grid-cols-2 gap-1 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]"
                >
                  {(
                    [
                      { id: 'front', label: 'Al frente' },
                      { id: 'back', label: 'Detrás' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={config.logo_z === opt.id}
                      onClick={() => onPatchConfig({ logo_z: opt.id })}
                      className={`py-1 text-[11px] font-medium rounded transition-colors ${
                        config.logo_z === opt.id
                          ? 'bg-[#23262f] text-[#f5f2eb]'
                          : 'text-[#8c909c] hover:text-[#d5d2ca]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-[#969aa6] mb-0.5">
                    <label htmlFor="logo-overlay-scale-slider">Tamaño del logo</label>
                    <span className="font-mono tabular-nums text-[#f5f2eb]">
                      {config.logo_scale}%
                    </span>
                  </div>
                  <input
                    id="logo-overlay-scale-slider"
                    type="range"
                    min={8}
                    max={95}
                    step={1}
                    value={config.logo_scale}
                    onChange={(e) => onPatchConfig({ logo_scale: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>
            )}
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

                {/* Combine Logo + Text Simultaneously */}
                <div className="rounded-lg border border-[#e59938]/25 bg-[#e59938]/[0.07] p-2.5 space-y-2">
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-[#f5f2eb] cursor-pointer">
                    <span>Combinar con texto</span>
                    <input
                      type="checkbox"
                      data-testid="combine-logo-text-toggle"
                      checked={config.logo_overlay_enabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        if (enabled) {
                          onPatchConfig({ logo_overlay_enabled: true, source: 'text' });
                          onSelectLayer('__logo__');
                        } else {
                          onPatchConfig({ logo_overlay_enabled: false });
                        }
                      }}
                      className="w-4 h-4 accent-[#e59938] rounded cursor-pointer"
                    />
                  </label>
                  <p className="text-[11px] text-[#a7abb6] leading-snug">
                    Muestra el logotipo junto a tus capas de texto y arrástralo libremente en el lienzo.
                  </p>
                </div>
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

      {/* Manipulable Canvas Image Layers */}
      <div className="p-4 border-b border-white/[0.08] space-y-2.5" data-testid="image-layers-section">
        <input
          ref={imageLayerInputRef}
          type="file"
          data-testid="image-layer-file-input"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Añadir imagen manipulable al lienzo"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadImageLayer(file);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <h2 className="text-xs font-medium text-[#969aa6]">Imágenes en lienzo</h2>
            <span
              data-testid="image-layers-count"
              className="text-[11px] font-mono tabular-nums text-[#6d717d]"
            >
              {config.image_layers.length}/{MAX_IMAGE_LAYERS}
            </span>
          </div>
          <button
            type="button"
            data-testid="add-image-layer-btn"
            disabled={config.image_layers.length >= MAX_IMAGE_LAYERS}
            onClick={() => imageLayerInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#f0b45d] bg-[#e59938]/12 hover:bg-[#e59938]/20 border border-[#e59938]/30 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Añadir</span>
          </button>
        </div>

        {config.image_layers.length > 0 ? (
          <>
            <div
              className="space-y-1 max-h-36 overflow-y-auto studio-scroll pr-0.5"
              role="list"
              aria-label="Capas de imagen en lienzo"
            >
              {config.image_layers.map((layer, idx) => {
                const layerKey = `img:${layer.id}`;
                const isSelected = selectedLayerId === layerKey;
                const thumbUrl = imageLayerPreviews[layer.id];
                return (
                  <div
                    key={layer.id}
                    role="listitem"
                    data-testid={`image-layer-row-${layer.id}`}
                    className={`flex items-center gap-1 px-1.5 py-1.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#1e2028] border-[#e59938]/60'
                        : 'bg-[#0e0f13] border-white/[0.06] hover:border-white/[0.15]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onPatchConfig({
                          image_layers: updateImageLayer(config.image_layers, layer.id, {
                            visible: !layer.visible,
                          }),
                        })
                      }
                      aria-label={layer.visible ? `Ocultar ${layer.name}` : `Mostrar ${layer.name}`}
                      className={`p-1 rounded transition-colors shrink-0 ${
                        layer.visible ? 'text-[#c8c4bc] hover:text-white' : 'text-[#5b5f6b]'
                      }`}
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectLayer(layerKey)}
                      className="flex-1 min-w-0 text-left flex items-center gap-1.5 py-0.5"
                    >
                      <div className="w-5 h-5 rounded-[3px] bg-[#181a22] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-3 h-3 text-[#7f838f]" aria-hidden="true" />
                        )}
                      </div>
                      <span
                        className={`text-xs truncate ${
                          layer.visible ? 'text-[#f5f2eb] font-medium' : 'text-[#6d717d] line-through'
                        }`}
                      >
                        {layer.name}
                      </span>
                      {layer.z === 'clip_text' && (
                        <span className="text-[9px] font-medium text-[#e59938] bg-[#e59938]/12 border border-[#e59938]/30 px-1 py-0.25 rounded shrink-0">
                          En texto
                        </span>
                      )}
                    </button>

                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          onPatchConfig({
                            image_layers: reorderImageLayer(config.image_layers, layer.id, -1),
                          })
                        }
                        aria-label={`Subir imagen ${layer.name}`}
                        className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                      >
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === config.image_layers.length - 1}
                        onClick={() =>
                          onPatchConfig({
                            image_layers: reorderImageLayer(config.image_layers, layer.id, 1),
                          })
                        }
                        aria-label={`Bajar imagen ${layer.name}`}
                        className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                      >
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={config.image_layers.length >= MAX_IMAGE_LAYERS}
                        onClick={() => onDuplicateImageLayer(layer.id)}
                        aria-label={`Duplicar imagen ${layer.name}`}
                        className="p-0.5 text-[#8c909c] hover:text-[#f5f2eb] disabled:opacity-25"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveImageLayer(layer.id)}
                        aria-label={`Eliminar imagen ${layer.name}`}
                        className="p-0.5 text-[#8c909c] hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedImageLayer && (
              <div
                data-testid="selected-image-layer-inspector"
                className="rounded-lg border border-white/[0.08] bg-[#101115] p-2.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#e59938] truncate">
                    {selectedImageLayer.name}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-[#8c909c] shrink-0">
                    X {Math.round(selectedImageLayer.x)}% · Y {Math.round(selectedImageLayer.y)}%
                  </span>
                </div>

                {/* Z-order & Text Clipping Mask toggle */}
                <div
                  role="radiogroup"
                  aria-label="Plano de imagen"
                  className="grid grid-cols-3 gap-0.5 p-0.5 bg-[#0d0e11] rounded-md border border-white/[0.06]"
                >
                  {(
                    [
                      { id: 'back', label: 'Detrás' },
                      { id: 'clip_text', label: 'En texto' },
                      { id: 'front', label: 'Al frente' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      data-testid={`img-z-${opt.id}`}
                      aria-checked={selectedImageLayer.z === opt.id}
                      onClick={() =>
                        onPatchConfig({
                          image_layers: updateImageLayer(
                            config.image_layers,
                            selectedImageLayer.id,
                            { z: opt.id }
                          ),
                          ...(opt.id === 'clip_text' && config.fill_min < 80
                            ? { fill_min: 100, fill_max: 100 }
                            : {}),
                        })
                      }
                      className={`py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                        selectedImageLayer.z === opt.id
                          ? opt.id === 'clip_text'
                            ? 'bg-[#e59938]/25 text-[#f7c57c]'
                            : 'bg-[#23262f] text-[#f5f2eb]'
                          : 'text-[#8c909c] hover:text-[#d5d2ca]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Mask & Blend */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label htmlFor="img-mask-select" className="block text-[10px] text-[#969aa6] mb-1">
                      Máscara
                    </label>
                    <select
                      id="img-mask-select"
                      data-testid="img-mask-select"
                      value={selectedImageLayer.mask}
                      onChange={(e) =>
                        onPatchConfig({
                          image_layers: updateImageLayer(
                            config.image_layers,
                            selectedImageLayer.id,
                            { mask: e.target.value as ImageMaskShape }
                          ),
                        })
                      }
                      className="w-full rounded-md bg-[#0d0e11] border border-white/[0.09] px-2 py-1 text-[11px] text-[#f5f2eb]"
                    >
                      {IMAGE_MASK_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id} className="bg-[#141519]">
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="img-blend-select" className="block text-[10px] text-[#969aa6] mb-1">
                      Fusión
                    </label>
                    <select
                      id="img-blend-select"
                      value={selectedImageLayer.blend}
                      onChange={(e) =>
                        onPatchConfig({
                          image_layers: updateImageLayer(
                            config.image_layers,
                            selectedImageLayer.id,
                            { blend: e.target.value as ImageBlendMode }
                          ),
                        })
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

                {/* Sliders */}
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                      <label htmlFor="img-scale-slider">Tamaño</label>
                      <span className="font-mono tabular-nums text-[#f5f2eb]">
                        {selectedImageLayer.scale}%
                      </span>
                    </div>
                    <input
                      id="img-scale-slider"
                      type="range"
                      min={6}
                      max={140}
                      step={1}
                      value={selectedImageLayer.scale}
                      onChange={(e) =>
                        onPatchConfig({
                          image_layers: updateImageLayer(
                            config.image_layers,
                            selectedImageLayer.id,
                            { scale: Number(e.target.value) }
                          ),
                        })
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                        <label htmlFor="img-rot-slider">Rotación</label>
                        <span className="font-mono tabular-nums text-[#d5d2ca]">
                          {selectedImageLayer.rotation}°
                        </span>
                      </div>
                      <input
                        id="img-rot-slider"
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={selectedImageLayer.rotation}
                        onChange={(e) =>
                          onPatchConfig({
                            image_layers: updateImageLayer(
                              config.image_layers,
                              selectedImageLayer.id,
                              { rotation: Number(e.target.value) }
                            ),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                        <label htmlFor="img-opacity-slider">Opacidad</label>
                        <span className="font-mono tabular-nums text-[#d5d2ca]">
                          {selectedImageLayer.opacity}%
                        </span>
                      </div>
                      <input
                        id="img-opacity-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={selectedImageLayer.opacity}
                        onChange={(e) =>
                          onPatchConfig({
                            image_layers: updateImageLayer(
                              config.image_layers,
                              selectedImageLayer.id,
                              { opacity: Number(e.target.value) }
                            ),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-[#969aa6] mb-0.5">
                      <label htmlFor="img-motion-slider">Movimiento sutil (loop)</label>
                      <span className="font-mono tabular-nums text-[#d5d2ca]">
                        {selectedImageLayer.motion}%
                      </span>
                    </div>
                    <input
                      id="img-motion-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={selectedImageLayer.motion}
                      onChange={(e) =>
                        onPatchConfig({
                          image_layers: updateImageLayer(
                            config.image_layers,
                            selectedImageLayer.id,
                            { motion: Number(e.target.value) }
                          ),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onPatchConfig({
                        image_layers: updateImageLayer(
                          config.image_layers,
                          selectedImageLayer.id,
                          { x: 50, y: 50 }
                        ),
                      })
                    }
                    className="py-1 px-2 text-[10px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                  >
                    Centrar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onPatchConfig({
                        image_layers: updateImageLayer(
                          config.image_layers,
                          selectedImageLayer.id,
                          { rotation: 0, scale: 38 }
                        ),
                      })
                    }
                    className="py-1 px-2 text-[10px] font-medium text-[#c8c4bc] bg-[#1a1c23] hover:bg-[#232631] border border-white/[0.08] rounded-md transition-colors"
                  >
                    Restablecer
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-[11px] text-[#7f838f] leading-snug">
            Añade fotos, recortes PNG o texturas para moverlas en el lienzo o recortarlas dentro del texto (Clipping Mask).
          </p>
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
              data-testid={`preset-cat-${cat.id}`}
              aria-selected={presetCategory === cat.id}
              onClick={() => setPresetCategory(cat.id)}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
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
            const layerCount = preset.patch.text_layers?.length ?? 0;
            const is3d = Boolean(preset.patch.mode_3d && preset.patch.mode_3d !== 'none');
            const isMask = Boolean(
              preset.patch.text_mask_source && preset.patch.text_mask_source !== 'none'
            );
            const metaText = is3d
              ? fxCount > 0
                ? `3D · ${fxCount} fx`
                : '3D'
              : isMask
              ? 'Máscara'
              : layerCount > 0
              ? `${layerCount} capas`
              : fxCount > 0
              ? `${fxCount} fx`
              : '';
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                aria-label={`Preset ${preset.name}: ${preset.subtitle}`}
                onClick={() => {
                  onApplyPreset(preset);
                  if (preset.patch.text_layers?.length) {
                    asideRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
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
