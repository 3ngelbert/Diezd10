import React, { useEffect, useMemo, useState } from 'react';
import { BusinessRoleCapabilities } from '../../services/businessOrganizationsService';
import {
  canAccessFeature,
  canPerformAction,
  consumeQuota,
  PermissionsResolution,
} from '../../services/permissionsQuotaService';
import {
  Assistant,
  AssistantDocument,
  AssistantPermission,
  buildDemoPrivateAssistantReply,
  grantAssistantAccessByUsername,
  loadAssistantConversation,
  loadManagedAssistants,
  recordAssistantUsageToOwnerSpace,
  revokeAssistantAccess,
  saveAssistantConversation,
  saveManagedAssistants,
} from '../../services/privateAssistantsService';
import { storeLocalMediaBlob } from '../../services/videosStudioService';

type AssistantAdminTab =
  | 'conversacion'
  | 'documentos'
  | 'configuracion'
  | 'integraciones'
  | 'accesos';

interface BusinessAssistantViewProps {
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  currentUsername: string;
  onQuotaUpdated: () => void;
  onNotify: (msg: string) => void;
}

export const BusinessAssistantView: React.FC<BusinessAssistantViewProps> = ({
  permissions,
  roleCapabilities,
  currentUsername,
  onQuotaUpdated,
  onNotify,
}) => {
  const [assistants, setAssistants] = useState<Assistant[]>(() => loadManagedAssistants());
  const [selectedAssistantId, setSelectedAssistantId] = useState<string>(
    () => loadManagedAssistants()[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<AssistantAdminTab>('conversacion');

  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<Array<{ id: string; sender: 'user' | 'assistant'; text: string }>>([]);

  // Doc form
  const [docTitle, setDocTitle] = useState('');
  const [docNote, setDocNote] = useState('');
  const [docKind, setDocKind] = useState<AssistantDocument['kind']>('Nota operativa');

  // Share form
  const [shareUsername, setShareUsername] = useState('');
  const [permConsult, setPermConsult] = useState(true);
  const [permShare, setPermShare] = useState(false);
  const [permAdmin, setPermAdmin] = useState(false);

  const selectedAssistant = useMemo(
    () => assistants.find((a) => a.id === selectedAssistantId) || assistants[0] || null,
    [assistants, selectedAssistantId]
  );

  const adminFeatureCheck = canAccessFeature(permissions, 'privateAssistantsAdmin');
  const canEditSelected =
    Boolean(selectedAssistant) &&
    roleCapabilities.canAdminAssistant &&
    adminFeatureCheck.allowed;

  useEffect(() => {
    if (!selectedAssistant) return;
    const conv = loadAssistantConversation(selectedAssistant.id, currentUsername);
    if (conv.messages.length > 0) {
      setMessages(conv.messages.map((m) => ({ id: m.id, sender: m.sender, text: m.text })));
    } else {
      setMessages([
        {
          id: 'welcome',
          sender: 'assistant',
          text: selectedAssistant.configuration.welcomeMessage,
        },
      ]);
    }
  }, [selectedAssistant?.id, currentUsername]);

  const updateSelected = (patch: Partial<Assistant>) => {
    if (!selectedAssistant) return;
    const next = assistants.map((a) => (a.id === selectedAssistant.id ? { ...a, ...patch } : a));
    setAssistants(next);
    saveManagedAssistants(next);
  };

  const handleTestChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssistant || !chatInput.trim()) return;

    const queryQuota = canPerformAction(permissions, 'internal_query');
    if (!queryQuota.allowed) {
      onNotify(queryQuota.reason || 'Límite de consultas internas alcanzado.');
      return;
    }

    const userText = chatInput.trim();
    const replyText = buildDemoPrivateAssistantReply(selectedAssistant, userText);
    const nextMsgs = [
      ...messages,
      { id: `u-${Date.now()}`, sender: 'user' as const, text: userText },
      { id: `a-${Date.now() + 1}`, sender: 'assistant' as const, text: replyText },
    ];
    setMessages(nextMsgs);
    setChatInput('');

    saveAssistantConversation({
      assistantId: selectedAssistant.id,
      userId: currentUsername,
      messages: nextMsgs.map((m) => ({ ...m, createdAt: new Date().toISOString() })),
      updatedAt: new Date().toISOString(),
    });
    consumeQuota(permissions.context.spaceId, 'internal_query', `q-${Date.now()}`, 0);
    recordAssistantUsageToOwnerSpace({
      id: `use-${Date.now()}`,
      assistantId: selectedAssistant.id,
      actorUserId: currentUsername,
      chargedOwnerSpaceId: selectedAssistant.owner.ownerSpaceId,
      modality: 'text',
      createdAt: new Date().toISOString(),
    });
    onQuotaUpdated();
  };

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedAssistant || !canEditSelected) return;
    const key = `ast-doc-${Date.now()}`;
    await storeLocalMediaBlob(key, file);
    const doc: AssistantDocument = {
      id: `doc-${Date.now()}`,
      title: docTitle.trim() || file.name,
      kind: 'Archivo local',
      fileName: file.name,
      sizeBytes: file.size,
      mediaBlobKey: key,
      contentSnippet: docNote.trim() || `Archivo local almacenado en IndexedDB (${file.name}).`,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    updateSelected({ documents: [doc, ...selectedAssistant.documents] });
    setDocTitle('');
    setDocNote('');
    onNotify('Archivo adjunto localmente al conocimiento del asistente');
  };

  const handleGrantUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssistant || !canEditSelected) return;
    const clean = shareUsername.trim().replace(/^@+/, '').toLowerCase();
    if (!clean) return;
    const granted: AssistantPermission = {
      canConsult: permConsult,
      canShare: permShare,
      canAdminConfiguration: permAdmin,
    };
    const next = grantAssistantAccessByUsername({
      assistantId: selectedAssistant.id,
      username: clean,
      permissions: granted,
    });
    setAssistants(next);
    setShareUsername('');
    onNotify(`Acceso otorgado a @${clean} (sincronizado con Mi perfil -> Mis asistentes)`);
  };

  return (
    <div className="flex flex-col gap-6">
      {!adminFeatureCheck.allowed && (
        <div className="rounded-2xl border border-[#FFADB5] bg-[#FFF0F1] p-4 text-[13px] text-[#7F1D1D]">
          <strong>Administración avanzada bloqueada en {permissions.planLabel}:</strong> {adminFeatureCheck.reason} Puedes cambiar al plan Growth o Personal Premium en <em>Mi plan</em> (entorno DEMO) o probar el chat demostrativo.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Assistant Selector */}
        <aside className="xl:col-span-3 space-y-2.5">
          <h2 className="text-[14px] font-bold text-[#121214] px-1">Asistentes configurados</h2>
          {assistants.map((ast) => (
            <button
              key={ast.id}
              type="button"
              onClick={() => setSelectedAssistantId(ast.id)}
              className={`w-full text-left bg-white rounded-2xl border p-3.5 transition-colors ${
                selectedAssistant?.id === ast.id
                  ? 'border-[#FF4D5A] ring-2 ring-[#FF4D5A]/15'
                  : 'border-[#EBEBEF]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#121214] text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                  {ast.avatarText}
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#121214] truncate">{ast.name}</p>
                  <p className="text-[11px] text-[#5E5E66] truncate">{ast.owner.ownerSpaceLabel}</p>
                </div>
              </div>
            </button>
          ))}
        </aside>

        {/* Right 5-Tab Workspace */}
        <section className="xl:col-span-9 bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm space-y-5">
          {selectedAssistant && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEF] pb-3.5">
                <div>
                  <h2 className="text-[18px] font-bold text-[#121214]">{selectedAssistant.name}</h2>
                  <p className="text-[12px] text-[#52525B]">
                    Consultas internas: {permissions.consumption.internalQueriesUsed}/
                    {permissions.limits.maxInternalQueriesPerMonth} este mes (ampliables)
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 bg-[#F7F7F8] p-1 rounded-xl">
                  {(
                    [
                      { id: 'conversacion', label: 'Conversación' },
                      { id: 'documentos', label: 'Documentos' },
                      { id: 'configuracion', label: 'Configuración' },
                      { id: 'integraciones', label: 'Integraciones' },
                      { id: 'accesos', label: 'Accesos compartidos' },
                    ] as Array<{ id: AssistantAdminTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors ${
                        activeTab === t.id ? 'bg-white text-[#121214] shadow-sm' : 'text-[#52525B]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeTab === 'conversacion' && (
                <div className="space-y-3">
                  <div className="bg-[#FAFAFB] rounded-xl border border-[#E4E4E7] p-4 space-y-2.5 max-h-[340px] overflow-y-auto">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-2xl px-3.5 py-2.5 text-[13px] ${
                          m.sender === 'user'
                            ? 'bg-[#121214] text-white ml-10'
                            : 'bg-white border border-[#E4E4E7] text-[#121214] mr-10'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleTestChat} className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Probar pregunta al asistente privado..."
                      className="flex-1 rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold"
                    >
                      Enviar prueba
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'documentos' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 text-[12px] text-[#52525B]">
                    <strong>Conocimiento privado:</strong> las notas y archivos locales adjuntos aquí se conservan en este dispositivo. La indexación vectorial real (pgvector) se conectará en el backend.
                  </div>

                  {!canEditSelected ? (
                    <p className="text-[13px] text-[#52525B]">
                      Los documentos internos solo están visibles para administradores autorizados del plan Growth o Personal Premium.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          placeholder="Título del documento o FAQ"
                          className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-[12.5px]"
                        />
                        <select
                          value={docKind}
                          onChange={(e) => setDocKind(e.target.value as AssistantDocument['kind'])}
                          className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-[12.5px]"
                        >
                          <option value="Nota operativa">Nota operativa / FAQ</option>
                          <option value="Enlace">Fuente autorizada</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (!docTitle.trim() || !docNote.trim()) {
                              onNotify('Escribe título y contenido antes de guardar.');
                              return;
                            }
                            const doc: AssistantDocument = {
                              id: `doc-${Date.now()}`,
                              title: docTitle.trim(),
                              kind: docKind,
                              contentSnippet: docNote.trim(),
                              updatedAt: new Date().toISOString().slice(0, 10),
                            };
                            updateSelected({ documents: [doc, ...selectedAssistant.documents] });
                            setDocTitle('');
                            setDocNote('');
                            onNotify('Documento añadido localmente');
                          }}
                          className="rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold px-3 py-2"
                        >
                          + Añadir nota privada
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={docNote}
                        onChange={(e) => setDocNote(e.target.value)}
                        placeholder="Contenido, preguntas frecuentes, políticas o descripción..."
                        className="w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[12.5px]"
                      />

                      <label className="inline-block text-[12px] font-semibold text-[#BE1F23] cursor-pointer hover:underline">
                        <span>+ Adjuntar archivo local (PDF, TXT, CSV, imagen en IndexedDB)</span>
                        <input type="file" onChange={handleUploadDocFile} className="sr-only" />
                      </label>

                      <div className="space-y-2">
                        {selectedAssistant.documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="rounded-xl border border-[#E4E4E7] p-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-bold text-[#121214]">{doc.title}</p>
                              <p className="text-[11px] font-mono text-[#5E5E66]">
                                {doc.kind} · {doc.updatedAt} · Pendiente indexación vectorial
                              </p>
                              <p className="text-[12px] text-[#52525B] mt-1">{doc.contentSnippet}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelected({
                                  documents: selectedAssistant.documents.filter((d) => d.id !== doc.id),
                                })
                              }
                              className="text-[11.5px] font-semibold text-[#DC2626] shrink-0"
                            >
                              Quitar
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'configuracion' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11.5px] font-semibold text-[#52525B]">Nombre del asistente</span>
                    <input
                      type="text"
                      disabled={!canEditSelected}
                      value={selectedAssistant.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-semibold text-[#52525B]">Tono</span>
                    <input
                      type="text"
                      disabled={!canEditSelected}
                      value={selectedAssistant.configuration.tone}
                      onChange={(e) =>
                        updateSelected({
                          configuration: { ...selectedAssistant.configuration, tone: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[11.5px] font-semibold text-[#52525B]">Mensaje de bienvenida</span>
                    <input
                      type="text"
                      disabled={!canEditSelected}
                      value={selectedAssistant.configuration.welcomeMessage}
                      onChange={(e) =>
                        updateSelected({
                          configuration: {
                            ...selectedAssistant.configuration,
                            welcomeMessage: e.target.value,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[11.5px] font-semibold text-[#52525B]">
                      Instrucciones reservadas (no visibles para usuarios de solo consulta)
                    </span>
                    <textarea
                      rows={3}
                      disabled={!canEditSelected}
                      value={
                        canEditSelected
                          ? selectedAssistant.configuration.systemInstructions
                          : 'Instrucciones reservadas al propietario.'
                      }
                      onChange={(e) =>
                        updateSelected({
                          configuration: {
                            ...selectedAssistant.configuration,
                            systemInstructions: e.target.value,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                    />
                  </label>
                </div>
              )}

              {activeTab === 'integraciones' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 text-[12px] text-[#52525B]">
                    Los canales reales de WhatsApp (Evolution API) y Bot Web requieren activación de backend y credenciales de servidor; no se solicitan claves ni tokens en el navegador.
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-[#E4E4E7] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[14px] font-bold text-[#121214]">Asistente WhatsApp</h3>
                        <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#FFFBEB] text-[#92400E]">
                          Pendiente backend
                        </span>
                      </div>
                      <p className="text-[12px] text-[#52525B]">
                        Límite del plan: hasta {permissions.limits.maxContacts} contactos,{' '}
                        {permissions.limits.maxCampaignContactsPerMonth} campaña/mes y{' '}
                        {permissions.limits.maxCommercialRepliesPerMonth} respuestas/mes.
                      </p>
                      <label className="flex items-center gap-2 text-[12.5px] font-semibold pt-1">
                        <input
                          type="checkbox"
                          disabled={!canEditSelected}
                          checked={selectedAssistant.configuration.whatsappChannelEnabled}
                          onChange={(e) =>
                            updateSelected({
                              configuration: {
                                ...selectedAssistant.configuration,
                                whatsappChannelEnabled: e.target.checked,
                              },
                            })
                          }
                          className="accent-[#FF4D5A]"
                        />
                        <span>Pre-configurar canal WhatsApp en este asistente</span>
                      </label>
                    </div>

                    <div className="rounded-2xl border border-[#E4E4E7] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[14px] font-bold text-[#121214]">Asistente Web</h3>
                        <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#FFFBEB] text-[#92400E]">
                          Pendiente backend
                        </span>
                      </div>
                      <p className="text-[12px] text-[#52525B]">
                        El script de inserción para sitios externos se generará automáticamente cuando el endpoint público esté conectado.
                      </p>
                      <label className="flex items-center gap-2 text-[12.5px] font-semibold pt-1">
                        <input
                          type="checkbox"
                          disabled={!canEditSelected}
                          checked={selectedAssistant.configuration.webChannelEnabled}
                          onChange={(e) =>
                            updateSelected({
                              configuration: {
                                ...selectedAssistant.configuration,
                                webChannelEnabled: e.target.checked,
                              },
                            })
                          }
                          className="accent-[#FF4D5A]"
                        />
                        <span>Habilitar canal web en borrador</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'accesos' && (
                <div className="space-y-4">
                  <p className="text-[12.5px] text-[#52525B]">
                    Los usuarios invitados mediante <strong>@usuario</strong> acceden desde su pestaña personal <em>Mi perfil → Mis asistentes</em>. El consumo de sus consultas se imputa a este espacio propietario sin otorgarles acceso a la organización.
                  </p>

                  {canEditSelected && (
                    <form
                      onSubmit={handleGrantUser}
                      className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={shareUsername}
                          onChange={(e) => setShareUsername(e.target.value)}
                          placeholder="@usuario a autorizar (ej. visitante o tu.usuario)"
                          className="flex-1 min-w-[200px] rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px]"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
                        >
                          Autorizar acceso
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-4 text-[12px] font-medium text-[#121214]">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={permConsult}
                            onChange={(e) => setPermConsult(e.target.checked)}
                            className="accent-[#FF4D5A]"
                          />
                          <span>Consultar</span>
                        </label>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={permShare}
                            onChange={(e) => setPermShare(e.target.checked)}
                            className="accent-[#FF4D5A]"
                          />
                          <span>Compartir</span>
                        </label>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={permAdmin}
                            onChange={(e) => setPermAdmin(e.target.checked)}
                            className="accent-[#FF4D5A]"
                          />
                          <span>Administrar configuración</span>
                        </label>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2">
                    {selectedAssistant.sharedUsers.length === 0 ? (
                      <p className="text-[12.5px] text-[#5E5E66]">
                        Aún no hay usuarios adicionales autorizados en este asistente.
                      </p>
                    ) : (
                      selectedAssistant.sharedUsers.map((member) => (
                        <div
                          key={member.userId}
                          className="rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-[13px] font-bold text-[#121214]">@{member.username}</p>
                            <p className="text-[11.5px] text-[#5E5E66]">
                              {member.accessLabel} · Desde {member.joinedAt}
                            </p>
                          </div>
                          {canEditSelected && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = revokeAssistantAccess(selectedAssistant.id, member.username);
                                setAssistants(next);
                                onNotify(`Acceso revocado a @${member.username}`);
                              }}
                              className="text-[12px] font-semibold text-[#DC2626] hover:underline"
                            >
                              Revocar
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
