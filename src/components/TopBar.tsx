import React, { useRef } from 'react';
import { Download, FolderOpen, Save, Type } from 'lucide-react';

interface TopBarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  onOpenProjectFile: (file: File) => void;
  onSaveProject: () => void;
  onOpenFontStudio: () => void;
  onTriggerExport: () => void;
  isExporting: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onProjectNameChange,
  onOpenProjectFile,
  onSaveProject,
  onOpenFontStudio,
  onTriggerExport,
  isExporting,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 h-14 border-b border-white/[0.08] bg-[#111216] shrink-0">
      {/* Zone 1: Brand wordmark + editable project title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-[var(--font-display)] text-sm sm:text-lg font-semibold tracking-tight text-[#f5f2eb] whitespace-nowrap truncate">
          Logo Motion Studio
        </span>
        <span aria-hidden="true" className="hidden sm:inline text-white/20 select-none">
          /
        </span>
        <label htmlFor="project-name-input" className="sr-only">
          Nombre del proyecto
        </label>
        <input
          id="project-name-input"
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          maxLength={60}
          placeholder="Sin título"
          className="hidden sm:block w-40 lg:w-52 bg-transparent text-sm text-[#c8c4bc] hover:text-[#f5f2eb] focus:text-[#f5f2eb] px-2 py-1 rounded-md border border-transparent hover:border-white/10 focus:border-[#d98a2b]/60 focus:outline-none truncate transition-colors"
        />
      </div>

      {/* Zone 2: Clean single-line utility navigation actions */}
      <nav aria-label="Acciones de proyecto" className="flex items-center gap-0.5 sm:gap-4 text-sm font-medium text-[#b2b5be] shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onOpenProjectFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Abrir proyecto JSON"
          className="inline-flex items-center gap-1.5 p-1.5 sm:px-2 sm:py-1.5 hover:text-[#f5f2eb] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59938] rounded-md"
        >
          <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">Abrir JSON</span>
        </button>

        <button
          type="button"
          onClick={onSaveProject}
          aria-label="Guardar proyecto JSON"
          className="inline-flex items-center gap-1.5 p-1.5 sm:px-2 sm:py-1.5 hover:text-[#f5f2eb] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59938] rounded-md"
        >
          <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">Guardar JSON</span>
        </button>

        <button
          type="button"
          onClick={onOpenFontStudio}
          aria-label="Abrir Font Studio"
          className="inline-flex items-center gap-1.5 p-1.5 sm:px-2 sm:py-1.5 hover:text-[#f5f2eb] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59938] rounded-md"
        >
          <Type className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Font Studio</span>
        </button>
      </nav>

      {/* Zone 3: Single primary action CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onTriggerExport}
          disabled={isExporting}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#111216] bg-[#e59938] hover:bg-[#f0ad52] active:bg-[#d18628] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0ad52]"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{isExporting ? 'Renderizando…' : 'Exportar'}</span>
        </button>
      </div>
    </header>
  );
};
