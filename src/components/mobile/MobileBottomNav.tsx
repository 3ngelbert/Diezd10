import React from 'react';

export type MobileTab = 'inicio' | 'preferencias' | 'guardados' | 'perfil';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  savedCount: number;
  onSelectTab: (tab: MobileTab) => void;
  onOpenAssistant: () => void;
  assistantLabel?: string;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  savedCount,
  onSelectTab,
  onOpenAssistant,
  assistantLabel = 'Abrir asistente conversacional',
}) => {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-white border-t border-[#E4E4E7] px-2 py-2 z-40 flex items-center justify-between gap-1"
    >
      <button
        type="button"
        onClick={() => onSelectTab('inicio')}
        aria-current={activeTab === 'inicio' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-md transition-colors ${
          activeTab === 'inicio' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span
          className="material-symbols-outlined text-[26px]"
          style={activeTab === 'inicio' ? { fontVariationSettings: "'FILL' 1" } : undefined}
          aria-hidden="true"
        >
          home
        </span>
        <span className="font-body text-[11px] font-semibold">Inicio</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('preferencias')}
        aria-current={activeTab === 'preferencias' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-md transition-colors ${
          activeTab === 'preferencias' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span
          className="material-symbols-outlined text-[26px]"
          style={activeTab === 'preferencias' ? { fontVariationSettings: "'FILL' 1" } : undefined}
          aria-hidden="true"
        >
          tune
        </span>
        <span className="font-body text-[11px] font-semibold">Preferencias</span>
      </button>

      <button
        type="button"
        onClick={onOpenAssistant}
        aria-label={assistantLabel}
        className="d10-btn-luz inline-flex items-center justify-center w-16 h-16 -mt-6 rounded-full bg-[#BE1F23] text-white border-2 border-[#C1B89D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE1F23] focus-visible:ring-offset-2 focus-visible:ring-offset-white shrink-0"
      >
        <span
          className="material-symbols-outlined text-[28px]"
          style={{ filter: 'drop-shadow(0 0 4px rgba(255, 255, 255, 0.45))' }}
          aria-hidden="true"
        >
          add_comment
        </span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('guardados')}
        aria-current={activeTab === 'guardados' ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center min-w-[48px] min-h-[48px] gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-md transition-colors ${
          activeTab === 'guardados' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span
          className="material-symbols-outlined text-[26px]"
          style={activeTab === 'guardados' ? { fontVariationSettings: "'FILL' 1" } : undefined}
          aria-hidden="true"
        >
          {activeTab === 'guardados' ? 'bookmark' : 'bookmark_border'}
        </span>
        <span className="font-body text-[11px] font-semibold">
          Guardados{savedCount > 0 ? ` (${savedCount})` : ''}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('perfil')}
        aria-current={activeTab === 'perfil' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-md transition-colors ${
          activeTab === 'perfil' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span
          className="material-symbols-outlined text-[26px]"
          style={activeTab === 'perfil' ? { fontVariationSettings: "'FILL' 1" } : undefined}
          aria-hidden="true"
        >
          {activeTab === 'perfil' ? 'person' : 'person_outline'}
        </span>
        <span className="font-body text-[11px] font-semibold">Perfil</span>
      </button>
    </nav>
  );
};
