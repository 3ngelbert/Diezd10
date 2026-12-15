import React from 'react';
import { InterfacePreferences } from '../../services/preferencesService';
import { D10ButtonState, MobileBottomNav, MobileTab } from './MobileBottomNav';

interface PublicAppLayoutProps {
  activeTab: MobileTab;
  savedCount: number;
  buttonState: D10ButtonState;
  interfacePrefs?: InterfacePreferences;
  hideBottomNav?: boolean;
  backgroundInert?: boolean;
  hasDesktopTopBar?: boolean;
  onSelectTab: (tab: MobileTab) => void;
  onShortTapAssistant: () => void;
  onLongPressAssistant: () => void;
  onOpenSearch?: () => void;
  onOpenPreferences?: () => void;
  onOpenEvidences?: () => void;
  onButtonStateChange?: (state: D10ButtonState) => void;
  children: React.ReactNode;
  overlays?: React.ReactNode;
}

export const PublicAppLayout: React.FC<PublicAppLayoutProps> = ({
  activeTab,
  savedCount,
  buttonState,
  interfacePrefs,
  hideBottomNav = false,
  backgroundInert = false,
  hasDesktopTopBar = false,
  onSelectTab,
  onShortTapAssistant,
  onLongPressAssistant,
  onOpenSearch,
  onOpenPreferences,
  onOpenEvidences,
  onButtonStateChange,
  children,
  overlays,
}) => {
  return (
    <div
      className={`w-full md:max-w-[460px] mx-auto flex flex-col overflow-hidden relative bg-[#121214] md:shadow-2xl md:border-x md:border-white/10 ${
        hasDesktopTopBar
          ? 'h-[100dvh] max-h-[100dvh] md:h-[calc(100dvh-44px)] md:max-h-[calc(100dvh-44px)]'
          : 'h-[100dvh] max-h-[100dvh]'
      }`}
    >
      <main
        aria-hidden={backgroundInert || undefined}
        className={`flex-1 min-h-0 flex flex-col relative overflow-hidden ${
          backgroundInert ? 'pointer-events-none select-none' : ''
        }`}
      >
        {children}
      </main>

      {!hideBottomNav && (
        <MobileBottomNav
          activeTab={activeTab}
          savedCount={savedCount}
          buttonState={buttonState}
          interfacePrefs={interfacePrefs}
          onSelectTab={onSelectTab}
          onShortTapAssistant={onShortTapAssistant}
          onLongPressAssistant={onLongPressAssistant}
          onOpenSearch={onOpenSearch}
          onOpenPreferences={onOpenPreferences}
          onOpenEvidences={onOpenEvidences}
          onButtonStateChange={onButtonStateChange}
        />
      )}

      {overlays}
    </div>
  );
};
