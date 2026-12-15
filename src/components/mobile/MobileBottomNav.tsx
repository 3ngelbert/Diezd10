import React, { useState } from 'react';
import { InterfacePreferences } from '../../services/preferencesService';

export type MobileTab =
  | 'inicio'
  | 'guardados'
  | 'preferencias'
  | 'perfil';

export type D10ButtonState =
  | 'idle'
  | 'pressed'
  | 'opening-text'
  | 'requesting-permission'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'denied'
  | 'error';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  savedCount: number;
  buttonState: D10ButtonState;
  interfacePrefs?: InterfacePreferences;
  onSelectTab: (tab: MobileTab) => void;
  onShortTapAssistant: () => void;
  onLongPressAssistant: () => void;
  onOpenSearch?: () => void;
  onOpenPreferences?: () => void;
  onOpenEvidences?: () => void;
  onButtonStateChange?: (state: D10ButtonState) => void;
  assistantLabel?: string;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  savedCount,
  buttonState,
  interfacePrefs,
  onSelectTab,
  onShortTapAssistant,
  onLongPressAssistant,
  onOpenSearch,
  onOpenPreferences,
  onOpenEvidences,
  onButtonStateChange,
  assistantLabel = 'Pregúntale a Diezd10',
}) => {
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const highContrast = Boolean(interfacePrefs?.highContrast);
  const largeControls = interfacePrefs?.controlSize === 'large';

  const isListening =
    buttonState === 'listening' || buttonState === 'requesting-permission';
  const isSpeaking = buttonState === 'speaking';
  const isVoiceError = buttonState === 'denied' || buttonState === 'error';

  const controlHeightClass = largeControls ? 'min-h-[48px]' : 'min-h-[44px]';
  const navTabHeightClass = largeControls ? 'min-h-[48px]' : 'min-h-[44px]';

  const handleOpenTextPrompt = () => {
    setQuickMenuOpen(false);
    onButtonStateChange?.('opening-text');
    onShortTapAssistant();
  };

  const handleOpenVoicePrompt = () => {
    setQuickMenuOpen(false);
    onButtonStateChange?.('requesting-permission');
    onLongPressAssistant();
  };

  return (
    <nav
      aria-label="Navegación principal"
      data-no-gesture="true"
      className={`relative w-full shrink-0 bg-white px-2.5 pt-2 z-40 flex flex-col gap-1.5 ${
        highContrast ? 'border-t-2 border-[#121214]' : 'border-t border-[#E4E4E7]'
      }`}
      style={{
        paddingBottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* Menú compacto de acciones rápidas al pulsar + */}
      {quickMenuOpen && (
        <div
          role="menu"
          aria-label="Opciones rápidas"
          className={`absolute left-2.5 right-2.5 bottom-full mb-2 rounded-2xl bg-white p-1.5 shadow-xl flex flex-col gap-1 z-50 ${
            highContrast ? 'border-2 border-[#121214]' : 'border border-[#E4E4E7]'
          }`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleOpenTextPrompt}
            className="min-h-[44px] px-3 rounded-xl text-left font-body text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8] flex items-center gap-2.5"
          >
            <span className="material-symbols-outlined text-[19px] text-[#FF4D5A]" aria-hidden="true">
              chat_bubble_outline
            </span>
            <span>Escribir pregunta al asistente</span>
          </button>

          {onOpenSearch && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setQuickMenuOpen(false);
                onOpenSearch();
              }}
              className="min-h-[44px] px-3 rounded-xl text-left font-body text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8] flex items-center gap-2.5"
            >
              <span className="material-symbols-outlined text-[19px] text-[#121214]" aria-hidden="true">
                search
              </span>
              <span>Buscar lugares y rutas</span>
            </button>
          )}

          {onOpenPreferences && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setQuickMenuOpen(false);
                onOpenPreferences();
              }}
              className="min-h-[44px] px-3 rounded-xl text-left font-body text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8] flex items-center gap-2.5"
            >
              <span className="material-symbols-outlined text-[19px] text-[#121214]" aria-hidden="true">
                tune
              </span>
              <span>Preferencias y accesibilidad</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setQuickMenuOpen(false);
              if (onOpenEvidences) {
                onOpenEvidences();
              } else {
                onSelectTab('guardados');
              }
            }}
            className="min-h-[44px] px-3 rounded-xl text-left font-body text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8] flex items-center gap-2.5"
          >
            <span className="material-symbols-outlined text-[19px] text-[#128C7E]" aria-hidden="true">
              fact_check
            </span>
            <span>Aportar evidencia de accesibilidad</span>
          </button>
        </div>
      )}

      {/* Cuadro de solicitud compacto y simétrico respecto a la barra inferior */}
      <div
        className={`w-full flex items-center gap-1 rounded-2xl bg-[#F7F7F8] px-1 py-0.5 ${
          highContrast ? 'border-2 border-[#121214]' : 'border border-[#E4E4E7]'
        }`}
      >
        <button
          type="button"
          onClick={() => setQuickMenuOpen((v) => !v)}
          aria-expanded={quickMenuOpen}
          aria-label="Opciones rápidas"
          title="Opciones rápidas"
          className={`min-w-[44px] ${controlHeightClass} rounded-xl inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] shrink-0 ${
            quickMenuOpen
              ? 'bg-[#121214] text-white'
              : 'text-[#121214] hover:bg-white'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            {quickMenuOpen ? 'close' : 'add'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleOpenTextPrompt}
          aria-label={assistantLabel}
          className={`flex-1 min-w-0 ${controlHeightClass} px-2 rounded-xl text-left flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]`}
        >
          <span
            className={`font-body truncate ${
              largeControls ? 'text-[14px]' : 'text-[13.5px]'
            } ${highContrast ? 'text-[#121214] font-semibold' : 'text-[#52525B] font-medium'}`}
          >
            Pregúntale a Diezd10…
          </span>
        </button>

        <button
          type="button"
          onClick={handleOpenVoicePrompt}
          aria-label="Entrada por voz"
          title="Hablar con Diezd10"
          data-d10-state={buttonState}
          className={`min-w-[44px] ${controlHeightClass} rounded-xl inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] shrink-0 ${
            isListening
              ? 'bg-[#FF4D5A] text-white'
              : isSpeaking
                ? 'bg-[#121214] text-white'
                : isVoiceError
                  ? 'text-[#BE1F23] hover:bg-white'
                  : 'text-[#121214] hover:bg-white'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            {isVoiceError
              ? 'mic_off'
              : isSpeaking
                ? 'volume_up'
                : buttonState === 'processing'
                  ? 'more_horiz'
                  : 'mic'}
          </span>
        </button>
      </div>

      {/* 4 secciones de navegación (solo iconos) */}
      <div className="grid grid-cols-4 gap-1 w-full">
        <button
          type="button"
          onClick={() => {
            setQuickMenuOpen(false);
            onSelectTab('inicio');
          }}
          aria-label="Inicio"
          title="Inicio"
          aria-current={activeTab === 'inicio' ? 'page' : undefined}
          className={`flex items-center justify-center min-w-[44px] ${navTabHeightClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
            activeTab === 'inicio' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
          }`}
        >
          <span
            className="material-symbols-outlined text-[25px]"
            style={activeTab === 'inicio' ? { fontVariationSettings: "'FILL' 1" } : undefined}
            aria-hidden="true"
          >
            home
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickMenuOpen(false);
            onSelectTab('guardados');
          }}
          aria-label={savedCount > 0 ? `Guardados (${savedCount})` : 'Guardados'}
          title={savedCount > 0 ? `Guardados (${savedCount})` : 'Guardados'}
          aria-current={activeTab === 'guardados' ? 'page' : undefined}
          className={`relative flex items-center justify-center min-w-[44px] ${navTabHeightClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
            activeTab === 'guardados'
              ? 'text-[#BE1F23]'
              : 'text-[#121214] hover:text-[#FF4D5A]'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <span
              className="material-symbols-outlined text-[25px]"
              style={activeTab === 'guardados' ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              {activeTab === 'guardados' ? 'bookmark' : 'bookmark_border'}
            </span>
            {savedCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF4D5A] text-white font-mono text-[9.5px] font-bold leading-none inline-flex items-center justify-center tabular-nums"
              >
                {savedCount > 99 ? '99+' : savedCount}
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickMenuOpen(false);
            onSelectTab('preferencias');
          }}
          aria-label="Preferencias"
          title="Preferencias"
          aria-current={activeTab === 'preferencias' ? 'page' : undefined}
          className={`flex items-center justify-center min-w-[44px] ${navTabHeightClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
            activeTab === 'preferencias'
              ? 'text-[#BE1F23]'
              : 'text-[#121214] hover:text-[#FF4D5A]'
          }`}
        >
          <span
            className="material-symbols-outlined text-[25px]"
            style={activeTab === 'preferencias' ? { fontVariationSettings: "'FILL' 1" } : undefined}
            aria-hidden="true"
          >
            tune
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickMenuOpen(false);
            onSelectTab('perfil');
          }}
          aria-label="Perfil"
          title="Perfil"
          aria-current={activeTab === 'perfil' ? 'page' : undefined}
          className={`flex items-center justify-center min-w-[44px] ${navTabHeightClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
            activeTab === 'perfil' ? 'text-[#BE1F23]' : 'text-[#121214] hover:text-[#FF4D5A]'
          }`}
        >
          <span
            className="material-symbols-outlined text-[25px]"
            style={activeTab === 'perfil' ? { fontVariationSettings: "'FILL' 1" } : undefined}
            aria-hidden="true"
          >
            {activeTab === 'perfil' ? 'person' : 'person_outline'}
          </span>
        </button>
      </div>
    </nav>
  );
};
