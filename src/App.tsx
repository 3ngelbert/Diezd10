import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DISCOVERY_PLACES, DiscoveryPlace } from './data/diezd10Data';
import {
  evaluatePlaceCompatibility,
  PlaceCompatibilityEvaluation,
} from './services/compatibilityEngine';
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
import {
  BUILT_IN_EXPERIENCE_PROFILES,
  ExperienceProfile,
  loadActiveProfileId,
  loadExperienceProfiles,
  mergeEffectivePreferences,
  saveActiveProfileId,
  saveExperienceProfiles,
} from './services/experienceProfilesService';
import {
  applyInterfacePreferencesToDom,
  DiscoveryPreferencesMap,
  InterfacePreferences,
  loadDiscoveryPreferences,
  loadInterfacePreferences,
  PreferenceLevel,
  saveDiscoveryPreferences,
  saveInterfacePreferences,
  toNavigationDiscoveryPreferences,
} from './services/preferencesService';
import {
  evaluateContentAccess,
  FREE_VISITOR_CONTENT_LIMIT,
  isVisitorRegistered,
  loadVisitorSession,
  saveVisitorSession,
  VisitorSessionSnapshot,
} from './services/visitorAuthService';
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
  RegistrationGateReason,
  RegistrationGateSheet,
} from './components/mobile/RegistrationGateSheet';
import { ExperienceProfilesSheet } from './components/mobile/ExperienceProfilesModal';
import { D10SpeechSheet } from './components/mobile/D10SpeechSheet';
import {
  CommunityHubSheet,
  CommunityHubTab,
} from './components/mobile/CommunityHubSheet';
import {
  PreferencesView,
  SavedPlacesView,
  UserProfileTabView,
} from './components/mobile/MobileSecondaryViews';
import { BusinessDashboard } from './components/business/BusinessDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';

type WorkspaceMode = 'mobile' | 'business' | 'admin';
type MobileScreen = 'feed' | 'search' | 'profile';
type ProfileReturnTarget = 'feed' | 'search' | 'guardados';

const NAV_TUTORIAL_DISMISSED_KEY = 'd10_nav_tutorial_dismissed';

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

  const [interfacePrefs, setInterfacePrefs] = useState<InterfacePreferences>(() =>
    loadInterfacePreferences()
  );
  const [personalDiscoveryPrefs, setPersonalDiscoveryPrefs] =
    useState<DiscoveryPreferencesMap>(() => loadDiscoveryPreferences());

  const [experienceProfiles, setExperienceProfiles] = useState<ExperienceProfile[]>(() =>
    loadExperienceProfiles()
  );
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadExperienceProfiles())
  );

  const [visitorSession, setVisitorSession] = useState<VisitorSessionSnapshot>(() => {
    const loaded = loadVisitorSession();
    const initialFeedId = getGeneralFeed(DISCOVERY_PLACES)[0]?.id;
    if (
      initialFeedId &&
      loaded.viewedContentIds.length === 0 &&
      !isVisitorRegistered(loaded)
    ) {
      const access = evaluateContentAccess(loaded, initialFeedId);
      const seeded: VisitorSessionSnapshot = {
        ...loaded,
        viewedContentIds: access.nextViewedIds,
      };
      saveVisitorSession(seeded);
      return seeded;
    }
    return loaded;
  });

  const [registrationGate, setRegistrationGate] = useState<{
    open: boolean;
    reason: RegistrationGateReason;
  }>({ open: false, reason: 'manual' });

  const [profilesSheetOpen, setProfilesSheetOpen] = useState(false);
  const [speechSheetOpen, setSpeechSheetOpen] = useState(false);
  const [communityHub, setCommunityHub] = useState<{
    open: boolean;
    tab: CommunityHubTab;
    placeId?: string;
  }>({ open: false, tab: 'evidencias' });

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
    saveInterfacePreferences(interfacePrefs);
    applyInterfacePreferencesToDom(interfacePrefs);
  }, [interfacePrefs]);

  useEffect(() => {
    saveDiscoveryPreferences(personalDiscoveryPrefs);
  }, [personalDiscoveryPrefs]);

  useEffect(() => {
    saveExperienceProfiles(experienceProfiles);
  }, [experienceProfiles]);

  useEffect(() => {
    saveVisitorSession(visitorSession);
  }, [visitorSession]);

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

  const activeExperienceProfile = useMemo(
    () =>
      experienceProfiles.find((p) => p.id === activeProfileId) ||
      experienceProfiles[0] ||
      BUILT_IN_EXPERIENCE_PROFILES[0],
    [experienceProfiles, activeProfileId]
  );

  const { effectivePrefs, protectedPersonalIndispensableIds } = useMemo(
    () => mergeEffectivePreferences(personalDiscoveryPrefs, activeExperienceProfile),
    [personalDiscoveryPrefs, activeExperienceProfile]
  );

  const navigationDiscoveryPrefs = useMemo(
    () => toNavigationDiscoveryPreferences(effectivePrefs),
    [effectivePrefs]
  );

  const compatibilityByPlaceId = useMemo(() => {
    const map: Record<string, PlaceCompatibilityEvaluation> = {};
    for (const item of DISCOVERY_PLACES) {
      map[item.id] = evaluatePlaceCompatibility(
        item,
        personalDiscoveryPrefs,
        activeExperienceProfile
      );
    }
    return map;
  }, [personalDiscoveryPrefs, activeExperienceProfile]);

  const visitorRegistered = isVisitorRegistered(visitorSession);

  /**
   * Evalúa si el visitante puede consultar un contenido distinto sin bloquear
   * el video de YouTube que ya está seleccionado ni consumir otra vista al abrir
   * el perfil del contenido actual o ya consultado.
   */
  const attemptContentAccess = useCallback(
    (targetContentId: string): boolean => {
      const access = evaluateContentAccess(visitorSession, targetContentId);
      if (!access.allowed) {
        setRegistrationGate({ open: true, reason: 'content-limit' });
        return false;
      }
      if (!access.alreadyViewed) {
        setVisitorSession((prev) => ({
          ...prev,
          viewedContentIds: access.nextViewedIds,
        }));
      }
      return true;
    },
    [visitorSession]
  );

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
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeDown = useCallback(() => {
    const result = getPreviousContent(navState);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeLeft = useCallback(() => {
    const result = exploreSameCategory(navState, DISCOVERY_PLACES);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeRight = useCallback(() => {
    const result = exploreContextualZone(
      navState,
      navigationDiscoveryPrefs,
      DISCOVERY_PLACES
    );
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, navigationDiscoveryPrefs, attemptContentAccess, showDirectionalNotice]);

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
    if (!visitorRegistered) {
      setRegistrationGate({ open: true, reason: 'save' });
      return;
    }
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

  const openProfile = useCallback(
    (placeId: string, returnTo: ProfileReturnTarget = 'feed') => {
      if (!attemptContentAccess(placeId)) {
        return;
      }
      setSelectedPlaceId(placeId);
      setProfileReturnTo(returnTo);
      setMobileTab('inicio');
      setMobileScreen('profile');
    },
    [attemptContentAccess]
  );

  const handleOpenComments = useCallback(
    (profileId: string, placeTitle: string, contentId?: string) => {
      if (!visitorRegistered) {
        setRegistrationGate({ open: true, reason: 'comment' });
        return;
      }
      setCommentsSheet({ profileId, contentId, placeTitle });
    },
    [visitorRegistered]
  );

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

  const handleSelectExperienceProfile = (profileId: string) => {
    const chosen = experienceProfiles.find((p) => p.id === profileId);
    if (!chosen) return;
    setActiveProfileId(profileId);
    saveActiveProfileId(profileId, chosen.isTemporary);
    showToast(`Perfil activo: ${chosen.name} (compatibilidad recalculada)`);
  };

  const handleSaveExperienceProfile = (profile: ExperienceProfile) => {
    setExperienceProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      return exists ? prev.map((p) => (p.id === profile.id ? profile : p)) : [...prev, profile];
    });
    setActiveProfileId(profile.id);
    saveActiveProfileId(profile.id, profile.isTemporary);
    showToast(
      profile.isTemporary
        ? `Perfil temporal "${profile.name}" activado para esta sesión`
        : `Perfil "${profile.name}" guardado y activado`
    );
  };

  const handleDeleteExperienceProfile = (profileId: string) => {
    setExperienceProfiles((prev) => prev.filter((p) => p.id !== profileId));
    if (activeProfileId === profileId) {
      const fallback = BUILT_IN_EXPERIENCE_PROFILES[0];
      setActiveProfileId(fallback.id);
      saveActiveProfileId(fallback.id, false);
    }
    showToast('Perfil eliminado');
  };

  const handleChangeInterfacePref = <K extends keyof InterfacePreferences>(
    key: K,
    value: InterfacePreferences[K]
  ) => {
    setInterfacePrefs((prev) => ({ ...prev, [key]: value }));
  };

  const handleChangeDiscoveryPref = (criterionId: string, level: PreferenceLevel) => {
    setPersonalDiscoveryPrefs((prev) => ({ ...prev, [criterionId]: level }));
  };

  const activeProfilePlace =
    DISCOVERY_PLACES.find((p) => p.id === selectedPlaceId) || DISCOVERY_PLACES[0];

  const isFeedActive =
    workspace === 'mobile' && mobileTab === 'inicio' && mobileScreen === 'feed';

  const isFeedPausedByOverlay =
    assistantSheet.open ||
    Boolean(commentsSheet) ||
    Boolean(compatSheet) ||
    registrationGate.open ||
    profilesSheetOpen ||
    speechSheetOpen ||
    communityHub.open;

  const assistantContextPlace =
    mobileScreen === 'profile' ? activeProfilePlace : activeFeedPlace || DISCOVERY_PLACES[0];

  const compatPlaceEvaluation = compatSheet
    ? compatibilityByPlaceId[compatSheet.place.id]
    : null;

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
                compatibility={
                  activeFeedPlace ? compatibilityByPlaceId[activeFeedPlace.id] : undefined
                }
                activeProfileName={activeExperienceProfile.name}
                interfacePrefs={interfacePrefs}
                visitorQuota={{
                  isRegistered: visitorRegistered,
                  used: visitorSession.viewedContentIds.length,
                  limit: FREE_VISITOR_CONTENT_LIMIT,
                }}
                active={isFeedActive}
                mode={navState.mode}
                collectionLabel={navState.collectionLabel}
                directionalNotice={directionalNotice}
                likedIds={likedIds}
                savedIds={savedIds}
                commentCount={activeFeedCommentCount}
                commentsOpen={Boolean(commentsSheet)}
                pausedByOverlay={isFeedPausedByOverlay}
                showNavigationControls={interfacePrefs.accessibleNavigation}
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
                  handleOpenComments(
                    activeFeedPlace.id,
                    activeFeedPlace.title,
                    activeFeedPlace.video?.youtubeId
                  );
                }}
                onOpenContextualSearch={() => openSearch('', true)}
                onOpenProfile={(placeId) => openProfile(placeId, 'feed')}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'feed' })
                }
                onOpenExperienceProfiles={() => setProfilesSheetOpen(true)}
                onOpenRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'manual' })
                }
                onShare={handleShare}
              />
            )}

            {mobileTab === 'inicio' && mobileScreen === 'search' && (
              <SearchResultsView
                places={DISCOVERY_PLACES}
                compatibilityByPlaceId={compatibilityByPlaceId}
                activeProfileName={activeExperienceProfile.name}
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
                onOpenProfiles={() => setProfilesSheetOpen(true)}
              />
            )}

            {mobileTab === 'inicio' && mobileScreen === 'profile' && (
              <PublicProfileView
                place={activeProfilePlace}
                compatibility={compatibilityByPlaceId[activeProfilePlace.id]}
                activeProfileName={activeExperienceProfile.name}
                readAloudEnabled={interfacePrefs.readAloud}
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
                  handleOpenComments(
                    activeProfilePlace.id,
                    activeProfilePlace.title,
                    contentId
                  )
                }
                onOpenProfiles={() => setProfilesSheetOpen(true)}
                onOpenEvidences={(placeId) =>
                  setCommunityHub({ open: true, tab: 'evidencias', placeId })
                }
                onShare={handleShare}
                onNotify={showToast}
              />
            )}

            {mobileTab === 'preferencias' && (
              <PreferencesView
                interfacePrefs={interfacePrefs}
                personalDiscoveryPrefs={personalDiscoveryPrefs}
                experienceProfiles={experienceProfiles}
                activeProfile={activeExperienceProfile}
                protectedPersonalIndispensableIds={protectedPersonalIndispensableIds}
                onChangeInterfacePref={handleChangeInterfacePref}
                onChangeDiscoveryPref={handleChangeDiscoveryPref}
                onSelectExperienceProfile={handleSelectExperienceProfile}
                onOpenExperienceProfiles={() => setProfilesSheetOpen(true)}
                onApplyAndSearch={() =>
                  openSearch('¿Qué puedo hacer este fin de semana en Guanajuato?', false)
                }
              />
            )}

            {mobileTab === 'guardados' && (
              <SavedPlacesView
                places={DISCOVERY_PLACES}
                compatibilityByPlaceId={compatibilityByPlaceId}
                savedIds={savedIds}
                isRegistered={visitorRegistered}
                onRequireRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'save' })
                }
                onSelectPlace={(placeId) => openProfile(placeId, 'guardados')}
                onRemoveSaved={toggleSave}
                onOpenCommunityHub={(tab) => setCommunityHub({ open: true, tab })}
                onExplore={() => {
                  setMobileTab('inicio');
                  setMobileScreen('search');
                }}
              />
            )}

            {mobileTab === 'perfil' && (
              <UserProfileTabView
                visitorSession={visitorSession}
                activeProfile={activeExperienceProfile}
                savedCount={savedIds.length}
                likedCount={likedIds.length}
                interfacePrefs={interfacePrefs}
                onToggleAccessibleNavigation={() =>
                  handleChangeInterfacePref(
                    'accessibleNavigation',
                    !interfacePrefs.accessibleNavigation
                  )
                }
                onCycleTextSize={() => {
                  const next =
                    interfacePrefs.textSize === 'normal'
                      ? 'large'
                      : interfacePrefs.textSize === 'large'
                      ? 'xlarge'
                      : 'normal';
                  handleChangeInterfacePref('textSize', next);
                }}
                onToggleHighContrast={() =>
                  handleChangeInterfacePref('highContrast', !interfacePrefs.highContrast)
                }
                onOpenRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'manual' })
                }
                onResetDemoSession={() => {
                  setVisitorSession((prev) => ({
                    ...prev,
                    authState: 'visitor',
                    user: null,
                    pending: null,
                    lastError: null,
                  }));
                  showToast('Sesión demo cerrada · Modo visitante activo');
                }}
                onOpenExperienceProfiles={() => setProfilesSheetOpen(true)}
                onOpenPreferences={() => setMobileTab('preferencias')}
                onOpenCommunityHub={(tab) => setCommunityHub({ open: true, tab })}
                onOpenSpeech={() => setSpeechSheetOpen(true)}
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
              open={tutorialOpen && isFeedActive && !isFeedPausedByOverlay}
              onClose={handleCloseTutorial}
            />

            <CompatibilitySheet
              place={compatSheet?.place || null}
              evaluation={compatPlaceEvaluation}
              activeProfileName={activeExperienceProfile.name}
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
              outputMode={interfacePrefs.assistantOutputMode}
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

            <RegistrationGateSheet
              open={registrationGate.open}
              reason={registrationGate.reason}
              session={visitorSession}
              onUpdateSession={setVisitorSession}
              onClose={() => setRegistrationGate((prev) => ({ ...prev, open: false }))}
              onNotify={showToast}
            />

            <ExperienceProfilesSheet
              open={profilesSheetOpen}
              profiles={experienceProfiles}
              activeProfileId={activeExperienceProfile.id}
              personalPrefs={personalDiscoveryPrefs}
              onSelectProfile={handleSelectExperienceProfile}
              onSaveProfile={handleSaveExperienceProfile}
              onDeleteProfile={handleDeleteExperienceProfile}
              onClose={() => setProfilesSheetOpen(false)}
            />

            <D10SpeechSheet
              open={speechSheetOpen}
              onClose={() => setSpeechSheetOpen(false)}
              onNotify={showToast}
            />

            <CommunityHubSheet
              open={communityHub.open}
              initialTab={communityHub.tab}
              initialPlaceId={communityHub.placeId}
              isRegistered={visitorRegistered}
              onRequireRegistration={(reason) => {
                setCommunityHub((prev) => ({ ...prev, open: false }));
                setRegistrationGate({ open: true, reason });
              }}
              onClose={() => setCommunityHub((prev) => ({ ...prev, open: false }))}
              onNotify={showToast}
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
