import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import {
  canPerformAction,
  consumeQuota,
  PermissionsResolution,
} from '../../services/permissionsQuotaService';
import {
  createDefaultBrief,
  estimateReadingSeconds,
  generateDemoSpeechReplyAndScript,
  loadSpeechWorkspace,
  saveSpeechWorkspace,
  SPEECH_PROMPT_SYSTEM_CONTRACT,
  SpeechChatMessage,
  SpeechScriptDocument,
  SpeechWorkspaceState,
  VoiceoverGenerationJob,
} from '../../services/speechStudioService';

interface BusinessSpeechViewProps {
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  onQuotaUpdated: () => void;
  onNotify: (msg: string) => void;
}

export const BusinessSpeechView: React.FC<BusinessSpeechViewProps> = ({
  activeProfile,
  permissions,
  roleCapabilities,
  onQuotaUpdated,
  onNotify,
}) => {
  const spaceId = permissions.context.spaceId;
  const [workspace, setWorkspace] = useState<SpeechWorkspaceState>(() =>
    loadSpeechWorkspace(spaceId, permissions.context.spaceLabel)
  );
  const [chatInput, setChatInput] = useState('');
  const [showBrief, setShowBrief] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [teleprompterPlaying, setTeleprompterPlaying] = useState(false);
  const [teleprompterSpeed, setTeleprompterSpeed] = useState(1);
  const [teleprompterMirror, setTeleprompterMirror] = useState(false);
  const teleprompterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWorkspace(loadSpeechWorkspace(spaceId, permissions.context.spaceLabel));
  }, [spaceId, permissions.context.spaceLabel]);

  const persist = (updater: (prev: SpeechWorkspaceState) => SpeechWorkspaceState) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      saveSpeechWorkspace(spaceId, next);
      return next;
    });
  };

  const activeThread = useMemo(
    () => workspace.threads.find((t) => t.id === workspace.activeThreadId) || workspace.threads[0],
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

  useEffect(() => {
    if (!teleprompterOpen || !teleprompterPlaying) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      const el = teleprompterRef.current;
      if (el) {
        el.scrollTop += delta * 42 * teleprompterSpeed;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
          setTeleprompterPlaying(false);
          return;
        }
      }
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [teleprompterOpen, teleprompterPlaying, teleprompterSpeed]);

  const handleSend = () => {
    if (!roleCapabilities.canCreateOrUploadMedia) {
      onNotify('Tu rol actual de Lector no permite generar nuevos guiones.');
      return;
    }
    const prompt = chatInput.trim();
    if (!prompt) return;

    const check = canPerformAction(permissions, 'script');
    if (!check.allowed) {
      onNotify(check.reason || 'Límite mensual de guiones alcanzado.');
      return;
    }

    const linkedCatalogPlace = DISCOVERY_PLACES.find(
      (p) => p.id === (activeProfile?.linkedCatalogPlaceId || activeThread.placeId)
    );

    const generated = generateDemoSpeechReplyAndScript({
      userPrompt: prompt,
      brief: activeThread.brief,
      place: linkedCatalogPlace,
      systemInstruction: workspace.customSystemInstruction,
    });

    const newScriptId = `scr-${Date.now()}`;
    const now = new Date().toISOString();
    const userMsg: SpeechChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: prompt,
      createdAt: now,
    };
    const scriptDoc: SpeechScriptDocument = {
      id: newScriptId,
      title: generated.scriptTitle,
      status: 'borrador',
      version: 1,
      estimatedDurationSec: generated.estimatedDurationSec,
      body: generated.scriptBody,
      placeId: linkedCatalogPlace?.id,
      createdAt: now,
      updatedAt: now,
    };
    const botMsg: SpeechChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: generated.assistantText,
      linkedScriptId: newScriptId,
      createdAt: now,
    };

    consumeQuota(spaceId, 'script', newScriptId, 0);
    onQuotaUpdated();

    persist((prev) => ({
      ...prev,
      activeScriptId: newScriptId,
      scripts: [scriptDoc, ...prev.scripts],
      threads: prev.threads.map((t) =>
        t.id === activeThread.id
          ? { ...t, messages: [...t.messages, userMsg, botMsg], updatedAt: now }
          : t
      ),
    }));
    setChatInput('');
  };

  const handleRequestVoiceover = () => {
    if (!activeScript) return;
    if (!permissions.permissions.canUseVoiceoverGeneration) {
      onNotify(
        permissions.permissions.voiceoverUnavailableReason ||
          'Generación de audio de voz pendiente de integración backend.'
      );
      return;
    }
    const check = canPerformAction(permissions, 'voiceover_original', {
      entityId: activeScript.id,
    });
    if (!check.allowed) {
      onNotify(check.reason || 'Tope mensual de voz en off alcanzado (30%).');
      return;
    }
    consumeQuota(spaceId, 'voiceover_original', activeScript.id, activeScript.estimatedDurationSec);
    onQuotaUpdated();
    const job: VoiceoverGenerationJob = {
      id: `vo-${Date.now()}`,
      scriptId: activeScript.id,
      scriptTitle: activeScript.title,
      voiceId: 'Sofía · Comercial',
      language: 'es-MX',
      speed: 1,
      estimatedSeconds: activeScript.estimatedDurationSec,
      status: 'pending_backend_integration',
      createdAt: new Date().toISOString(),
    };
    persist((prev) => ({ ...prev, voiceoverJobs: [job, ...prev.voiceoverJobs] }));
    onNotify('Solicitud de voz en off registrada (síntesis TTS pendiente de backend)');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left History Sidebar */}
      <aside className="xl:col-span-3 bg-white rounded-2xl border border-[#EBEBEF] p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-bold text-[#121214]">Conversaciones</h2>
          {roleCapabilities.canCreateOrUploadMedia && (
            <button
              type="button"
              onClick={() => {
                const id = `thread-${Date.now()}`;
                const now = new Date().toISOString();
                persist((prev) => ({
                  ...prev,
                  activeThreadId: id,
                  threads: [
                    {
                      id,
                      title: `Hilo ${prev.threads.length + 1}`,
                      placeId: activeProfile?.linkedCatalogPlaceId,
                      profileContextLabel: activeProfile?.name || permissions.context.spaceLabel,
                      brief: createDefaultBrief(),
                      messages: [
                        {
                          id: `w-${Date.now()}`,
                          sender: 'assistant',
                          text: '[Demo D10 Speech] Nuevo hilo iniciado para tu perfil comercial.',
                          createdAt: now,
                        },
                      ],
                      updatedAt: now,
                    },
                    ...prev.threads,
                  ],
                }));
              }}
              className="text-[12px] font-semibold text-[#FF4D5A] hover:underline"
            >
              + Nuevo
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          {workspace.threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => persist((prev) => ({ ...prev, activeThreadId: t.id }))}
              className={`w-full text-left px-3 py-2 rounded-xl text-[12.5px] font-medium border ${
                t.id === activeThread.id
                  ? 'border-[#FF4D5A] bg-[#FFF0F1]/40 text-[#121214] font-semibold'
                  : 'border-[#E4E4E7] bg-[#FAFAFB] text-[#52525B]'
              }`}
            >
              <p className="truncate">{t.title}</p>
              <p className="text-[10.5px] text-[#8E8E98]">{t.messages.length} mensajes</p>
            </button>
          ))}
        </div>

        <div className="pt-2 border-t border-[#EBEBEF]">
          <p className="text-[11px] font-semibold text-[#52525B] mb-1">
            Guiones ({workspace.scripts.length}) · Restantes: {permissions.remaining.scripts}
          </p>
          <div className="space-y-1 max-h-52 overflow-y-auto">
            {workspace.scripts.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => persist((prev) => ({ ...prev, activeScriptId: s.id }))}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-[12px] border ${
                  s.id === activeScript?.id
                    ? 'border-[#121214] bg-[#121214] text-white'
                    : 'border-[#E4E4E7] bg-white text-[#121214]'
                }`}
              >
                <p className="font-semibold truncate">{s.title}</p>
                <p className="text-[10px] opacity-75">
                  v{s.version} · {s.status} · ~{s.estimatedDurationSec}s
                </p>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Center Chat */}
      <section className="xl:col-span-4 bg-white rounded-2xl border border-[#EBEBEF] p-4 shadow-sm flex flex-col gap-3 min-h-[520px]">
        <div className="flex items-center justify-between border-b border-[#EBEBEF] pb-3">
          <div>
            <h2 className="text-[15px] font-bold text-[#121214]">Asistente Speech (Demo)</h2>
            <p className="text-[11.5px] text-[#52525B]">
              {activeProfile ? `Perfil: ${activeProfile.name}` : 'Guiones en 8 piezas narrativas'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBrief((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] text-[11.5px] font-semibold text-[#121214]"
          >
            {showBrief ? 'Ocultar brief' : 'Brief opcional'}
          </button>
        </div>

        {showBrief && (
          <div className="rounded-xl bg-[#FAFAFB] border border-[#E4E4E7] p-3 space-y-2 text-[12px]">
            <p className="font-semibold text-[#121214]">8 pasos: {SPEECH_PROMPT_SYSTEM_CONTRACT.join(' · ')}</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={activeThread.brief.topic}
                onChange={(e) =>
                  persist((prev) => ({
                    ...prev,
                    threads: prev.threads.map((t) =>
                      t.id === activeThread.id
                        ? { ...t, brief: { ...t.brief, topic: e.target.value } }
                        : t
                    ),
                  }))
                }
                placeholder="Tema o producto"
                className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5"
              />
              <input
                type="number"
                min={10}
                max={180}
                value={activeThread.brief.durationSec}
                onChange={(e) =>
                  persist((prev) => ({
                    ...prev,
                    threads: prev.threads.map((t) =>
                      t.id === activeThread.id
                        ? { ...t, brief: { ...t.brief, durationSec: Number(e.target.value) || 45 } }
                        : t
                    ),
                  }))
                }
                placeholder="Duración (s)"
                className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5"
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[360px] pr-1">
          {activeThread.messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                m.sender === 'user'
                  ? 'bg-[#121214] text-white ml-6'
                  : 'bg-[#F7F7F8] text-[#121214] mr-6 border border-[#EBEBEF]'
              }`}
            >
              {m.text}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2 pt-2 border-t border-[#EBEBEF]"
        >
          <input
            type="text"
            disabled={!roleCapabilities.canCreateOrUploadMedia}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              roleCapabilities.canCreateOrUploadMedia
                ? 'Describe el guion que necesitas...'
                : 'Solo lectura'
            }
            className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
          />
          <button
            type="submit"
            disabled={!roleCapabilities.canCreateOrUploadMedia || !chatInput.trim()}
            className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold disabled:opacity-50"
          >
            Generar
          </button>
        </form>
      </section>

      {/* Right Script Editor & Teleprompter */}
      <section className="xl:col-span-5 bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm space-y-4">
        {!activeScript ? (
          <div className="py-12 text-center text-[13px] text-[#52525B]">
            Genera una propuesta desde el chat izquierdo para editar, aprobar o abrir en Teleprompter.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10.5px] text-[#52525B]">
                  Versión v{activeScript.version} · {activeScript.status.toUpperCase()} · ~
                  {estimateReadingSeconds(editBody)} s lectura
                </span>
                <h3 className="text-[16px] font-bold text-[#121214]">Editor de guion</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTeleprompterOpen(true);
                  setTeleprompterPlaying(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
              >
                Abrir Teleprompter
              </button>
            </div>

            <input
              type="text"
              disabled={!roleCapabilities.canCreateOrUploadMedia}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13.5px] font-semibold"
            />

            <textarea
              rows={11}
              disabled={!roleCapabilities.canCreateOrUploadMedia}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2.5 text-[13px] leading-relaxed"
            />

            <div className="flex flex-wrap gap-2">
              {roleCapabilities.canCreateOrUploadMedia && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      persist((prev) => ({
                        ...prev,
                        scripts: prev.scripts.map((s) =>
                          s.id === activeScript.id
                            ? {
                                ...s,
                                title: editTitle.trim() || s.title,
                                body: editBody,
                                estimatedDurationSec: estimateReadingSeconds(editBody),
                                updatedAt: new Date().toISOString(),
                              }
                            : s
                        ),
                      }));
                      onNotify('Cambios guardados');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextStatus = activeScript.status === 'aprobado' ? 'borrador' : 'aprobado';
                      persist((prev) => ({
                        ...prev,
                        scripts: prev.scripts.map((s) =>
                          s.id === activeScript.id ? { ...s, status: nextStatus } : s
                        ),
                      }));
                      onNotify(
                        nextStatus === 'aprobado' ? 'Guion aprobado' : 'Regresado a borrador'
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-[#ECFDF5] text-[#065F46] text-[12px] font-semibold"
                  >
                    {activeScript.status === 'aprobado' ? 'Aprobado ✓' : 'Aprobar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cloned: SpeechScriptDocument = {
                        ...activeScript,
                        id: `scr-v-${Date.now()}`,
                        title: `${editTitle.trim() || activeScript.title} (v${activeScript.version + 1})`,
                        version: activeScript.version + 1,
                        body: editBody,
                        status: 'borrador',
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                      };
                      persist((prev) => ({
                        ...prev,
                        activeScriptId: cloned.id,
                        scripts: [cloned, ...prev.scripts],
                      }));
                      onNotify(`Nueva versión v${cloned.version} creada`);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] text-[12px] font-semibold text-[#121214]"
                  >
                    Nueva versión
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(editBody).catch(() => {});
                  onNotify('Guion copiado');
                }}
                className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] text-[12px] font-semibold text-[#52525B]"
              >
                Copiar
              </button>
            </div>

            {/* Voz en off (tope 30% + condicionado al servicio backend) */}
            <div className="rounded-xl border border-[#EBEBEF] bg-[#FAFAFB] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-[#121214]">
                  Voz en off (tope 30%: {permissions.consumption.voiceoverOriginalsUsed}/
                  {permissions.limits.maxVoiceoverOriginalsPerMonth})
                </span>
                <span className="font-mono text-[10px] text-[#5E5E66]">
                  {permissions.voiceoverServiceEnabled ? 'Disponible' : 'Servicio pendiente'}
                </span>
              </div>
              <p className="text-[11.5px] text-[#52525B]">
                {permissions.permissions.voiceoverUnavailableReason ||
                  'Genera pista de narración reutilizable en D10 Videos.'}
              </p>
              <button
                type="button"
                onClick={handleRequestVoiceover}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[12px] font-semibold text-[#121214] hover:border-[#FF4D5A]"
              >
                Solicitar voz en off para este guion
              </button>
            </div>
          </>
        )}
      </section>

      {/* Fullscreen Teleprompter */}
      {teleprompterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Teleprompter D10 Speech"
          className="fixed inset-0 z-50 bg-[#121214] text-white flex flex-col"
        >
          <header className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-bold">{editTitle || 'Teleprompter'}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTeleprompterPlaying((p) => !p)}
                className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-semibold"
              >
                {teleprompterPlaying ? 'Pausar' : 'Iniciar desplazamiento'}
              </button>
              <button
                type="button"
                onClick={() => setTeleprompterSpeed((s) => (s >= 2 ? 0.75 : s + 0.25))}
                className="px-3 py-2 rounded-xl bg-white/10 text-[12.5px] font-semibold"
              >
                Velocidad: {teleprompterSpeed}x
              </button>
              <button
                type="button"
                onClick={() => setTeleprompterMirror((m) => !m)}
                className="px-3 py-2 rounded-xl bg-white/10 text-[12.5px] font-semibold"
              >
                Espejo: {teleprompterMirror ? 'Sí' : 'No'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeleprompterOpen(false);
                  setTeleprompterPlaying(false);
                }}
                className="px-3 py-2 rounded-xl bg-white/15 text-[12.5px] font-semibold"
              >
                Cerrar
              </button>
            </div>
          </header>

          <div
            ref={teleprompterRef}
            className="flex-1 overflow-y-auto px-8 sm:px-20 py-14 text-[26px] sm:text-[32px] leading-[1.6] font-semibold whitespace-pre-wrap"
            style={teleprompterMirror ? { transform: 'scaleX(-1)' } : undefined}
          >
            {editBody}
          </div>
        </div>
      )}
    </div>
  );
};
