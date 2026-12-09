import React, { useEffect, useState } from 'react';
import {
  Assistant,
  AssistantConversationMessage,
  buildDemoPrivateAssistantReply,
  loadAssistantConversation,
  recordAssistantUsageToOwnerSpace,
  saveAssistantConversation,
} from '../../services/privateAssistantsService';

interface PrivateAssistantSheetProps {
  open: boolean;
  assistant: Assistant | null;
  currentUserId: string;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const PrivateAssistantSheet: React.FC<PrivateAssistantSheetProps> = ({
  open,
  assistant,
  currentUserId,
  onClose,
  onNotify,
}) => {
  const [messages, setMessages] = useState<AssistantConversationMessage[]>([]);
  const [inputText, setInputText] = useState('');

  useEffect(() => {
    if (!open || !assistant) return;
    const conv = loadAssistantConversation(assistant.id, currentUserId);
    setMessages(conv.messages);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, assistant?.id, currentUserId, onClose]);

  if (!open || !assistant) return null;

  const canVoice = assistant.configuration.allowedModalities.includes('voice');

  const sendMessage = (modality: 'text' | 'voice', presetText?: string) => {
    const query = (presetText ?? inputText).trim();
    if (!query) return;

    const now = new Date().toISOString();
    const userMsg: AssistantConversationMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: query,
      createdAt: now,
    };

    const replyMsg: AssistantConversationMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: buildDemoPrivateAssistantReply(assistant, query),
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg, replyMsg];
    setMessages(nextMessages);
    if (!presetText) setInputText('');

    saveAssistantConversation({
      assistantId: assistant.id,
      userId: currentUserId,
      messages: nextMessages,
      updatedAt: now,
    });

    recordAssistantUsageToOwnerSpace({
      id: `usage-${Date.now()}`,
      assistantId: assistant.id,
      actorUserId: currentUserId,
      chargedOwnerSpaceId: assistant.owner.ownerSpaceId,
      modality,
      createdAt: now,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="private-assistant-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#121214] text-white font-headline font-bold text-[13px] flex items-center justify-center shrink-0">
              {assistant.avatarText}
            </span>
            <div className="min-w-0">
              <h2
                id="private-assistant-title"
                className="font-headline text-[16px] font-extrabold text-[#121214] truncate"
              >
                {assistant.name}
              </h2>
              <p className="font-body text-[11.5px] text-[#5E5E66] truncate">
                {assistant.owner.ownerSpaceLabel} · {assistant.membership.accessLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente privado"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="px-4 py-2.5 bg-[#FAFAFB] border-b border-[#E4E4E7] space-y-1 shrink-0">
          <p className="font-body text-[11.5px] text-[#121214]">
            <strong>Privacidad aislada:</strong> esta conversación no se mezcla con el conocimiento público de Diezd10.
          </p>
          {assistant.configuration.redactedForConsultOnly && (
            <p className="font-body text-[11px] text-[#5E5E66]">
              Permiso de solo consulta: instrucciones internas y documentos del propietario permanecen ocultos. El consumo se asigna a {assistant.owner.ownerDisplayName}.
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {messages.length === 0 ? (
            <div className="rounded-2xl border border-[#E4E4E7] bg-[#F7F7F8] p-4 space-y-2">
              <p className="font-body text-[12.5px] font-semibold text-[#121214]">
                {assistant.shortDescription}
              </p>
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                Escribe una pregunta para iniciar la conversación privada en modo demostración.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    sendMessage('text', '¿Qué opciones de acceso o carta tienes confirmadas?')
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[11.5px] font-medium text-[#121214] hover:border-[#FF4D5A]"
                >
                  Consultar información confirmada
                </button>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[12.5px] font-body whitespace-pre-wrap ${
                    msg.sender === 'user'
                      ? 'bg-[#121214] text-white'
                      : 'bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))
          )}
        </div>

        <footer className="px-4 py-3 border-t border-[#E4E4E7] bg-white flex items-center gap-2 shrink-0">
          {canVoice && (
            <button
              type="button"
              onClick={() => {
                sendMessage('voice', 'Consulta rápida por voz sobre disponibilidad y accesos');
                onNotify?.('Nota de voz simulada enviada al asistente privado');
              }}
              aria-label="Simular consulta por voz"
              className="w-10 h-10 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] hover:border-[#FF4D5A] inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                mic
              </span>
            </button>
          )}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                sendMessage('text');
              }
            }}
            placeholder={`Pregunta privada a ${assistant.name}...`}
            className="flex-1 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
          />
          <button
            type="button"
            disabled={!inputText.trim()}
            onClick={() => sendMessage('text')}
            aria-label="Enviar mensaje"
            className="px-3.5 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold hover:bg-[#BE1F23] disabled:opacity-45 shrink-0"
          >
            Enviar
          </button>
        </footer>
      </div>
    </div>
  );
};
