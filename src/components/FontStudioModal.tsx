import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Download,
  Eraser,
  FlipHorizontal2,
  PlusSquare,
  Type,
  X,
} from 'lucide-react';
import {
  CELL_COUNT,
  CHARS,
  COLS,
  FontStudioStyle,
  GlyphMap,
  ROWS,
  buildBrowserStarterGlyphs,
  buildTTFBuffer,
  createEmptyGlyphMap,
  dilateGlyph,
  emptyGlyph,
  mirrorGlyphH,
  sanitizeFontName,
  shiftGlyph,
} from '../engine/ttfBuilder';

const FONT_STYLE_PRESETS: { id: FontStudioStyle; label: string }[] = [
  { id: 'block', label: 'Bloque' },
  { id: 'outline', label: 'Contorno' },
  { id: 'stencil', label: 'Esténcil' },
  { id: 'shadow', label: 'Sombra' },
];

interface FontStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyCompiledFont: (params: {
    buffer: ArrayBuffer;
    familyName: string;
    fileName: string;
  }) => Promise<void>;
}

export const FontStudioModal: React.FC<FontStudioModalProps> = ({
  isOpen,
  onClose,
  onApplyCompiledFont,
}) => {
  const [glyphs, setGlyphs] = useState<GlyphMap>(() => createEmptyGlyphMap());
  const [initialized, setInitialized] = useState(false);
  const [activeStyle, setActiveStyle] = useState<FontStudioStyle>('block');
  const [selectedChar, setSelectedChar] = useState('A');
  const [fontName, setFontName] = useState('Escenario Custom');
  const [spacing, setSpacing] = useState(50);
  const [sampleText, setSampleText] = useState('NACHO QUIRARTE 2026');
  const [compiledUrl, setCompiledUrl] = useState<string | null>(null);
  const [compiledPreviewFamily, setCompiledPreviewFamily] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);

  const dragModeRef = useRef<'1' | '0' | null>(null);

  // Build starter bitmap template lazily on first open
  useEffect(() => {
    if (isOpen && !initialized) {
      setGlyphs(buildBrowserStarterGlyphs());
      setInitialized(true);
    }
  }, [isOpen, initialized]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMouseUp = () => {
      dragModeRef.current = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (compiledUrl) URL.revokeObjectURL(compiledUrl);
    };
  }, [compiledUrl]);

  const charList = useMemo(() => Array.from(CHARS), []);
  const activeBits = glyphs[selectedChar] ?? emptyGlyph();

  if (!isOpen) return null;

  const setCell = (idx: number, val: '0' | '1') => {
    setGlyphs((prev) => {
      const cur = prev[selectedChar] ?? emptyGlyph();
      if (cur[idx] === val) return prev;
      const next = cur.slice(0, idx) + val + cur.slice(idx + 1);
      return { ...prev, [selectedChar]: next };
    });
  };

  const handleInvertGlyph = () => {
    setGlyphs((prev) => {
      const cur = prev[selectedChar] ?? emptyGlyph();
      let flipped = '';
      for (let i = 0; i < CELL_COUNT; i++) {
        flipped += cur[i] === '1' ? '0' : '1';
      }
      return { ...prev, [selectedChar]: flipped };
    });
  };

  const handleClearGlyph = () => {
    setGlyphs((prev) => ({ ...prev, [selectedChar]: emptyGlyph() }));
  };

  const handleTransformGlyph = (fn: (bits: string) => string) => {
    setGlyphs((prev) => ({
      ...prev,
      [selectedChar]: fn(prev[selectedChar] ?? emptyGlyph()),
    }));
  };

  const handleApplyTemplateStyle = (style: FontStudioStyle) => {
    setActiveStyle(style);
    setGlyphs(buildBrowserStarterGlyphs(style));
  };

  const handleCompileAndApply = async () => {
    setIsCompiling(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const safeName = sanitizeFontName(fontName);
      const buffer = buildTTFBuffer(glyphs, safeName, spacing);
      const previewFamily = `FontStudioPreview_${Date.now()}`;
      const face = new FontFace(previewFamily, buffer.slice(0));
      await face.load();
      document.fonts.add(face);
      setCompiledPreviewFamily(previewFamily);

      const blob = new Blob([buffer], { type: 'font/ttf' });
      if (compiledUrl) URL.revokeObjectURL(compiledUrl);
      const url = URL.createObjectURL(blob);
      setCompiledUrl(url);

      const fileName = `${safeName.toLowerCase().replace(/\s+/g, '-')}.ttf`;
      await onApplyCompiledFont({ buffer, familyName: safeName, fileName });
      setStatusMessage(`Fuente "${safeName}" compilada y aplicada al proyecto.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo compilar la fuente TTF.');
    } finally {
      setIsCompiling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="font-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-xl border border-white/[0.12] bg-[#141519] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08] bg-[#111216] shrink-0">
          <div>
            <h2
              id="font-studio-title"
              className="font-[var(--font-display)] text-base font-semibold text-[#f5f2eb]"
            >
              Font Studio — Editor de tipografía TTF
            </h2>
            <p className="text-xs text-[#8c909c]">
              Retícula de 16×20 celdas compilada a TrueType real (.ttf)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Font Studio"
            className="p-2 text-[#969aa6] hover:text-[#f5f2eb] rounded-lg hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-5 grid grid-cols-1 lg:grid-cols-[260px_1fr_270px] gap-5">
          {/* Column 1: Character selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#c8c4bc]">Caracteres</span>
              <span className="font-mono text-[#e59938]">
                Activo: {selectedChar === ' ' ? 'Espacio' : selectedChar}
              </span>
            </div>
            <div className="grid grid-cols-8 sm:grid-cols-10 lg:grid-cols-6 gap-1 max-h-[340px] overflow-y-auto studio-scroll p-1.5 rounded-lg bg-[#0d0e11] border border-white/[0.07]">
              {charList.map((ch) => {
                const isSelected = ch === selectedChar;
                const hasPixels = (glyphs[ch] ?? '').includes('1');
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedChar(ch)}
                    aria-label={ch === ' ' ? 'Carácter espacio' : `Editar carácter ${ch}`}
                    className={`h-8 rounded text-xs font-mono transition-colors ${
                      isSelected
                        ? 'bg-[#e59938] text-[#111216] font-bold'
                        : hasPixels
                        ? 'bg-[#1c1f27] text-[#f5f2eb] hover:bg-[#272b36]'
                        : 'bg-[#121318] text-[#6d717d] hover:bg-[#1a1c24]'
                    }`}
                  >
                    {ch === ' ' ? '␣' : ch}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="block text-[11px] font-medium text-[#969aa6]">
                Generador de estilo (todos los glifos)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {FONT_STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={activeStyle === preset.id}
                    onClick={() => handleApplyTemplateStyle(preset.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                      activeStyle === preset.id
                        ? 'bg-[#e59938]/15 border-[#e59938]/50 text-[#f5d3a3]'
                        : 'bg-[#1c1e25] hover:bg-[#252832] border-white/[0.08] text-[#d5d2ca]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setGlyphs(createEmptyGlyphMap())}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs text-[#a7abb6] hover:text-[#f5f2eb] bg-[#16181f] hover:bg-[#21242e] border border-white/[0.07] rounded-lg"
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vaciar todos los glifos</span>
              </button>
            </div>
          </div>

          {/* Column 2: 16x20 Editable Grid */}
          <div className="flex flex-col items-center">
            <div className="w-full max-w-[340px] flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleTransformGlyph((b) => shiftGlyph(b, -1, 0))}
                  aria-label="Desplazar izquierda"
                  title="Mover izquierda"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransformGlyph((b) => shiftGlyph(b, 0, -1))}
                  aria-label="Desplazar arriba"
                  title="Mover arriba"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransformGlyph((b) => shiftGlyph(b, 0, 1))}
                  aria-label="Desplazar abajo"
                  title="Mover abajo"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransformGlyph((b) => shiftGlyph(b, 1, 0))}
                  aria-label="Desplazar derecha"
                  title="Mover derecha"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransformGlyph(mirrorGlyphH)}
                  aria-label="Espejo horizontal"
                  title="Espejo horizontal"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransformGlyph(dilateGlyph)}
                  aria-label="Engrosar trazo"
                  title="Engrosar trazo"
                  className="p-1.5 rounded bg-[#1c1e25] hover:bg-[#262933] border border-white/[0.08] text-[#c8c4bc]"
                >
                  <PlusSquare className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInvertGlyph}
                  className="text-xs text-[#c8c4bc] hover:text-[#f5f2eb] underline underline-offset-2"
                >
                  Invertir
                </button>
                <button
                  type="button"
                  onClick={handleClearGlyph}
                  className="text-xs text-[#c8c4bc] hover:text-red-400 underline underline-offset-2"
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div
              data-testid="font-studio-grid"
              className="grid gap-[1px] p-2 rounded-lg bg-[#0d0e11] border border-white/[0.1] select-none touch-none"
              style={{
                gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                width: 'min(100%, 340px)',
                aspectRatio: `${COLS} / ${ROWS}`,
              }}
            >
              {Array.from({ length: CELL_COUNT }, (_, idx) => {
                const active = activeBits[idx] === '1';
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Celda ${idx + 1} ${active ? 'activa' : 'vacía'}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const nextVal: '1' | '0' = active ? '0' : '1';
                      dragModeRef.current = nextVal;
                      setCell(idx, nextVal);
                    }}
                    onMouseEnter={() => {
                      if (dragModeRef.current) {
                        setCell(idx, dragModeRef.current);
                      }
                    }}
                    className={`w-full h-full rounded-[2px] transition-colors ${
                      active
                        ? 'bg-[#f4e8d5] hover:bg-[#fff3db]'
                        : 'bg-[#1a1c24] hover:bg-[#2a2e3b]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Column 3: Font Metadata, Compile & Live Test */}
          <div className="space-y-4">
            <div>
              <label htmlFor="custom-font-name" className="block text-xs font-medium text-[#c8c4bc] mb-1.5">
                Nombre de la fuente
              </label>
              <input
                id="custom-font-name"
                type="text"
                maxLength={40}
                value={fontName}
                onChange={(e) => setFontName(e.target.value)}
                className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] px-3 py-2 text-xs text-[#f5f2eb] focus:border-[#e59938]/70 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="custom-font-spacing" className="text-[#c8c4bc]">
                  Espaciado fijo
                </label>
                <span className="font-mono tabular-nums text-[#f5f2eb]">{spacing}</span>
              </div>
              <input
                id="custom-font-spacing"
                type="range"
                min={0}
                max={200}
                step={5}
                value={spacing}
                onChange={(e) => setSpacing(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleCompileAndApply}
                disabled={isCompiling}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#111216] bg-[#e59938] hover:bg-[#f0ad52] disabled:opacity-50 rounded-lg transition-colors"
              >
                <Type className="w-4 h-4" aria-hidden="true" />
                <span>{isCompiling ? 'Compilando…' : 'Compilar y aplicar TTF'}</span>
              </button>

              {compiledUrl && (
                <a
                  href={compiledUrl}
                  download={`${sanitizeFontName(fontName).toLowerCase().replace(/\s+/g, '-')}.ttf`}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-medium text-[#f5f2eb] bg-[#1e212a] hover:bg-[#282c38] border border-white/[0.1] rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar .ttf</span>
                </a>
              )}
            </div>

            {statusMessage && (
              <p className="flex items-start gap-1.5 text-xs text-emerald-300" role="status">
                <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{statusMessage}</span>
              </p>
            )}
            {errorMessage && (
              <p className="text-xs text-red-400" role="alert">
                {errorMessage}
              </p>
            )}

            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <label htmlFor="font-sample-input" className="block text-xs font-medium text-[#c8c4bc]">
                Prueba de texto compilado
              </label>
              <input
                id="font-sample-input"
                type="text"
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                className="w-full rounded-lg bg-[#0d0e11] border border-white/[0.09] px-3 py-1.5 text-xs text-[#f5f2eb]"
              />
              <div
                className="min-h-[72px] rounded-lg bg-[#0d0e11] border border-white/[0.08] p-3 flex items-center justify-center text-center text-xl text-[#f4e8d5] break-words"
                style={{
                  fontFamily: compiledPreviewFamily
                    ? `"${compiledPreviewFamily}", sans-serif`
                    : '"Archivo Black", sans-serif',
                }}
              >
                {sampleText || 'Escribe para probar'}
              </div>
              {!compiledPreviewFamily && (
                <p className="text-[11px] text-[#7f838f]">
                  Pulsa «Compilar y aplicar TTF» para ver tu tipografía renderizada aquí y en el escenario.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
