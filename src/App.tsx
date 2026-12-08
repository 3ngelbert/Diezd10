import React, { useEffect, useState } from 'react';
import {
  AUDIOVISUAL_FEED_PLACES,
  DISCOVERY_PLACES,
  DiscoveryPlace,
} from './data/diezd10Data';
import { DiscoveryFeedView } from './components/mobile/DiscoveryFeedView';
import { SearchResultsView } from './components/mobile/SearchResultsView';
import { PublicProfileView } from './components/mobile/PublicProfileView';
import { MobileBottomNav, MobileTab } from './components/mobile/MobileBottomNav';
import { CompatibilitySheet } from './components/mobile/CompatibilitySheet';
import { AssistantSheet } from './components/mobile/AssistantSheet';
import {
  PreferencesView,
  SavedPlacesView,
  UserPreferences,
  UserProfileTabView,
} from './components/mobile/MobileSecondaryViews';
import { BusinessDashboard } from './components/business/BusinessDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';

type WorkspaceMode = 'mobile' | 'business' | 'admin';
type MobileScreen = 'feed' | 'search' | 'profile';
type ProfileReturnTarget = 'feed' | 'search' | 'guardados';

const DEFAULT_PREFS: UserPreferences = {
  accessibleRoutes: true,
  quietSpaces: true,
  audioDescription: true,
  brailleMenus: false,
  outdoorMiradores: true,
  culturalEvents: true,
};

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceMode>('mobile');
  const [mobileScreen, setMobileScreen] = useState<MobileScreen>('feed');
  const [mobileTab, setMobileTab] = useState<MobileTab>('inicio');
  const [profileReturnTo, setProfileReturnTo] = useState<ProfileReturnTarget>('feed');
  const [feedIndex, setFeedIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState(
    '¿Qué puedo hacer este fin de semana en Guanajuato?'
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('casa-mercedes');

  const [likedIds, setLikedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('d10_liked_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('d10_saved_ids');
      return raw ? JSON.parse(raw) : ['monumento-pipila', 'cerro-bufa'];
    } catch {
      return ['monumento-pipila', 'cerro-bufa'];
    }
  });

  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    try {
      const raw = localStorage.getItem('d10_prefs');
      return raw ? JSON.parse(raw) : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const [compatSheet, setCompatSheet] = useState<{
    place: DiscoveryPlace;
    variant: 'feed' | 'profile';
  } | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('d10_liked_ids', JSON.stringify(likedIds));
    } catch {
      // ignore storage errors
    }
  }, [likedIds]);

  useEffect(() => {
    try {
      localStorage.setItem('d10_saved_ids', JSON.stringify(savedIds));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      localStorage.setItem('d10_prefs', JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const toggleLike = (placeId: string) => {
    setLikedIds((prev) =>
      prev.includes(placeId) ? prev.filter((id) => id !== placeId) : [...prev, placeId]
    );
  };

  const toggleSave = (placeId: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(placeId);
      const next = exists ? prev.filter((id) => id !== placeId) : [...prev, placeId];
      showToast(exists ? 'Quitado de Guardados' : 'Guardado en tu biblioteca');
      return next;
    });
  };

  const handleShare = (place: DiscoveryPlace) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    showToast(`Enlace de "${place.title}" listo para compartir`);
  };

  const openProfile = (placeId: string, returnTo: ProfileReturnTarget = 'feed') => {
    setSelectedPlaceId(placeId);
    setProfileReturnTo(returnTo);
    setMobileTab('inicio');
    setMobileScreen('profile');
  };

  const handleBackFromProfile = () => {
    if (profileReturnTo === 'guardados') {
      setMobileTab('guardados');
      return;
    }
    if (profileReturnTo === 'search') {
      setMobileTab('inicio');
      setMobileScreen('search');
      return;
    }
    setMobileTab('inicio');
    setMobileScreen('feed');
  };

  const openSearch = (query: string) => {
    setSearchQuery(query);
    setMobileTab('inicio');
    setMobileScreen('search');
  };

  const handleSelectBottomTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab === 'inicio') {
      setMobileScreen('feed');
    }
  };

  const activeProfilePlace =
    DISCOVERY_PLACES.find((p) => p.id === selectedPlaceId) || DISCOVERY_PLACES[0];

  const isFeedActive =
    workspace === 'mobile' &&
    mobileTab === 'inicio' &&
    mobileScreen === 'feed' &&
    !assistantOpen &&
    !compatSheet;

  return (
    <div className="min-h-screen flex flex-col bg-[#121214]">
      {/* Top Bar Contract: Single row, 3 clean zones for switching between the 5 Stitch modules */}
      <header className="h-11 bg-[#121214] border-b border-white/10 px-4 lg:px-6 flex items-center justify-between gap-4 z-50 shrink-0">
        <button
          type="button"
          onClick={() => {
            setWorkspace('mobile');
            setMobileTab('inicio');
            setMobileScreen('feed');
          }}
          className="text-[15px] font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Diez<span className="text-[#FF4D5A]">d10</span>
        </button>

        <nav aria-label="Entornos de la plataforma" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setWorkspace('mobile')}
            className={`px-3 py-1 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              workspace === 'mobile'
                ? 'bg-[#FF4D5A] text-white'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            App Descubrimiento
          </button>
          <button
            type="button"
            onClick={() => setWorkspace('business')}
            className={`px-3 py-1 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              workspace === 'business'
                ? 'bg-[#FF4D5A] text-white'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            D10 Business
          </button>
          <button
            type="button"
            onClick={() => setWorkspace('admin')}
            className={`px-3 py-1 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              workspace === 'admin'
                ? 'bg-[#FF4D5A] text-white'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            D10 Admin
          </button>
        </nav>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          {workspace === 'mobile' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileTab('inicio');
                  setMobileScreen('feed');
                }}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap ${
                  mobileTab === 'inicio' && mobileScreen === 'feed'
                    ? 'bg-white/15 text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                06 Inicio
              </button>
              <button
                type="button"
                onClick={() => openSearch('¿Qué puedo hacer este fin de semana en Guanajuato?')}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap ${
                  mobileTab === 'inicio' && mobileScreen === 'search'
                    ? 'bg-white/15 text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                04 Resultados
              </button>
              <button
                type="button"
                onClick={() => openProfile('monumento-pipila')}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap ${
                  mobileTab === 'inicio' && mobileScreen === 'profile'
                    ? 'bg-white/15 text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                05 Perfil Pípila
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setWorkspace('mobile')}
              className="px-3 py-1 rounded-md bg-white/10 text-[11.5px] font-medium text-white hover:bg-white/20 whitespace-nowrap"
            >
              Volver a App móvil
            </button>
          )}
        </div>
      </header>

      {/* Main Active Workspace */}
      {workspace === 'mobile' && (
        <div className="flex-1 bg-[#121214] flex justify-center">
          <div className="w-full max-w-[390px] bg-[#121214] flex flex-col relative min-h-[calc(100vh-44px)] shadow-2xl">
            {mobileTab === 'inicio' && mobileScreen === 'feed' && (
              <DiscoveryFeedView
                places={AUDIOVISUAL_FEED_PLACES}
                currentIndex={feedIndex}
                active={isFeedActive}
                likedIds={likedIds}
                onChangeIndex={setFeedIndex}
                onToggleLike={toggleLike}
                onSearchSubmit={openSearch}
                onOpenProfile={(placeId) => openProfile(placeId, 'feed')}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'feed' })
                }
                onShare={handleShare}
              />
            )}

            {mobileTab === 'inicio' && mobileScreen === 'search' && (
              <SearchResultsView
                places={DISCOVERY_PLACES}
                query={searchQuery}
                savedIds={savedIds}
                onQueryChange={setSearchQuery}
                onBack={() => setMobileScreen('feed')}
                onSelectPlace={(placeId) => openProfile(placeId, 'search')}
                onToggleSave={toggleSave}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'feed' })
                }
              />
            )}

            {mobileTab === 'inicio' && mobileScreen === 'profile' && (
              <PublicProfileView
                place={activeProfilePlace}
                isLiked={likedIds.includes(activeProfilePlace.id)}
                isSaved={savedIds.includes(activeProfilePlace.id)}
                onBack={handleBackFromProfile}
                onToggleLike={toggleLike}
                onToggleSave={toggleSave}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'profile' })
                }
                onShare={handleShare}
                onNotify={showToast}
              />
            )}

            {mobileTab === 'preferencias' && (
              <PreferencesView
                prefs={prefs}
                onTogglePref={(key) =>
                  setPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                onApplyAndSearch={() =>
                  openSearch('¿Qué puedo hacer este fin de semana en Guanajuato?')
                }
              />
            )}

            {mobileTab === 'guardados' && (
              <SavedPlacesView
                places={DISCOVERY_PLACES}
                savedIds={savedIds}
                onSelectPlace={(placeId) => openProfile(placeId, 'guardados')}
                onRemoveSaved={toggleSave}
                onExplore={() => {
                  setMobileTab('inicio');
                  setMobileScreen('search');
                }}
              />
            )}

            {mobileTab === 'perfil' && (
              <UserProfileTabView
                savedCount={savedIds.length}
                likedCount={likedIds.length}
                onSwitchWorkspace={setWorkspace}
              />
            )}

            <MobileBottomNav
              activeTab={mobileTab}
              savedCount={savedIds.length}
              onSelectTab={handleSelectBottomTab}
              onOpenAssistant={() => setAssistantOpen(true)}
              assistantLabel={
                mobileScreen === 'profile'
                  ? `Abrir asistente conversacional sobre ${activeProfilePlace.title}`
                  : 'Abrir asistente conversacional'
              }
            />

            <CompatibilitySheet
              place={compatSheet?.place || null}
              open={Boolean(compatSheet)}
              variant={compatSheet?.variant || 'feed'}
              onClose={() => setCompatSheet(null)}
              onViewProfile={
                compatSheet?.variant === 'feed'
                  ? (placeId) => openProfile(placeId, 'feed')
                  : undefined
              }
            />

            <AssistantSheet
              open={assistantOpen}
              contextPlace={
                mobileScreen === 'profile'
                  ? activeProfilePlace
                  : AUDIOVISUAL_FEED_PLACES[feedIndex] || DISCOVERY_PLACES[0]
              }
              onClose={() => setAssistantOpen(false)}
              onOpenSearch={openSearch}
              onOpenProfile={(placeId) =>
                openProfile(placeId, mobileScreen === 'search' ? 'search' : 'feed')
              }
            />

            {toast && (
              <div
                role="status"
                className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#121214]/95 text-white text-[12.5px] font-medium border border-white/15 shadow-lg whitespace-nowrap"
              >
                {toast}
              </div>
            )}
          </div>
        </div>
      )}

      {workspace === 'business' && <BusinessDashboard />}

      {workspace === 'admin' && <AdminDashboard />}
    </div>
  );
}
