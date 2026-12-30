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
import { getSupabaseClient } from './lib/supabaseClient';
import { getAdminSession } from './services/adminApiService';
import {
  evaluatePlaceCompatibility,
  PlaceCompatibilityEvaluation,
} from './services/compatibilityEngine';
import {
  CloudCollection,
  CloudCollectionItem,
  evaluatePlaceCompatibilityCloud,
  fetchCriteriaCloud,
  fetchFeedPage,
  fetchMyCollectionsCloud,
  fetchPlaceProfile,
  loadPersonalCloudState,
  mapDbRequirementsToFrontendPrefs,
  removeCollectionItemCloud,
  savePersonalPreferencesCloud,
  searchPlacesCloud,
} from './services/discoveryApiService';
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
  completeWhatsAppAuth,
  evaluateContentAccess,
  FREE_VISITOR_CONTENT_LIMIT,
  isDemoPreviewMode,
  isVisitorRegistered,
  loadVisitorSession,
  pollWhatsAppStatus,
  restoreRealAuthSession,
  saveVisitorSession,
  serverSessionToRegisteredUser,
  SessionConnectionState,
  signOutRealAuth,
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
  AuthModeTab,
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
const VideoReviewView = lazy(() =>
  import('./components/review/VideoReviewView').then((m) => ({
    default: m.VideoReviewView,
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
  | { type: 'feed-cursor'; cursor: number }
  | { type: 'open-profile'; placeId: string; returnTo: ProfileReturnTarget }
  | null;

const NAV_TUTORIAL_DISMISSED_KEY = 'd10_nav_tutorial_dismissed';
const FEED_VISUAL_INTRO_SEEN_KEY = 'd10_feed_visual_intro_seen_v1';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function wantsAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.pathname.replace(/\/+$/, '') === '/admin') return true;
  if (new URLSearchParams(window.location.search).get('d10_dev_admin') === '1') return true;
  return false;
}

function isVideoReviewParamEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('test_videos') === '1';
}

function formatPlanLabel(planCode?: string | null): string | undefined {
  if (!planCode) return undefined;
  const map: Record<string, string> = {
    personal_free: 'Personal Free',
    personal_premium: 'Personal Premium',
    free: 'Free',
    essential: 'Essential',
    business: 'Business',
    growth: 'Growth',
  };
  return map[planCode] || planCode;
}

function parseRouteHash(): {
  workspace?: 'mobile' | 'business' | 'admin';
  tab?: MobileTab;
  savedSubTab?: 'guardados' | 'favoritos' | 'evidencias';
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

  const validTabs: MobileTab[] = ['inicio', 'guardados', 'preferencias', 'perfil'];
  const validScreens: MobileScreen[] = ['feed', 'search', 'profile'];

  return {
    workspace:
      rawWs === 'admin'
        ? 'admin'
        : rawWs === 'business'
          ? 'business'
          : rawWs === 'mobile'
            ? 'mobile'
            : undefined,
    tab:
      rawTab === 'evidencias'
        ? 'guardados'
        : rawTab && validTabs.includes(rawTab as MobileTab)
          ? (rawTab as MobileTab)
          : undefined,
    savedSubTab: rawTab === 'evidencias' ? 'evidencias' : undefined,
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
  const demoMode = useMemo(() => isDemoPreviewMode(), []);
  const requestedAdminRoute = useMemo(() => wantsAdminRoute(), []);
  const [videoReviewActive, setVideoReviewActive] = useState(() =>
    isVideoReviewParamEnabled()
  );
  const initialRoute = useMemo(() => parseRouteHash(), []);

  const [workspace, setWorkspace] = useState<WorkspaceMode>(() => {
    if (requestedAdminRoute) return 'admin';
    return initialRoute.workspace || 'mobile';
  });
  const [isVerifiedSuperAdmin, setIsVerifiedSuperAdmin] = useState(false);
  const [adminCheckStatus, setAdminCheckStatus] = useState<
    'idle' | 'checking' | 'authorized' | 'denied'
  >('idle');
  const [mobileScreen, setMobileScreen] = useState<MobileScreen>(() => {
    if (initialRoute.place) return 'profile';
    return initialRoute.screen || 'feed';
  });
  const [mobileTab, setMobileTab] = useState<MobileTab>(() => initialRoute.tab || 'inicio');
  const [savedSubTabRequest, setSavedSubTabRequest] = useState<{
    tab: 'guardados' | 'favoritos' | 'evidencias';
    nonce: number;
  }>(() => ({
    tab: initialRoute.savedSubTab || 'guardados',
    nonce: initialRoute.savedSubTab ? 1 : 0,
  }));
  const [profileReturnTo, setProfileReturnTo] = useState<ProfileReturnTarget>('feed');

  // Real Backend Catalog vs Demo Catalog (?demo=1 only)
  const [realPlacesCatalog, setRealPlacesCatalog] = useState<DiscoveryPlace[]>([]);
  const [feedLoading, setFeedLoading] = useState<boolean>(() => !demoMode);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedEmpty, setFeedEmpty] = useState<boolean>(false);
  const [feedNextCursor, setFeedNextCursor] = useState<number | null>(null);
  const [feedTotal, setFeedTotal] = useState<number>(0);
  const [visitorRemainingCount, setVisitorRemainingCount] = useState<number | null>(null);
  const [visitorLimitCount, setVisitorLimitCount] = useState<number>(FREE_VISITOR_CONTENT_LIMIT);

  // Cloud Search State
  const [realSearchResults, setRealSearchResults] = useState<DiscoveryPlace[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchCoords, setSearchCoords] = useState<{ lat: number; lon: number } | null>(null);

  // Cloud Personal Data State
  const [cloudCollections, setCloudCollections] = useState<CloudCollection[]>([]);
  const [cloudItems, setCloudItems] = useState<CloudCollectionItem[]>([]);
  const [socialPrivacy, setSocialPrivacy] = useState<{
    discoverByPhone: boolean;
    allowWhatsAppContact: boolean;
  }>({ discoverByPhone: false, allowWhatsAppContact: false });
  const [personalWorkspacePlanLabel, setPersonalWorkspacePlanLabel] = useState<string | undefined>(
    undefined
  );
  const [serverCompatMap, setServerCompatMap] = useState<
    Record<string, PlaceCompatibilityEvaluation>
  >({});

  const [navState, setNavState] = useState<DiscoveryNavigationState>(() =>
    demoMode
      ? createInitialNavigationState(DISCOVERY_PLACES)
      : {
          activePlaceId: '',
          originPlaceId: '',
          mode: 'general',
          activeCollectionIds: [],
          history: [],
          historyCursor: 0,
          visitedIds: [],
          city: 'Guanajuato, México',
          collectionLabel: 'Para ti',
        }
  );
  const [directionalNotice, setDirectionalNotice] = useState<string | null>(null);
  const directionalTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState(() =>
    demoMode ? '¿Qué puedo hacer este fin de semana en Guanajuato?' : ''
  );
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    () => initialRoute.place || (demoMode ? 'casa-mercedes' : '')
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
    if (demoMode) {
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
    }
    return loaded;
  });

  const [authConnectionState, setAuthConnectionState] = useState<SessionConnectionState>(() =>
    demoMode ? 'visitor' : 'restoring'
  );
  const [registrationGate, setRegistrationGate] = useState<{
    open: boolean;
    reason: RegistrationGateReason;
    mode?: AuthModeTab;
  }>({ open: false, reason: 'manual', mode: 'login' });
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
  const prefsSyncTimerRef = useRef<number | null>(null);
  const hydratingCloudRef = useRef(false);
  const hydratePromiseRef = useRef<Promise<void> | null>(null);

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
      if (prefsSyncTimerRef.current !== null) {
        window.clearTimeout(prefsSyncTimerRef.current);
      }
    };
  }, []);

  // Sincronización URL hash ligera (#/?tab=...&place=...) sin romper reload en SPA
  useEffect(() => {
    if (workspace === 'admin' || videoReviewActive) return;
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
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${nextHash}`
      );
    }
  }, [workspace, mobileTab, mobileScreen, selectedPlaceId, videoReviewActive]);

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

  const mergeRealPlaces = useCallback((incoming: DiscoveryPlace[]) => {
    if (incoming.length === 0) return;
    setRealPlacesCatalog((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      for (const item of incoming) {
        byId.set(item.id, item);
      }
      return Array.from(byId.values());
    });
  }, []);

  const refreshCloudCollections = useCallback(async () => {
    if (demoMode) return;
    const res = await fetchMyCollectionsCloud();
    if (!res.ok || !res.data) return;
    const cols = res.data.collections || [];
    const items = res.data.items || [];
    setCloudCollections(cols);
    setCloudItems(items);
    const savedPlaceIds = Array.from(
      new Set(items.map((i) => i.place_id).filter((id): id is string => Boolean(id)))
    );
    setReactions((prev) => {
      const nextState: ReactionsState = {
        ...prev,
        savedPlaceIds,
        updatedAt: new Date().toISOString(),
      };
      saveReactionsState(nextState);
      return nextState;
    });
  }, [demoMode]);

  const hydrateCloudAccountState = useCallback(async () => {
    if (demoMode) return;
    if (hydratePromiseRef.current) {
      return hydratePromiseRef.current;
    }

    const run = async () => {
      hydratingCloudRef.current = true;
      try {
        const [{ me, preferences, collections }, criteriaCatalog] = await Promise.all([
          loadPersonalCloudState(),
          fetchCriteriaCloud(),
        ]);

        if (me) {
          setPersonalWorkspacePlanLabel(formatPlanLabel(me.personalWorkspace?.plan_code));
          if (me.socialProfile) {
            setSocialPrivacy({
              discoverByPhone: Boolean(me.socialProfile.discover_by_phone),
              allowWhatsAppContact: Boolean(me.socialProfile.allow_whatsapp_contact),
            });
          }
        }

        if (preferences?.appSettings) {
          const s = preferences.appSettings;
          setInterfacePrefs((prev) => ({
            ...prev,
            autoplay: s.autoplay,
            subtitles: s.captions,
            audioDescription: s.audio_description,
            assistantOutputMode: s.preferred_response,
          }));
        }

        if (preferences?.requirements && criteriaCatalog.length > 0) {
          const patch = mapDbRequirementsToFrontendPrefs(preferences.requirements, criteriaCatalog);
          const cleanEntries = Object.entries(patch).filter(
            (entry): entry is [string, PreferenceLevel] => entry[1] !== undefined
          );
          if (cleanEntries.length > 0) {
            setPersonalDiscoveryPrefs((prev) => ({
              ...prev,
              ...Object.fromEntries(cleanEntries),
            }));
          }
        }

        if (collections) {
          const cols = collections.collections || [];
          const items = collections.items || [];
          setCloudCollections(cols);
          setCloudItems(items);
          const savedPlaceIds = Array.from(
            new Set(items.map((i) => i.place_id).filter((id): id is string => Boolean(id)))
          );
          setReactions((prev) => {
            const nextState: ReactionsState = {
              ...prev,
              savedPlaceIds,
              updatedAt: new Date().toISOString(),
            };
            saveReactionsState(nextState);
            return nextState;
          });
        }
      } finally {
        window.setTimeout(() => {
          hydratingCloudRef.current = false;
        }, 100);
        hydratePromiseRef.current = null;
      }
    };

    hydratePromiseRef.current = run();
    return hydratePromiseRef.current;
  }, [demoMode]);

  const loadRealFeedAtCursor = useCallback(
    async (
      cursor = 0,
      options?: { replaceNav?: boolean; blockedNotice?: boolean }
    ): Promise<{ ok: boolean; items: DiscoveryPlace[]; gateBlocked?: boolean }> => {
      if (demoMode) return { ok: true, items: DISCOVERY_PLACES };
      if (cursor === 0) {
        setFeedLoading(true);
      }
      setFeedError(null);

      const res = await fetchFeedPage(cursor);
      setFeedLoading(false);

      if (!res.ok || !res.data) {
        if (res.error?.code === 'REGISTRATION_REQUIRED') {
          setPendingAuthAction({ type: 'feed-cursor', cursor });
          setRegistrationGate({ open: true, reason: 'content-limit', mode: 'register' });
          if (options?.blockedNotice) {
            showToast('Inicia sesión o regístrate para continuar descubriendo lugares');
          }
          return { ok: false, items: [], gateBlocked: true };
        }
        setFeedError(
          res.error?.message || 'No se pudo cargar el feed público en este momento.'
        );
        return { ok: false, items: [] };
      }

      const data = res.data;
      if (data.gate && !data.gate.registered) {
        if (typeof data.gate.remaining === 'number') {
          setVisitorRemainingCount(data.gate.remaining);
        }
        if (typeof data.gate.limit === 'number') {
          setVisitorLimitCount(data.gate.limit);
        }
      } else if (data.gate?.registered) {
        setVisitorRemainingCount(null);
      }

      const incoming = Array.isArray(data.items) ? data.items : [];
      setFeedTotal(data.total || incoming.length);
      setFeedNextCursor(data.nextCursor ?? null);

      if (incoming.length === 0) {
        setFeedEmpty(true);
        return { ok: true, items: [] };
      }

      setFeedEmpty(false);
      mergeRealPlaces(incoming);

      setNavState((prev) => {
        const incomingIds = incoming.map((p) => p.id);
        const mergedIds = options?.replaceNav
          ? incomingIds
          : Array.from(new Set([...prev.activeCollectionIds, ...incomingIds]));
        const nextActiveId =
          options?.replaceNav || !prev.activePlaceId
            ? incomingIds[0]
            : prev.activePlaceId;
        const nextHistory =
          options?.replaceNav || prev.history.length === 0
            ? [incomingIds[0]]
            : prev.history;
        return {
          ...prev,
          activePlaceId: nextActiveId,
          originPlaceId: prev.originPlaceId || incomingIds[0],
          activeCollectionIds: mergedIds,
          history: nextHistory,
          historyCursor:
            options?.replaceNav || prev.history.length === 0 ? 0 : prev.historyCursor,
        };
      });

      return { ok: true, items: incoming };
    },
    [demoMode, mergeRealPlaces, showToast]
  );

  // Initial Real Backend Bootstrap: Auth session restore + pending WhatsApp recovery + real Feed load + Auth listener
  useEffect(() => {
    if (demoMode || videoReviewActive) return;
    let active = true;

    const bootstrap = async () => {
      try {
        setAuthConnectionState('restoring');
        const restored = await restoreRealAuthSession();
        if (!active) return;

        if (restored.user) {
          setAuthConnectionState(restored.status);
          setVisitorSession((prev) => ({
            ...prev,
            authState: 'completed',
            user: restored.user,
            pending: null,
            lastError: null,
          }));
          if (restored.status === 'authenticated') {
            await hydrateCloudAccountState();
          }
        } else {
          setAuthConnectionState(restored.status);
          // Recover active WhatsApp verification after mobile app switch / tab reload
          const savedVisitor = loadVisitorSession();
          const pendingChallengeId = savedVisitor.pending?.challengeId;
          if (pendingChallengeId && savedVisitor.authState === 'awaiting-whatsapp') {
            const statusRes = await pollWhatsAppStatus(pendingChallengeId);
            if (!active) return;

            if (statusRes.ok && statusRes.data?.status === 'confirmed') {
              setVisitorSession((prev) => ({
                ...prev,
                authState: 'establishing-session',
                pending: savedVisitor.pending,
                lastError: null,
              }));
              const compRes = await completeWhatsAppAuth(pendingChallengeId);
              if (!active) return;

              if (compRes.ok && compRes.data) {
                const hydrated = await restoreRealAuthSession();
                if (!active) return;
                const recoveredUser =
                  hydrated.user ||
                  serverSessionToRegisteredUser(
                    {
                      authenticated: true,
                      userId: compRes.data.session.user.id,
                      email: null,
                      emailVerified: false,
                      whatsappVerified: true,
                      profile: compRes.data.profile,
                      socialProfile: compRes.data.socialProfile,
                      personalWorkspace: compRes.data.personalWorkspaceId
                        ? {
                            workspace_id: compRes.data.personalWorkspaceId,
                            plan_code: 'personal_free',
                            status: 'active',
                          }
                        : null,
                    },
                    savedVisitor.pending?.fullName
                  );
                setAuthConnectionState('authenticated');
                setVisitorSession((prev) => ({
                  ...prev,
                  authState: 'completed',
                  user: recoveredUser,
                  pending: null,
                  lastError: null,
                }));
                if (
                  savedVisitor.pending?.authIntent === 'signup' ||
                  savedVisitor.pending?.authIntent === 'recovery'
                ) {
                  setRegistrationGate({
                    open: true,
                    reason: 'manual',
                    mode: 'set-password',
                  });
                } else {
                  setRegistrationGate((prev) => ({ ...prev, open: false }));
                }
                await hydrateCloudAccountState();
                showToast(
                  recoveredUser?.username || savedVisitor.pending?.username
                    ? `Bienvenido @${recoveredUser?.username || savedVisitor.pending?.username}. Sesión verificada por WhatsApp.`
                    : 'Sesión verificada por WhatsApp.'
                );
              } else {
                const isNotFound = compRes.error?.code === 'ACCOUNT_NOT_FOUND';
                setVisitorSession((prev) => ({
                  ...prev,
                  authState: compRes.error?.code === 'CHALLENGE_EXPIRED' ? 'expired' : 'error',
                  pending: isNotFound ? null : savedVisitor.pending,
                  lastError:
                    compRes.error?.message ||
                    'No se pudo completar tu sesión después de confirmar WhatsApp.',
                }));
                setRegistrationGate({
                  open: true,
                  reason: 'manual',
                  mode:
                    savedVisitor.pending?.authIntent === 'recovery'
                      ? 'recovery'
                      : savedVisitor.pending?.authIntent === 'login'
                        ? 'login'
                        : 'register',
                });
              }
            } else if (statusRes.ok && statusRes.data?.status === 'pending') {
              setRegistrationGate({ open: true, reason: 'manual' });
            } else if (statusRes.ok && statusRes.data?.status === 'expired') {
              setVisitorSession((prev) => ({
                ...prev,
                authState: 'expired',
                pending: savedVisitor.pending,
                lastError: 'El código de verificación expiró (10 minutos). Genera un nuevo enlace.',
              }));
              setRegistrationGate({ open: true, reason: 'manual' });
            } else if (
              statusRes.ok &&
              (statusRes.data?.status === 'invalid' || statusRes.data?.status === 'consumed')
            ) {
              if (statusRes.data.reason === 'BROWSER_COOKIE_MISSING') {
                setVisitorSession((prev) => ({
                  ...prev,
                  authState: 'error',
                  pending: savedVisitor.pending,
                  lastError:
                    'No se conservó la cookie de verificación en este navegador (posible bloqueo de cookies o pestaña privada). Genera un nuevo enlace para continuar.',
                }));
                setRegistrationGate({ open: true, reason: 'manual' });
              } else {
                setVisitorSession((prev) => ({
                  ...prev,
                  authState: 'visitor',
                  pending: null,
                  lastError: null,
                }));
              }
            }
          }
        }

        await loadRealFeedAtCursor(0, { replaceNav: true });
      } catch (err) {
        if (!active) return;
        setFeedLoading(false);
        setFeedError(
          err instanceof Error && err.message
            ? err.message
            : 'No se pudo inicializar el descubrimiento en este momento.'
        );
      }
    };

    void bootstrap();

    const sb = getSupabaseClient();
    const { data: subscription } = sb
      ? sb.auth.onAuthStateChange(async (event, session) => {
          if (!active) return;
          if (event === 'PASSWORD_RECOVERY') {
            const refreshed = await restoreRealAuthSession();
            if (!active) return;
            if (refreshed.user) {
              setAuthConnectionState(refreshed.status);
              setVisitorSession((prev) => ({
                ...prev,
                authState: 'completed',
                user: refreshed.user,
                pending: null,
                lastError: null,
              }));
            }
            setRegistrationGate({ open: true, reason: 'manual', mode: 'set-password' });
            return;
          }
          if (
            (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') &&
            session
          ) {
            const refreshed = await restoreRealAuthSession();
            if (!active) return;
            if (refreshed.user) {
              setAuthConnectionState(refreshed.status);
              setVisitorSession((prev) => ({
                ...prev,
                authState: 'completed',
                user: refreshed.user,
                pending: null,
                lastError: null,
              }));
              if (refreshed.status === 'authenticated') {
                await hydrateCloudAccountState();
              }
            }
          } else if (event === 'SIGNED_OUT') {
            setAuthConnectionState('signed-out');
            setCloudCollections([]);
            setCloudItems([]);
            setPersonalWorkspacePlanLabel(undefined);
            setVisitorSession((prev) => {
              if (prev.authState === 'error' || prev.authState === 'awaiting-whatsapp') {
                return {
                  ...prev,
                  user: null,
                };
              }
              return {
                ...prev,
                authState: 'visitor',
                user: null,
                pending: null,
                lastError: null,
                offlineDegraded: false,
              };
            });
          }
        })
      : { data: { subscription: null } };

    return () => {
      active = false;
      subscription?.subscription?.unsubscribe();
    };
  }, [demoMode, videoReviewActive, hydrateCloudAccountState, loadRealFeedAtCursor, showToast]);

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

  const feedPlacesCatalog = useMemo(() => {
    const base = demoMode ? DISCOVERY_PLACES : realPlacesCatalog;
    return [...html5TestPlaces, ...base];
  }, [demoMode, realPlacesCatalog, html5TestPlaces]);

  const compatibilityByPlaceId = useMemo(() => {
    const map: Record<string, PlaceCompatibilityEvaluation> = {};
    for (const item of feedPlacesCatalog) {
      map[item.id] =
        (!demoMode && serverCompatMap[item.id]) ||
        evaluatePlaceCompatibility(item, personalDiscoveryPrefs, activeExperienceProfile);
    }
    for (const item of realSearchResults) {
      if (!map[item.id]) {
        map[item.id] =
          (!demoMode && serverCompatMap[item.id]) ||
          evaluatePlaceCompatibility(item, personalDiscoveryPrefs, activeExperienceProfile);
      }
    }
    return map;
  }, [
    feedPlacesCatalog,
    realSearchResults,
    demoMode,
    serverCompatMap,
    personalDiscoveryPrefs,
    activeExperienceProfile,
  ]);

  const evaluateCompatibilityOnServer = useCallback(
    async (place: DiscoveryPlace) => {
      if (demoMode || !UUID_REGEX.test(place.id)) return;
      const res = await evaluatePlaceCompatibilityCloud(place, effectivePrefs);
      if (res.ok && res.evaluation) {
        setServerCompatMap((prev) => ({
          ...prev,
          [place.id]: res.evaluation!,
        }));
      }
    },
    [demoMode, effectivePrefs]
  );

  const visitorRegistered = isVisitorRegistered(visitorSession);

  useEffect(() => {
    if (demoMode || !visitorRegistered) {
      setIsVerifiedSuperAdmin(false);
      setAdminCheckStatus(visitorRegistered ? 'denied' : 'idle');
      return;
    }
    let active = true;
    setAdminCheckStatus('checking');
    void getAdminSession().then((res) => {
      if (!active) return;
      if (res.ok && res.data?.isSuperAdmin) {
        setIsVerifiedSuperAdmin(true);
        setAdminCheckStatus('authorized');
      } else {
        setIsVerifiedSuperAdmin(false);
        setAdminCheckStatus('denied');
      }
    });
    return () => {
      active = false;
    };
  }, [demoMode, visitorRegistered, visitorSession.user?.id]);

  // Sync preferences / active experience profile changes to DB when registered in real mode
  useEffect(() => {
    if (demoMode || !visitorRegistered || hydratingCloudRef.current) return;
    if (prefsSyncTimerRef.current !== null) {
      window.clearTimeout(prefsSyncTimerRef.current);
    }
    prefsSyncTimerRef.current = window.setTimeout(() => {
      void savePersonalPreferencesCloud({
        interfacePrefs,
        experienceProfile: {
          name: activeExperienceProfile.name,
          effectivePrefs,
        },
      });
    }, 750);
  }, [demoMode, visitorRegistered, interfacePrefs, activeExperienceProfile.name, effectivePrefs]);

  // Execute cloud search when search screen opens or query/coords change
  const executeCloudSearch = useCallback(
    async (queryToRun: string, coordsToUse: { lat: number; lon: number } | null) => {
      if (demoMode) return;
      setSearchLoading(true);
      setSearchError(null);
      const res = await searchPlacesCloud({
        q: queryToRun.trim() || undefined,
        lat: coordsToUse?.lat,
        lon: coordsToUse?.lon,
        limit: 20,
      });
      setSearchLoading(false);
      if (!res.ok || !res.data) {
        setSearchError(res.error?.message || 'No se pudo completar la búsqueda.');
        return;
      }
      const results = res.data.results || [];
      setRealSearchResults(results);
      mergeRealPlaces(results);
    },
    [demoMode, mergeRealPlaces]
  );

  useEffect(() => {
    if (demoMode || workspace !== 'mobile' || mobileTab !== 'inicio' || mobileScreen !== 'search') {
      return;
    }
    const timer = window.setTimeout(() => {
      void executeCloudSearch(searchQuery, searchCoords);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [demoMode, workspace, mobileTab, mobileScreen, searchQuery, searchCoords, executeCloudSearch]);

  const handleUseNearMe = useCallback(() => {
    if (searchCoords) {
      setSearchCoords(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Tu navegador no admite geolocalización.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSearchCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        showToast('Mostrando lugares cercanos a tu ubicación');
      },
      () => {
        showToast('No fue posible obtener tu ubicación.');
      },
      { timeout: 8000 }
    );
  }, [searchCoords, showToast]);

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
  }, [
    visitorRegistered,
    visitorSession.user?.username,
    demoPreview,
    personalPermissions.plan,
    communityVersion,
  ]);

  const attemptContentAccess = useCallback(
    (targetContentId: string): boolean => {
      if (!demoMode) return true;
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
    [demoMode, visitorSession]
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
    if (!demoMode && UUID_REGEX.test(activeFeedPlace.id)) {
      return 0;
    }
    return getCommentCount(
      activeFeedPlace.id,
      activeFeedPlace.video?.youtubeId || activeFeedPlace.video?.id
    );
  }, [activeFeedPlace, commentsVersion, demoMode]);

  const handleSwipeUp = useCallback(async () => {
    if (!demoMode && !visitorRegistered) {
      const nextCursor = realPlacesCatalog.length;
      if (feedNextCursor !== null && nextCursor < feedTotal) {
        const res = await loadRealFeedAtCursor(feedNextCursor, { blockedNotice: true });
        if (!res.ok || res.items.length === 0) return;
        const loadedItem = res.items[0];
        setNavState((prev) => ({
          ...prev,
          activePlaceId: loadedItem.id,
          history: [...prev.history.slice(0, prev.historyCursor + 1), loadedItem.id],
          historyCursor: prev.historyCursor + 1,
        }));
        return;
      }
    }

    const result = getNextContent(navState, feedPlacesCatalog);
    if (result.changed && !attemptContentAccess(result.state.activePlaceId)) {
      return;
    }
    setNavState(result.state);
    showDirectionalNotice(result.notice);
  }, [
    demoMode,
    visitorRegistered,
    realPlacesCatalog.length,
    feedNextCursor,
    feedTotal,
    loadRealFeedAtCursor,
    navState,
    feedPlacesCatalog,
    attemptContentAccess,
    showDirectionalNotice,
  ]);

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
    async (placeId: string) => {
      if (!demoMode && visitorRegistered && UUID_REGEX.test(placeId)) {
        const matchingItems = cloudItems.filter((i) => i.place_id === placeId);
        for (const item of matchingItems) {
          await removeCollectionItemCloud(item.id);
        }
        await refreshCloudCollections();
        showToast('Quitado de Guardados');
        return;
      }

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
    [demoMode, visitorRegistered, cloudItems, refreshCloudCollections, reactions, showToast]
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
        showToast('Quitado de Guardados y colecciones');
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
    async (placeId: string, returnTo: ProfileReturnTarget = 'feed') => {
      if (!demoMode && UUID_REGEX.test(placeId)) {
        const alreadyLoaded = feedPlacesCatalog.some((p) => p.id === placeId);
        if (!alreadyLoaded || !visitorRegistered) {
          const res = await fetchPlaceProfile(placeId);
          if (!res.ok) {
            if (res.error?.code === 'REGISTRATION_REQUIRED') {
              setPendingAuthAction({ type: 'open-profile', placeId, returnTo });
              setRegistrationGate({ open: true, reason: 'content-limit' });
              return;
            }
            showToast(res.error?.message || 'No se pudo abrir este lugar.');
            return;
          }
          if (res.data?.place) {
            mergeRealPlaces([res.data.place]);
            void evaluateCompatibilityOnServer(res.data.place);
          }
        }
      } else if (!attemptContentAccess(placeId)) {
        return;
      }

      setSelectedPlaceId(placeId);
      setProfileReturnTo(returnTo);
      setMobileTab('inicio');
      setMobileScreen('profile');
    },
    [
      demoMode,
      feedPlacesCatalog,
      visitorRegistered,
      attemptContentAccess,
      mergeRealPlaces,
      evaluateCompatibilityOnServer,
      showToast,
    ]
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

  const executePendingAuthAction = useCallback(
    async (pending: PendingAuthAction) => {
      if (!demoMode) {
        await loadRealFeedAtCursor(pending?.type === 'feed-cursor' ? pending.cursor : 0, {
          replaceNav: pending?.type !== 'feed-cursor',
        });
      }

      if (pending?.type === 'save') {
        setSaveTargetPlaceId(pending.placeId);
      } else if (pending?.type === 'videos') {
        setVideosStudio({ open: true, initialTab: pending.initialTab });
      } else if (pending?.type === 'speech') {
        setSpeechSheetOpen(true);
      } else if (pending?.type === 'open-profile') {
        const res = await fetchPlaceProfile(pending.placeId);
        if (res.ok && res.data?.place) {
          mergeRealPlaces([res.data.place]);
          setSelectedPlaceId(pending.placeId);
          setProfileReturnTo(pending.returnTo);
          setMobileTab('inicio');
          setMobileScreen('profile');
        }
      }
    },
    [demoMode, loadRealFeedAtCursor, mergeRealPlaces]
  );

  const handleUpdateVisitorSession = useCallback(
    async (next: VisitorSessionSnapshot, options?: { keepGateOpen?: boolean }) => {
      setVisitorSession(next);
      if (!isVisitorRegistered(next)) return;

      if (!demoMode) {
        setAuthConnectionState(next.user?.offlineDegraded ? 'offline-degraded' : 'authenticated');
        setVisitorRemainingCount(null);
        await hydrateCloudAccountState();
      }

      if (options?.keepGateOpen) {
        return;
      }

      const pending = pendingAuthAction;
      setPendingAuthAction(null);
      setRegistrationGate((prev) => ({ ...prev, open: false }));
      await executePendingAuthAction(pending);
    },
    [pendingAuthAction, demoMode, hydrateCloudAccountState, executePendingAuthAction]
  );

  const handleVisitorSessionPropChange = useCallback(
    (next: VisitorSessionSnapshot, options?: { keepGateOpen?: boolean }) => {
      void handleUpdateVisitorSession(next, options);
    },
    [handleUpdateVisitorSession]
  );

  const handleFinishAuthFlow = useCallback(() => {
    const pending = pendingAuthAction;
    setPendingAuthAction(null);
    setRegistrationGate((prev) => ({ ...prev, open: false }));
    void executePendingAuthAction(pending);
  }, [pendingAuthAction, executePendingAuthAction]);

  const handleCloseRegistrationGate = useCallback(() => {
    setRegistrationGate((prev) => ({ ...prev, open: false }));
    setPendingAuthAction(null);
  }, []);

  const handleRetrySessionSync = useCallback(async () => {
    if (demoMode) return;
    setAuthConnectionState('restoring');
    const restored = await restoreRealAuthSession();
    setAuthConnectionState(restored.status);
    if (restored.user) {
      setVisitorSession((prev) => ({
        ...prev,
        authState: 'completed',
        user: restored.user,
        lastError: null,
      }));
      if (restored.status === 'authenticated') {
        await hydrateCloudAccountState();
        showToast('Sesión sincronizada correctamente.');
      } else {
        showToast('No pudimos conectar con el servidor; tu sesión local sigue activa.');
      }
    }
  }, [demoMode, hydrateCloudAccountState, showToast]);

  const handleSignOutReal = useCallback(async () => {
    await signOutRealAuth();
    setAuthConnectionState('signed-out');
    setCloudCollections([]);
    setCloudItems([]);
    setPersonalWorkspacePlanLabel(undefined);
    setReactions((prev) => {
      const next: ReactionsState = {
        ...prev,
        savedPlaceIds: [],
        updatedAt: new Date().toISOString(),
      };
      saveReactionsState(next);
      return next;
    });
    setVisitorSession({
      viewedContentIds: [],
      authState: 'visitor',
      user: null,
      pending: null,
      lastError: null,
    });
    if (!demoMode) {
      await loadRealFeedAtCursor(0, { replaceNav: true });
    }
    setRegistrationGate({ open: true, reason: 'manual', mode: 'login' });
    showToast('Sesión cerrada. Puedes iniciar sesión nuevamente.');
  }, [demoMode, loadRealFeedAtCursor, showToast]);

  const handleChangeSocialPrivacy = useCallback(
    async (patch: { discoverByPhone?: boolean; allowWhatsAppContact?: boolean }) => {
      const next = { ...socialPrivacy, ...patch };
      setSocialPrivacy(next);
      if (demoMode || !visitorRegistered) return;
      const res = await savePersonalPreferencesCloud({ socialPrivacy: next });
      if (!res.ok) {
        setSocialPrivacy(socialPrivacy);
        showToast(res.error?.message || 'No se pudo guardar tu privacidad social.');
        return;
      }
      showToast('Privacidad social actualizada');
    },
    [socialPrivacy, demoMode, visitorRegistered, showToast]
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

  // Early render for isolated editorial video review mode (?test_videos=1)
  if (videoReviewActive) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <VideoReviewView
          onExitReview={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('test_videos');
            window.history.replaceState(null, '', url.toString());
            setVideoReviewActive(false);
          }}
        />
      </Suspense>
    );
  }

  const activeProfilePlace =
    feedPlacesCatalog.find((p) => p.id === selectedPlaceId) || activeFeedPlace || feedPlacesCatalog[0];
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
    mobileScreen === 'profile' ? activeProfilePlace : activeFeedPlace || feedPlacesCatalog[0];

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
                onClick={() => openSearch('', true)}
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
                onClick={() => setVideoReviewActive(true)}
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap text-white/65 hover:text-white"
              >
                Revisión videos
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
            interfacePrefs={interfacePrefs}
            backgroundInert={isFeedPausedByOverlay}
            hasDesktopTopBar={true}
            onSelectTab={handleSelectBottomTab}
            onShortTapAssistant={() => setAssistantSheet({ open: true, mode: 'text' })}
            onLongPressAssistant={() => setAssistantSheet({ open: true, mode: 'voice' })}
            onOpenSearch={() => openSearch('', true)}
            onOpenPreferences={() => setMobileTab('preferencias')}
            onOpenEvidences={() => {
              setSavedSubTabRequest((prev) => ({ tab: 'evidencias', nonce: prev.nonce + 1 }));
              setMobileTab('guardados');
            }}
            onButtonStateChange={setD10ButtonState}
            overlays={
              <>
                <NavigationTutorialOverlay
                  open={tutorialOpen && isFeedActive && !isFeedPausedByOverlay && Boolean(activeFeedPlace)}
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
                  onRequireWhatsApp={() => {
                    setCommentsSheet(null);
                    setRegistrationGate({ open: true, reason: 'comment' });
                  }}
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
                  initialMode={registrationGate.mode}
                  session={visitorSession}
                  onUpdateSession={handleVisitorSessionPropChange}
                  onFinishAuthFlow={handleFinishAuthFlow}
                  onClose={handleCloseRegistrationGate}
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
                      cloudCollections={cloudCollections}
                      cloudItems={cloudItems}
                      onClose={() => setSaveTargetPlaceId(null)}
                      onConfirmSave={handleConfirmSaveDestinations}
                      onCloudCollectionsUpdated={refreshCloudCollections}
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
                        void openProfile(placeId, 'guardados');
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
              !demoMode && !activeFeedPlace ? (
                <div className="flex-1 bg-[#121214] text-white flex flex-col items-center justify-center px-6 py-8 text-center gap-4">
                  <button
                    type="button"
                    onClick={() => openSearch('', true)}
                    className="w-full max-w-[300px] h-10 px-3.5 rounded-full bg-[#1F1F24] border border-white/15 text-white/80 flex items-center gap-2 text-left"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      search
                    </span>
                    <span className="text-[13px] truncate">¿Qué quieres descubrir hoy?</span>
                  </button>

                  {feedLoading ? (
                    <div className="flex flex-col items-center gap-3 py-6">
                      <span className="w-8 h-8 rounded-full border-2 border-white/25 border-t-[#FF4D5A] animate-spin" />
                      <p className="font-body text-[13.5px] text-white/75">
                        Conectando con el feed real de Diezd10…
                      </p>
                    </div>
                  ) : feedError ? (
                    <div className="max-w-[310px] rounded-2xl border border-[#FF4D5A]/40 bg-[#1B1B1F] p-5 space-y-3">
                      <span className="material-symbols-outlined text-[30px] text-[#FF4D5A]">
                        cloud_off
                      </span>
                      <h1 className="font-headline text-[16px] font-bold">
                        Feed pendiente de configuración
                      </h1>
                      <p className="font-body text-[12.5px] text-white/75 leading-snug">
                        {feedError}
                      </p>
                      <div className="flex flex-col gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void loadRealFeedAtCursor(0, { replaceNav: true })}
                          className="w-full py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#BE1F23] text-white text-[13px] font-semibold"
                        >
                          Reintentar conexión
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoReviewActive(true)}
                          className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[12px] font-medium"
                        >
                          Abrir revisión de videos (?test_videos=1)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-[310px] rounded-2xl border border-white/15 bg-[#1B1B1F] p-5 space-y-3">
                      <span className="material-symbols-outlined text-[30px] text-white/70">
                        video_library
                      </span>
                      <h1 className="font-headline text-[16px] font-bold">
                        {feedEmpty
                          ? 'Aún no hay videos publicados en el feed'
                          : 'Feed sin publicaciones activas'}
                      </h1>
                      <p className="font-body text-[12.5px] text-white/75 leading-snug">
                        {feedEmpty
                          ? 'Los 15 borradores iniciales permanecen privados hasta aprobar su reproducción y derechos editoriales.'
                          : 'Prueba refrescar o explora lugares publicados en el buscador.'}
                      </p>
                      <div className="flex flex-col gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void loadRealFeedAtCursor(0, { replaceNav: true })}
                          className="w-full py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#BE1F23] text-white text-[13px] font-semibold"
                        >
                          Actualizar feed
                        </button>
                        <button
                          type="button"
                          onClick={() => openSearch('', false)}
                          className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[12.5px] font-medium"
                        >
                          Buscar lugares publicados
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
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
                  visitorRemaining={
                    visitorRegistered
                      ? null
                      : demoMode
                        ? Math.max(
                            0,
                            FREE_VISITOR_CONTENT_LIMIT - visitorSession.viewedContentIds.length
                          )
                        : visitorRemainingCount
                  }
                  visitorLimit={visitorLimitCount}
                  onDismissVisualIntro={handleDismissVisualIntro}
                  onSwipeUp={() => {
                    void handleSwipeUp();
                  }}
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
                  onOpenProfile={(placeId) => {
                    void openProfile(placeId, 'feed');
                  }}
                  onOpenCompatibility={(place) => {
                    void evaluateCompatibilityOnServer(place);
                    setCompatSheet({ place, variant: 'feed' });
                  }}
                  onOpenExperienceProfiles={() => setProfilesSheetOpen(true)}
                  onShare={handleShare}
                />
              )
            )}

            {mobileTab === 'inicio' && mobileScreen === 'search' && (
              <SearchResultsView
                places={demoMode ? DISCOVERY_PLACES : realSearchResults}
                compatibilityByPlaceId={compatibilityByPlaceId}
                activeProfileName={activeExperienceProfile.name}
                query={searchQuery}
                savedIds={savedIds}
                focusTrigger={searchFocusTrigger}
                searching={!demoMode && searchLoading}
                searchError={!demoMode ? searchError : null}
                isRealBackendMode={!demoMode}
                geoActive={Boolean(searchCoords)}
                onRetrySearch={
                  !demoMode ? () => void executeCloudSearch(searchQuery, searchCoords) : undefined
                }
                onUseNearMe={!demoMode ? handleUseNearMe : undefined}
                onQueryChange={setSearchQuery}
                onBack={() => setMobileScreen('feed')}
                onSelectPlace={(placeId) => {
                  void openProfile(placeId, 'search');
                }}
                onToggleSave={openSaveFlow}
                onOpenCompatibility={(place) => {
                  void evaluateCompatibilityOnServer(place);
                  setCompatSheet({ place, variant: 'feed' });
                }}
                onOpenProfiles={() => setProfilesSheetOpen(true)}
              />
            )}

            {mobileTab === 'inicio' && mobileScreen === 'profile' && (
              activeProfilePlace ? (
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
                  onOpenCompatibility={(place) => {
                    void evaluateCompatibilityOnServer(place);
                    setCompatSheet({ place, variant: 'profile' });
                  }}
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
              ) : (
                <div className="flex-1 bg-[#F7F7F8] flex flex-col items-center justify-center p-6 text-center gap-3">
                  <p className="font-body text-[14px] text-[#52525B]">
                    Selecciona un lugar publicado desde el buscador o feed para ver su perfil.
                  </p>
                  <button
                    type="button"
                    onClick={() => openSearch('', false)}
                    className="px-4 py-2 rounded-xl bg-[#121214] text-white text-[13px] font-semibold"
                  >
                    Ir al buscador
                  </button>
                </div>
              )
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
                  openSearch(demoMode ? '¿Qué puedo hacer este fin de semana en Guanajuato?' : '', false)
                }
              />
            )}

            {mobileTab === 'guardados' && (
              <SavedPlacesView
                places={feedPlacesCatalog}
                compatibilityByPlaceId={compatibilityByPlaceId}
                savedIds={savedIds}
                likedIds={likedIds}
                cloudCollections={cloudCollections}
                cloudItems={cloudItems}
                isRealBackendMode={!demoMode}
                communityVersion={communityVersion}
                currentUsername={visitorSession.user?.username || 'tu.usuario'}
                isRegistered={visitorRegistered}
                initialSubTab={savedSubTabRequest.tab}
                subTabRequestNonce={savedSubTabRequest.nonce}
                onRequireRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'save' })
                }
                onRequireCollaborateRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'collaborate' })
                }
                onSelectPlace={(placeId) => {
                  void openProfile(placeId, 'guardados');
                }}
                onRemoveSaved={(placeId) => {
                  void handleRemoveSavedDirect(placeId);
                }}
                onToggleLike={togglePlaceLike}
                onOpenSaveDestination={openSaveFlow}
                onOpenCompatibility={(place) => {
                  void evaluateCompatibilityOnServer(place);
                  setCompatSheet({ place, variant: 'feed' });
                }}
                onOpenCommunityHub={(tab) => setCommunityHub({ open: true, tab })}
                onExplore={() => {
                  setMobileTab('inicio');
                  setMobileScreen('search');
                }}
                onExploreToSave={() => {
                  setMobileTab('inicio');
                  setMobileScreen('feed');
                }}
                onDataChanged={() => setCommunityVersion((v) => v + 1)}
                onNotify={showToast}
              />
            )}

            {mobileTab === 'perfil' && (
              <UserProfileTabView
                visitorSession={visitorSession}
                authConnectionState={authConnectionState}
                activeProfile={activeExperienceProfile}
                permissions={personalPermissions}
                authorizedAssistants={authorizedAssistants}
                demoPreview={demoPreview}
                savedCount={savedIds.length}
                likedCount={likedIds.length + reactions.likedContentIds.length}
                interfacePrefs={interfacePrefs}
                socialPrivacy={socialPrivacy}
                personalWorkspacePlanLabel={personalWorkspacePlanLabel}
                onChangeSocialPrivacy={(patch) => {
                  void handleChangeSocialPrivacy(patch);
                }}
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
                onOpenLogin={() =>
                  setRegistrationGate({ open: true, reason: 'manual', mode: 'login' })
                }
                onOpenRegistration={() =>
                  setRegistrationGate({ open: true, reason: 'manual', mode: 'register' })
                }
                onOpenRecoveryPassword={() =>
                  setRegistrationGate({ open: true, reason: 'manual', mode: 'recovery' })
                }
                onOpenWhatsAppVerification={() =>
                  setRegistrationGate({ open: true, reason: 'manual', mode: 'register' })
                }
                onRetrySessionSync={() => {
                  void handleRetrySessionSync();
                }}
                onAvatarUpdated={({ avatarUrl, avatarPath }) => {
                  setVisitorSession((prev) =>
                    prev.user
                      ? {
                          ...prev,
                          user: {
                            ...prev.user,
                            avatarUrl,
                            avatarPath: avatarPath ?? undefined,
                          },
                        }
                      : prev
                  );
                }}
                onDisplayNameUpdated={(fullName) => {
                  setVisitorSession((prev) =>
                    prev.user
                      ? {
                          ...prev,
                          user: {
                            ...prev.user,
                            fullName,
                          },
                        }
                      : prev
                  );
                }}
                onEmailUpdated={(email) => {
                  setVisitorSession((prev) =>
                    prev.user
                      ? {
                          ...prev,
                          user: {
                            ...prev.user,
                            email,
                          },
                        }
                      : prev
                  );
                }}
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
                onSignOutReal={() => {
                  void handleSignOutReal();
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
                isSuperAdmin={isVerifiedSuperAdmin}
                onSwitchWorkspace={setWorkspace}
                onNotify={showToast}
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

      {workspace === 'admin' && (
        !visitorRegistered ? (
          <div className="flex-1 bg-[#F7F7F8] flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border border-[#E8E8EC] p-6 shadow-sm text-center space-y-4">
              <h1 className="font-headline text-[19px] font-bold text-[#202024]">
                D10 Admin · Sesión requerida
              </h1>
              <p className="font-body text-[13px] text-[#5E5E66]">
                Inicia sesión con tu cuenta autorizada de superadministrador para acceder al panel operativo de Diezd10.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setWorkspace('mobile');
                    setMobileTab('perfil');
                    setRegistrationGate({ open: true, reason: 'manual', mode: 'login' });
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-semibold hover:bg-[#BE1F23]"
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.location.pathname === '/admin') {
                      window.history.replaceState(null, '', '/');
                    }
                    setWorkspace('mobile');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#E8E8EC] text-[#202024] text-[13px] font-semibold"
                >
                  Volver a App
                </button>
              </div>
            </div>
          </div>
        ) : adminCheckStatus === 'checking' || adminCheckStatus === 'idle' ? (
          <div className="flex-1 bg-[#F7F7F8] flex flex-col items-center justify-center p-6 gap-3">
            <span className="w-8 h-8 rounded-full border-2 border-[#E4E4E7] border-t-[#FF4D5A] animate-spin" />
            <p className="font-body text-[13.5px] text-[#5E5E66]">
              Verificando permisos de superadministrador…
            </p>
          </div>
        ) : !isVerifiedSuperAdmin ? (
          <div className="flex-1 bg-[#F7F7F8] flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border border-[#FECACA] p-6 shadow-sm text-center space-y-4">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#BE1F23]">
                HTTP 403 · Acceso restringido
              </p>
              <h1 className="font-headline text-[19px] font-bold text-[#202024]">
                Sin permisos de Superadministrador
              </h1>
              <p className="font-body text-[13px] text-[#5E5E66]">
                Tu sesión actual no pertenece a <code>private.d10_superadmins</code> ni a la lista autorizada en el Gateway.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (window.location.pathname === '/admin') {
                    window.history.replaceState(null, '', '/');
                  }
                  setWorkspace('mobile');
                }}
                className="px-4 py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold"
              >
                Volver a App Diezd10
              </button>
            </div>
          </div>
        ) : (
          <Suspense fallback={<LazyFallback />}>
            <AdminDashboard
              onBackToApp={() => {
                if (window.location.pathname === '/admin') {
                  window.history.replaceState(null, '', '/');
                }
                setWorkspace('mobile');
              }}
            />
          </Suspense>
        )
      )}
    </div>
  );
}
