import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
  recordSavedPlaceTimestamp,
  removeSavedPlaceTimestamp,
} from './services/collectionsCirclesService';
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
  isVisitorRegistered,
  loadVisitorSession,
  saveVisitorSession,
  VisitorSessionSnapshot,
} from './services/visitorAuthService';
import {
  loadStudioDemoPreviewState,
  resolvePermissionsAndQuota,
  saveStudioDemoPreviewState,
  StudioDemoPreviewState,
} from './services/permissionsQuotaService';
import {
  Assistant,
  getAuthorizedPrivateAssistantsForUser,
} from './services/privateAssistantsService';
import {
  loadReactionsState,
  ReactionsState,
  saveReactionsState,
  toggleContentLikeState,
  togglePlaceLikeState,
} from './services/reactionsService';
import { DiscoveryFeedView } from './components/mobile/DiscoveryFeedView';
import { SearchResultsView } from './components/mobile/SearchResultsView';
import { PublicProfileView } from './components/mobile/PublicProfileView';
import { D10ButtonState, MobileTab } from './components/mobile/MobileBottomNav';
import { PublicAppLayout } from './components/mobile/PublicAppLayout';
import { CompatibilitySheet } from './components/mobile/CompatibilitySheet';
import { AssistantSheet } from './components/mobile/AssistantSheet';
import { CommentsSheet } from './components/mobile/CommentsSheet';
import { NavigationTutorialOverlay } from './components/mobile/NavigationTutorialOverlay';
import {
  RegistrationGateReason,
  RegistrationGateSheet,
} from './components/mobile/RegistrationGateSheet';
import { ExperienceProfilesSheet } from './components/mobile/ExperienceProfilesModal';
import {
  PreferencesView,
  SavedPlacesView,
  UserProfileTabView,
} from './components/mobile/MobileSecondaryViews';
import type { CommunityHubTab } from './components/mobile/CommunityHubSheet';
import type { VideosStudioTab } from './components/studio/VideosStudioSheet';

const BusinessDashboard = lazy(() =>
  import('./components/business/BusinessDashboard').then((m) => ({
    default: m.BusinessDashboard,
  }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);
const D10SpeechSheet = lazy(() =>
  import('./components/mobile/D10SpeechSheet').then((m) => ({
    default: m.D10SpeechSheet,
  }))
);
const VideosStudioSheet = lazy(() =>
  import('./components/studio/VideosStudioSheet').then((m) => ({
    default: m.VideosStudioSheet,
  }))
);
const PrivateAssistantSheet = lazy(() =>
  import('./components/mobile/PrivateAssistantSheet').then((m) => ({
    default: m.PrivateAssistantSheet,
  }))
);
const PlanComparisonSheet = lazy(() =>
  import('./components/mobile/PlanComparisonSheet').then((m) => ({
    default: m.PlanComparisonSheet,
  }))
);
const CommunityHubSheet = lazy(() =>
  import('./components/mobile/CommunityHubSheet').then((m) => ({
    default: m.CommunityHubSheet,
  }))
);
const SaveDestinationSheet = lazy(() =>
  import('./components/mobile/SaveDestinationSheet').then((m) => ({
    default: m.SaveDestinationSheet,
  }))
);
const PersonalResultsView = lazy(() =>
  import('./components/mobile/PersonalResultsView').then((m) => ({
    default: m.PersonalResultsView,
  }))
);

type WorkspaceMode = 'mobile' | 'business' | 'admin';
type MobileScreen = 'feed' | 'search' | 'profile';
type ProfileReturnTarget = 'feed' | 'search' | 'guardados';
type PendingAuthAction =
  | { type: 'save'; placeId: string }
  | { type: 'videos'; initialTab: VideosStudioTab }
  | { type: 'speech' }
  | null;

const NAV_TUTORIAL_DISMISSED_KEY = 'd10_nav_tutorial_dismissed';
const FEED_VISUAL_INTRO_SEEN_KEY = 'd10_feed_visual_intro_seen_v1';

function isDevAdminParamEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('d10_dev_admin') === '1';
}

function parseRouteHash(): {
  workspace?: 'mobile' | 'business';
  tab?: MobileTab;
  screen?: MobileScreen;
  place?: string;
} {
  if (typeof window === 'undefined') return {};
  const hash = window.location.hash || '';
  const queryStart = hash.indexOf('?');
  if (queryStart === -1) return {};
  const params = new URLSearchParams(hash.slice(queryStart + 1));
  const rawWs = params.get('workspace');
  const rawTab = params.get('tab');
  const rawScreen = params.get('screen');
  const place = params.get('place') || undefined;

  const validTabs: MobileTab[] = ['inicio', 'preferencias', 'guardados', 'perfil'];
  const validScreens: MobileScreen[] = ['feed', 'search', 'profile'];

  return {
    workspace: rawWs === 'business' ? 'business' : rawWs === 'mobile' ? 'mobile' : undefined,
    tab: rawTab && validTabs.includes(rawTab as MobileTab) ? (rawTab as MobileTab) : undefined,
    screen:
      rawScreen && validScreens.includes(rawScreen as MobileScreen)
        ? (rawScreen as MobileScreen)
        : undefined,
    place,
  };
}

const LazyFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center p-6 text-[13px] font-medium text-white/75">
    Cargando módulo...
  </div>
);

export default function App() {
  const allowDevAdmin = useMemo(() => isDevAdminParamEnabled(), []);
  const initialRoute = useMemo(() => parseRouteHash(), []);

  const [workspace, setWorkspace] = useState<WorkspaceMode>(() => {
    if (allowDevAdmin) return 'admin';
    return initialRoute.workspace || 'mobile';
  });
  const [mobileScreen, setMobileScreen] = useState<MobileScreen>(() => {
    if (initialRoute.place) return 'profile';
    return initialRoute.screen || 'feed';
  });
  const [mobileTab, setMobileTab] = useState<MobileTab>(() => initialRoute.tab || 'inicio');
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
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    () => initialRoute.place || 'casa-mercedes'
  );

  const [reactions, setReactions] = useState<ReactionsState>(() => loadReactionsState());
  const likedIds = reactions.likedPlaceIds;
  const savedIds = reactions.savedPlaceIds;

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
  const [pendingAuthAction, setPendingAuthAction] = useState<PendingAuthAction>(null);

  const [profilesSheetOpen, setProfilesSheetOpen] = useState(false);
  const [speechSheetOpen, setSpeechSheetOpen] = useState(false);
  const [videosStudio, setVideosStudio] = useState<{
    open: boolean;
    initialTab: VideosStudioTab;
  }>({ open: false, initialTab: 'biblioteca' });
  const [activePrivateAssistant, setActivePrivateAssistant] = useState<Assistant | null>(null);
  const [planComparisonOpen, setPlanComparisonOpen] = useState(false);
  const [personalResultsOpen, setPersonalResultsOpen] = useState(false);
  const [saveTargetPlaceId, setSaveTargetPlaceId] = useState<string | null>(null);
  const [demoPreview, setDemoPreview] = useState<StudioDemoPreviewState>(() =>
    loadStudioDemoPreviewState()
  );
  const [quotaVersion, setQuotaVersion] = useState(0);
  const [communityVersion, setCommunityVersion] = useState(0);
  const [html5TestPlaces, setHtml5TestPlaces] = useState<DiscoveryPlace[]>([]);

  const [communityHub, setCommunityHub] = useState<{
    open: boolean;
    tab: CommunityHubTab;
    placeId?: string;
  }>({ open: false, tab: 'evidencias' });

  const [visualIntroActive, setVisualIntroActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FEED_VISUAL_INTRO_SEEN_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);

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

  // Sincronización URL hash ligera (#/?tab=...&place=...) sin romper reload en SPA
  useEffect(() => {
    if (workspace === 'admin') return;
    const params = new URLSearchParams();
    if (workspace === 'business') {
      params.set('workspace', 'business');
    } else {
      params.set('tab', mobileTab);
      if (mobileTab === 'inicio') {
        if (mobileScreen === 'profile' && selectedPlaceId) {
          params.set('place', selectedPlaceId);
        } else if (mobileScreen === 'search') {
          params.set('screen', 'search');
        }
      }
    }
    const nextHash = `#/?${params.toString()}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }, [workspace, mobileTab, mobileScreen, selectedPlaceId]);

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

  const feedPlacesCatalog = useMemo(
    () => [...html5TestPlaces, ...DISCOVERY_PLACES],
    [html5TestPlaces]
  );

  const compatibilityByPlaceId = useMemo(() => {
    const map: Record<string, PlaceCompatibilityEvaluation> = {};
    for (const item of feedPlacesCatalog) {
      map[item.id] = evaluatePlaceCompatibility(
        item,
        personalDiscoveryPrefs,
        activeExperienceProfile
      );
    }
    return map;
  }, [feedPlacesCatalog, personalDiscoveryPrefs, activeExperienceProfile]);

  const visitorRegistered = isVisitorRegistered(visitorSession);

  const personalPermissions = useMemo(() => {
    void quotaVersion;
    const spaceId = visitorSession.user?.id
      ? `personal-${visitorSession.user.id}`
      : 'personal-guest-demo';
    return resolvePermissionsAndQuota({
      isRegistered: visitorRegistered,
      identityLabel: visitorSession.user?.fullName || 'Visitante Diezd10',
      context: {
        type: 'personal',
        spaceId,
        spaceLabel: 'Espacio personal',
      },
      plan: 'free',
      demoPreview,
    });
  }, [visitorRegistered, visitorSession.user, demoPreview, quotaVersion]);

  const authorizedAssistants = useMemo(() => {
    void communityVersion;
    return getAuthorizedPrivateAssistantsForUser({
      isRegistered: visitorRegistered || demoPreview.enabled,
      currentUsername: visitorSession.user?.username,
      includeDemoAssistants:
        demoPreview.enabled && demoPreview.simulateSharedAssistants,
      plan: personalPermissions.plan,
    });
  }, [visitorRegistered, visitorSession.user?.username, demoPreview, personalPermissions.plan, communityVersion]);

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

  const generalFeed = useMemo(
    () => getGeneralFeed(feedPlacesCatalog),
    [feedPlacesCatalog]
  );
  const activeFeedPlace = useMemo(
    () => generalFeed.find((p) => p.id === navState.activePlaceId) || generalFeed[0],
    [generalFeed, navState.activePlaceId]
  );

  const prevPreviewPlace = useMemo(() => {
    if (navState.historyCursor <= 0 || navState.history.length <= 1) return null;
    const prevId = navState.history[navState.historyCursor - 1];
    return feedPlacesCatalog.find((p) => p.id === prevId) || null;
  }, [navState.history, navState.historyCursor, feedPlacesCatalog]);

  const nextPreviewPlace = useMemo(() => {
    const nextTransition = getNextContent(navState, feedPlacesCatalog);
    if (!nextTransition.changed) return null;
    return (
      feedPlacesCatalog.find((p) => p.id === nextTransition.state.activePlaceId) || null
    );
  }, [navState, feedPlacesCatalog]);

  const activeFeedCommentCount = useMemo(() => {
    void commentsVersion;
    if (!activeFeedPlace) return 0;
    return getCommentCount(
      activeFeedPlace.id,
      activeFeedPlace.video?.youtubeId || activeFeedPlace.video?.id
    );
  }, [activeFeedPlace, commentsVersion]);

  const handleSwipeUp = useCallback(() => {
    const result = getNextContent(navState, feedPlacesCatalog);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, feedPlacesCatalog, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeDown = useCallback(() => {
    const result = getPreviousContent(navState);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeLeft = useCallback(() => {
    const result = exploreSameCategory(navState, feedPlacesCatalog);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, feedPlacesCatalog, attemptContentAccess, showDirectionalNotice]);

  const handleSwipeRight = useCallback(() => {
    const result = exploreContextualZone(
      navState,
      navigationDiscoveryPrefs,
      feedPlacesCatalog
    );
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, navigationDiscoveryPrefs, feedPlacesCatalog, attemptContentAccess, showDirectionalNotice]);

  const handleResetGeneralFeed = useCallback(() => {
    const result = resetToGeneralFeed(navState, feedPlacesCatalog);
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [navState, feedPlacesCatalog, showDirectionalNotice]);

  const togglePlaceLike = useCallback(
    (placeId: string) => {
      const { state } = togglePlaceLikeState(reactions, placeId);
      setReactions(state);
    },
    [reactions]
  );

  const toggleContentLike = useCallback(
    (contentId: string) => {
      const { state } = toggleContentLikeState(reactions, contentId);
      setReactions(state);
    },
    [reactions]
  );

  const openSaveFlow = useCallback((placeId: string) => {
    setSaveTargetPlaceId(placeId);
  }, []);

  const handleRemoveSavedDirect = useCallback(
    (placeId: string) => {
      const nextSaved = reactions.savedPlaceIds.filter((id) => id !== placeId);
      const nextState: ReactionsState = {
        ...reactions,
        savedPlaceIds: nextSaved,
        updatedAt: new Date().toISOString(),
      };
      saveReactionsState(nextState);
      setReactions(nextState);
      removeSavedPlaceTimestamp(placeId);
      setCommunityVersion((v) => v + 1);
      showToast('Quitado de Guardados');
    },
    [reactions, showToast]
  );

  const handleConfirmSaveDestinations = useCallback(
    (params: {
      placeId: string;
      inSaved: boolean;
      selectedCollectionIds: string[];
      selectedCircleIds: string[];
    }) => {
      const withoutId = reactions.savedPlaceIds.filter((id) => id !== params.placeId);
      const nextSavedIds = params.inSaved ? [params.placeId, ...withoutId] : withoutId;

      if (params.inSaved) {
        recordSavedPlaceTimestamp(params.placeId);
      } else {
        removeSavedPlaceTimestamp(params.placeId);
      }

      const nextState: ReactionsState = {
        ...reactions,
        savedPlaceIds: nextSavedIds,
        updatedAt: new Date().toISOString(),
      };
      saveReactionsState(nextState);
      setReactions(nextState);
      setCommunityVersion((v) => v + 1);

      if (!params.inSaved) {
        showToast('Quitado de Guardados, colecciones y círculos');
      } else {
        const destCount = params.selectedCollectionIds.length + params.selectedCircleIds.length;
        showToast(
          destCount > 0
            ? `Guardado en tus favoritos y ${destCount} destino(s)`
            : 'Guardado en Mis guardados'
        );
      }
    },
    [reactions, showToast]
  );

  const handleShare = useCallback(
    (place: DiscoveryPlace) => {
      const shareUrl = `${window.location.origin}${window.location.pathname}#/?tab=inicio&place=${encodeURIComponent(
        place.id
      )}`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
      showToast(`Enlace de "${place.title}" listo para compartir`);
    },
    [showToast]
  );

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

  const handleDismissVisualIntro = useCallback(() => {
    setVisualIntroActive(false);
    try {
      localStorage.setItem(FEED_VISUAL_INTRO_SEEN_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleReplayVisualIntro = useCallback(() => {
    try {
      localStorage.removeItem(FEED_VISUAL_INTRO_SEEN_KEY);
    } catch {
      // ignore storage errors
    }
    setMobileTab('inicio');
    setMobileScreen('feed');
    setVisualIntroActive(true);
  }, []);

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

  const handleOpenVideosStudio = (initialTab: VideosStudioTab) => {
    if (!visitorRegistered && !demoPreview.enabled) {
      setPendingAuthAction({ type: 'videos', initialTab });
      setRegistrationGate({ open: true, reason: 'manual' });
      showToast('Activa tu cuenta por WhatsApp para subir y editar videos');
      return;
    }
    setVideosStudio({ open: true, initialTab });
  };

  const handleOpenSpeechStudio = () => {
    if (!visitorRegistered && !demoPreview.enabled) {
      setPendingAuthAction({ type: 'speech' });
      setRegistrationGate({ open: true, reason: 'manual' });
      showToast('Activa tu cuenta por WhatsApp para crear guiones en SPEECH');
      return;
    }
    setSpeechSheetOpen(true);
  };

  const handleUpdateVisitorSession = useCallback(
    (next: VisitorSessionSnapshot) => {
      setVisitorSession(next);
      if (isVisitorRegistered(next) && pendingAuthAction) {
        const pending = pendingAuthAction;
        setPendingAuthAction(null);
        setRegistrationGate((prev) => ({ ...prev, open: false }));
        if (pending.type === 'save') {
          setSaveTargetPlaceId(pending.placeId);
        } else if (pending.type === 'videos') {
          setVideosStudio({ open: true, initialTab: pending.initialTab });
        } else if (pending.type === 'speech') {
          setSpeechSheetOpen(true);
        }
      }
    },
    [pendingAuthAction]
  );

  const handleUpdateDemoUserProfile = useCallback(
    (patch: { fullName?: string; avatarUrl?: string }) => {
      setVisitorSession((prev) => {
        if (!prev.user) return prev;
        return {
          ...prev,
          user: {
            ...prev.user,
            fullName: patch.fullName ?? prev.user.fullName,
            avatarUrl: patch.avatarUrl ?? prev.user.avatarUrl,
          },
        };
      });
      showToast('Perfil local actualizado');
    },
    [showToast]
  );

  const handleTestHtml5InFeed = (testPlace: DiscoveryPlace) => {
    setHtml5TestPlaces((prev) => [
      testPlace,
      ...prev.filter((item) => item.id !== testPlace.id),
    ]);
    setNavState((prev) => {
      const nextCollection = [
        testPlace.id,
        ...prev.activeCollectionIds.filter((id) => id !== testPlace.id),
      ];
      return {
        ...prev,
        activePlaceId: testPlace.id,
        originPlaceId: testPlace.id,
        mode: 'general',
        activeCollectionIds: nextCollection,
        history: [...prev.history, testPlace.id],
        historyCursor: prev.history.length,
        collectionLabel: 'Prueba local HTML5',
      };
    });
    setVideosStudio((prev) => ({ ...prev, open: false }));
    setMobileTab('inicio');
    setMobileScreen('feed');
    showToast('Video local cargado en el feed HTML5 (demo local)');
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
    feedPlacesCatalog.find((p) => p.id === selectedPlaceId) || DISCOVERY_PLACES[0];
  const saveTargetPlace = useMemo(
    () => feedPlacesCatalog.find((p) => p.id === saveTargetPlaceId) || null,
    [feedPlacesCatalog, saveTargetPlaceId]
  );

  const isFeedActive =
    workspace === 'mobile' && mobileTab === 'inicio' && mobileScreen === 'feed';

  const isFeedPausedByOverlay =
    assistantSheet.open ||
    Boolean(commentsSheet) ||
    Boolean(compatSheet) ||
    registrationGate.open ||
    profilesSheetOpen ||
    speechSheetOpen ||
    videosStudio.open ||
    Boolean(activePrivateAssistant) ||
    planComparisonOpen ||
    personalResultsOpen ||
    Boolean(saveTargetPlaceId) ||
    communityHub.open;

  const assistantContextPlace =
    mobileScreen === 'profile' ? activeProfilePlace : activeFeedPlace || DISCOVERY_PLACES[0];

  const compatPlaceEvaluation = compatSheet
    ? compatibilityByPlaceId[compatSheet.place.id]
    : null;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#121214]">
      {/* Barra superior exclusiva de escritorio o espacio B2B (sin acceso público a D10 Admin) */}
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
                Inicio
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
                Búsqueda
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
                Perfil Pípila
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

      {/* Espacio de consumidores */}
      {workspace === 'mobile' && (
        <div className="flex-1 bg-[#121214] flex justify-center min-h-0">
          <PublicAppLayout
            activeTab={mobileTab}
            savedCount={savedIds.length}
            buttonState={d10ButtonState}
            backgroundInert={isFeedPausedByOverlay}
            hasDesktopTopBar={true}
            onSelectTab={handleSelectBottomTab}
            onShortTapAssistant={() => setAssistantSheet({ open: true, mode: 'text' })}
            onLongPressAssistant={() => setAssistantSheet({ open: true, mode: 'voice' })}
            onButtonStateChange={setD10ButtonState}
            overlays={
              <>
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
                  currentUser={visitorSession.user}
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
                  onUpdateSession={handleUpdateVisitorSession}
                  onClose={() => {
                    setRegistrationGate((prev) => ({ ...prev, open: false }));
                    setPendingAuthAction(null);
                  }}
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

                <Suspense fallback={null}>
                  {Boolean(saveTargetPlaceId) && (
                    <SaveDestinationSheet
                      open={Boolean(saveTargetPlaceId)}
                      place={saveTargetPlace}
                      savedIds={savedIds}
                      currentUsername={visitorSession.user?.username || 'tu.usuario'}
                      isRegistered={visitorRegistered}
                      onClose={() => setSaveTargetPlaceId(null)}
                      onConfirmSave={handleConfirmSaveDestinations}
                      onRequireRegistrationForSave={(placeId) => {
                        setSaveTargetPlaceId(null);
                        setPendingAuthAction({ type: 'save', placeId });
                        setRegistrationGate({ open: true, reason: 'save' });
                      }}
                      onNotify={showToast}
                    />
                  )}

                  {speechSheetOpen && (
                    <D10SpeechSheet
                      open={speechSheetOpen}
                      permissions={personalPermissions}
                      onQuotaUpdated={() => setQuotaVersion((v) => v + 1)}
                      onSendAudioToVideos={(payload) => {
                        setSpeechSheetOpen(false);
                        setVideosStudio({ open: true, initialTab: 'edicion' });
                        showToast(`Referencia de voz "${payload.title}" lista en VIDEOS`);
                      }}
                      onClose={() => setSpeechSheetOpen(false)}
                      onNotify={showToast}
                    />
                  )}

                  {videosStudio.open && (
                    <VideosStudioSheet
                      open={videosStudio.open}
                      initialTab={videosStudio.initialTab}
                      permissions={personalPermissions}
                      onQuotaUpdated={() => setQuotaVersion((v) => v + 1)}
                      onTestHtml5InFeed={handleTestHtml5InFeed}
                      onClose={() =>
                        setVideosStudio((prev) => ({ ...prev, open: false }))
                      }
                      onNotify={showToast}
                    />
                  )}

                  {Boolean(activePrivateAssistant) && (
                    <PrivateAssistantSheet
                      open={Boolean(activePrivateAssistant)}
                      assistant={activePrivateAssistant}
                      currentUserId={visitorSession.user?.id || 'demo-guest-user'}
                      onClose={() => setActivePrivateAssistant(null)}
                      onNotify={showToast}
                    />
                  )}

                  {planComparisonOpen && (
                    <PlanComparisonSheet
                      open={planComparisonOpen}
                      currentPlan={personalPermissions.plan}
                      onSelectDemoPlan={(tier) => {
                        const next: StudioDemoPreviewState = {
                          ...demoPreview,
                          enabled: true,
                          previewPlan: tier,
                        };
                        setDemoPreview(next);
                        saveStudioDemoPreviewState(next);
                        setQuotaVersion((v) => v + 1);
                        showToast(`Vista previa DEMO cambiada a plan "${tier}"`);
                      }}
                      onClose={() => setPlanComparisonOpen(false)}
                    />
                  )}

                  {personalResultsOpen && (
                    <PersonalResultsView
                      open={personalResultsOpen}
                      permissions={personalPermissions}
                      likedContentCount={reactions.likedContentIds.length}
                      savedCount={savedIds.length}
                      onClose={() => setPersonalResultsOpen(false)}
                      onOpenVideosStudio={() => {
                        setPersonalResultsOpen(false);
                        handleOpenVideosStudio('biblioteca');
                      }}
                    />
                  )}

                  {communityHub.open && (
                    <CommunityHubSheet
                      open={communityHub.open}
                      initialTab={communityHub.tab}
                      initialPlaceId={communityHub.placeId}
                      savedIds={savedIds}
                      currentUsername={visitorSession.user?.username || 'tu.usuario'}
                      currentUser={visitorSession.user}
                      isRegistered={visitorRegistered}
                      onSelectPlace={(placeId) => {
                        setCommunityHub((prev) => ({ ...prev, open: false }));
                        openProfile(placeId, 'guardados');
                      }}
                      onExploreToSave={() => {
                        setCommunityHub((prev) => ({ ...prev, open: false }));
                        setMobileTab('inicio');
                        setMobileScreen('feed');
                      }}
                      onDataChanged={() => setCommunityVersion((v) => v + 1)}
                      onRequireRegistration={(reason) => {
                        setCommunityHub((prev) => ({ ...prev, open: false }));
                        setRegistrationGate({ open: true, reason });
                      }}
                      onClose={() =>
                        setCommunityHub((prev) => ({ ...prev, open: false }))
                      }
                      onNotify={showToast}
                    />
                  )}
                </Suspense>

                {toast && (
                  <div
                    role="status"
                    className="fixed bottom-[84px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#121214]/95 text-white text-[12.5px] font-medium border border-white/15 shadow-lg whitespace-nowrap"
                  >
                    {toast}
                  </div>
                )}
              </>
            }
          >
            {mobileTab === 'inicio' && mobileScreen === 'feed' && (
              <DiscoveryFeedView
                place={activeFeedPlace}
                prevPreviewPlace={prevPreviewPlace}
                nextPreviewPlace={nextPreviewPlace}
                compatibility={
                  activeFeedPlace ? compatibilityByPlaceId[activeFeedPlace.id] : undefined
                }
                activeProfileName={activeExperienceProfile.name}
                interfacePrefs={interfacePrefs}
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
                visualIntroActive={visualIntroActive && isFeedActive && !isFeedPausedByOverlay}
                onDismissVisualIntro={handleDismissVisualIntro}
                onSwipeUp={handleSwipeUp}
                onSwipeDown={handleSwipeDown}
                onSwipeLeft={handleSwipeLeft}
                onSwipeRight={handleSwipeRight}
                onResetGeneralFeed={handleResetGeneralFeed}
                onToggleLike={togglePlaceLike}
                onToggleSave={openSaveFlow}
                onOpenComments={() => {
                  if (!activeFeedPlace) return;
                  handleOpenComments(
                    activeFeedPlace.id,
                    activeFeedPlace.title,
                    activeFeedPlace.video?.youtubeId || activeFeedPlace.video?.id
                  );
                }}
                onOpenContextualSearch={() => openSearch('', true)}
                onOpenProfile={(placeId) => openProfile(placeId, 'feed')}
                onOpenCompatibility={(place) =>
                  setCompatSheet({ place, variant: 'feed' })
                }
                onOpenExperienceProfiles={() => setProfilesSheetOpen(true)}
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
                onToggleSave={openSaveFlow}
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
                reactions={reactions}
                commentsVersion={commentsVersion}
                onBack={handleBackFromProfile}
                onToggleLike={togglePlaceLike}
                onToggleContentLike={toggleContentLike}
                onToggleSave={openSaveFlow}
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
                communityVersion={communityVersion}
                currentUsername={visitorSession.user?.username || 'tu.usuario'}
                isRegistered={visitorRegistered}
                onRequireRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'save' })
                }
                onSelectPlace={(placeId) => openProfile(placeId, 'guardados')}
                onRemoveSaved={handleRemoveSavedDirect}
                onOpenSaveDestination={openSaveFlow}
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
                permissions={personalPermissions}
                authorizedAssistants={authorizedAssistants}
                demoPreview={demoPreview}
                savedCount={savedIds.length}
                likedCount={likedIds.length + reactions.likedContentIds.length}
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
                onUpdateDemoUserProfile={handleUpdateDemoUserProfile}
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
                onOpenVideosStudio={handleOpenVideosStudio}
                onOpenSpeech={handleOpenSpeechStudio}
                onOpenPersonalResults={() => setPersonalResultsOpen(true)}
                onOpenPrivateAssistant={(ast) => setActivePrivateAssistant(ast)}
                onOpenPlanComparison={() => setPlanComparisonOpen(true)}
                onUpdateDemoPreview={(next) => {
                  setDemoPreview(next);
                  saveStudioDemoPreviewState(next);
                  setQuotaVersion((v) => v + 1);
                }}
                onReplayVisualIntro={handleReplayVisualIntro}
                onOpenTutorial={handleOpenTutorialFromHelp}
                onSwitchWorkspace={setWorkspace}
              />
            )}
          </PublicAppLayout>
        </div>
      )}

      {workspace === 'business' && (
        <Suspense fallback={<LazyFallback />}>
          <BusinessDashboard
            visitorSession={visitorSession}
            demoPreview={demoPreview}
            onBackToPersonalProfile={() => {
              setWorkspace('mobile');
              setMobileTab('perfil');
            }}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {workspace === 'admin' && allowDevAdmin && (
        <Suspense fallback={<LazyFallback />}>
          <AdminDashboard />
        </Suspense>
      )}
    </div>
  );
}
