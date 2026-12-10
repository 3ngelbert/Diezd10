import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWhatsAppActivationPayload,
  checkUsernameAvailability,
  checkUsernameAvailabilityRemote,
  completeWhatsAppAuth,
  createActivationReference,
  getInMemoryWhatsAppUrl,
  isDemoPreviewMode,
  PendingWhatsAppRegistration,
  pollWhatsAppStatus,
  resendEmailVerification,
  resetPasswordWithEmail,
  restoreRealAuthSession,
  sanitizeUsername,
  serverSessionToRegisteredUser,
  signInWithEmail,
  signUpWithEmail,
  startWhatsAppAuth,
  validateWhatsAppNumber,
  VisitorSessionSnapshot,
  WhatsAppAuthState,
} from '../../services/visitorAuthService';

export type RegistrationGateReason =
  | 'content-limit'
  | 'save'
  | 'comment'
  | 'collaborate'
  | 'manual';

export type AuthModeTab = 'login' | 'register';
type AuthChannelTab = 'whatsapp' | 'email';
type EmailSubMode = 'login' | 'signup' | 'forgot' | 'verify-pending';

interface RegistrationGateSheetProps {
  open: boolean;
  reason: RegistrationGateReason;
  initialMode?: AuthModeTab;
  session: VisitorSessionSnapshot;
  onUpdateSession: (next: VisitorSessionSnapshot) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const STATE_LABELS: Record<WhatsAppAuthState, string> = {
  visitor: 'Acceso a Diezd10',
  initiated: 'Iniciando verificación',
  'awaiting-whatsapp': 'Esperando mensaje de WhatsApp',
  'identity-confirmed': 'WhatsApp confirmado',
  'establishing-session': 'Completando autenticación',
  'creating-profile': 'Creando perfil',
  completed: 'Sesión iniciada',
  expired: 'Verificación expirada',
  error: 'Error de autenticación',
};

const COUNTRY_PREFIXES = [
  { code: '+52', label: 'México (+52)' },
  { code: '+1', label: 'EE. UU. / Canadá (+1)' },
  { code: '+34', label: 'España (+34)' },
  { code: '+57', label: 'Colombia (+57)' },
  { code: '+54', label: 'Argentina (+54)' },
  { code: '+56', label: 'Chile (+56)' },
  { code: '+51', label: 'Perú (+51)' },
];

const REASON_COPY: Record<
  RegistrationGateReason,
  { title: string; subtitle: string }
> = {
  'content-limit': {
    title: 'Continúa descubriendo Diezd10',
    subtitle:
      'Confirma tu cuenta gratuita por WhatsApp o inicia sesión con correo para seguir explorando, guardar favoritos y usar tus preferencias.',
  },
  save: {
    title: 'Inicia sesión para guardar lugares',
    subtitle: 'Guarda rutas, negocios y eventos compatibles en tu biblioteca personal.',
  },
  comment: {
    title: 'Confirma tu identidad para comentar',
    subtitle: 'Comparte experiencias reales y datos de accesibilidad con la comunidad Diezd10.',
  },
  collaborate: {
    title: 'Confirma tu cuenta para colaborar',
    subtitle: 'Envía evidencias y aportaciones comunitarias sobre accesibilidad y servicios.',
  },
  manual: {
    title: 'Tu cuenta Diezd10',
    subtitle: 'Accede con WhatsApp (verificación completa) o con correo electrónico.',
  },
};

export const RegistrationGateSheet: React.FC<RegistrationGateSheetProps> = ({
  open,
  reason,
  initialMode,
  session,
  onUpdateSession,
  onClose,
  onNotify,
}) => {
  const demoMode = isDemoPreviewMode();
  const [authMode, setAuthMode] = useState<AuthModeTab>(
    initialMode || (session.pending?.authIntent === 'login' ? 'login' : 'register')
  );
  const [authTab, setAuthTab] = useState<AuthChannelTab>('whatsapp');

  // WhatsApp form state
  const [fullName, setFullName] = useState(session.pending?.fullName || '');
  const [countryPrefix, setCountryPrefix] = useState('+52');
  const [whatsappNumber, setWhatsappNumber] = useState(
    session.pending?.whatsappNumber || ''
  );
  const [username, setUsername] = useState(session.pending?.username || '');
  const [remoteUserStatus, setRemoteUserStatus] = useState<{
    checking: boolean;
    available: boolean;
    message: string;
  } | null>(null);

  // Email form state
  const [emailSubMode, setEmailSubMode] = useState<EmailSubMode>(
    (initialMode || 'register') === 'login' ? 'login' : 'signup'
  );
  const [emailFullName, setEmailFullName] = useState('');
  const [emailUsername, setEmailUsername] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [emailPassword, setEmailPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [pollNotice, setPollNotice] = useState<string | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const transitionTimersRef = useRef<number[]>([]);
  const completingChallengeRef = useRef<string | null>(null);
  const isPollingRef = useRef(false);
  const pollErrorCountRef = useRef(0);

  // Keep latest props in refs so polling & completion callbacks never tear down on parent re-renders
  const sessionRef = useRef(session);
  const onUpdateSessionRef = useRef(onUpdateSession);
  const onCloseRef = useRef(onClose);
  const onNotifyRef = useRef(onNotify);
  sessionRef.current = session;
  onUpdateSessionRef.current = onUpdateSession;
  onCloseRef.current = onClose;
  onNotifyRef.current = onNotify;

  const clearTimers = useCallback(() => {
    transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
    transitionTimersRef.current = [];
  }, []);

  useEffect(() => {
    if (!open) {
      clearTimers();
      setPollNotice(null);
      pollErrorCountRef.current = 0;
      return;
    }
    setFormError(null);
    setEmailNotice(null);
    const pendingSnap = sessionRef.current.pending;
    if (pendingSnap) {
      if (pendingSnap.fullName) setFullName((prev) => prev || pendingSnap.fullName);
      if (pendingSnap.username) setUsername((prev) => prev || pendingSnap.username);
      if (pendingSnap.authIntent === 'login') {
        setAuthMode('login');
        setEmailSubMode('login');
      } else if (pendingSnap.authIntent === 'signup') {
        setAuthMode('register');
        setEmailSubMode('signup');
      }
    } else if (initialMode) {
      setAuthMode(initialMode);
      setEmailSubMode(initialMode === 'login' ? 'login' : 'signup');
    }
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, initialMode, clearTimers]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const usernameCheck = useMemo(() => checkUsernameAvailability(username), [username]);

  // Debounced server check for username availability when signup form is shown
  useEffect(() => {
    if (!open || demoMode || authTab !== 'whatsapp' || authMode !== 'register') return;
    if (!usernameCheck.valid || !usernameCheck.available) {
      setRemoteUserStatus(null);
      return;
    }

    let cancelled = false;
    setRemoteUserStatus({
      checking: true,
      available: true,
      message: 'Comprobando disponibilidad…',
    });

    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailabilityRemote(usernameCheck.normalized);
      if (cancelled) return;
      setRemoteUserStatus({
        checking: false,
        available: res.available,
        message: res.message,
      });
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, demoMode, authTab, usernameCheck.normalized, usernameCheck.valid, usernameCheck.available]);

  const finishRealWhatsAppSession = useCallback(
    async (challengeId: string, pendingSnapshot: PendingWhatsAppRegistration) => {
      if (completingChallengeRef.current === challengeId) return;
      completingChallengeRef.current = challengeId;
      clearTimers();
      setPollNotice(null);

      onUpdateSessionRef.current({
        ...sessionRef.current,
        authState: 'identity-confirmed',
        pending: pendingSnapshot,
        lastError: null,
      });

      const establishingTimer = window.setTimeout(() => {
        if (completingChallengeRef.current !== challengeId) return;
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'establishing-session',
          pending: pendingSnapshot,
          lastError: null,
        });
      }, 250);
      const creatingProfileTimer = window.setTimeout(() => {
        if (completingChallengeRef.current !== challengeId) return;
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'creating-profile',
          pending: pendingSnapshot,
          lastError: null,
        });
      }, 1500);
      transitionTimersRef.current.push(establishingTimer, creatingProfileTimer);

      const res = await completeWhatsAppAuth(challengeId);
      window.clearTimeout(establishingTimer);
      window.clearTimeout(creatingProfileTimer);

      if (!res.ok || !res.data) {
        completingChallengeRef.current = null;
        const errCode = res.error?.code || null;
        setLastErrorCode(errCode);
        const msg =
          res.error?.message ||
          'No se pudo establecer la sesión en Supabase después de confirmar WhatsApp.';
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: errCode === 'CHALLENGE_EXPIRED' ? 'expired' : 'error',
          pending: errCode === 'ACCOUNT_NOT_FOUND' ? null : pendingSnapshot,
          lastError: msg,
        });
        return;
      }

      setLastErrorCode(null);
      onUpdateSessionRef.current({
        ...sessionRef.current,
        authState: 'creating-profile',
        pending: pendingSnapshot,
        lastError: null,
      });

      const hydrated = await restoreRealAuthSession();
      const user =
        hydrated.user ||
        serverSessionToRegisteredUser(
          {
            authenticated: true,
            userId: res.data.session.user.id,
            email: null,
            emailVerified: false,
            whatsappVerified: true,
            profile: res.data.profile,
            socialProfile: res.data.socialProfile,
            personalWorkspace: res.data.personalWorkspaceId
              ? {
                  workspace_id: res.data.personalWorkspaceId,
                  plan_code: 'personal_free',
                  status: 'active',
                }
              : null,
          },
          pendingSnapshot.fullName || undefined
        );

      completingChallengeRef.current = null;
      onUpdateSessionRef.current({
        viewedContentIds: sessionRef.current.viewedContentIds,
        authState: 'completed',
        user,
        pending: null,
        lastError: null,
      });
      onNotifyRef.current?.(
        user?.username
          ? `Bienvenido @${user.username}. Sesión verificada por WhatsApp.`
          : 'Sesión verificada por WhatsApp.'
      );
    },
    [clearTimers]
  );

  const checkPendingStatusOnce = useCallback(async () => {
    const activeSession = sessionRef.current;
    const pending = activeSession.pending;
    if (
      demoMode ||
      !pending?.challengeId ||
      activeSession.authState !== 'awaiting-whatsapp' ||
      isPollingRef.current ||
      completingChallengeRef.current === pending.challengeId
    ) {
      return;
    }

    isPollingRef.current = true;
    try {
      const statusRes = await pollWhatsAppStatus(pending.challengeId);
      if (!statusRes.ok || !statusRes.data) {
        pollErrorCountRef.current += 1;
        if (statusRes.status === 400 || statusRes.status === 403 || statusRes.status === 404) {
          onUpdateSessionRef.current({
            ...sessionRef.current,
            authState: 'error',
            lastError:
              statusRes.error?.message ||
              'No se pudo validar el estado de tu verificación en el servidor.',
          });
          return;
        }
        if (pollErrorCountRef.current >= 2) {
          setPollNotice(
            statusRes.error?.message ||
              'Conexión intermitente al comprobar WhatsApp. Seguimos reintentando automáticamente…'
          );
        }
        return;
      }

      pollErrorCountRef.current = 0;
      setPollNotice(null);

      const st = statusRes.data.status;
      if (st === 'confirmed') {
        await finishRealWhatsAppSession(pending.challengeId, pending);
      } else if (st === 'expired') {
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'expired',
          lastError: 'El código de verificación expiró (10 minutos). Genera un nuevo enlace.',
        });
      } else if (st === 'invalid' || st === 'consumed') {
        const message =
          st === 'consumed'
            ? 'Este enlace ya fue utilizado.'
            : statusRes.data.reason === 'BROWSER_COOKIE_MISSING'
              ? 'No se conservó la cookie de verificación en este navegador (posible bloqueo de cookies o pestaña privada). Genera un nuevo enlace para continuar.'
              : 'No pudimos validar esta solicitud desde este navegador. Inicia nuevamente.';
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'error',
          lastError: message,
        });
      }
    } finally {
      isPollingRef.current = false;
    }
  }, [demoMode, finishRealWhatsAppSession]);

  // Automatic poll + instant re-check when returning from WhatsApp app (focus / visibilitychange / pageshow)
  useEffect(() => {
    if (
      !open ||
      demoMode ||
      session.authState !== 'awaiting-whatsapp' ||
      !session.pending?.challengeId
    ) {
      return;
    }

    void checkPendingStatusOnce();

    const intervalId = window.setInterval(() => {
      void checkPendingStatusOnce();
    }, 3000);

    const onReturnFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkPendingStatusOnce();
      }
    };

    window.addEventListener('focus', onReturnFocus);
    window.addEventListener('pageshow', onReturnFocus);
    document.addEventListener('visibilitychange', onReturnFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onReturnFocus);
      window.removeEventListener('pageshow', onReturnFocus);
      document.removeEventListener('visibilitychange', onReturnFocus);
    };
  }, [open, demoMode, session.authState, session.pending?.challengeId, checkPendingStatusOnce]);

  if (!open) return null;

  const reasonText = REASON_COPY[reason];
  const currentState = session.authState;
  const pending = session.pending;

  const handleSwitchAuthMode = (nextMode: AuthModeTab) => {
    const busyTransition =
      currentState === 'initiated' ||
      currentState === 'identity-confirmed' ||
      currentState === 'establishing-session' ||
      currentState === 'creating-profile';
    if (busyTransition) return;

    setAuthMode(nextMode);
    setEmailSubMode(nextMode === 'login' ? 'login' : 'signup');
    setFormError(null);
    setEmailNotice(null);
    setLastErrorCode(null);

    if (
      currentState === 'awaiting-whatsapp' ||
      currentState === 'error' ||
      currentState === 'expired'
    ) {
      clearTimers();
      completingChallengeRef.current = null;
      onUpdateSession({
        ...session,
        authState: 'visitor',
        pending: null,
        lastError: null,
      });
    }
  };

  const handleStartActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLastErrorCode(null);

    const isLoginIntent = authMode === 'login';

    if (!isLoginIntent && fullName.trim().length < 2) {
      setFormError('Ingresa tu nombre completo.');
      return;
    }

    const combinedNumber = whatsappNumber.trim().startsWith('+')
      ? whatsappNumber.trim()
      : `${countryPrefix}${whatsappNumber.replace(/\D/g, '')}`;
    const phoneValidation = validateWhatsAppNumber(combinedNumber);
    if (!phoneValidation.valid) {
      setFormError(phoneValidation.message || 'Número de WhatsApp inválido.');
      return;
    }

    if (!isLoginIntent) {
      if (!usernameCheck.valid || !usernameCheck.available) {
        setFormError(usernameCheck.message);
        return;
      }
      if (remoteUserStatus && !remoteUserStatus.available) {
        setFormError(remoteUserStatus.message);
        return;
      }
    }

    if (demoMode) {
      const demoUser = isLoginIntent ? 'explorador.demo' : usernameCheck.normalized;
      const demoName = isLoginIntent ? 'Explorador Demo' : fullName.trim();
      const referenceCode = createActivationReference();
      const { prefilledMessage, whatsappUrl } = buildWhatsAppActivationPayload({
        fullName: demoName,
        username: demoUser,
        referenceCode,
      });

      const nextPending: PendingWhatsAppRegistration = {
        authIntent: isLoginIntent ? 'login' : 'signup',
        fullName: demoName,
        whatsappNumber: phoneValidation.cleaned,
        username: demoUser,
        referenceCode,
        startedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        whatsappUrl,
        prefilledMessage,
      };

      onUpdateSession({
        ...session,
        authState: 'awaiting-whatsapp',
        pending: nextPending,
        lastError: null,
      });
      return;
    }

    // Real WhatsApp Option A flow via /api/auth/whatsapp/start
    setBusy(true);
    onUpdateSession({
      ...session,
      authState: 'initiated',
      lastError: null,
    });

    const startRes = await startWhatsAppAuth(
      isLoginIntent
        ? {
            intent: 'login',
            phone: phoneValidation.cleaned,
          }
        : {
            intent: 'signup',
            fullName: fullName.trim(),
            phone: phoneValidation.cleaned,
            username: usernameCheck.normalized,
          }
    );
    setBusy(false);

    if (!startRes.ok || !startRes.data) {
      setLastErrorCode(startRes.error?.code || null);
      onUpdateSession({
        ...session,
        authState: 'error',
        lastError:
          startRes.error?.message ||
          'No se pudo iniciar la verificación por WhatsApp.',
      });
      return;
    }

    const nextPending: PendingWhatsAppRegistration = {
      challengeId: startRes.data.challengeId,
      authIntent: startRes.data.intent || (isLoginIntent ? 'login' : 'signup'),
      fullName: isLoginIntent ? '' : fullName.trim(),
      whatsappNumber: phoneValidation.cleaned,
      normalizedPhoneMasked: startRes.data.normalizedPhoneMasked,
      username: startRes.data.username || '',
      startedAt: new Date().toISOString(),
      expiresAt: startRes.data.expiresAt,
      whatsappUrl: startRes.data.whatsappUrl,
    };

    onUpdateSession({
      ...session,
      authState: 'awaiting-whatsapp',
      pending: nextPending,
      lastError: null,
    });
  };

  const handleConfirmWhatsAppDemo = () => {
    if (!demoMode || !pending) return;
    clearTimers();
    onUpdateSession({
      viewedContentIds: session.viewedContentIds,
      authState: 'completed',
      user: {
        id: `demo-user-${pending.username}`,
        fullName: pending.fullName,
        whatsappNumber: pending.whatsappNumber,
        username: pending.username,
        whatsappVerified: true,
        registeredAt: new Date().toISOString(),
        authMode: 'demo-decoupled',
      },
      pending: null,
      lastError: null,
    });
    onNotify?.(`Bienvenido @${pending.username}. Modo demo activo.`);
  };

  const handleRetryFromForm = () => {
    clearTimers();
    completingChallengeRef.current = null;
    setLastErrorCode(null);
    onUpdateSession({
      ...session,
      authState: 'visitor',
      pending: null,
      lastError: null,
    });
  };

  const handleManualCheckWhatsApp = async () => {
    if (!pending?.challengeId) return;
    setBusy(true);
    await checkPendingStatusOnce();
    setBusy(false);
  };

  const handleRetryCompleteSession = async () => {
    if (!pending?.challengeId) return;
    await finishRealWhatsAppSession(pending.challengeId, pending);
  };

  const effectiveWhatsappUrl =
    pending?.whatsappUrl || getInMemoryWhatsAppUrl(pending?.challengeId) || '';

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setEmailNotice(null);

    if (!emailAddress.trim().includes('@')) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }

    if (emailSubMode === 'forgot') {
      setBusy(true);
      const res = await resetPasswordWithEmail(emailAddress);
      setBusy(false);
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      setEmailNotice(res.message);
      return;
    }

    if (emailPassword.length < 6) {
      setFormError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (emailSubMode === 'signup') {
      if (emailFullName.trim().length < 2) {
        setFormError('Ingresa tu nombre completo.');
        return;
      }
      setBusy(true);
      const res = await signUpWithEmail({
        fullName: emailFullName,
        email: emailAddress,
        password: emailPassword,
        username: emailUsername,
      });
      setBusy(false);
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      if (res.needsEmailVerification) {
        setEmailSubMode('verify-pending');
        setEmailNotice(res.message);
        return;
      }
      const hydrated = await restoreRealAuthSession();
      if (hydrated.user) {
        onUpdateSession({
          viewedContentIds: session.viewedContentIds,
          authState: 'completed',
          user: hydrated.user,
          pending: null,
          lastError: null,
        });
        onNotify?.('Sesión con correo electrónico iniciada.');
      }
      return;
    }

    // Login mode
    setBusy(true);
    const res = await signInWithEmail({
      email: emailAddress,
      password: emailPassword,
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      if (res.emailUnconfirmed) {
        setEmailSubMode('verify-pending');
      }
      return;
    }

    const hydrated = await restoreRealAuthSession();
    if (hydrated.user) {
      onUpdateSession({
        viewedContentIds: session.viewedContentIds,
        authState: 'completed',
        user: hydrated.user,
        pending: null,
        lastError: null,
      });
      onNotify?.('Sesión iniciada correctamente.');
    }
  };

  const handleResendEmail = async () => {
    if (!emailAddress.trim()) return;
    setBusy(true);
    const res = await resendEmailVerification(emailAddress);
    setBusy(false);
    if (res.ok) {
      setEmailNotice(res.message);
      setFormError(null);
    } else {
      setFormError(res.message);
    }
  };

  const handleCheckConfirmedEmail = async () => {
    setFormError(null);
    setBusy(true);
    if (emailPassword.length >= 6) {
      const loginRes = await signInWithEmail({
        email: emailAddress,
        password: emailPassword,
      });
      if (!loginRes.ok) {
        setBusy(false);
        setFormError(loginRes.message);
        return;
      }
    }
    const hydrated = await restoreRealAuthSession();
    setBusy(false);
    if (hydrated.user) {
      onUpdateSession({
        viewedContentIds: session.viewedContentIds,
        authState: 'completed',
        user: hydrated.user,
        pending: null,
        lastError: null,
      });
      onNotify?.('Correo verificado. Sesión activa.');
    } else {
      setFormError(
        'Aún no detectamos tu correo confirmado. Haz clic en el enlace enviado a tu correo o inicia sesión aquí.'
      );
    }
  };

  const showWhatsAppForm =
    currentState === 'visitor' ||
    currentState === 'expired' ||
    currentState === 'error';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-registration-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold text-[#BE1F23]">
              {STATE_LABELS[currentState]}
            </p>
            <h2
              id="d10-registration-title"
              className="font-headline text-[18px] font-extrabold text-[#121214] leading-tight mt-0.5"
            >
              {reasonText.title}
            </h2>
            <p className="font-body text-[12.5px] text-[#5E5E66] mt-1">
              {reasonText.subtitle}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar registro"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {demoMode && (
            <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 px-3 py-2 text-[11.5px] text-[#92400E]">
              Modo DEMO local activo (?demo=1). Las sesiones generadas aquí son locales.
            </div>
          )}

          {currentState !== 'completed' && (
            <div className="space-y-2.5">
              <div
                role="tablist"
                aria-label="Modo de acceso"
                className="grid grid-cols-2 gap-1.5 bg-[#F7F7F8] p-1 rounded-xl border border-[#E4E4E7]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => handleSwitchAuthMode('login')}
                  className={`py-2 px-2 rounded-lg text-[13px] font-bold transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#FF4D5A] text-white shadow-xs'
                      : 'text-[#52525B] hover:bg-white'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  onClick={() => handleSwitchAuthMode('register')}
                  className={`py-2 px-2 rounded-lg text-[13px] font-bold transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#FF4D5A] text-white shadow-xs'
                      : 'text-[#52525B] hover:bg-white'
                  }`}
                >
                  Registrarse
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Método de acceso"
                className="grid grid-cols-2 gap-1.5 bg-[#F7F7F8] p-1 rounded-xl border border-[#E4E4E7]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'whatsapp'}
                  onClick={() => {
                    setAuthTab('whatsapp');
                    setFormError(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-[12.5px] font-semibold transition-colors ${
                    authTab === 'whatsapp'
                      ? 'bg-[#128C7E] text-white'
                      : 'text-[#52525B] hover:bg-white'
                  }`}
                >
                  Continuar con WhatsApp
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'email'}
                  onClick={() => {
                    setAuthTab('email');
                    setFormError(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-[12.5px] font-semibold transition-colors ${
                    authTab === 'email'
                      ? 'bg-[#121214] text-white'
                      : 'text-[#52525B] hover:bg-white'
                  }`}
                >
                  Correo electrónico
                </button>
              </div>
            </div>
          )}

          {authTab === 'whatsapp' && currentState !== 'completed' && (
            <>
              {currentState === 'expired' && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3 space-y-1.5"
                >
                  <p className="font-headline text-[13.5px] font-bold text-[#92400E]">
                    Solicitud vencida
                  </p>
                  <p className="font-body text-[12.5px] text-[#92400E]">
                    {session.lastError ||
                      'El código de activación expiró. Genera una nueva solicitud para continuar.'}
                  </p>
                </div>
              )}

              {currentState === 'error' && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 p-3 space-y-2"
                >
                  <p className="font-headline text-[13.5px] font-bold text-[#991B1B]">
                    {lastErrorCode === 'ACCOUNT_NOT_FOUND'
                      ? 'No encontramos una cuenta con ese número'
                      : 'No se pudo completar la verificación'}
                  </p>
                  <p className="font-body text-[12.5px] text-[#991B1B]">
                    {session.lastError ||
                      'Revisa tus datos o configuración e inténtalo de nuevo.'}
                  </p>
                  {lastErrorCode === 'ACCOUNT_NOT_FOUND' ? (
                    <button
                      type="button"
                      onClick={() => handleSwitchAuthMode('register')}
                      className="px-3 py-1.5 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold hover:bg-[#BE1F23]"
                    >
                      Crear cuenta en Registrarse
                    </button>
                  ) : (
                    pending?.challengeId &&
                    !session.lastError?.includes('utilizado') &&
                    !session.lastError?.includes('cookie') &&
                    !session.lastError?.includes('mismo navegador') && (
                      <button
                        type="button"
                        onClick={() => void handleRetryCompleteSession()}
                        className="px-3 py-1.5 rounded-lg bg-[#991B1B] text-white text-[12px] font-semibold hover:bg-[#7F1D1D]"
                      >
                        Reintentar iniciar sesión
                      </button>
                    )
                  )}
                </div>
              )}

              {showWhatsAppForm && (
                <form onSubmit={handleStartActivation} className="space-y-3">
                  {authMode === 'login' ? (
                    <p className="font-body text-[12.5px] text-[#5E5E66]">
                      Ingresa tu número de WhatsApp para confirmar tu acceso sin volver a capturar tu nombre ni tu @usuario.
                    </p>
                  ) : (
                    <div>
                      <label
                        htmlFor="reg-fullname"
                        className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                      >
                        Nombre
                      </label>
                      <input
                        id="reg-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="reg-whatsapp"
                      className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                    >
                      País y número de WhatsApp
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Prefijo de país"
                        value={countryPrefix}
                        onChange={(e) => setCountryPrefix(e.target.value)}
                        className="w-[140px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2.5 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                      >
                        {COUNTRY_PREFIXES.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <input
                        id="reg-whatsapp"
                        type="tel"
                        required
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="473 123 4567"
                        className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                      />
                    </div>
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label
                        htmlFor="reg-username"
                        className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                      >
                        Nombre de usuario único
                      </label>
                      <div className="flex items-center rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 focus-within:border-[#FF4D5A]">
                        <span className="font-mono text-[14px] text-[#52525B] mr-1">@</span>
                        <input
                          id="reg-username"
                          type="text"
                          required
                          value={username}
                          onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                          placeholder="explorador.gto"
                          className="w-full bg-transparent py-2.5 text-[14px] text-[#121214] focus:outline-none"
                        />
                      </div>
                      {username.length > 0 && (
                        <p
                          className={`mt-1 font-body text-[12px] font-semibold ${
                            !usernameCheck.valid ||
                            (remoteUserStatus && !remoteUserStatus.available)
                              ? 'text-[#BE1F23]'
                              : 'text-[#065F46]'
                          }`}
                        >
                          {!usernameCheck.valid
                            ? usernameCheck.message
                            : remoteUserStatus?.message || usernameCheck.message}
                        </p>
                      )}
                    </div>
                  )}

                  {formError && (
                    <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-xl bg-[#128C7E] text-white font-body text-[14px] font-semibold hover:bg-[#0F766E] disabled:opacity-55 transition-colors"
                  >
                    {busy
                      ? 'Generando enlace…'
                      : authMode === 'login'
                        ? 'Iniciar sesión con WhatsApp'
                        : 'Continuar con WhatsApp'}
                  </button>
                </form>
              )}

              {currentState === 'initiated' && (
                <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 text-center space-y-2">
                  <p className="font-headline text-[15px] font-bold text-[#121214]">
                    Preparando verificación por WhatsApp…
                  </p>
                  <p className="font-body text-[12.5px] text-[#5E5E66]">
                    Estamos registrando tu solicitud de forma segura.
                  </p>
                </div>
              )}

              {currentState === 'awaiting-whatsapp' && pending && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-[14px] font-bold text-[#121214]">
                        {effectiveWhatsappUrl
                          ? 'Envía el mensaje en WhatsApp'
                          : 'Verificación pendiente en curso'}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#065F46] bg-[#ECFDF5] px-2 py-0.5 rounded">
                        {pending.username
                          ? `@${pending.username}`
                          : pending.authIntent === 'login'
                            ? 'Inicio de sesión'
                            : 'Verificación'}
                      </span>
                    </div>
                    {effectiveWhatsappUrl ? (
                      <>
                        <p className="font-body text-[12.5px] text-[#5E5E66]">
                          Toca el botón verde para abrir WhatsApp desde tu número{' '}
                          <strong>{pending.normalizedPhoneMasked || pending.whatsappNumber}</strong> y envía el mensaje preparado sin modificar el código.
                        </p>

                        <a
                          href={effectiveWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-3 px-4 rounded-xl bg-[#128C7E] text-white font-body text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0F766E]"
                        >
                          <span>Abrir WhatsApp y enviar mensaje</span>
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            open_in_new
                          </span>
                        </a>
                      </>
                    ) : (
                      <p className="font-body text-[12.5px] text-[#5E5E66]">
                        Recuperamos tu verificación pendiente para{' '}
                        <strong>
                          {pending.normalizedPhoneMasked ||
                            (pending.username ? `@${pending.username}` : 'tu cuenta')}
                        </strong>
                        . Si ya enviaste el mensaje en WhatsApp, espera unos segundos o toca «Comprobar verificación». Si aún no lo envías, genera un enlace nuevo.
                      </p>
                    )}

                    {pollNotice && (
                      <p className="font-body text-[11.5px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/30 rounded-lg px-2.5 py-1.5">
                        {pollNotice}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleManualCheckWhatsApp}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-white border border-[#E4E4E7] text-[#121214] font-body text-[12.5px] font-semibold hover:bg-[#F7F7F8] disabled:opacity-50"
                      >
                        {busy ? 'Comprobando…' : 'Comprobar verificación'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRetryFromForm}
                        className="py-2.5 px-3 rounded-xl text-[12px] font-semibold text-[#52525B] hover:bg-white"
                      >
                        {effectiveWhatsappUrl ? 'Editar número' : 'Nuevo enlace'}
                      </button>
                    </div>
                  </div>

                  {demoMode && (
                    <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-3.5 space-y-2">
                      <p className="font-headline text-[12px] font-bold text-[#121214]">
                        Controles de simulación (?demo=1)
                      </p>
                      <button
                        type="button"
                        onClick={handleConfirmWhatsAppDemo}
                        className="px-3 py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                      >
                        Simular confirmación local
                      </button>
                    </div>
                  )}
                </div>
              )}

              {(currentState === 'identity-confirmed' ||
                currentState === 'establishing-session' ||
                currentState === 'creating-profile') && (
                <div className="rounded-2xl border border-[#ECFDF5] bg-[#ECFDF5] p-4 text-center space-y-1.5">
                  <p className="font-headline text-[15px] font-bold text-[#065F46]">
                    {currentState === 'creating-profile' && authMode === 'login'
                      ? 'Recuperando perfil'
                      : STATE_LABELS[currentState]}
                  </p>
                  <p className="font-body text-[12.5px] text-[#065F46]">
                    {currentState === 'identity-confirmed'
                      ? 'Confirmación recibida. Preparando tu sesión en Supabase…'
                      : currentState === 'establishing-session'
                        ? 'Completando autenticación segura con Supabase Auth…'
                        : authMode === 'login'
                          ? 'Verificando y recuperando tu perfil Diezd10…'
                          : 'Creando y verificando tu perfil Diezd10…'}
                  </p>
                </div>
              )}
            </>
          )}

          {authTab === 'email' && currentState !== 'completed' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] p-2.5 text-[11.5px] text-[#52525B]">
                Con correo electrónico puedes iniciar sesión y explorar sin límite de vistas. Para comentar o crear colecciones comunitarias se requiere además confirmar tu WhatsApp.
              </div>

              {emailSubMode !== 'verify-pending' && (
                <div className="flex gap-1.5 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSubMode('login');
                      setFormError(null);
                      setEmailNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      emailSubMode === 'login'
                        ? 'bg-[#FFF0F1] text-[#BE1F23]'
                        : 'text-[#52525B] hover:bg-[#F7F7F8]'
                    }`}
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSubMode('signup');
                      setFormError(null);
                      setEmailNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      emailSubMode === 'signup'
                        ? 'bg-[#FFF0F1] text-[#BE1F23]'
                        : 'text-[#52525B] hover:bg-[#F7F7F8]'
                    }`}
                  >
                    Crear cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSubMode('forgot');
                      setFormError(null);
                      setEmailNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      emailSubMode === 'forgot'
                        ? 'bg-[#FFF0F1] text-[#BE1F23]'
                        : 'text-[#52525B] hover:bg-[#F7F7F8]'
                    }`}
                  >
                    Recuperar
                  </button>
                </div>
              )}

              {emailNotice && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#065F46]/20 p-3 text-[12.5px] text-[#065F46]">
                  {emailNotice}
                </div>
              )}

              {emailSubMode === 'verify-pending' ? (
                <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 space-y-3">
                  <h3 className="font-headline text-[14.5px] font-bold text-[#121214]">
                    Confirma tu correo electrónico
                  </h3>
                  <p className="font-body text-[12.5px] text-[#5E5E66]">
                    Enviamos un enlace de verificación a <strong>{emailAddress}</strong>.
                  </p>
                  {formError && (
                    <p role="alert" className="font-body text-[12px] font-semibold text-[#BE1F23]">
                      {formError}
                    </p>
                  )}
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCheckConfirmedEmail}
                      className="w-full py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold"
                    >
                      Ya confirmé mi correo
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendEmail}
                      className="w-full py-2 rounded-xl bg-white border border-[#E4E4E7] text-[#121214] text-[12.5px] font-semibold"
                    >
                      Reenviar correo de verificación
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailSubMode('login')}
                      className="text-[12px] font-semibold text-[#52525B] hover:underline"
                    >
                      Volver al formulario
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  {emailSubMode === 'signup' && (
                    <>
                      <div>
                        <label
                          htmlFor="email-fullname"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Nombre
                        </label>
                        <input
                          id="email-fullname"
                          type="text"
                          required
                          value={emailFullName}
                          onChange={(e) => setEmailFullName(e.target.value)}
                          placeholder="Tu nombre"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="email-username"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Usuario deseado (opcional)
                        </label>
                        <input
                          id="email-username"
                          type="text"
                          value={emailUsername}
                          onChange={(e) => setEmailUsername(sanitizeUsername(e.target.value))}
                          placeholder="explorador.gto"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px]"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="email-address"
                      className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                    >
                      Correo electrónico
                    </label>
                    <input
                      id="email-address"
                      type="email"
                      required
                      value={emailAddress}
                      onChange={(e) => setEmailAddress(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px]"
                    />
                  </div>

                  {emailSubMode !== 'forgot' && (
                    <div>
                      <label
                        htmlFor="email-password"
                        className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                      >
                        Contraseña
                      </label>
                      <input
                        id="email-password"
                        type="password"
                        required
                        minLength={6}
                        value={emailPassword}
                        onChange={(e) => setEmailPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px]"
                      />
                    </div>
                  )}

                  {formError && (
                    <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-xl bg-[#121214] text-white font-body text-[14px] font-semibold hover:bg-[#27272C] disabled:opacity-55"
                  >
                    {busy
                      ? 'Procesando…'
                      : emailSubMode === 'login'
                        ? 'Iniciar sesión'
                        : emailSubMode === 'signup'
                          ? 'Crear cuenta con correo'
                          : 'Enviar enlace de recuperación'}
                  </button>
                </form>
              )}
            </div>
          )}

          {currentState === 'completed' && session.user && (
            <div className="rounded-2xl border border-[#ECFDF5] bg-[#ECFDF5] p-4 space-y-3">
              <div>
                <p className="font-headline text-[16px] font-extrabold text-[#065F46]">
                  Sesión activa
                </p>
                <p className="font-body text-[13px] text-[#065F46] mt-1">
                  Hola {session.user.fullName} (@{session.user.username}). Ya puedes explorar sin límite de vistas y guardar tus preferencias.
                </p>
                {session.user.authMode === 'supabase-email' && !session.user.whatsappVerified && (
                  <p className="font-body text-[12px] text-[#92400E] mt-2">
                    Cuenta por correo: confirma tu WhatsApp para habilitar comentarios y colecciones comunitarias.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-[#065F46] text-white font-body text-[13.5px] font-semibold hover:bg-[#047857]"
              >
                Continuar en Diezd10
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
