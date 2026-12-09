import React, { useEffect, useState } from 'react';
import { DemoRegisteredUser } from '../../services/visitorAuthService';
import { CirclesView } from './CirclesView';
import { CollectionsView } from './CollectionsView';
import { EvidencesView } from './EvidencesView';

export type CommunityHubTab = 'evidencias' | 'colecciones' | 'circulos';

interface CommunityHubSheetProps {
  open: boolean;
  initialTab: CommunityHubTab;
  initialPlaceId?: string;
  savedIds: string[];
  currentUsername?: string;
  currentUser?: DemoRegisteredUser | null;
  isRegistered: boolean;
  onRequireRegistration: (reason: 'collaborate' | 'save') => void;
  onSelectPlace?: (placeId: string) => void;
  onExploreToSave?: () => void;
  onDataChanged?: () => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const CommunityHubSheet: React.FC<CommunityHubSheetProps> = ({
  open,
  initialTab,
  initialPlaceId,
  savedIds,
  currentUsername = 'tu.usuario',
  currentUser,
  isRegistered,
  onRequireRegistration,
  onSelectPlace,
  onExploreToSave,
  onDataChanged,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CommunityHubTab>(initialTab);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-community-hub-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-[#F7F7F8] text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 bg-white border-b border-[#E4E4E7] rounded-t-[24px] flex flex-col gap-2.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2
                id="d10-community-hub-title"
                className="font-headline text-[18px] font-extrabold text-[#121214]"
              >
                Comunidad y espacios
              </h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Colecciones, círculos y evidencias (almacenamiento local)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de comunidad"
              className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-[#F7F7F8] p-1 rounded-xl">
            {(
              [
                { id: 'colecciones', label: 'Colecciones' },
                { id: 'circulos', label: 'Círculos' },
                { id: 'evidencias', label: 'Evidencias' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 rounded-lg text-[12px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white text-[#121214] shadow-sm'
                    : 'text-[#52525B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {activeTab === 'colecciones' && (
            <CollectionsView
              isRegistered={isRegistered}
              onRequireRegistration={onRequireRegistration}
              onSelectPlace={(pId) => {
                onSelectPlace?.(pId);
                onClose();
              }}
              onNotify={onNotify}
              onCollectionsChanged={onDataChanged}
            />
          )}

          {activeTab === 'circulos' && (
            <CirclesView
              isRegistered={isRegistered}
              currentUsername={currentUsername}
              currentUser={currentUser}
              onRequireRegistration={onRequireRegistration}
              onSelectPlace={(pId) => {
                onSelectPlace?.(pId);
                onClose();
              }}
              onNotify={onNotify}
              onCirclesChanged={onDataChanged}
            />
          )}

          {activeTab === 'evidencias' && (
            <EvidencesView
              savedIds={savedIds}
              initialPlaceId={initialPlaceId}
              isRegistered={isRegistered}
              onRequireRegistration={onRequireRegistration}
              onExploreToSave={() => {
                onClose();
                onExploreToSave?.();
              }}
              onNotify={onNotify}
              onEvidencesChanged={onDataChanged}
            />
          )}
        </div>
      </div>
    </div>
  );
};
