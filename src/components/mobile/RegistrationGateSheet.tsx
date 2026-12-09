import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWhatsAppActivationPayload,
  checkUsernameAvailability,
  createActivationReference,
  PendingWhatsAppRegistration,
  sanitizeUsername,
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

interface RegistrationGateSheetProps {
  open: boolean;
  reason: RegistrationGateReason;
  session: VisitorSessionSnapshot;
  onUpdateSession: (next: VisitorSessionSnapshot) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const STATE_LABELS: Record<WhatsAppAuthState, string> = {
  visitor: 'Visitante sin registro',
  initiated: 'Registro iniciado',
  'awaiting-whatsapp': 'Esperando mensaje de WhatsApp',
  'identity-confirmed': 'Identidad confirmada',
  'establishing-session': 'Estableciendo sesión',
  completed: 'Registro completado',
  expired: 'Solicitud vencida',
  error: 'Error y reintento',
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
      'Activa tu cuenta gratuita por WhatsApp para seguir explorando nuevas recomendaciones, guardar favoritos y participar en la comunidad.',
  },
  save: {
    title: 'Regístrate para guardar lugares',
    subtitle: 'Guarda rutas, negocios y eventos compatibles en tu biblioteca personal.',
  },
  comment: {
    title: 'Regístrate para comentar',
    subtitle: 'Comparte experiencias reales y consejos útiles con la comunidad Diezd10.',
  },
  collaborate: {
    title: 'Regístrate para colaborar',
    subtitle: 'Envía evidencias y aportaciones comunitarias sobre accesibilidad y servicios.',
  },
  manual: {
    title: 'Activa tu cuenta Diezd10',
    subtitle: 'Registra tu perfil de visitante mediante activación voluntaria por WhatsApp.',
  },
};

export const RegistrationGateSheet: React.FC<RegistrationGateSheetProps> = ({
  open,
  reason,
  session,
  onUpdateSession,
  onClose,
  onNotify,
}) => {
  const [fullName, setFullName] = useState(session.pending?.fullName || '');
  const [countryPrefix, setCountryPrefix] = useState('+52');
  const [whatsappNumber, setWhatsappNumber] = useState(
    session.pending?.whatsappNumber || ''
  );
  const [username, setUsername] = useState(session.pending?.username || '');
  const [formError, setFormError] = useState<string | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const transitionTimersRef = useRef<number[]>([]);

  const clearTimers = () => {
    transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
    transitionTimersRef.current = [];
  };

  useEffect(() => {
    if (!open) {
      clearTimers();
      return;
    }
    setFormError(null);
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const usernameCheck = useMemo(
    () => checkUsernameAvailability(username),
    [username]
  );

  if (!open) return null;

  const reasonText = REASON_COPY[reason];
  const currentState = session.authState;
  const pending = session.pending;

  const handleStartActivation = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (fullName.trim().length < 2) {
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

    if (!usernameCheck.valid || !usernameCheck.available) {
      setFormError(usernameCheck.message);
      return;
    }

    const referenceCode = createActivationReference();
    const { prefilledMessage, whatsappUrl } = buildWhatsAppActivationPayload({
      fullName,
      username: usernameCheck.normalized,
      referenceCode,
    });

    const nextPending: PendingWhatsAppRegistration = {
      fullName: fullName.trim(),
      whatsappNumber: phoneValidation.cleaned,
      username: usernameCheck.normalized,
      referenceCode,
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      whatsappUrl,
      prefilledMessage,
    };

    // Estado 1: Registro iniciado -> transición limpia a Esperando mensaje de WhatsApp
    onUpdateSession({
      ...session,
      authState: 'initiated',
      pending: nextPending,
      lastError: null,
    });

    const t = window.setTimeout(() => {
      onUpdateSession({
        ...session,
        authState: 'awaiting-whatsapp',
        pending: nextPending,
        lastError: null,
      });
    }, 350);
    transitionTimersRef.current.push(t);
  };

  const handleConfirmWhatsAppDemo = () => {
    if (!pending) return;
    clearTimers();
    onUpdateSession({
      ...session,
      authState: 'identity-confirmed',
      lastError: null,
    });

    const t1 = window.setTimeout(() => {
      onUpdateSession({
        ...session,
        authState: 'establishing-session',
        lastError: null,
      });
    }, 650);

    const t2 = window.setTimeout(() => {
      onUpdateSession({
        viewedContentIds: session.viewedContentIds,
        authState: 'completed',
        user: {
          id: `demo-user-${pending.username}`,
          fullName: pending.fullName,
          whatsappNumber: pending.whatsappNumber,
          username: pending.username,
          registeredAt: new Date().toISOString(),
          authMode: 'demo-decoupled',
        },
        pending: null,
        lastError: null,
      });
      onNotify?.(`Bienvenido @${pending.username}. Cuenta demo activada.`);
    }, 1350);

    transitionTimersRef.current.push(t1, t2);
  };

  const handleSimulateExpired = () => {
    clearTimers();
    onUpdateSession({
      ...session,
      authState: 'expired',
      lastError: 'La referencia de activación venció antes de recibir el mensaje.',
    });
  };

  const handleSimulateError = () => {
    clearTimers();
    onUpdateSession({
      ...session,
      authState: 'error',
      lastError:
        'No se pudo validar la confirmación entrante de WhatsApp en esta prueba. Intenta nuevamente.',
    });
  };

  const handleRetryFromForm = () => {
    clearTimers();
    onUpdateSession({
      ...session,
      authState: 'visitor',
      lastError: null,
    });
  };

  const handleCopyMessage = () => {
    if (!pending?.prefilledMessage) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(pending.prefilledMessage).catch(() => {});
    }
    onNotify?.('Mensaje y referencia copiados');
  };

  const showForm =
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
          <div className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] px-3 py-2 text-[11.5px] text-[#52525B]">
            Demostración desacoplada de Supabase Auth y Evolution API. No se envían mensajes automáticos ni se crean sesiones reales en servidor.
          </div>

          {currentState === 'expired' && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3 space-y-2"
            >
              <p className="font-headline text-[13.5px] font-bold text-[#92400E]">
                Solicitud vencida
              </p>
              <p className="font-body text-[12.5px] text-[#92400E]">
                {session.lastError ||
                  'El código de activación expiró. Genera una nueva solicitud para activar tu cuenta.'}
              </p>
            </div>
          )}

          {currentState === 'error' && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 p-3 space-y-2"
            >
              <p className="font-headline text-[13.5px] font-bold text-[#991B1B]">
                Error y reintento
              </p>
              <p className="font-body text-[12.5px] text-[#991B1B]">
                {session.lastError ||
                  'Ocurrió un problema al validar tu activación. Revisa tus datos e inténtalo de nuevo.'}
              </p>
            </div>
          )}

          {showForm && (
            <form onSubmit={handleStartActivation} className="space-y-3">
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
                      usernameCheck.valid && usernameCheck.available
                        ? 'text-[#065F46]'
                        : 'text-[#BE1F23]'
                    }`}
                  >
                    {usernameCheck.message}
                  </p>
                )}
              </div>

              {formError && (
                <p role="alert" className="font-body text-[12.5px] font-semibold text-[#BE1F23]">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#BE1F23] text-white font-body text-[14px] font-semibold hover:bg-[#FF4D5A] transition-colors"
              >
                Activar mi cuenta
              </button>
            </form>
          )}

          {currentState === 'initiated' && (
            <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 text-center space-y-2">
              <p className="font-headline text-[15px] font-bold text-[#121214]">
                Registro iniciado
              </p>
              <p className="font-body text-[12.5px] text-[#5E5E66]">
                Generando referencia única de activación por WhatsApp…
              </p>
            </div>
          )}

          {currentState === 'awaiting-whatsapp' && pending && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-[14px] font-bold text-[#121214]">
                    Esperando mensaje de WhatsApp
                  </span>
                  <span className="font-mono text-[11.5px] font-semibold text-[#BE1F23]">
                    {pending.referenceCode}
                  </span>
                </div>
                <p className="font-body text-[12.5px] text-[#5E5E66]">
                  Envía voluntariamente el mensaje preescrito desde tu WhatsApp ({pending.whatsappNumber}) para confirmar tu cuenta @{pending.username}.
                </p>
                <pre className="rounded-xl bg-white border border-[#E4E4E7] p-2.5 text-[11.5px] font-body text-[#121214] whitespace-pre-wrap break-words">
                  {pending.prefilledMessage}
                </pre>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={pending.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[160px] py-2.5 px-3 rounded-xl bg-[#065F46] text-white font-body text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#047857]"
                  >
                    <span>Abrir WhatsApp</span>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      open_in_new
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="py-2.5 px-3 rounded-xl bg-white border border-[#E4E4E7] text-[#121214] font-body text-[12.5px] font-semibold hover:bg-[#F7F7F8]"
                  >
                    Copiar mensaje
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-2">
                <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                  Controles de validación (Demostración)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmWhatsAppDemo}
                    className="px-3 py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold hover:bg-[#27272C]"
                  >
                    Simular recepción y confirmar
                  </button>
                  <button
                    type="button"
                    onClick={handleSimulateExpired}
                    className="px-3 py-2 rounded-lg bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold"
                  >
                    Simular vencida
                  </button>
                  <button
                    type="button"
                    onClick={handleSimulateError}
                    className="px-3 py-2 rounded-lg bg-[#FEF2F2] text-[#991B1B] text-[12px] font-semibold"
                  >
                    Simular error
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleRetryFromForm}
                  className="text-[12px] font-semibold text-[#52525B] hover:underline"
                >
                  Editar datos de registro
                </button>
              </div>
            </div>
          )}

          {(currentState === 'identity-confirmed' ||
            currentState === 'establishing-session') && (
            <div className="rounded-2xl border border-[#ECFDF5] bg-[#ECFDF5] p-4 text-center space-y-1.5">
              <p className="font-headline text-[15px] font-bold text-[#065F46]">
                {STATE_LABELS[currentState]}
              </p>
              <p className="font-body text-[12.5px] text-[#065F46]">
                {currentState === 'identity-confirmed'
                  ? 'Referencia validada en demostración. Preparando perfil de explorador…'
                  : 'Estableciendo estado local de sesión de demostración…'}
              </p>
            </div>
          )}

          {currentState === 'completed' && session.user && (
            <div className="rounded-2xl border border-[#ECFDF5] bg-[#ECFDF5] p-4 space-y-3">
              <div>
                <p className="font-headline text-[16px] font-extrabold text-[#065F46]">
                  Registro completado
                </p>
                <p className="font-body text-[13px] text-[#065F46] mt-1">
                  Hola {session.user.fullName} (@{session.user.username}). Ya puedes explorar sin límite de vistas, guardar lugares, comentar y colaborar.
                </p>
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
