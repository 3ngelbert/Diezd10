import React, { useEffect, useRef, useState } from 'react';
import { D10_IMAGES } from '../../data/diezd10Data';

export type MobileTab = 'inicio' | 'preferencias' | 'guardados' | 'perfil';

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
  onSelectTab: (tab: MobileTab) => void;
  onShortTapAssistant: () => void;
  onLongPressAssistant: () => void;
  onButtonStateChange?: (state: D10ButtonState) => void;
  assistantLabel?: string;
}

const LONG_PRESS_MS = 500;
const MOVE_CANCEL_PX = 12;

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  savedCount,
  buttonState,
  onSelectTab,
  onShortTapAssistant,
  onLongPressAssistant,
  onButtonStateChange,
  assistantLabel = 'Asistente Diezd10. Toque corto para escribir, mantener pulsado para hablar.',
}) => {
  const [isPressedVisual, setIsPressedVisual] = useState(false);

  const longPressTimerRef = useRef<number | null>(null);
  const startCoordRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const pointerActiveRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    clearLongPressTimer();
    pointerActiveRef.current = true;
    longPressTriggeredRef.current = false;
    suppressNextClickRef.current = false;
    startCoordRef.current = { x: e.clientX, y: e.clientY };
    setIsPressedVisual(true);
    onButtonStateChange?.('pressed');

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      suppressNextClickRef.current = true;
      pointerActiveRef.current = false;
      setIsPressedVisual(false);
      onButtonStateChange?.('requesting-permission');
      onLongPressAssistant();
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointerActiveRef.current || !startCoordRef.current) return;
    const dx = Math.abs(e.clientX - startCoordRef.current.x);
    const dy = Math.abs(e.clientY - startCoordRef.current.y);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      clearLongPressTimer();
      pointerActiveRef.current = false;
      suppressNextClickRef.current = true;
      setIsPressedVisual(false);
      onButtonStateChange?.('idle');
    }
  };

  const handlePointerUp = () => {
    clearLongPressTimer();
    pointerActiveRef.current = false;
    setIsPressedVisual(false);
    if (!longPressTriggeredRef.current) {
      onButtonStateChange?.('idle');
    }
  };

  const handlePointerCancel = () => {
    clearLongPressTimer();
    pointerActiveRef.current = false;
    longPressTriggeredRef.current = false;
    suppressNextClickRef.current = true;
    setIsPressedVisual(false);
    onButtonStateChange?.('idle');
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (suppressNextClickRef.current || longPressTriggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
      longPressTriggeredRef.current = false;
      return;
    }
    onButtonStateChange?.('opening-text');
    onShortTapAssistant();
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  const stateGlyph =
    buttonState === 'listening'
      ? 'mic'
      : buttonState === 'requesting-permission'
      ? 'settings_voice'
      : buttonState === 'processing'
      ? 'more_horiz'
      : buttonState === 'speaking'
      ? 'volume_up'
      : buttonState === 'denied' || buttonState === 'error'
      ? 'mic_off'
      : null;

  return (
    <nav
      aria-label="Navegación principal"
      data-no-gesture="true"
      className="w-full shrink-0 bg-white border-t border-[#E4E4E7] px-2 pt-1 z-40 flex items-center justify-between gap-1"
      style={{
        minHeight: 'calc(56px + env(safe-area-inset-bottom, 0px))',
        paddingBottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <button
        type="button"
        onClick={() => onSelectTab('inicio')}
        aria-label="Inicio"
        title="Inicio"
        aria-current={activeTab === 'inicio' ? 'page' : undefined}
        className={`flex-1 flex items-center justify-center min-w-[44px] min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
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
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('preferencias')}
        aria-label="Preferencias"
        title="Preferencias"
        aria-current={activeTab === 'preferencias' ? 'page' : undefined}
        className={`flex-1 flex items-center justify-center min-w-[44px] min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
          activeTab === 'preferencias'
            ? 'text-[#BE1F23]'
            : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span
          className="material-symbols-outlined text-[26px]"
          style={
            activeTab === 'preferencias' ? { fontVariationSettings: "'FILL' 1" } : undefined
          }
          aria-hidden="true"
        >
          tune
        </span>
      </button>

      <div className="relative flex items-center justify-center px-1 shrink-0">
        <button
          type="button"
          data-pressed={isPressedVisual ? 'true' : 'false'}
          data-d10-state={buttonState}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={handleClick}
          onContextMenu={handleContextMenu}
          aria-label={assistantLabel}
          className="d10-btn-luz select-none touch-none inline-flex items-center justify-center w-[56px] h-[56px] -mt-4 rounded-full text-white border-2 border-[#C1B89D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE1F23] focus-visible:ring-offset-2 focus-visible:ring-offset-white shrink-0"
        >
          {stateGlyph ? (
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              {stateGlyph}
            </span>
          ) : (
            <img
              src={D10_IMAGES.logoD10}
              alt="D10"
              referrerPolicy="no-referrer"
              className="w-7 h-auto object-contain brightness-0 invert pointer-events-none select-none"
            />
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={() => onSelectTab('guardados')}
        aria-label={savedCount > 0 ? `Guardados (${savedCount})` : 'Guardados'}
        title={savedCount > 0 ? `Guardados (${savedCount})` : 'Guardados'}
        aria-current={activeTab === 'guardados' ? 'page' : undefined}
        className={`flex-1 relative flex items-center justify-center min-w-[44px] min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
          activeTab === 'guardados'
            ? 'text-[#BE1F23]'
            : 'text-[#121214] hover:text-[#FF4D5A]'
        }`}
      >
        <span className="relative inline-flex items-center justify-center">
          <span
            className="material-symbols-outlined text-[26px]"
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
        onClick={() => onSelectTab('perfil')}
        aria-label="Perfil"
        title="Perfil"
        aria-current={activeTab === 'perfil' ? 'page' : undefined}
        className={`flex-1 flex items-center justify-center min-w-[44px] min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-xl transition-colors ${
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
      </button>
    </nav>
  );
};
