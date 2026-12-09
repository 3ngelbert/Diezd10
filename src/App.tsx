import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DISCOVERY_PLACES, DiscoveryPlace } from './data/diezd10Data';
import {
  createInitialNavigationState,
  DiscoveryNavigationState,
  exploreContextualZone,
  exploreSameCategory,
  getGeneralFeed,
  getNextContent,
  getPreviousContent,
  resetToGeneralFeed,
} from './services/discoveryNavigationService';
import { getCommentCount } from './services/commentsService';
import { DiscoveryFeedView } from './components/mobile/DiscoveryFeedView';
import { SearchResultsView } from './components/mobile/SearchResultsView';
import { PublicProfileView } from './components/mobile/PublicProfileView';
import {
  D10ButtonState,
  MobileBottomNav,
  MobileTab,
} from './components/mobile/MobileBottomNav';
import { CompatibilitySheet } from './components/mobile/CompatibilitySheet';
import { AssistantSheet } from './components/mobile/AssistantSheet';
import { CommentsSheet } from './components/mobile/CommentsSheet';
import { NavigationTutorialOverlay } from './components/mobile/NavigationTutorialOverlay';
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

interface AccessibilityPrefs {
  showNavigationControls: boolean;
  largeText: boolean;
}

const ACCESSIBILITY_STORAGE_KEY = 'd10_accessibility_prefs';
const NAV_TUTORIAL_DISMISSED_KEY = 'd10_nav_tutorial_dismissed';

const DEFAULT_PREFS: UserPreferences = {
  accessibleRoutes: true,
  quietSpaces: true,
  audioDescription: true,
  brailleMenus: false,
  outdoorMiradores: true,
  culturalEvents: true,
};

const DEFAULT_ACCESSIBILITY: AccessibilityPrefs = {
  showNavigationControls: false,
  largeText: false,
};

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceMode>('mobile');
  const [mobileScreen, setMobileScreen] = useState<MobileScreen>('feed');
  const [mobileTab, setMobileTab] = useState<MobileTab>('inicio');
  const [profileReturnTo, setProfileReturnTo] = useState<ProfileReturnTarget>('feed');

  const [navState, setNavState] = useState<DiscoveryNavigationState>(() =>
    createInitialNavigationState(DISCOVERY_PLACES)
  );
  const [directionalNotice, setDirectionalNotice] = useState<string | null>(null);
  const directionalTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState(
    '¿Qué puedo hacer este fin de semana en Guanajuato?'
  );
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);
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

  const [accessibility, setAccessibility] = useState<AccessibilityPrefs>(() => {
    try {
      const raw = localStorage.getItem(ACCESSIBILITY_STORAGE_KEY);
      return raw ? { ...DEFAULT_ACCESSIBILITY, ...JSON.parse(raw) } : DEFAULT_ACCESSIBILITY;
    } catch {
      return DEFAULT_ACCESSIBILITY;
    }
  });

  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NAV_TUTORIAL_DISMISSED_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const [compatSheet, setCompatSheet] = useState<{
    place: DiscoveryPlace;
    variant: 'feed' | 'profile';
  } | null>(null);

  const [commentsSheet, setCommentsSheet] = useState<{
    profileId: string;
    contentId?: string;
    placeTitle: string;
  } | null>(null);
  const [commentsVersion, setCommentsVersion] = useState(0);

  const [assistantSheet, setAssistantSheet] = useState<{
    open: boolean;
    mode: 'text' | 'voice';
  }>({ open: false, mode: 'text' });
  const [d10ButtonState, setD10ButtonState] = useState<D10ButtonState>('idle');

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    try {
      localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(accessibility));
    } catch {
      // ignore storage errors
    }
    document.documentElement.dataset.d10Text = accessibility.largeText ? 'large' : 'default';
  }, [accessibility]);

  useEffect(() => {
    return () => {
      if (directionalTimerRef.current !== null) {
        window.clearTimeout(directionalTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const showDirectionalNotice = useCallback((notice?: string) => {
    if (!notice) return;
    if (directionalTimerRef.current !== null) {
      window.clearTimeout(directionalTimerRef.current);
    }
    setDirectionalNotice(notice);
    directionalTimerRef.current = window.setTimeout(() => {
      setDirectionalNotice(null);
      directionalTimerRef.current = null;
    }, 1500);
  }, []);

  const generalFeed = useMemo(() => getGeneralFeed(DISCOVERY_PLACES), []);
  const activeFeedPlace = useMemo(
    () => generalFeed.find((p) => p.id === navState.activePlaceId) || generalFeed[0],
    [generalFeed, navState.activePlaceId]
  );

  const activeFeedCommentCount = useMemo(() => {
    void commentsVersion;
    if (!activeFeedPlace) return 0;
    return getCommentCount(activeFeedPlace.id, activeFeedPlace.video?.youtubeId);
  }, [activeFeedPlace, commentsVersion]);

  const handleSwipeUp = useCallback(() => {
    const result = getNextContent(navState, DISCOVERY_PLACES);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, showDirectionalNotice]);

  const handleSwipeDown = useCallback(() => {
    const result = getPreviousContent(navState);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, showDirectionalNotice]);

  const handleSwipeLeft = useCallback(() => {
    const result = exploreSameCategory(navState, DISCOVERY_PLACES);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, showDirectionalNotice]);

  const handleSwipeRight = useCallback(() => {
    const result = exploreContextualZone(navState, prefs, DISCOVERY_PLACES);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, prefs, showDirectionalNotice]);

  const handleResetGeneralFeed = useCallback(() => {
    const result = resetToGeneralFeed(navState, DISCOVERY_PLACES);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, showDirectionalNotice]);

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

  const openSearch = (query: string, focusInput = false) => {
    setSearchQuery(query);
    setMobileTab('inicio');
    setMobileScreen('search');
    if (focusInput) {
      setSearchFocusTrigger((n) => n + 1);
    }
  };

  const handleSelectBottomTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab === 'inicio') {
      setMobileScreen('feed');
    }
  };

  const handleCloseTutorial = (dontShowAgain: boolean) => {
    setTutorialOpen(false);
    try {
      if (dontShowAgain) {
        localStorage.setItem(NAV_TUTORIAL_DISMISSED_KEY, 'true');
      } else {
        localStorage.removeItem(NAV_TUTORIAL_DISMISSED_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleOpenTutorialFromHelp = () => {
    setMobileTab('inicio');
    setMobileScreen('feed');
    setTutorialOpen(true);
  };

  const activeProfilePlace =
    DISCOVERY_PLACES.find((p) => p.id === selectedPlaceId) || DISCOVERY_PLACES[0];

  const isFeedActive =
    workspace === 'mobile' && mobileTab === 'inicio' && mobileScreen === 'feed';

  const isFeedPausedByOverlay =
    assistantSheet.open || Boolean(commentsSheet) || Boolean(compatSheet);

  const assistantContextPlace =
    mobileScreen === 'profile' ? activeProfilePlace : activeFeedPlace || DISCOVERY_PLACES[0];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#121214]">
      {/* Barra superior exclusiva de escritorio o paneles B2B/Admin (eliminada en móvil público para experiencia edge-to-edge) */}
      <header
        className={`${
          workspace === 'mobile' ? 'hidden md:flex' : 'flex'
        } h-11 bg-[#121214] border-b border-white/10 px-4 lg:px-6 items-center justify-between gap-4 z-50 shrink-0`}
      >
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

        <nav
          aria-label="Entornos de la plataforma"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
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
                onClick={() =>
                  openSearch('¿Qué puedo hacer este fin de semana en Guanajuato?', true)
                }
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
          <div className="w-full md:max-w-[460px] bg-[#121214] flex flex-col relative min-h-[100dvh] md:min-h-[calc(100dvh-44px)] md:shadow-2xl">
            {mobileTab === 'inicio' && mobileScreen === 'feed' && (
              <DiscoveryFeedView
                place={activeFeedPlace}
                active={isFeedActive}
                mode={navState.mode}
                collectionLabel={navState.collectionLabel}
                directionalNotice={directionalNotice}
                likedIds={likedIds}
                savedIds={savedIds}
                commentCount={activeFeedCommentCount}
                commentsOpen={Boolean(commentsSheet)}
                pausedByOverlay={isFeedPausedByOverlay}
                showNavigationControls={accessibility.showNavigationControls}
                tutorialOpen={tutorialOpen}
                onSwipeUp={handleSwipeUp}
                onSwipeDown={handleSwipeDown}
                onSwipeLeft={handleSwipeLeft}
                onSwipeRight={handleSwipeRight}
                onResetGeneralFeed={handleResetGeneralFeed}
                onToggleLike={toggleLike}
                onToggleSave={toggleSave}
                onOpenComments={() => {
                  if (!activeFeedPlace) return;
                  setCommentsSheet({
                    profileId: activeFeedPlace.id,
                    contentId: activeFeedPlace.video?.youtubeId,
                    placeTitle: activeFeedPlace.title,
                  });
                }}
                onOpenContextualSearch={() => openSearch('', true)}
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
                focusTrigger={searchFocusTrigger}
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
                commentsVersion={commentsVersion}
                onBack={handleBackFromProfile}
                onToggleLike={toggleLike}
                onToggleSave={toggleSave}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'profile' })
                }
                onOpenComments={(contentId) =>
                  setCommentsSheet({
                    profileId: activeProfilePlace.id,
                    contentId,
                    placeTitle: activeProfilePlace.title,
                  })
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
                  openSearch('¿Qué puedo hacer este fin de semana en Guanajuato?', false)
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
                showNavigationControls={accessibility.showNavigationControls}
                largeText={accessibility.largeText}
                onToggleShowNavigationControls={() =>
                  setAccessibility((prev) => ({
                    ...prev,
                    showNavigationControls: !prev.showNavigationControls,
                  }))
                }
                onToggleLargeText={() =>
                  setAccessibility((prev) => ({
                    ...prev,
                    largeText: !prev.largeText,
                  }))
                }
                onOpenPreferences={() => setMobileTab('preferencias')}
                onOpenTutorial={handleOpenTutorialFromHelp}
                onSwitchWorkspace={setWorkspace}
              />
            )}

            <MobileBottomNav
              activeTab={mobileTab}
              savedCount={savedIds.length}
              buttonState={d10ButtonState}
              onSelectTab={handleSelectBottomTab}
              onShortTapAssistant={() => setAssistantSheet({ open: true, mode: 'text' })}
              onLongPressAssistant={() => setAssistantSheet({ open: true, mode: 'voice' })}
              onButtonStateChange={setD10ButtonState}
              assistantLabel={
                mobileScreen === 'profile'
                  ? `Pregúntale a Diezd10 sobre ${activeProfilePlace.title}. Toque corto para escribir, mantener pulsado para hablar.`
                  : 'Pregúntale a Diezd10. Toque corto para escribir, mantener pulsado para hablar.'
              }
            />

            <NavigationTutorialOverlay
              open={tutorialOpen && isFeedActive && !assistantSheet.open && !commentsSheet && !compatSheet}
              onClose={handleCloseTutorial}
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

            <CommentsSheet
              open={Boolean(commentsSheet)}
              profileId={commentsSheet?.profileId || ''}
              contentId={commentsSheet?.contentId}
              placeTitle={commentsSheet?.placeTitle || ''}
              onClose={() => setCommentsSheet(null)}
              onCommentsChanged={() => setCommentsVersion((v) => v + 1)}
              onNotify={showToast}
            />

            <AssistantSheet
              open={assistantSheet.open}
              initialMode={assistantSheet.mode}
              contextPlace={assistantContextPlace}
              onClose={() => {
                setAssistantSheet((prev) => ({ ...prev, open: false }));
                setD10ButtonState('idle');
              }}
              onOpenSearch={(q) => openSearch(q, false)}
              onOpenProfile={(placeId) =>
                openProfile(placeId, mobileScreen === 'search' ? 'search' : 'feed')
              }
              onVoiceStatusChange={setD10ButtonState}
            />

            {toast && (
              <div
                role="status"
                className="fixed bottom-[84px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#121214]/95 text-white text-[12.5px] font-medium border border-white/15 shadow-lg whitespace-nowrap"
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
