import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import { useB3Capabilities } from '../../hooks/useB3Capabilities';
import {
  checkScriptQuota,
  PermissionsResolution,
  recordScriptConsumption,
} from '../../services/permissionsQuotaService';
import {
  createDefaultBrief,
  estimateReadingSeconds,
  generateDemoSpeechReplyAndScript,
  loadSpeechWorkspace,
  saveSpeechWorkspace,
  SPEECH_PROMPT_SYSTEM_CONTRACT,
  SpeechChatMessage,
  SpeechFormBrief,
  SpeechScriptDocument,
  SpeechWorkspaceState,
  VoiceoverGenerationJob,
} from '../../services/speechStudioService';

export type SpeechStudioTab = 'chat' | 'guiones' | 'voz';

interface D10SpeechSheetProps {
  open: boolean;
  permissions: PermissionsResolution;
  onQuotaUpdated?: () => void;
  onSendAudioToVideos?: (payload: { title: string; durationSec: number }) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const D10SpeechSheet: React.FC<D10SpeechSheetProps> = ({
  open,
  permissions,
  onQuotaUpdated,
  onSendAudioToVideos,
  onClose,
  onNotify,
}) => {
  const spaceId = permissions.context.spaceId;
  const b3 = useB3Capabilities(open);
  const [workspace, setWorkspace] = useState<SpeechWorkspaceState>(() =>
    loadSpeechWorkspace(spaceId, permissions.context.spaceLabel)
  );
  const [activeTab, setActiveTab] = useState<SpeechStudioTab>('chat');
  const [chatInput, setChatInput] = useState('');
  const [showBriefForm, setShowBriefForm] = useState(false);
  const [showPromptConfig, setShowPromptConfig] = useState(false);

  // Script revision editor state
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  // Teleprompter state (no camera access requested)
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [teleprompterPlaying, setTeleprompterPlaying] = useState(false);
  const [teleprompterSpeed, setTeleprompterSpeed] = useState(1);
  const [teleprompterSize, setTeleprompterSize] = useState<'normal' | 'large' | 'xl'>('large');
  const [teleprompterContrast, setTeleprompterContrast] = useState<'dark' | 'cream'>('dark');
  const [teleprompterMirror, setTeleprompterMirror] = useState(false);
  const teleprompterScrollRef = useRef<HTMLDivElement | null>(null);

  // Voiceover options (only shown when plan + phase + service permit)
  const [voiceoverVoice, setVoiceoverVoice] = useState('Sofía · Cálida');
  const [voiceoverLang, setVoiceoverLang] = useState<'es-MX' | 'es-ES'>('es-MX');
  const [voiceoverSpeed, setVoiceoverSpeed] = useState(1);

  useEffect(() => {
    if (!open) return;
    const loaded = loadSpeechWorkspace(spaceId, permissions.context.spaceLabel);
    setWorkspace(loaded);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (teleprompterOpen) {
          setTeleprompterOpen(false);
          setTeleprompterPlaying(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, spaceId, permissions.context.spaceLabel, teleprompterOpen, onClose]);

  const persistWorkspace = (
    updater: (prev: SpeechWorkspaceState) => SpeechWorkspaceState
  ) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      saveSpeechWorkspace(spaceId, next);
      return next;
    });
  };

  const activeThread = useMemo(
    () =>
      workspace.threads.find((t) => t.id === workspace.activeThreadId) ||
      workspace.threads[0],
    [workspace.threads, workspace.activeThreadId]
  );

  const activeScript = useMemo(
    () =>
      workspace.scripts.find((s) => s.id === workspace.activeScriptId) ||
      workspace.scripts[0] ||
      null,
    [workspace.scripts, workspace.activeScriptId]
  );

  useEffect(() => {
    if (activeScript) {
      setEditTitle(activeScript.title);
      setEditBody(activeScript.body);
    } else {
      setEditTitle('');
      setEditBody('');
    }
  }, [activeScript?.id, activeScript?.updatedAt]);

  // Smooth auto-scroll loop for Teleprompter (no camera access)
  useEffect(() => {
    if (!teleprompterOpen || !teleprompterPlaying) return;
    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const delta = (now - lastTime) / 1000;
      lastTime = now;
      const el = teleprompterScrollRef.current;
      if (el) {
        el.scrollTop += delta * 38 * teleprompterSpeed;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
          setTeleprompterPlaying(false);
          return;
        }
      }
      frameId = window.requestAnimationFrame(step);
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [teleprompterOpen, teleprompterPlaying, teleprompterSpeed]);

  if (!open) return null;

  const { limits, consumption } = permissions;
  const remainingScripts = Math.max(0, limits.maxScriptsPerMonth - consumption.scriptsCount);
  const canShowVoiceoverTab =
    permissions.plan !== 'free' && permissions.limits.maxVoiceoverOriginalsPerMonth > 0;

  const approvedScripts = workspace.scripts.filter((s) => s.status === 'aprobado');
  const draftScripts = workspace.scripts.filter((s) => s.status === 'borrador');
  const liveEditSeconds = estimateReadingSeconds(editBody);

  const updateActiveBrief = (patch: Partial<SpeechFormBrief>) => {
    persistWorkspace((prev) => ({
      ...prev,
      threads: prev.threads.map((t) =>
        t.id === activeThread.id
          ? { ...t, brief: { ...t.brief, ...patch }, updatedAt: new Date().toISOString() }
          : t
      ),
    }));
  };

  const handleNewThread = () => {
    const id = `thread-${Date.now()}`;
    const now = new Date().toISOString();
    persistWorkspace((prev) => ({
      ...prev,
      activeThreadId: id,
      threads: [
        {
          id,
          title: `Conversación ${prev.threads.length + 1}`,
          placeId: 'monumento-pipila',
          profileContextLabel: permissions.context.spaceLabel,
          brief: createDefaultBrief(),
          updatedAt: now,
          messages: [
            {
              id: `msg-${Date.now()}`,
              sender: 'assistant',
              text: 'D10 Speech listo. Escribe tu idea o ajusta el contexto para generar tu guion.',
              createdAt: now,
            },
          ],
        },
        ...prev.threads,
      ],
    }));
  };

  const handleSendChat = () => {
    const promptText = chatInput.trim();
    if (!promptText && !showBriefForm) return;

    const place = DISCOVERY_PLACES.find((p) => p.id === activeThread.placeId);
    const newScriptId = `scr-${Date.now()}`;
    const quotaCheck = checkScriptQuota(permissions);

    if (!quotaCheck.allowed) {
      onNotify?.(quotaCheck.reason || 'Límite mensual de guiones alcanzado.');
      return;
    }

    const effectivePrompt =
      promptText ||
      `Genera un guion sobre ${
        activeThread.brief.topic || place?.title || 'mi recorrido en Guanajuato'
      }`;

    const generated = generateDemoSpeechReplyAndScript({
      userPrompt: effectivePrompt,
      brief: activeThread.brief,
      place,
      systemInstruction: workspace.customSystemInstruction,
    });

    const now = new Date().toISOString();
    const userMessage: SpeechChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: effectivePrompt,
      createdAt: now,
    };

    const scriptDoc: SpeechScriptDocument = {
      id: newScriptId,
      title: generated.scriptTitle,
      status: 'borrador',
      version: 1,
      estimatedDurationSec: generated.estimatedDurationSec,
      body: generated.scriptBody,
      placeId: place?.id,
      createdAt: now,
      updatedAt: now,
    };

    const assistantMessage: SpeechChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: generated.assistantText,
      linkedScriptId: newScriptId,
      createdAt: now,
    };

    recordScriptConsumption(spaceId, newScriptId);
    onQuotaUpdated?.();

    persistWorkspace((prev) => ({
      ...prev,
      activeScriptId: newScriptId,
      scripts: [scriptDoc, ...prev.scripts],
      threads: prev.threads.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title:
                t.title.startsWith('Nueva') || t.title.startsWith('Conversación')
                  ? generated.scriptTitle.replace('Guion · ', '')
                  : t.title,
              messages: [...t.messages, userMessage, assistantMessage],
              updatedAt: now,
            }
          : t
      ),
    }));

    setChatInput('');
    onNotify?.('Propuesta de guion generada');
  };

  const handleSaveScriptEdits = () => {
    if (!activeScript) return;
    const updatedSec = estimateReadingSeconds(editBody);
    persistWorkspace((prev) => ({
      ...prev,
      scripts: prev.scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              title: editTitle.trim() || s.title,
              body: editBody,
              estimatedDurationSec: updatedSec,
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
    }));
    onNotify?.('Cambios guardados en el guion');
  };

  const handleToggleApproval = () => {
    if (!activeScript) return;
    const nextStatus = activeScript.status === 'aprobado' ? 'borrador' : 'aprobado';
    const updatedSec = estimateReadingSeconds(editBody);
    persistWorkspace((prev) => ({
      ...prev,
      scripts: prev.scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              title: editTitle.trim() || s.title,
              body: editBody,
              estimatedDurationSec: updatedSec,
              status: nextStatus,
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
    }));
    onNotify?.(
      nextStatus === 'aprobado'
        ? 'Guion aprobado · Ya puedes abrir el Teleprompter'
        : 'Guion regresado a borrador'
    );
  };

  const handleRegenerateScript = () => {
    if (!activeScript) return;
    const place = DISCOVERY_PLACES.find(
      (p) => p.id === (activeScript.placeId || activeThread.placeId)
    );
    const regenerated = generateDemoSpeechReplyAndScript({
      userPrompt: `Nueva variación para ${editTitle || activeScript.title}`,
      brief: activeThread.brief,
      place,
      systemInstruction: workspace.customSystemInstruction,
    });
    // Updating existing draft does not consume another script unit
    setEditBody(regenerated.scriptBody);
    persistWorkspace((prev) => ({
      ...prev,
      scripts: prev.scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              body: regenerated.scriptBody,
              estimatedDurationSec: regenerated.estimatedDurationSec,
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
    }));
    onNotify?.('Guion regenerado en el mismo borrador sin costo extra de cuota');
  };

  const handleNewVersion = () => {
    if (!activeScript) return;
    const now = new Date().toISOString();
    const cloned: SpeechScriptDocument = {
      ...activeScript,
      id: `scr-ver-${Date.now()}`,
      title: `${editTitle.trim() || activeScript.title} (v${activeScript.version + 1})`,
      body: editBody,
      version: activeScript.version + 1,
      status: 'borrador',
      estimatedDurationSec: estimateReadingSeconds(editBody),
      createdAt: now,
      updatedAt: now,
    };
    persistWorkspace((prev) => ({
      ...prev,
      activeScriptId: cloned.id,
      scripts: [cloned, ...prev.scripts],
    }));
    onNotify?.(`Versión v${cloned.version} creada como borrador`);
  };

  const handleDuplicateScript = () => {
    if (!activeScript) return;
    const quotaCheck = checkScriptQuota(permissions);
    if (!quotaCheck.allowed) {
      onNotify?.(quotaCheck.reason || 'Límite mensual de guiones alcanzado.');
      return;
    }
    const newId = `scr-dup-${Date.now()}`;
    const now = new Date().toISOString();
    const dup: SpeechScriptDocument = {
      ...activeScript,
      id: newId,
      title: `${editTitle.trim() || activeScript.title} (copia)`,
      body: editBody,
      status: 'borrador',
      version: 1,
      estimatedDurationSec: estimateReadingSeconds(editBody),
      createdAt: now,
      updatedAt: now,
    };
    recordScriptConsumption(spaceId, newId);
    onQuotaUpdated?.();
    persistWorkspace((prev) => ({
      ...prev,
      activeScriptId: newId,
      scripts: [dup, ...prev.scripts],
    }));
    onNotify?.('Guion duplicado');
  };

  const handleRequestVoiceoverJob = (script: SpeechScriptDocument) => {
    const job: VoiceoverGenerationJob = {
      id: `vo-${Date.now()}`,
      scriptId: script.id,
      scriptTitle: script.title,
      voiceId: voiceoverVoice,
      language: voiceoverLang,
      speed: voiceoverSpeed,
      estimatedSeconds: Math.max(5, Math.round(script.estimatedDurationSec / voiceoverSpeed)),
      status: 'pending_backend_integration',
      createdAt: new Date().toISOString(),
    };
    persistWorkspace((prev) => ({
      ...prev,
      voiceoverJobs: [job, ...prev.voiceoverJobs],
    }));
    onNotify?.(
      b3.voiceover
        ? 'Solicitud de voz en off preparada; sintetiza y alinea el audio en D10 Business / Publish.'
        : 'Solicitud de voz en off registrada para el flujo de publicación.'
    );
  };

  const teleprompterFontClass =
    teleprompterSize === 'xl'
      ? 'text-[30px] leading-[1.45]'
      : teleprompterSize === 'large'
      ? 'text-[23px] leading-[1.5]'
      : 'text-[18px] leading-[1.55]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-speech-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/75"
      onClick={(e) => {
        if (e.target === e.currentTarget && !teleprompterOpen) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[92dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-2.5 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="d10-speech-title"
                className="font-headline text-[18px] font-extrabold text-[#121214]"
              >
                SPEECH · D10 Guiones
              </h2>
              <span className="font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded bg-[#FFF0F1] text-[#BE1F23]">
                {remainingScripts}/{limits.maxScriptsPerMonth} guiones disp.
              </span>
            </div>
            <p className="font-body text-[11.5px] text-[#5E5E66] truncate mt-0.5">
              {permissions.context.spaceLabel} · {permissions.planLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar SPEECH"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Sub-navigation */}
        <div
          role="tablist"
          aria-label="Secciones de SPEECH"
          className={`px-4 pt-2.5 pb-2 border-b border-[#E4E4E7] grid gap-1.5 shrink-0 ${
            canShowVoiceoverTab ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={`py-2 rounded-xl text-[12.5px] font-semibold border ${
              activeTab === 'chat'
                ? 'bg-[#121214] text-white border-[#121214]'
                : 'bg-[#F7F7F8] text-[#52525B] border-[#E4E4E7]'
            }`}
          >
            Chat abierto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guiones'}
            onClick={() => setActiveTab('guiones')}
            className={`py-2 rounded-xl text-[12.5px] font-semibold border ${
              activeTab === 'guiones'
                ? 'bg-[#121214] text-white border-[#121214]'
                : 'bg-[#F7F7F8] text-[#52525B] border-[#E4E4E7]'
            }`}
          >
            Guiones ({workspace.scripts.length})
          </button>
          {canShowVoiceoverTab && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'voz'}
              onClick={() => setActiveTab('voz')}
              className={`py-2 rounded-xl text-[12.5px] font-semibold border ${
                activeTab === 'voz'
                  ? 'bg-[#121214] text-white border-[#121214]'
                  : 'bg-[#F7F7F8] text-[#52525B] border-[#E4E4E7]'
              }`}
            >
              Voz en off
            </button>
          )}
        </div>

        {/* Tab 1: Main Open Chat */}
        {activeTab === 'chat' && (
          <>
            <div className="px-4 py-2 bg-[#FAFAFB] border-b border-[#E4E4E7] flex items-center justify-between gap-2 shrink-0">
              <select
                aria-label="Historial de conversaciones Speech"
                value={activeThread.id}
                onChange={(e) =>
                  persistWorkspace((prev) => ({ ...prev, activeThreadId: e.target.value }))
                }
                className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#121214]"
              >
                {workspace.threads.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleNewThread}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[11.5px] font-semibold text-[#121214] hover:border-[#FF4D5A] shrink-0"
              >
                + Nuevo chat
              </button>

              <button
                type="button"
                aria-pressed={showBriefForm}
                onClick={() => setShowBriefForm((v) => !v)}
                aria-label="Formulario guiado opcional"
                title="Abrir o cerrar formulario guiado opcional"
                className={`px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                  showBriefForm
                    ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                    : 'bg-white text-[#121214] border-[#E4E4E7]'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  tune
                </span>
                <span>Formulario</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {/* Context place + collapsible prompt system */}
              <div className="flex items-center gap-2">
                <select
                  aria-label="Lugar o ficha de referencia"
                  value={activeThread.placeId || ''}
                  onChange={(e) => {
                    const nextPlaceId = e.target.value || undefined;
                    persistWorkspace((prev) => ({
                      ...prev,
                      threads: prev.threads.map((t) =>
                        t.id === activeThread.id ? { ...t, placeId: nextPlaceId } : t
                      ),
                    }));
                  }}
                  className="flex-1 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px] text-[#121214]"
                >
                  <option value="">Tema libre (sin lugar adjunto)</option>
                  {DISCOVERY_PLACES.map((p) => (
                    <option key={p.id} value={p.id}>
                      Referencia: {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowPromptConfig((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] text-[11px] font-semibold text-[#52525B] shrink-0"
                >
                  {showPromptConfig ? 'Ocultar prompt' : 'Metodología'}
                </button>
              </div>

              {showPromptConfig && (
                <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2">
                  <p className="font-headline text-[12px] font-bold text-[#121214]">
                    Sistema de prompts adaptable (base 8 pasos)
                  </p>
                  <p className="font-body text-[11px] text-[#5E5E66]">
                    {SPEECH_PROMPT_SYSTEM_CONTRACT.join(' · ')}
                  </p>
                  <textarea
                    rows={2}
                    value={workspace.customSystemInstruction}
                    onChange={(e) =>
                      persistWorkspace((prev) => ({
                        ...prev,
                        customSystemInstruction: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11.5px] text-[#121214]"
                  />
                </div>
              )}

              {/* Optional structured brief toggleable via icon */}
              {showBriefForm && (
                <section
                  aria-label="Formulario opcional de guion"
                  className="rounded-2xl border border-[#FFADB5] bg-[#FFF0F1]/40 p-3 space-y-2.5"
                >
                  <p className="font-headline text-[12.5px] font-bold text-[#BE1F23]">
                    Parámetros opcionales (no obligatorios para conversar)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={activeThread.brief.objective}
                      onChange={(e) => updateActiveBrief({ objective: e.target.value })}
                      placeholder="Objetivo"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={activeThread.brief.topic}
                      onChange={(e) => updateActiveBrief({ topic: e.target.value })}
                      placeholder="Tema principal"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={activeThread.brief.productOrService}
                      onChange={(e) => updateActiveBrief({ productOrService: e.target.value })}
                      placeholder="Lugar o servicio"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={activeThread.brief.audience}
                      onChange={(e) => updateActiveBrief({ audience: e.target.value })}
                      placeholder="Público objetivo"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                    <select
                      value={activeThread.brief.tone}
                      onChange={(e) =>
                        updateActiveBrief({
                          tone: e.target.value as SpeechFormBrief['tone'],
                        })
                      }
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    >
                      <option value="Accesible">Tono: Accesible</option>
                      <option value="Informativo">Tono: Informativo</option>
                      <option value="Cálido">Tono: Cálido</option>
                      <option value="Dinámico">Tono: Dinámico</option>
                    </select>
                    <select
                      value={activeThread.brief.durationSec}
                      onChange={(e) =>
                        updateActiveBrief({ durationSec: Number(e.target.value) })
                      }
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    >
                      <option value={20}>Breve (~20 s)</option>
                      <option value={45}>Estándar (~45 s)</option>
                      <option value={60}>Completo (~60 s)</option>
                      <option value={90}>Extendido (~90 s)</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={activeThread.brief.differentiators}
                    onChange={(e) => updateActiveBrief({ differentiators: e.target.value })}
                    placeholder="Diferenciadores observados"
                    className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                  <input
                    type="text"
                    value={activeThread.brief.confirmedInfo}
                    onChange={(e) => updateActiveBrief({ confirmedInfo: e.target.value })}
                    placeholder="Información confirmada (horarios, accesos, precios verificados)"
                    className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={activeThread.brief.cta}
                      onChange={(e) => updateActiveBrief({ cta: e.target.value })}
                      placeholder="Llamada a la acción (CTA)"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={activeThread.brief.restrictions}
                      onChange={(e) => updateActiveBrief({ restrictions: e.target.value })}
                      placeholder="Restricciones"
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                    />
                  </div>
                </section>
              )}

              {/* Messages */}
              <div className="space-y-2.5">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[12.5px] font-body space-y-2 ${
                        msg.sender === 'user'
                          ? 'bg-[#121214] text-white'
                          : 'bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.linkedScriptId && (
                        <button
                          type="button"
                          onClick={() => {
                            persistWorkspace((prev) => ({
                              ...prev,
                              activeScriptId: msg.linkedScriptId!,
                            }));
                            setActiveTab('guiones');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF4D5A] text-white text-[11.5px] font-semibold"
                        >
                          <span>Revisar y aprobar guion</span>
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            arrow_forward
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <footer className="px-4 py-3 border-t border-[#E4E4E7] bg-white flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                placeholder="Describe el guion o video que quieres crear..."
                className="flex-1 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
              />
              <button
                type="button"
                disabled={remainingScripts <= 0 && !chatInput.trim()}
                onClick={handleSendChat}
                className="px-3.5 py-2 rounded-xl bg-[#BE1F23] text-white text-[12.5px] font-semibold hover:bg-[#FF4D5A] disabled:opacity-45 shrink-0"
              >
                Generar
              </button>
            </footer>
          </>
        )}

        {/* Tab 2: Guiones y Teleprompter */}
        {activeTab === 'guiones' && (
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
            {workspace.scripts.length === 0 ? (
              <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-6 text-center space-y-2.5">
                <p className="font-headline text-[14px] font-bold text-[#121214]">
                  Aún no tienes guiones guardados
                </p>
                <p className="font-body text-[12px] text-[#5E5E66]">
                  Pide una primera propuesta en el chat abierto para editarla, versionarla y leerla en el teleprompter.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold"
                >
                  Ir al chat Speech
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-[11.5px] font-body text-[#5E5E66]">
                  <span>
                    Borradores: <strong>{draftScripts.length}</strong> · Aprobados:{' '}
                    <strong className="text-[#065F46]">{approvedScripts.length}</strong>
                  </span>
                </div>

                <select
                  aria-label="Seleccionar guion"
                  value={activeScript?.id || ''}
                  onChange={(e) =>
                    persistWorkspace((prev) => ({ ...prev, activeScriptId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[12.5px] font-semibold text-[#121214]"
                >
                  {workspace.scripts.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.status === 'aprobado' ? 'APROBADO' : 'Borrador'} v{s.version}] {s.title}
                    </option>
                  ))}
                </select>

                {activeScript && (
                  <section className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-md font-mono text-[10.5px] font-bold ${
                          activeScript.status === 'aprobado'
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : 'bg-[#FEF3C7] text-[#92400E]'
                        }`}
                      >
                        {activeScript.status === 'aprobado' ? 'APROBADO' : 'BORRADOR'} · v
                        {activeScript.version}
                      </span>
                      <span className="font-mono text-[11.5px] text-[#5E5E66]">
                        Lectura est.: ~{liveEditSeconds} s
                      </span>
                    </div>

                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px] font-semibold text-[#121214]"
                    />

                    <textarea
                      rows={9}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#121214]"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleSaveScriptEdits}
                        className="py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold"
                      >
                        Guardar cambios
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleApproval}
                        className={`py-2 rounded-xl text-[12px] font-semibold ${
                          activeScript.status === 'aprobado'
                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40'
                            : 'bg-[#ECFDF5] text-[#065F46] border border-[#10B981]/40'
                        }`}
                      >
                        {activeScript.status === 'aprobado'
                          ? 'Volver a borrador'
                          : 'Aprobar guion'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(editBody).catch(() => {});
                          onNotify?.('Guion copiado');
                        }}
                        className="py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold"
                      >
                        Copiar texto
                      </button>
                      <button
                        type="button"
                        onClick={handleRegenerateScript}
                        className="py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold"
                      >
                        Regenerar (demo)
                      </button>
                      <button
                        type="button"
                        onClick={handleNewVersion}
                        className="py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold"
                      >
                        Crear v{activeScript.version + 1}
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicateScript}
                        className="py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold"
                      >
                        Duplicar guion
                      </button>
                    </div>

                    {/* Teleprompter entry point */}
                    <div className="pt-2 border-t border-[#E4E4E7] space-y-1.5">
                      <button
                        type="button"
                        disabled={activeScript.status !== 'aprobado'}
                        onClick={() => {
                          handleSaveScriptEdits();
                          setTeleprompterOpen(true);
                          setTeleprompterPlaying(false);
                        }}
                        className="w-full py-2.5 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-semibold hover:bg-[#BE1F23] disabled:opacity-45 flex items-center justify-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          subtitles
                        </span>
                        <span>Abrir Teleprompter</span>
                      </button>
                      {activeScript.status !== 'aprobado' && (
                        <p className="font-body text-[11px] text-[#5E5E66] text-center">
                          Aprueba el guion primero para habilitar la lectura en Teleprompter.
                        </p>
                      )}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* Tab 3: Voiceover Generation (available in paid plans & Personal Premium) */}
        {activeTab === 'voz' && canShowVoiceoverTab && (
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
            <section className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-[14px] font-bold text-[#121214]">
                  Generación de voz en off
                </h3>
                <span className="px-2 py-0.5 rounded bg-white border border-[#E4E4E7] font-mono text-[10px] text-[#52525B]">
                  {b3.voiceover ? 'TTS en servidor activo' : 'Preparado para D10 Publish'}
                </span>
              </div>
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                Prepara y gestiona pistas de narración a partir de tus guiones aprobados (tope mensual del 30% de originales: {permissions.limits.maxVoiceoverOriginalsPerMonth}).
              </p>

              {approvedScripts.length === 0 ? (
                <p className="font-body text-[12px] text-[#92400E] bg-[#FEF3C7] rounded-xl p-2.5">
                  Aprueba al menos un guion en la pestaña Guiones para solicitar su locución.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Voz"
                      value={voiceoverVoice}
                      onChange={(e) => setVoiceoverVoice(e.target.value)}
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12px]"
                    >
                      <option value="Sofía · Cálida">Sofía · Cálida</option>
                      <option value="Mateo · Claro">Mateo · Claro</option>
                      <option value="Valeria · Dinámica">Valeria · Dinámica</option>
                    </select>
                    <select
                      aria-label="Idioma"
                      value={voiceoverLang}
                      onChange={(e) =>
                        setVoiceoverLang(e.target.value as 'es-MX' | 'es-ES')
                      }
                      className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12px]"
                    >
                      <option value="es-MX">Español (MX)</option>
                      <option value="es-ES">Español (ES)</option>
                    </select>
                  </div>

                  <label className="block font-body text-[12px] text-[#121214]">
                    Velocidad ({voiceoverSpeed.toFixed(1)}x)
                    <input
                      type="range"
                      min={0.8}
                      max={1.3}
                      step={0.1}
                      value={voiceoverSpeed}
                      onChange={(e) => setVoiceoverSpeed(Number(e.target.value))}
                      className="w-full accent-[#FF4D5A]"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => handleRequestVoiceoverJob(approvedScripts[0])}
                    className="w-full py-2.5 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
                  >
                    Registrar solicitud de voz en off
                  </button>
                </>
              )}
            </section>

            {workspace.voiceoverJobs.length > 0 && (
              <section className="space-y-2">
                <h4 className="font-headline text-[13px] font-bold text-[#121214]">
                  Historial de solicitudes
                </h4>
                {workspace.voiceoverJobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-xl border border-[#E4E4E7] bg-white p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-[12.5px] font-semibold text-[#121214] truncate">
                        {job.scriptTitle}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66]">
                        {job.voiceId} · {job.language} · ~{job.estimatedSeconds} s · Pendiente de motor de audio
                      </p>
                    </div>
                    {onSendAudioToVideos && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendAudioToVideos({
                            title: job.scriptTitle,
                            durationSec: job.estimatedSeconds,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F8] border border-[#E4E4E7] text-[11px] font-semibold text-[#121214] shrink-0"
                      >
                        Enviar a VIDEOS
                      </button>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Teleprompter Reading Overlay (NO camera request) */}
      {teleprompterOpen && activeScript && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Teleprompter de lectura"
          className={`fixed inset-0 z-[60] flex flex-col ${
            teleprompterContrast === 'dark'
              ? 'bg-[#09090B] text-white'
              : 'bg-[#FFFBEB] text-[#121214]'
          }`}
        >
          <header className="px-4 py-3 border-b border-current/15 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <p className="font-mono text-[10.5px] uppercase tracking-wider opacity-70">
                Teleprompter · Sin cámara
              </p>
              <h3 className="font-headline text-[14px] font-bold truncate">
                {editTitle || activeScript.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setTeleprompterOpen(false);
                setTeleprompterPlaying(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold shrink-0"
            >
              Salir
            </button>
          </header>

          <div
            ref={teleprompterScrollRef}
            className="flex-1 overflow-y-auto px-6 py-12 max-w-[640px] w-full mx-auto"
          >
            <p
              className={`font-headline font-bold whitespace-pre-wrap select-none pb-[55vh] ${teleprompterFontClass} ${
                teleprompterMirror ? 'scale-x-[-1]' : ''
              }`}
            >
              {editBody}
            </p>
          </div>

          <footer
            className="px-4 py-3 border-t border-current/15 bg-black/20 backdrop-blur-md space-y-2.5 shrink-0"
            style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setTeleprompterPlaying((v) => !v)}
                className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-bold min-w-[110px]"
              >
                {teleprompterPlaying ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeleprompterPlaying(false);
                  if (teleprompterScrollRef.current) {
                    teleprompterScrollRef.current.scrollTop = 0;
                  }
                }}
                className="px-3 py-2 rounded-xl border border-current/25 text-[12.5px] font-semibold"
              >
                Reiniciar
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <label className="flex items-center gap-2">
                <span>Vel. {teleprompterSpeed.toFixed(1)}x</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={teleprompterSpeed}
                  onChange={(e) => setTeleprompterSpeed(Number(e.target.value))}
                  className="w-24 accent-[#FF4D5A]"
                />
              </label>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setTeleprompterSize((s) =>
                      s === 'normal' ? 'large' : s === 'large' ? 'xl' : 'normal'
                    )
                  }
                  className="px-2.5 py-1 rounded-lg border border-current/25 font-semibold"
                >
                  Texto: {teleprompterSize.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTeleprompterContrast((c) => (c === 'dark' ? 'cream' : 'dark'))
                  }
                  className="px-2.5 py-1 rounded-lg border border-current/25 font-semibold"
                >
                  {teleprompterContrast === 'dark' ? 'Claro' : 'Oscuro'}
                </button>
                <button
                  type="button"
                  aria-pressed={teleprompterMirror}
                  onClick={() => setTeleprompterMirror((m) => !m)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    teleprompterMirror
                      ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                      : 'border-current/25'
                  }`}
                >
                  Espejo
                </button>
              </div>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
};
