import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  EFFECT_BY_TYPE,
  EFFECT_CATALOG,
  EFFECT_FAMILIES,
  EffectFamily,
  EffectLayer,
  MAX_EFFECT_LAYERS,
  addEffectLayer,
  moveEffectLayer,
  removeEffectLayer,
  toggleEffectLayer,
  updateEffectLayer,
} from '../engine/effects';

interface EffectStackPanelProps {
  effects: EffectLayer[];
  onChange: (next: EffectLayer[]) => void;
}

const FAMILY_SHORT_LABELS: Record<EffectFamily, string> = {
  editorial: 'Editorial',
  kinetic: 'Cinético',
  glitch: 'Glitch',
  liquid: 'Líquido',
  typography: 'Tipo',
  pattern: 'Patrón',
};

const FAMILY_DISPLAY_LABELS: Record<EffectFamily, string> = EFFECT_FAMILIES.reduce(
  (acc, f) => {
    acc[f.id] = f.label;
    return acc;
  },
  {} as Record<EffectFamily, string>
);

export const EffectStackPanel: React.FC<EffectStackPanelProps> = ({
  effects,
  onChange,
}) => {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [selectedFamily, setSelectedFamily] = useState<EffectFamily>('editorial');

  const atLimit = effects.length >= MAX_EFFECT_LAYERS;
  const familyEffects = EFFECT_CATALOG.filter((item) => item.family === selectedFamily);

  return (
    <div className="space-y-3.5">
      {/* Stack Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <p className="text-xs font-medium text-[#f5f2eb]">Stack de efectos</p>
          <span
            data-testid="effect-stack-count"
            className="text-[11px] font-mono tabular-nums text-[#7f838f]"
          >
            {effects.length}/{MAX_EFFECT_LAYERS}
          </span>
        </div>
        {effects.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] text-[#8c909c] hover:text-[#f5f2eb] transition-colors whitespace-nowrap"
          >
            Limpiar capas
          </button>
        )}
      </div>

      {/* Add Effect Trigger */}
      <button
        type="button"
        data-testid="toggle-effect-catalog-btn"
        onClick={() => setCatalogOpen((open) => !open)}
        disabled={!catalogOpen && atLimit}
        aria-expanded={catalogOpen}
        className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
          catalogOpen
            ? 'bg-[#23262f] border-white/[0.14] text-[#f5f2eb]'
            : 'bg-[#e59938]/12 hover:bg-[#e59938]/20 border-[#e59938]/35 text-[#f0b45d] disabled:opacity-45 disabled:cursor-not-allowed'
        }`}
      >
        {catalogOpen ? (
          <>
            <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cerrar catálogo</span>
          </>
        ) : (
          <>
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {atLimit ? `Límite de ${MAX_EFFECT_LAYERS} capas alcanzado` : 'Añadir efecto'}
            </span>
          </>
        )}
      </button>

      {/* Grouped Catalog Picker */}
      {catalogOpen && (
        <div
          aria-label="Catálogo de efectos"
          className="rounded-lg border border-white/[0.1] bg-[#0e0f13] p-2.5 space-y-2.5"
        >
          <div
            role="tablist"
            aria-label="Familias de efectos"
            className="grid grid-cols-3 gap-1 p-1 bg-[#15171d] rounded-md border border-white/[0.06]"
          >
            {EFFECT_FAMILIES.map((fam) => (
              <button
                key={fam.id}
                type="button"
                role="tab"
                data-testid={`effect-family-${fam.id}`}
                aria-selected={selectedFamily === fam.id}
                onClick={() => setSelectedFamily(fam.id)}
                className={`py-1 px-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                  selectedFamily === fam.id
                    ? 'bg-[#252833] text-[#f5f2eb]'
                    : 'text-[#8c909c] hover:text-[#d5d2ca]'
                }`}
              >
                {FAMILY_SHORT_LABELS[fam.id]}
              </button>
            ))}
          </div>

          <div className="max-h-56 overflow-y-auto studio-scroll space-y-1 pr-0.5">
            {familyEffects.map((def) => (
              <button
                key={def.type}
                type="button"
                disabled={atLimit}
                onClick={() => {
                  const next = addEffectLayer(effects, def.type);
                  onChange(next);
                  if (next.length >= MAX_EFFECT_LAYERS) {
                    setCatalogOpen(false);
                  }
                }}
                className="w-full text-left px-2.5 py-2 rounded-md bg-[#14161c] hover:bg-[#1c1f28] border border-white/[0.05] hover:border-white/[0.14] disabled:opacity-45 transition-colors flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f5f2eb] truncate">{def.name}</p>
                  <p className="text-[11px] text-[#8c909c] leading-snug mt-0.5">
                    {def.description}
                  </p>
                </div>
                <Plus className="w-3.5 h-3.5 text-[#e59938] shrink-0 mt-0.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Effect Layers */}
      {effects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/[0.1] bg-[#101115] px-3.5 py-5 text-center space-y-1">
          <p className="text-xs font-medium text-[#c8c4bc]">Sin efectos apilados</p>
          <p className="text-[11px] text-[#7f838f] leading-relaxed">
            Combina hasta {MAX_EFFECT_LAYERS} capas cinéticas, glitch, líquidas o de patrones, o
            elige uno de los presets disponibles.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5" role="list" aria-label="Capas de efectos activas">
          {effects.map((layer, idx) => {
            const def = EFFECT_BY_TYPE[layer.type];
            if (!def) return null;

            return (
              <div
                key={layer.id}
                role="listitem"
                data-testid={`effect-layer-${layer.type}`}
                className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                  layer.enabled
                    ? 'bg-[#101115] border-white/[0.09]'
                    : 'bg-[#0d0e12] border-white/[0.05]'
                }`}
              >
                {/* Layer Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onChange(toggleEffectLayer(effects, layer.id))}
                      aria-pressed={layer.enabled}
                      aria-label={
                        layer.enabled ? `Desactivar ${def.name}` : `Activar ${def.name}`
                      }
                      title={layer.enabled ? 'Desactivar capa' : 'Activar capa'}
                      className={`w-6 h-6 rounded-md inline-flex items-center justify-center shrink-0 transition-colors ${
                        layer.enabled
                          ? 'bg-[#e59938]/15 text-[#e59938] hover:bg-[#e59938]/25'
                          : 'bg-[#1a1c23] text-[#6d717d] hover:text-[#c8c4bc]'
                      }`}
                    >
                      {layer.enabled ? (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-semibold truncate ${
                          layer.enabled ? 'text-[#f5f2eb]' : 'text-[#7f838f] line-through'
                        }`}
                      >
                        {def.name}
                      </p>
                      <p className="text-[10px] text-[#7f838f] truncate">
                        {FAMILY_DISPLAY_LABELS[def.family]}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onChange(moveEffectLayer(effects, layer.id, -1))}
                      aria-label={`Subir ${def.name}`}
                      title="Subir capa"
                      className="p-1 rounded text-[#8c909c] hover:text-[#f5f2eb] hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === effects.length - 1}
                      onClick={() => onChange(moveEffectLayer(effects, layer.id, 1))}
                      aria-label={`Bajar ${def.name}`}
                      title="Bajar capa"
                      className="p-1 rounded text-[#8c909c] hover:text-[#f5f2eb] hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange(removeEffectLayer(effects, layer.id))}
                      aria-label={`Eliminar ${def.name}`}
                      title="Eliminar capa"
                      className="p-1 rounded text-[#8c909c] hover:text-red-400 hover:bg-white/[0.06] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Layer Parameters */}
                <div className={`space-y-2 ${layer.enabled ? '' : 'opacity-45'}`}>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor={`${layer.id}-intensity`} className="text-[#b8b4ac]">
                        Intensidad
                      </label>
                      <span className="font-mono tabular-nums text-[#f5f2eb]">
                        {layer.intensity}%
                      </span>
                    </div>
                    <input
                      id={`${layer.id}-intensity`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={layer.intensity}
                      onChange={(e) =>
                        onChange(
                          updateEffectLayer(effects, layer.id, {
                            intensity: Number(e.target.value),
                          })
                        )
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor={`${layer.id}-param`} className="text-[#b8b4ac]">
                        {def.paramLabel}
                      </label>
                      <span className="font-mono tabular-nums text-[#f5f2eb]">
                        {layer.param}%
                      </span>
                    </div>
                    <input
                      id={`${layer.id}-param`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={layer.param}
                      onChange={(e) =>
                        onChange(
                          updateEffectLayer(effects, layer.id, {
                            param: Number(e.target.value),
                          })
                        )
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-[#b8b4ac]">Ciclos por loop</span>
                    <div
                      role="radiogroup"
                      aria-label={`Ciclos de ${def.name}`}
                      className="inline-flex p-0.5 bg-[#090a0d] rounded-md border border-white/[0.07]"
                    >
                      {[1, 2, 3, 4].map((cycleVal) => (
                        <button
                          key={cycleVal}
                          type="button"
                          role="radio"
                          aria-checked={layer.speed === cycleVal}
                          onClick={() =>
                            onChange(updateEffectLayer(effects, layer.id, { speed: cycleVal }))
                          }
                          className={`w-6 py-0.5 text-[11px] font-mono tabular-nums rounded transition-colors ${
                            layer.speed === cycleVal
                              ? 'bg-[#252833] text-[#f5f2eb]'
                              : 'text-[#7f838f] hover:text-[#d5d2ca]'
                          }`}
                        >
                          {cycleVal}×
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
