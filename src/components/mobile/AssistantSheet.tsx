import React, { useCallback, useEffect, useRef, useState } from 'react';
import { D10_IMAGES, DISCOVERY_PLACES, DiscoveryPlace } from '../../data/diezd10Data';
import { AssistantVoiceStatus, useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import { AssistantOutputMode } from '../../services/preferencesService';
import { D10ButtonState } from './MobileBottomNav';

interface AssistantMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  suggestedPlaceId?: string;
  attachmentName?: string;
  attachmentPreviewUrl?: string;
}

interface AssistantSheetProps {
  open: boolean;
  initialMode: 'text' | 'voice';
  outputMode?: AssistantOutputMode;
  contextPlace?: DiscoveryPlace | null;
  onClose: () => void;
  onOpenSearch: (query: string) => void;
  onOpenProfile: (placeId: string) => void;
  onVoiceStatusChange?: (status: D10ButtonState) => void;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function buildAssistantReply(
  query: string,
  contextPlace?: DiscoveryPlace | null,
  hasAttachment = false
): { reply: string; suggestedPlaceId?: string } {
  const lower = query.toLowerCase();

  if (hasAttachment && !query.trim()) {
    return {
      reply:
        'Recibí la imagen de forma local en este dispositivo. El análisis visual inteligente estará disponible cuando se conecte el servicio de IA. Mientras tanto, puedes preguntarme por texto o voz sobre lugares y accesibilidad en Guanajuato.',
      suggestedPlaceId: contextPlace?.id,
    };
  }

  let reply =
    'Encontré opciones en Guanajuato incluyendo Casa Mercedes, Vamos con Lalo, el Museo Iconográfico del Quijote y el Museo de las Momias de Guanajuato.';
  let suggestedPlaceId: string | undefined = contextPlace?.id || 'casa-mercedes';

  if (
    lower.includes('mercedes') ||
    lower.includes('restaurante') ||
    lower.includes('cenar') ||
    lower.includes('comer')
  ) {
    reply =
      'Casa Mercedes en San Javier, Guanajuato ha sido considerado entre las 100 Experiencias Imperdibles y uno de los 120 mejores restaurantes de México.';
    suggestedPlaceId = 'casa-mercedes';
  } else if (lower.includes('lalo') || lower.includes('brunch') || lower.includes('desayun')) {
    reply =
      'Vamos con Lalo en El Cerrito, Guanajuato ofrece brunch y desayunos. Puedes ver su contenido audiovisual directamente en el feed.';
    suggestedPlaceId = 'vamos-con-lalo';
  } else if (
    lower.includes('quijote') ||
    lower.includes('iconog') ||
    lower.includes('arte') ||
    lower.includes('literatura')
  ) {
    reply =
      'El Museo Iconográfico del Quijote (Cantarranas 1, Zona Centro) reúne la mayor colección inspirada en don Quijote de la Mancha y cartelera cultural.';
    suggestedPlaceId = 'museo-iconografico-del-quijote';
  } else if (
    lower.includes('momia') ||
    lower.includes('panteón') ||
    lower.includes('panteon') ||
    lower.includes('histór') ||
    lower.includes('histor')
  ) {
    reply =
      'El Museo de las Momias de Guanajuato se ubica en Explanada del Panteón Municipal s/n y documenta la historia patrimonial iniciada en la década de 1860.';
    suggestedPlaceId = 'momias-de-guanajuato';
  } else if (lower.includes('pípila') || lower.includes('pipila') || lower.includes('funicular')) {
    reply =
      'El Monumento al Pípila cuenta con acceso confirmado por funicular con plataforma amplia y vista panorámica del centro histórico (91% de compatibilidad).';
    suggestedPlaceId = 'monumento-pipila';
  } else if (lower.includes('café') || lower.includes('cafe') || lower.includes('braille') || lower.includes('tranquilo')) {
    reply =
      'Café San Roque en Plaza San Roque ofrece terraza tranquila sin escalones y menú en braille confirmado. El baño interior aún está por confirmar.';
    suggestedPlaceId = 'cafe-san-roque';
  } else if (lower.includes('teatro') || lower.includes('concierto') || lower.includes('sábado') || lower.includes('evento')) {
    reply =
      'Este sábado a las 19:00 h hay un recital acústico de cámara en el Teatro Juárez. Ten en cuenta que los palcos bajos están por confirmar.';
    suggestedPlaceId = 'concierto-teatro';
  } else if (lower.includes('tour') || lower.includes('centro') || lower.includes('audiodescripción')) {
    reply =
      'El Tour por el centro histórico incluye audiodescripción portátil y guía confirmada con salidas desde Plaza de la Paz a las 10:00 y 17:00 h.';
    suggestedPlaceId = 'tour-centro';
  } else if (lower.includes('accesib') && contextPlace) {
    reply = `${contextPlace.title}: ${contextPlace.characteristics.accessInfo}. ${contextPlace.characteristics.accessibility}`;
    suggestedPlaceId = contextPlace.id;
  }

  if (hasAttachment) {
    reply = `${reply} (Nota: la imagen se adjuntó solo en memoria local; el análisis visual con IA estará disponible al conectar el servicio correspondiente).`;
  }

  return { reply, suggestedPlaceId };
}

export const AssistantSheet: React.FC<AssistantSheetProps> = ({
  open,
  initialMode,
  outputMode = 'text',
  contextPlace,
  onClose,
  onOpenSearch,
  onOpenProfile,
  onVoiceStatusChange,
}) => {
  const [activeMode, setActiveMode] = useState<'text' | 'voice'>(initialMode);
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<{
    name: string;
    sizeLabel: string;
    previewUrl: string;
  } | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [viewportOffset, setViewportOffset] = useState(0);

  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'm-1',
      sender: 'assistant',
      text: contextPlace
        ? `Estoy aquí para ayudarte con "${contextPlace.title}" o encontrar lugares compatibles en Guanajuato. ¿Qué quieres descubrir?`
        : 'Hola, soy el Asistente Diezd10. Pregúntame por rutas, accesibilidad confirmada, monumentos o eventos en Guanajuato.',
    },
  ]);

  const {
    speechRecognitionSupported,
    speechSynthesisSupported,
    voiceStatus,
    setVoiceStatus,
    interimTranscript,
    finalTranscript,
    setFinalTranscript,
    statusMessage,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    cleanupVoice,
  } = useVoiceAssistant('es-MX');

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const handleClose = useCallback(() => {
    cleanupVoice();
    onVoiceStatusChange?.('idle');
    onClose();
  }, [cleanupVoice, onClose, onVoiceStatusChange]);

  // Sincronizar estado del botón central D10
  useEffect(() => {
    if (!open) {
      onVoiceStatusChange?.('idle');
      return;
    }
    const mapped: Record<AssistantVoiceStatus, D10ButtonState> = {
      idle: 'idle',
      'requesting-permission': 'requesting-permission',
      listening: 'listening',
      processing: 'processing',
      speaking: 'speaking',
      denied: 'denied',
      error: 'error',
    };
    onVoiceStatusChange?.(mapped[voiceStatus]);
  }, [open, voiceStatus, onVoiceStatusChange]);

  // Al abrir: modo texto enfoca input inmediatamente; modo voz inicia captura sin abrir teclado
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setActiveMode(initialMode);
    setAttachmentError(null);

    if (initialMode === 'voice') {
      void startListening();
    } else {
      cleanupVoice();
      const timer = window.setTimeout(() => {
        textInputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialMode, startListening, cleanupVoice]);

  // Escape para cerrar y restaurar foco
  useEffect(() => {
    if (!open) {
      if (previousFocusRef.current) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        window.setTimeout(() => target.focus?.(), 0);
      }
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, handleClose]);

  // Limpiar objectURLs en unmount
  useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // VisualViewport para teclado virtual móvil
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setViewportOffset(keyboardHeight);
    };
    updateOffset();
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    return () => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
      setViewportOffset(0);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  if (!open) return null;

  const lastAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.sender === 'assistant');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAttachmentError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setAttachmentError('Solo se admiten archivos de imagen válidos (JPG, PNG, WebP).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setAttachmentError('La imagen supera el límite máximo permitido de 10 MB.');
      return;
    }

    if (attachment?.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.push(previewUrl);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel =
      sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    setAttachment({
      name: file.name,
      sizeLabel,
      previewUrl,
    });
  };

  const removeAttachment = () => {
    if (attachment?.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
    setAttachment(null);
    setAttachmentError(null);
  };

  const submitQuery = (rawText: string, speakResponse = false) => {
    const trimmed = rawText.trim();
    const currentAttachment = attachment;
    if (!trimmed && !currentAttachment) return;

    if (speakResponse) {
      setVoiceStatus('processing');
    }

    const { reply, suggestedPlaceId } = buildAssistantReply(
      trimmed,
      contextPlace,
      Boolean(currentAttachment)
    );

    const userDisplayText = trimmed || `Imagen adjunta: ${currentAttachment?.name}`;
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: userDisplayText,
        attachmentName: currentAttachment?.name,
        attachmentPreviewUrl: currentAttachment?.previewUrl,
      },
      {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: reply,
        suggestedPlaceId,
      },
    ]);

    setInput('');
    setAttachment(null);
    setFinalTranscript('');

    const shouldSpeak =
      speakResponse || outputMode === 'audio' || outputMode === 'both';

    if (shouldSpeak && speechSynthesisSupported) {
      speak(reply);
    } else if (speakResponse) {
      setVoiceStatus('idle');
    }
  };

  const handleSwitchToVoice = () => {
    setActiveMode('voice');
    void startListening();
  };

  const handleSwitchToText = () => {
    cleanupVoice();
    setActiveMode('text');
    window.setTimeout(() => {
      textInputRef.current?.focus();
    }, 20);
  };

  const quickChips = [
    '¿Qué puedo hacer este fin de semana en Guanajuato?',
    '¿El Monumento al Pípila tiene funicular?',
    'Cafés tranquilos con menú en braille',
  ];

  const voiceStatusLabel =
    voiceStatus === 'requesting-permission'
      ? 'Solicitando permiso de micrófono…'
      : voiceStatus === 'listening'
      ? 'Escuchando'
      : voiceStatus === 'processing'
      ? 'Procesando consulta…'
      : voiceStatus === 'speaking'
      ? 'Leyendo respuesta…'
      : voiceStatus === 'denied'
      ? 'Permiso de micrófono denegado'
      : voiceStatus === 'error'
      ? 'Reconocimiento no disponible'
      : 'Listo para hablar';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asistente conversacional Diezd10"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col"
        style={{
          maxHeight:
            viewportOffset > 0 ? `calc(100dvh - ${viewportOffset}px)` : '86dvh',
          paddingBottom:
            viewportOffset > 0
              ? `${viewportOffset}px`
              : 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Header con identidad D10 y contexto del lugar activo */}
        <header className="px-4 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#BE1F23] text-white inline-flex items-center justify-center shrink-0 border border-[#C1B89D]">
              <img
                src={D10_IMAGES.logoD10}
                alt="D10"
                referrerPolicy="no-referrer"
                className="w-5 h-auto object-contain brightness-0 invert"
              />
            </span>
            <div className="min-w-0">
              <h2 className="font-headline text-[16px] font-bold text-[#121214] leading-tight">
                Pregúntale a Diezd10
              </h2>
              <p className="font-body text-[11.5px] text-[#5E5E66] truncate">
                {contextPlace
                  ? `Estás descubriendo ${contextPlace.title}`
                  : 'Descubrimiento y accesibilidad verificada'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar asistente"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] inline-flex items-center justify-center hover:bg-[#E4E4E7] shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Panel de voz cuando el asistente está en modo voz */}
        {activeMode === 'voice' && (
          <section
            aria-label="Asistente por voz"
            className="px-4 py-3 bg-[#FFF8F8] border-b border-[#FFADB5]/50 flex flex-col gap-2.5 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <div role="status" aria-live="polite" className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
                    voiceStatus === 'listening'
                      ? 'bg-[#BE1F23] text-white'
                      : voiceStatus === 'denied' || voiceStatus === 'error'
                      ? 'bg-[#F4F4F6] text-[#52525B]'
                      : 'bg-[#FFF0F1] text-[#BE1F23]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {voiceStatus === 'speaking'
                      ? 'volume_up'
                      : voiceStatus === 'denied' || voiceStatus === 'error'
                      ? 'mic_off'
                      : 'mic'}
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="font-headline text-[13px] font-bold text-[#121214]">
                    {voiceStatusLabel}
                  </p>
                  {statusMessage && (
                    <p className="font-body text-[11.5px] text-[#5E5E66] leading-snug">
                      {statusMessage}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSwitchToText}
                className="px-2.5 py-1 rounded-full bg-white border border-[#E4E4E7] text-[11.5px] font-semibold text-[#121214] hover:bg-[#F7F7F8] shrink-0"
              >
                Cambiar a texto
              </button>
            </div>

            {!speechRecognitionSupported ? (
              <p className="font-body text-[12px] text-[#5E5E66] bg-white rounded-xl border border-[#E4E4E7] p-2.5">
                Tu navegador actual no soporta reconocimiento de voz web. Puedes cambiar a texto para escribir tu consulta.
              </p>
            ) : (
              <>
                <p className="font-body text-[11px] text-[#5E5E66]">
                  El reconocimiento de voz utiliza el servicio del navegador en español (es-MX).
                </p>

                {interimTranscript && (
                  <p className="font-body text-[12.5px] italic text-[#52525B] bg-white/80 rounded-xl px-3 py-1.5 border border-[#E4E4E7]">
                    “{interimTranscript}”
                  </p>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="d10-voice-transcript"
                    className="font-body text-[11px] font-semibold text-[#52525B]"
                  >
                    Transcripción editable
                  </label>
                  <textarea
                    id="d10-voice-transcript"
                    rows={2}
                    value={finalTranscript}
                    onChange={(e) => setFinalTranscript(e.target.value)}
                    placeholder="Tu consulta aparecerá aquí para que puedas revisarla o editarla..."
                    className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 font-body text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {voiceStatus === 'listening' || voiceStatus === 'requesting-permission' ? (
                    <button
                      type="button"
                      onClick={stopListening}
                      className="px-3 py-1.5 rounded-full bg-[#121214] text-white text-[12px] font-semibold"
                    >
                      Detener
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startListening()}
                      className="px-3 py-1.5 rounded-full bg-[#BE1F23] text-white text-[12px] font-semibold"
                    >
                      Hablar de nuevo
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!finalTranscript.trim()}
                    onClick={() => submitQuery(finalTranscript, true)}
                    className="px-3 py-1.5 rounded-full bg-[#FF4D5A] text-white text-[12px] font-semibold disabled:opacity-40"
                  >
                    Enviar consulta
                  </button>

                  {speechSynthesisSupported && lastAssistantMessage && (
                    <button
                      type="button"
                      onClick={() => {
                        if (voiceStatus === 'speaking') {
                          stopSpeaking();
                        } else {
                          speak(lastAssistantMessage.text);
                        }
                      }}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold"
                    >
                      {voiceStatus === 'speaking' ? 'Silenciar respuesta' : 'Leer respuesta'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSwitchToText}
                    className="px-3 py-1.5 rounded-full text-[#52525B] text-[12px] font-semibold hover:bg-white"
                  >
                    Cancelar
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* Historial de conversación */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#F7F7F8]">
          {messages.map((msg) => {
            const matchedPlace = msg.suggestedPlaceId
              ? DISCOVERY_PLACES.find((p) => p.id === msg.suggestedPlaceId)
              : undefined;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-snug ${
                    msg.sender === 'user'
                      ? 'bg-[#121214] text-white'
                      : 'bg-white text-[#121214] border border-[#E4E4E7] shadow-sm'
                  }`}
                >
                  {msg.attachmentPreviewUrl && (
                    <div className="mb-2 rounded-xl overflow-hidden border border-white/15 bg-black/20">
                      <img
                        src={msg.attachmentPreviewUrl}
                        alt={msg.attachmentName || 'Imagen adjunta'}
                        className="max-h-36 w-full object-cover"
                      />
                    </div>
                  )}
                  <p>{msg.text}</p>
                </div>

                {matchedPlace && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenProfile(matchedPlace.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[12px] font-semibold hover:bg-[#FFE6E8]"
                    >
                      Ver {matchedPlace.title} ({matchedPlace.score}%)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenSearch('¿Qué puedo hacer este fin de semana en Guanajuato?');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[#121214] text-[12px] font-medium hover:bg-[#F7F7F8]"
                    >
                      Ver resultados
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Compositor inferior con adjunto de imagen y micrófono alternativo */}
        <footer className="px-3.5 pt-2.5 pb-3.5 bg-white border-t border-[#E4E4E7] space-y-2.5 shrink-0">
          {attachmentError && (
            <p role="alert" className="font-body text-[12px] font-semibold text-[#BE1F23]">
              {attachmentError}
            </p>
          )}

          {attachment && (
            <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7]">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={attachment.previewUrl}
                  alt="Vista previa adjunta"
                  className="w-11 h-11 rounded-lg object-cover border border-[#E4E4E7] shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-body text-[12px] font-semibold text-[#121214] truncate">
                    {attachment.name}
                  </p>
                  <p className="font-body text-[11px] text-[#5E5E66]">
                    Vista previa local · {attachment.sizeLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={removeAttachment}
                aria-label="Quitar imagen adjunta"
                className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold text-[#BE1F23] hover:bg-[#FFF0F1] shrink-0"
              >
                Quitar
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => submitQuery(chip, false)}
                className="shrink-0 px-2.5 py-1.5 rounded-full bg-[#F7F7F8] border border-[#E4E4E7] text-[11.5px] font-medium text-[#121214] hover:border-[#FF4D5A]"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuery(input, false);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Adjuntar imagen"
              className="w-10 h-10 rounded-full bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] inline-flex items-center justify-center shrink-0 hover:bg-[#E4E4E7]"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                add_photo_alternate
              </span>
            </button>

            <input
              ref={textInputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="¿Qué quieres descubrir?"
              className="flex-1 min-w-0 bg-[#F7F7F8] border border-[#E4E4E7] rounded-full px-3.5 py-2.5 text-[13.5px] text-[#121214] placeholder:text-[#5E5E66] focus:outline-none focus:border-[#FF4D5A]"
            />

            <button
              type="button"
              onClick={handleSwitchToVoice}
              aria-label="Consultar por voz"
              className={`w-10 h-10 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                activeMode === 'voice' && voiceStatus === 'listening'
                  ? 'bg-[#BE1F23] border-[#BE1F23] text-white'
                  : 'bg-[#F7F7F8] border-[#E4E4E7] text-[#121214] hover:bg-[#E4E4E7]'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                mic
              </span>
            </button>

            <button
              type="submit"
              disabled={!input.trim() && !attachment}
              aria-label="Enviar consulta"
              className="w-10 h-10 rounded-full bg-[#BE1F23] text-white inline-flex items-center justify-center shrink-0 hover:bg-[#FF4D5A] disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_upward
              </span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
};
