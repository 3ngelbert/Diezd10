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
  setAccountPassword,
  signInWithIdentifierPassword,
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

export type AuthModeTab = 'login' | 'register' | 'recovery' | 'set-password';

interface RegistrationGateSheetProps {
  open: boolean;
  reason: RegistrationGateReason;
  initialMode?: AuthModeTab;
  session: VisitorSessionSnapshot;
  onUpdateSession: (
    next: VisitorSessionSnapshot,
    options?: { keepGateOpen?: boolean }
  ) => void;
  onFinishAuthFlow?: () => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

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
      'Crea tu cuenta gratuita o inicia sesión para explorar sin límites y guardar tus lugares favoritos.',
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
    subtitle: 'Inicia sesión con tu teléfono o correo, o crea tu cuenta en segundos.',
  },
};

const STATE_PROGRESS_COPY: Partial<
  Record<WhatsAppAuthState, { title: string; subtitle: string }>
> = {
  initiated: {
    title: 'Preparando verificación…',
    subtitle: 'Generando tu enlace seguro de WhatsApp.',
  },
  'identity-confirmed': {
    title: 'WhatsApp confirmado',
    subtitle: 'Confirmación recibida. Preparando tu sesión…',
  },
  'establishing-session': {
    title: 'Completando autenticación',
    subtitle: 'Estableciendo tu sesión segura en Diezd10…',
  },
  'creating-profile': {
    title: 'Verificando tu cuenta',
    subtitle: 'Cargando tu perfil Diezd10…',
  },
};

export const RegistrationGateSheet: React.FC<RegistrationGateSheetProps> = ({
  open,
  reason,
  initialMode,
  session,
  onUpdateSession,
  onFinishAuthFlow,
  onClose,
  onNotify,
}) => {
  const demoMode = isDemoPreviewMode();
  const [authMode, setAuthMode] = useState<AuthModeTab>(
    initialMode || (session.pending?.authIntent === 'login' ? 'login' : 'login')
  );

  // Login state (Phone OR Email + Password, or optional WhatsApp OTP login)
  const [loginMethod, setLoginMethod] = useState<'password' | 'whatsapp'>('password');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginCountryPrefix, setLoginCountryPrefix] = useState('+52');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register state (WhatsApp primary or Email secondary)
  const [registerMethod, setRegisterMethod] = useState<'whatsapp' | 'email'>('whatsapp');
  const [fullName, setFullName] = useState(session.pending?.fullName || '');
  const [countryPrefix, setCountryPrefix] = useState('+52');
  const [whatsappNumber, setWhatsappNumber] = useState(
    session.pending?.whatsappNumber || ''
  );
  const [username, setUsername] = useState(session.pending?.username || '');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [remoteUserStatus, setRemoteUserStatus] = useState<{
    checking: boolean;
    available: boolean;
    message: string;
  } | null>(null);

  // Email signup / pending confirmation
  const [emailFullName, setEmailFullName] = useState('');
  const [emailUsername, setEmailUsername] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailVerifyPending, setEmailVerifyPending] = useState(false);

  // Recovery state (Email or WhatsApp)
  const [recoveryMethod, setRecoveryMethod] = useState<'email' | 'whatsapp'>('whatsapp');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPrefix, setRecoveryPrefix] = useState('+52');
  const [recoveryPhone, setRecoveryPhone] = useState('');

  // Post-verification Password setup state (required if memory cleared during WhatsApp app switch or recovery)
  const [passwordStepOrigin, setPasswordStepOrigin] = useState<'signup' | 'recovery' | null>(
    null
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastErrorCode, setLastErrorCode] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [pollNotice, setPollNotice] = useState<string | null>(null);
  const [emailUnconfirmedPrompt, setEmailUnconfirmedPrompt] = useState<string | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const transitionTimersRef = useRef<number[]>([]);
  const completingChallengeRef = useRef<string | null>(null);
  // Strictly in-memory password holder during active WhatsApp signup flow (never persisted)
  const pendingSignupPasswordRef = useRef<string | null>(null);
  const isPollingRef = useRef(false);
  const pollErrorCountRef = useRef(0);
  const pollDelayRef = useRef(3500);
  const pollTimeoutRef = useRef<number | null>(null);

  const sessionRef = useRef(session);
  const onUpdateSessionRef = useRef(onUpdateSession);
  const onFinishAuthFlowRef = useRef(onFinishAuthFlow);
  const onCloseRef = useRef(onClose);
  const onNotifyRef = useRef(onNotify);
  sessionRef.current = session;
  onUpdateSessionRef.current = onUpdateSession;
  onFinishAuthFlowRef.current = onFinishAuthFlow;
  onCloseRef.current = onClose;
  onNotifyRef.current = onNotify;

  const clearTimers = useCallback(() => {
    transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
    transitionTimersRef.current = [];
    if (pollTimeoutRef.current !== null) {
      window.clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearTimers();
      setPollNotice(null);
      pollErrorCountRef.current = 0;
      pollDelayRef.current = 3500;
      return;
    }
    setFormError(null);
    setInfoNotice(null);
    setEmailUnconfirmedPrompt(null);

    const pendingSnap = sessionRef.current.pending;
    if (pendingSnap) {
      if (pendingSnap.fullName) setFullName((prev) => prev || pendingSnap.fullName);
      if (pendingSnap.username) setUsername((prev) => prev || pendingSnap.username);
      if (pendingSnap.authIntent === 'recovery') {
        setAuthMode('recovery');
        setRecoveryMethod('whatsapp');
      } else if (pendingSnap.authIntent === 'login') {
        setAuthMode('login');
        setLoginMethod('whatsapp');
      } else {
        setAuthMode('register');
        setRegisterMethod('whatsapp');
      }
    } else if (initialMode) {
      setAuthMode(initialMode);
      if (initialMode === 'set-password') {
        setPasswordStepOrigin('recovery');
      } else {
        setPasswordStepOrigin(null);
      }
    } else {
      setPasswordStepOrigin(null);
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
    if (!open || demoMode || authMode !== 'register' || registerMethod !== 'whatsapp') return;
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
  }, [
    open,
    demoMode,
    authMode,
    registerMethod,
    usernameCheck.normalized,
    usernameCheck.valid,
    usernameCheck.available,
  ]);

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
          'No se pudo establecer la sesión después de confirmar WhatsApp.';
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: errCode === 'CHALLENGE_EXPIRED' ? 'expired' : 'error',
          pending: errCode === 'ACCOUNT_NOT_FOUND' ? null : pendingSnapshot,
          lastError: msg,
        });
        return;
      }

      setLastErrorCode(null);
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

      // For signup: apply the upfront in-memory password automatically if available
      if (pendingSnapshot.authIntent === 'signup') {
        const upfrontPassword = pendingSignupPasswordRef.current;
        if (upfrontPassword && upfrontPassword.length >= 8) {
          const pwRes = await setAccountPassword(upfrontPassword);
          pendingSignupPasswordRef.current = null;
          setRegPassword('');
          setRegPasswordConfirm('');

          if (pwRes.ok) {
            completingChallengeRef.current = null;
            setPasswordStepOrigin(null);
            onUpdateSessionRef.current({
              viewedContentIds: sessionRef.current.viewedContentIds,
              authState: 'completed',
              user,
              pending: null,
              lastError: null,
            });
            onNotifyRef.current?.(
              user?.username
                ? `Bienvenido @${user.username}. Cuenta y contraseña configuradas.`
                : 'Cuenta y contraseña configuradas correctamente.'
            );
            return;
          }

          setFormError(
            pwRes.message ||
              'Tu WhatsApp fue verificado, pero falta confirmar tu contraseña para terminar.'
          );
        } else {
          // If tab/app reload cleared in-memory password, require confirmation before completing
          pendingSignupPasswordRef.current = null;
          setInfoNotice(
            'WhatsApp verificado. Confirma tu contraseña para finalizar la creación de tu cuenta.'
          );
        }

        completingChallengeRef.current = null;
        setPasswordStepOrigin('signup');
        setAuthMode('set-password');
        setNewPassword('');
        setConfirmPassword('');
        onUpdateSessionRef.current(
          {
            viewedContentIds: sessionRef.current.viewedContentIds,
            authState: 'completed',
            user,
            pending: null,
            lastError: null,
          },
          { keepGateOpen: true }
        );
        return;
      }

      // For recovery, require setting a new password before finishing
      if (pendingSnapshot.authIntent === 'recovery') {
        completingChallengeRef.current = null;
        setPasswordStepOrigin('recovery');
        setAuthMode('set-password');
        setNewPassword('');
        setConfirmPassword('');
        onUpdateSessionRef.current(
          {
            viewedContentIds: sessionRef.current.viewedContentIds,
            authState: 'completed',
            user,
            pending: null,
            lastError: null,
          },
          { keepGateOpen: true }
        );
        onNotifyRef.current?.('Identidad verificada. Establece tu nueva contraseña.');
        return;
      }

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
          ? `Bienvenido @${user.username}. Sesión iniciada.`
          : 'Sesión iniciada correctamente.'
      );
    },
    [clearTimers]
  );

  const checkPendingStatusOnce = useCallback(async (): Promise<'stop' | 'continue'> => {
    const activeSession = sessionRef.current;
    const pending = activeSession.pending;
    if (
      demoMode ||
      !pending?.challengeId ||
      activeSession.authState !== 'awaiting-whatsapp' ||
      isPollingRef.current ||
      completingChallengeRef.current === pending.challengeId
    ) {
      return 'stop';
    }

    isPollingRef.current = true;
    try {
      const statusRes = await pollWhatsAppStatus(pending.challengeId);
      if (!statusRes.ok || !statusRes.data) {
        pollErrorCountRef.current += 1;
        if (statusRes.status === 429) {
          pollDelayRef.current = Math.min(20_000, pollDelayRef.current * 2);
          setPollNotice('Comprobando con menor frecuencia para respetar el límite de consultas…');
          return 'continue';
        }
        if (statusRes.status === 400 || statusRes.status === 403 || statusRes.status === 404) {
          onUpdateSessionRef.current({
            ...sessionRef.current,
            authState: 'error',
            lastError:
              statusRes.error?.message ||
              'No se pudo validar el estado de tu verificación en el servidor.',
          });
          return 'stop';
        }
        pollDelayRef.current = Math.min(12_000, pollDelayRef.current + 2500);
        if (pollErrorCountRef.current >= 2) {
          setPollNotice(
            statusRes.error?.message ||
              'Conexión intermitente al comprobar WhatsApp. Reintentando…'
          );
        }
        return 'continue';
      }

      pollErrorCountRef.current = 0;
      pollDelayRef.current = 3500;
      setPollNotice(null);

      const st = statusRes.data.status;
      if (st === 'confirmed') {
        await finishRealWhatsAppSession(pending.challengeId, pending);
        return 'stop';
      } else if (st === 'expired') {
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'expired',
          lastError: 'El enlace de verificación expiró (10 minutos). Genera un nuevo enlace.',
        });
        return 'stop';
      } else if (st === 'invalid' || st === 'consumed') {
        const message =
          st === 'consumed'
            ? 'Este enlace ya fue utilizado.'
            : statusRes.data.reason === 'BROWSER_COOKIE_MISSING'
              ? 'No se conservó la cookie de verificación en este navegador. Genera un nuevo enlace para continuar.'
              : 'No pudimos validar esta solicitud desde este navegador. Intenta nuevamente.';
        onUpdateSessionRef.current({
          ...sessionRef.current,
          authState: 'error',
          lastError: message,
        });
        return 'stop';
      }
      return 'continue';
    } finally {
      isPollingRef.current = false;
    }
  }, [demoMode, finishRealWhatsAppSession]);

  // Rate-limit-aware polling + instant check on return from WhatsApp
  useEffect(() => {
    if (
      !open ||
      demoMode ||
      session.authState !== 'awaiting-whatsapp' ||
      !session.pending?.challengeId
    ) {
      return;
    }

    let active = true;
    pollDelayRef.current = 3500;

    const scheduleNext = () => {
      if (!active) return;
      pollTimeoutRef.current = window.setTimeout(async () => {
        if (!active) return;
        const nextAction = await checkPendingStatusOnce();
        if (active && nextAction === 'continue') {
          scheduleNext();
        }
      }, pollDelayRef.current);
    };

    void checkPendingStatusOnce().then((res) => {
      if (active && res === 'continue') scheduleNext();
    });

    const onReturnFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkPendingStatusOnce();
      }
    };

    window.addEventListener('focus', onReturnFocus);
    window.addEventListener('pageshow', onReturnFocus);
    document.addEventListener('visibilitychange', onReturnFocus);
    return () => {
      active = false;
      if (pollTimeoutRef.current !== null) {
        window.clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
      window.removeEventListener('focus', onReturnFocus);
      window.removeEventListener('pageshow', onReturnFocus);
      document.removeEventListener('visibilitychange', onReturnFocus);
    };
  }, [open, demoMode, session.authState, session.pending?.challengeId, checkPendingStatusOnce]);

  if (!open) return null;

  const reasonText = REASON_COPY[reason];
  const currentState = session.authState;
  const pending = session.pending;
  const effectiveWhatsappUrl =
    pending?.whatsappUrl || getInMemoryWhatsAppUrl(pending?.challengeId) || '';

  const isMinimalWhatsAppWait = currentState === 'awaiting-whatsapp' && Boolean(pending);
  const isTransitionState =
    currentState === 'initiated' ||
    currentState === 'identity-confirmed' ||
    currentState === 'establishing-session' ||
    currentState === 'creating-profile';
  const isPasswordSetupStep =
    authMode === 'set-password' && Boolean(passwordStepOrigin) && currentState === 'completed';

  const handleSwitchAuthMode = (nextMode: AuthModeTab) => {
    if (isTransitionState) return;
    setAuthMode(nextMode);
    setFormError(null);
    setInfoNotice(null);
    setEmailUnconfirmedPrompt(null);
    setEmailVerifyPending(false);
    setLastErrorCode(null);

    if (currentState === 'awaiting-whatsapp' || currentState === 'error' || currentState === 'expired') {
      clearTimers();
      completingChallengeRef.current = null;
      pendingSignupPasswordRef.current = null;
      onUpdateSession({
        ...session,
        authState: 'visitor',
        pending: null,
        lastError: null,
      });
    }
  };

  const handleStartWhatsAppFlow = async (params: {
    intent: 'login' | 'signup' | 'recovery';
    prefix: string;
    rawPhone: string;
  }) => {
    setFormError(null);
    setInfoNotice(null);
    setLastErrorCode(null);

    const isSignup = params.intent === 'signup';
    if (isSignup && fullName.trim().length < 2) {
      setFormError('Ingresa tu nombre completo.');
      return;
    }

    const combinedNumber = params.rawPhone.trim().startsWith('+')
      ? params.rawPhone.trim()
      : `${params.prefix}${params.rawPhone.replace(/\D/g, '')}`;
    const phoneValidation = validateWhatsAppNumber(combinedNumber);
    if (!phoneValidation.valid) {
      setFormError(phoneValidation.message || 'Número de WhatsApp inválido.');
      return;
    }

    if (isSignup) {
      if (!usernameCheck.valid || !usernameCheck.available) {
        setFormError(usernameCheck.message);
        return;
      }
      if (remoteUserStatus && !remoteUserStatus.available) {
        setFormError(remoteUserStatus.message);
        return;
      }
      if (regPassword.length < 8) {
        setFormError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
      if (regPassword !== regPasswordConfirm) {
        setFormError('Las contraseñas no coinciden.');
        return;
      }
      // Keep password strictly in memory during WhatsApp verification
      pendingSignupPasswordRef.current = regPassword;
    } else {
      pendingSignupPasswordRef.current = null;
    }

    if (demoMode) {
      const demoUser = isSignup ? usernameCheck.normalized : 'explorador.demo';
      const demoName = isSignup ? fullName.trim() : 'Explorador Demo';
      const referenceCode = createActivationReference();
      const { prefilledMessage, whatsappUrl } = buildWhatsAppActivationPayload({
        fullName: demoName,
        username: demoUser,
        referenceCode,
      });

      onUpdateSession({
        ...session,
        authState: 'awaiting-whatsapp',
        pending: {
          authIntent: params.intent,
          fullName: demoName,
          whatsappNumber: phoneValidation.cleaned,
          username: demoUser,
          referenceCode,
          startedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          whatsappUrl,
          prefilledMessage,
        },
        lastError: null,
      });
      return;
    }

    setBusy(true);
    onUpdateSession({
      ...session,
      authState: 'initiated',
      lastError: null,
    });

    const startRes = await startWhatsAppAuth(
      isSignup
        ? {
            intent: 'signup',
            fullName: fullName.trim(),
            phone: phoneValidation.cleaned,
            username: usernameCheck.normalized,
          }
        : {
            intent: params.intent,
            phone: phoneValidation.cleaned,
          }
    );
    setBusy(false);

    if (!startRes.ok || !startRes.data) {
      setLastErrorCode(startRes.error?.code || null);
      onUpdateSession({
        ...session,
        authState: 'error',
        lastError:
          startRes.error?.message || 'No se pudo iniciar la verificación por WhatsApp.',
      });
      return;
    }

    onUpdateSession({
      ...session,
      authState: 'awaiting-whatsapp',
      pending: {
        challengeId: startRes.data.challengeId,
        authIntent: params.intent,
        fullName: isSignup ? fullName.trim() : '',
        whatsappNumber: phoneValidation.cleaned,
        normalizedPhoneMasked: startRes.data.normalizedPhoneMasked,
        username: startRes.data.username || '',
        startedAt: new Date().toISOString(),
        expiresAt: startRes.data.expiresAt,
        whatsappUrl: startRes.data.whatsappUrl,
      },
      lastError: null,
    });
  };

  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);
    setEmailUnconfirmedPrompt(null);

    if (!loginIdentifier.trim() || !loginPassword) {
      setFormError('Ingresa tu teléfono o correo y tu contraseña.');
      return;
    }

    setBusy(true);
    const res = await signInWithIdentifierPassword({
      identifier: loginIdentifier,
      countryPrefix: loginCountryPrefix,
      password: loginPassword,
    });
    setBusy(false);

    if (!res.ok) {
      setFormError(res.message);
      if (res.emailUnconfirmed && loginIdentifier.includes('@')) {
        setEmailUnconfirmedPrompt(loginIdentifier.trim());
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

  const handleEmailSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);

    if (emailFullName.trim().length < 2) {
      setFormError('Ingresa tu nombre completo.');
      return;
    }
    if (!emailAddress.trim().includes('@')) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (emailPassword.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres.');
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
      setEmailVerifyPending(true);
      setInfoNotice(res.message);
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
      onNotify?.('Cuenta creada con correo electrónico.');
    }
  };

  const handleRecoveryEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);
    if (!recoveryEmail.trim().includes('@')) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    setBusy(true);
    const res = await resetPasswordWithEmail(recoveryEmail);
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setInfoNotice(res.message);
  };

  const handleSaveNewPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);
    if (newPassword.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }

    setBusy(true);
    const res = await setAccountPassword(newPassword);
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    pendingSignupPasswordRef.current = null;
    setRegPassword('');
    setRegPasswordConfirm('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordStepOrigin(null);
    onNotify?.('Contraseña guardada correctamente.');
    if (onFinishAuthFlow) {
      onFinishAuthFlow();
    } else {
      onClose();
    }
  };

  const handleConfirmWhatsAppDemo = () => {
    if (!demoMode || !pending) return;
    clearTimers();
    pendingSignupPasswordRef.current = null;
    setRegPassword('');
    setRegPasswordConfirm('');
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

  const handleChangePhoneFromWait = () => {
    clearTimers();
    completingChallengeRef.current = null;
    pendingSignupPasswordRef.current = null;
    setLastErrorCode(null);
    setPollNotice(null);
    onUpdateSession({
      ...session,
      authState: 'visitor',
      pending: null,
      lastError: null,
    });
  };

  const handleResendEmailConfirm = async (targetEmail: string) => {
    if (!targetEmail.trim()) return;
    setBusy(true);
    const res = await resendEmailVerification(targetEmail);
    setBusy(false);
    if (res.ok) {
      setInfoNotice(res.message);
      setFormError(null);
    } else {
      setFormError(res.message);
    }
  };

  const handleCheckConfirmedEmail = async () => {
    setFormError(null);
    setBusy(true);
    if (emailPassword.length >= 6 && emailAddress.trim()) {
      await signInWithIdentifierPassword({
        identifier: emailAddress,
        password: emailPassword,
      });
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
      setFormError('Aún no detectamos tu correo confirmado. Haz clic en el enlace enviado a tu bandeja.');
    }
  };

  const showFormControls =
    !isMinimalWhatsAppWait && !isTransitionState && !isPasswordSetupStep && currentState !== 'completed';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-registration-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPasswordSetupStep) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {/* Minimal header during WhatsApp verification wait — zero duplicate headers/tabs */}
        {isMinimalWhatsAppWait ? (
          <div className="px-4 pt-4 pb-1 flex items-center justify-end shrink-0">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar verificación"
              className="w-11 h-11 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        ) : (
          <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2
                id="d10-registration-title"
                className="font-headline text-[18px] font-extrabold text-[#121214] leading-tight"
              >
                {isPasswordSetupStep
                  ? passwordStepOrigin === 'recovery'
                    ? 'Establece tu nueva contraseña'
                    : 'Confirma tu contraseña para finalizar'
                  : authMode === 'login'
                    ? 'Iniciar sesión'
                    : authMode === 'recovery'
                      ? 'Recuperar contraseña'
                      : reasonText.title}
              </h2>
              <p className="font-body text-[12.5px] text-[#5E5E66] mt-1">
                {isPasswordSetupStep
                  ? passwordStepOrigin === 'recovery'
                    ? 'Tu identidad fue confirmada. Elige una contraseña segura para tu cuenta.'
                    : 'WhatsApp verificado. Confirma tu contraseña para completar el registro.'
                  : authMode === 'login'
                    ? 'Accede con tu teléfono o correo electrónico y tu contraseña.'
                    : authMode === 'recovery'
                      ? 'Recupera tu acceso sin crear otra cuenta.'
                      : reasonText.subtitle}
              </p>
            </div>
            {!isPasswordSetupStep && (
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Cerrar ventana"
                className="w-11 h-11 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </header>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {demoMode && !isMinimalWhatsAppWait && (
            <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 px-3 py-2 text-[11.5px] text-[#92400E]">
              Modo DEMO local activo (?demo=1). Las sesiones generadas aquí son locales.
            </div>
          )}

          {/* DEDICATED MINIMAL WHATSAPP VERIFICATION SCREEN */}
          {isMinimalWhatsAppWait && pending && (
            <div className="py-2 px-1 flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] text-[#128C7E] flex items-center justify-center">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.94.55 3.76 1.52 5.31L2 22l4.84-1.46A9.97 9.97 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.8 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.9-4.27-5.05-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.33 2.39 1.48.3.15.47.12.65-.08.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.08.13.08.73-.17 1.41Z" />
                </svg>
              </div>

              <div className="space-y-1.5 max-w-[340px]">
                <h2
                  id="d10-registration-title"
                  className="font-headline text-[20px] font-extrabold text-[#121214]"
                >
                  Envía el mensaje en WhatsApp
                </h2>
                <p className="font-body text-[13.5px] text-[#5E5E66] leading-relaxed">
                  Abre WhatsApp y envía el mensaje preparado para verificar tu número.
                </p>
              </div>

              {effectiveWhatsappUrl ? (
                <a
                  href={effectiveWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-[#128C7E] text-white font-body text-[15px] font-bold inline-flex items-center justify-center gap-2.5 hover:bg-[#0F766E] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#128C7E] focus-visible:ring-offset-2"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.94.55 3.76 1.52 5.31L2 22l4.84-1.46A9.97 9.97 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.8 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.9-4.27-5.05-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.33 2.39 1.48.3.15.47.12.65-.08.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.08.13.08.73-.17 1.41Z" />
                  </svg>
                  <span>Abrir WhatsApp y enviar mensaje</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleChangePhoneFromWait}
                  className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-[#128C7E] text-white font-body text-[14.5px] font-bold hover:bg-[#0F766E] transition-colors"
                >
                  Generar nuevo enlace
                </button>
              )}

              <div className="flex items-center justify-center gap-2 text-[#52525B] pt-1">
                <span
                  className="w-4 h-4 rounded-full border-2 border-[#D4D4D8] border-t-[#128C7E] animate-spin shrink-0"
                  aria-hidden="true"
                />
                <span className="font-body text-[13px] font-medium">Esperando tu mensaje…</span>
              </div>

              {pollNotice && (
                <p className="font-body text-[11.5px] text-[#92400E] bg-[#FEF3C7] rounded-lg px-3 py-1.5">
                  {pollNotice}
                </p>
              )}

              <button
                type="button"
                onClick={handleChangePhoneFromWait}
                className="min-h-[44px] px-4 py-2 rounded-xl text-[13px] font-semibold text-[#52525B] hover:text-[#121214] hover:bg-[#F7F7F8] transition-colors"
              >
                Cambiar número
              </button>

              {demoMode && (
                <button
                  type="button"
                  onClick={handleConfirmWhatsAppDemo}
                  className="mt-1 px-3 py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                >
                  Simular confirmación local (?demo=1)
                </button>
              )}
            </div>
          )}

          {/* TRANSITION STATES */}
          {isTransitionState && (
            <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-5 text-center space-y-2.5">
              <div className="flex justify-center">
                <span className="w-7 h-7 rounded-full border-2 border-[#D4D4D8] border-t-[#128C7E] animate-spin" />
              </div>
              <p className="font-headline text-[15px] font-bold text-[#121214]">
                {STATE_PROGRESS_COPY[currentState]?.title || 'Procesando…'}
              </p>
              <p className="font-body text-[12.5px] text-[#5E5E66]">
                {STATE_PROGRESS_COPY[currentState]?.subtitle || 'Espera un momento…'}
              </p>
            </div>
          )}

          {/* POST-VERIFICATION PASSWORD SETUP / RECOVERY RESET (REQUIRED) */}
          {isPasswordSetupStep && (
            <form onSubmit={handleSaveNewPasswordSubmit} className="space-y-3.5">
              <div className="rounded-xl bg-[#ECFDF5] border border-[#065F46]/20 px-3.5 py-2.5 text-[12.5px] text-[#065F46]">
                {passwordStepOrigin === 'recovery'
                  ? 'Identidad confirmada. Elige una nueva contraseña de al menos 8 caracteres.'
                  : 'Tu número de WhatsApp ya fue confirmado. Configura y confirma tu contraseña (mínimo 8 caracteres) para completar el registro.'}
              </div>

              <div>
                <label
                  htmlFor="setup-new-password"
                  className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="setup-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] pl-3.5 pr-12 py-3 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-[#52525B]"
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                      {showNewPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-confirm-password"
                  className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                >
                  Confirmar contraseña
                </label>
                <input
                  id="setup-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-3 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                />
              </div>

              {formError && (
                <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                  {formError}
                </p>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] py-3 rounded-xl bg-[#121214] text-white font-body text-[14px] font-semibold hover:bg-[#27272C] disabled:opacity-55"
                >
                  {busy ? 'Guardando contraseña…' : 'Guardar contraseña y finalizar'}
                </button>
              </div>
            </form>
          )}

          {/* MAIN AUTH MODE TABS & FORMS */}
          {showFormControls && (
            <>
              <div
                role="tablist"
                aria-label="Opciones de cuenta"
                className="grid grid-cols-3 gap-1 bg-[#F7F7F8] p-1 rounded-xl border border-[#E4E4E7]"
              >
                {(
                  [
                    { id: 'login', label: 'Iniciar sesión' },
                    { id: 'register', label: 'Registrarse' },
                    { id: 'recovery', label: 'Recuperar' },
                  ] as Array<{ id: AuthModeTab; label: string }>
                ).map((tab) => {
                  const selected = authMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => handleSwitchAuthMode(tab.id)}
                      className={`min-h-[40px] py-2 px-2 rounded-lg text-[12.5px] font-bold transition-colors ${
                        selected
                          ? 'bg-[#121214] text-white shadow-xs'
                          : 'text-[#52525B] hover:bg-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {currentState === 'expired' && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3 space-y-1"
                >
                  <p className="font-headline text-[13px] font-bold text-[#92400E]">
                    Enlace vencido
                  </p>
                  <p className="font-body text-[12px] text-[#92400E]">
                    {session.lastError ||
                      'El código expiró. Genera una nueva solicitud para continuar.'}
                  </p>
                </div>
              )}

              {currentState === 'error' && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 p-3 space-y-2"
                >
                  <p className="font-headline text-[13px] font-bold text-[#991B1B]">
                    {lastErrorCode === 'ACCOUNT_NOT_FOUND'
                      ? 'No encontramos una cuenta con ese número'
                      : 'No se pudo completar la verificación'}
                  </p>
                  <p className="font-body text-[12px] text-[#991B1B]">
                    {session.lastError || 'Revisa tus datos e inténtalo nuevamente.'}
                  </p>
                  {lastErrorCode === 'ACCOUNT_NOT_FOUND' && (
                    <button
                      type="button"
                      onClick={() => handleSwitchAuthMode('register')}
                      className="px-3 py-2 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold hover:bg-[#BE1F23]"
                    >
                      Ir a Registrarse
                    </button>
                  )}
                </div>
              )}

              {infoNotice && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#065F46]/20 p-3 text-[12.5px] text-[#065F46]">
                  {infoNotice}
                </div>
              )}

              {/* === LOGIN TAB === */}
              {authMode === 'login' && (
                <div className="space-y-3.5">
                  {loginMethod === 'password' ? (
                    <form onSubmit={handlePasswordLoginSubmit} className="space-y-3">
                      <div>
                        <label
                          htmlFor="login-identifier"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Teléfono o correo electrónico
                        </label>
                        <div className="flex gap-2">
                          {!loginIdentifier.includes('@') && (
                            <select
                              aria-label="Prefijo de país"
                              value={loginCountryPrefix}
                              onChange={(e) => setLoginCountryPrefix(e.target.value)}
                              className="w-[128px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2 py-2.5 text-[12.5px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                            >
                              {COUNTRY_PREFIXES.map((p) => (
                                <option key={p.code} value={p.code}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            id="login-identifier"
                            type="text"
                            required
                            autoComplete="username"
                            value={loginIdentifier}
                            onChange={(e) => setLoginIdentifier(e.target.value)}
                            placeholder="473 123 4567 o tu@correo.com"
                            className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label
                            htmlFor="login-password"
                            className="font-body text-[12.5px] font-semibold text-[#121214]"
                          >
                            Contraseña
                          </label>
                          <button
                            type="button"
                            onClick={() => handleSwitchAuthMode('recovery')}
                            className="text-[12px] font-semibold text-[#BE1F23] hover:underline"
                          >
                            ¿Olvidaste tu contraseña?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showLoginPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Tu contraseña"
                            className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] pl-3.5 pr-12 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((v) => !v)}
                            aria-label={showLoginPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-[#52525B]"
                          >
                            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                              {showLoginPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      {emailUnconfirmedPrompt && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleResendEmailConfirm(emailUnconfirmedPrompt)}
                          className="w-full py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[12.5px] font-semibold"
                        >
                          Reenviar correo de confirmación
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF4D5A] text-white font-body text-[14.5px] font-bold hover:bg-[#BE1F23] disabled:opacity-55 transition-colors"
                      >
                        {busy ? 'Ingresando…' : 'Iniciar sesión'}
                      </button>

                      <div className="pt-1 border-t border-[#E4E4E7] flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLoginMethod('whatsapp');
                            setFormError(null);
                          }}
                          className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#ECFDF5] border border-[#128C7E]/25 text-[#065F46] text-[13px] font-semibold hover:bg-[#D1FAE5] transition-colors"
                        >
                          Entrar verificando por WhatsApp (sin contraseña)
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleStartWhatsAppFlow({
                          intent: 'login',
                          prefix: countryPrefix,
                          rawPhone: whatsappNumber,
                        });
                      }}
                      className="space-y-3"
                    >
                      <p className="font-body text-[12.5px] text-[#5E5E66]">
                        Ingresa el número de WhatsApp de tu cuenta existente. Nunca crearemos una cuenta duplicada.
                      </p>

                      <div>
                        <label
                          htmlFor="login-whatsapp"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          País y número de WhatsApp
                        </label>
                        <div className="flex gap-2">
                          <select
                            aria-label="Prefijo de país"
                            value={countryPrefix}
                            onChange={(e) => setCountryPrefix(e.target.value)}
                            className="w-[136px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2.5 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          >
                            {COUNTRY_PREFIXES.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <input
                            id="login-whatsapp"
                            type="tel"
                            required
                            value={whatsappNumber}
                            onChange={(e) => setWhatsappNumber(e.target.value)}
                            placeholder="473 123 4567"
                            className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          />
                        </div>
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#128C7E] text-white font-body text-[14.5px] font-bold hover:bg-[#0F766E] disabled:opacity-55 transition-colors"
                      >
                        {busy ? 'Generando enlace…' : 'Verificar mi WhatsApp'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLoginMethod('password');
                          setFormError(null);
                        }}
                        className="w-full min-h-[44px] py-2 text-[12.5px] font-semibold text-[#52525B] hover:text-[#121214]"
                      >
                        Volver a iniciar con contraseña
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* === REGISTER TAB === */}
              {authMode === 'register' && (
                <div className="space-y-3.5">
                  {registerMethod === 'whatsapp' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleStartWhatsAppFlow({
                          intent: 'signup',
                          prefix: countryPrefix,
                          rawPhone: whatsappNumber,
                        });
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label
                          htmlFor="reg-fullname"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Nombre completo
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
                            className="w-[136px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2.5 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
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

                      <div>
                        <label
                          htmlFor="reg-password"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Contraseña
                        </label>
                        <div className="relative">
                          <input
                            id="reg-password"
                            type={showRegPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Mínimo 8 caracteres"
                            className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] pl-3.5 pr-12 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((v) => !v)}
                            aria-label={showRegPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-[#52525B]"
                          >
                            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                              {showRegPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-password-confirm"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Confirmar contraseña
                        </label>
                        <input
                          id="reg-password-confirm"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={regPasswordConfirm}
                          onChange={(e) => setRegPasswordConfirm(e.target.value)}
                          placeholder="Repite tu contraseña"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                        />
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#128C7E] text-white font-body text-[14.5px] font-bold hover:bg-[#0F766E] disabled:opacity-55 transition-colors"
                      >
                        {busy ? 'Generando enlace…' : 'Verificar WhatsApp y crear cuenta'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRegisterMethod('email');
                          setFormError(null);
                        }}
                        className="w-full min-h-[44px] py-2 text-[12.5px] font-semibold text-[#52525B] hover:text-[#121214]"
                      >
                        Registrarme con correo electrónico
                      </button>
                    </form>
                  ) : emailVerifyPending ? (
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
                          onClick={() => void handleCheckConfirmedEmail()}
                          className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold"
                        >
                          Ya confirmé mi correo
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleResendEmailConfirm(emailAddress)}
                          className="w-full min-h-[44px] py-2 rounded-xl bg-white border border-[#E4E4E7] text-[#121214] text-[12.5px] font-semibold"
                        >
                          Reenviar correo de verificación
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmailVerifyPending(false)}
                          className="text-[12px] font-semibold text-[#52525B] hover:underline"
                        >
                          Volver al formulario
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleEmailSignUpSubmit} className="space-y-3">
                      <div>
                        <label
                          htmlFor="email-fullname"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Nombre completo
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
                          minLength={8}
                          value={emailPassword}
                          onChange={(e) => setEmailPassword(e.target.value)}
                          placeholder="Mínimo 8 caracteres"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px]"
                        />
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF4D5A] text-white font-body text-[14.5px] font-bold hover:bg-[#BE1F23] disabled:opacity-55"
                      >
                        {busy ? 'Creando cuenta…' : 'Crear cuenta con correo'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRegisterMethod('whatsapp');
                          setFormError(null);
                        }}
                        className="w-full min-h-[44px] py-2 text-[12.5px] font-semibold text-[#128C7E] hover:underline"
                      >
                        Prefiero registrarme con WhatsApp
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* === RECOVERY TAB === */}
              {authMode === 'recovery' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-1.5 bg-[#F7F7F8] p-1 rounded-xl border border-[#E4E4E7]">
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryMethod('whatsapp');
                        setFormError(null);
                        setInfoNotice(null);
                      }}
                      className={`min-h-[40px] py-2 px-2 rounded-lg text-[12.5px] font-semibold transition-colors ${
                        recoveryMethod === 'whatsapp'
                          ? 'bg-[#128C7E] text-white'
                          : 'text-[#52525B] hover:bg-white'
                      }`}
                    >
                      Por WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryMethod('email');
                        setFormError(null);
                        setInfoNotice(null);
                      }}
                      className={`min-h-[40px] py-2 px-2 rounded-lg text-[12.5px] font-semibold transition-colors ${
                        recoveryMethod === 'email'
                          ? 'bg-[#121214] text-white'
                          : 'text-[#52525B] hover:bg-white'
                      }`}
                    >
                      Por correo
                    </button>
                  </div>

                  {recoveryMethod === 'whatsapp' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleStartWhatsAppFlow({
                          intent: 'recovery',
                          prefix: recoveryPrefix,
                          rawPhone: recoveryPhone,
                        });
                      }}
                      className="space-y-3"
                    >
                      <p className="font-body text-[12.5px] text-[#5E5E66]">
                        Verifica tu WhatsApp registrado para recuperar el acceso y establecer una nueva contraseña sin crear otra cuenta.
                      </p>

                      <div>
                        <label
                          htmlFor="recovery-whatsapp"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          País y número registrado
                        </label>
                        <div className="flex gap-2">
                          <select
                            aria-label="Prefijo de país"
                            value={recoveryPrefix}
                            onChange={(e) => setRecoveryPrefix(e.target.value)}
                            className="w-[136px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2.5 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          >
                            {COUNTRY_PREFIXES.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <input
                            id="recovery-whatsapp"
                            type="tel"
                            required
                            value={recoveryPhone}
                            onChange={(e) => setRecoveryPhone(e.target.value)}
                            placeholder="473 123 4567"
                            className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                          />
                        </div>
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#128C7E] text-white font-body text-[14.5px] font-bold hover:bg-[#0F766E] disabled:opacity-55"
                      >
                        {busy ? 'Generando enlace…' : 'Verificar WhatsApp y restablecer'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleRecoveryEmailSubmit} className="space-y-3">
                      <p className="font-body text-[12.5px] text-[#5E5E66]">
                        Ingresa el correo vinculado a tu cuenta y te enviaremos un enlace para crear una nueva contraseña.
                      </p>

                      <div>
                        <label
                          htmlFor="recovery-email"
                          className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
                        >
                          Correo electrónico
                        </label>
                        <input
                          id="recovery-email"
                          type="email"
                          required
                          value={recoveryEmail}
                          onChange={(e) => setRecoveryEmail(e.target.value)}
                          placeholder="tu@correo.com"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3.5 py-2.5 text-[14px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                        />
                      </div>

                      {formError && (
                        <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[48px] py-3 rounded-xl bg-[#121214] text-white font-body text-[14px] font-semibold hover:bg-[#27272C] disabled:opacity-55"
                      >
                        {busy ? 'Enviando enlace…' : 'Enviar enlace de recuperación'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}

          {/* COMPLETED CONFIRMATION (when not in password setup) */}
          {currentState === 'completed' && session.user && !isPasswordSetupStep && (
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
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#065F46] text-white font-body text-[13.5px] font-semibold hover:bg-[#047857]"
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
