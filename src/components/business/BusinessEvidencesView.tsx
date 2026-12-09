import React, { useMemo, useState } from 'react';
import {
  BusinessEvidenceRecord,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import {
  deleteLocalMediaBlob,
  loadLocalMediaBlob,
  storeLocalMediaBlob,
} from '../../services/videosStudioService';

interface BusinessEvidencesViewProps {
  organizationId: string;
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  evidences: BusinessEvidenceRecord[];
  roleCapabilities: BusinessRoleCapabilities;
  searchQuery: string;
  onAddEvidence: (evidence: BusinessEvidenceRecord) => void;
  onUpdateEvidence: (evidenceId: string, patch: Partial<BusinessEvidenceRecord>) => void;
  onNotify?: (msg: string) => void;
}

const EVIDENCE_CATEGORIES: BusinessEvidenceRecord['category'][] = [
  'Acceso físico',
  'Sanitario',
  'Menú / formato accesible',
  'Señalización',
  'Horario y datos',
  'Documentación de titularidad',
];

const STATUS_BADGE: Record<BusinessEvidenceRecord['reviewStatus'], string> = {
  'Guardada localmente': 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]',
  'En revisión': 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  Verificada: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
};

export const BusinessEvidencesView: React.FC<BusinessEvidencesViewProps> = ({
  organizationId,
  profiles,
  activeProfile,
  evidences,
  roleCapabilities,
  searchQuery,
  onAddEvidence,
  onUpdateEvidence,
  onNotify,
}) => {
  const activeProfiles = profiles.filter((p) => !p.archived);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    activeProfile?.id || activeProfiles[0]?.id || 'all'
  );
  const [statusFilter, setStatusFilter] = useState<
    'all' | BusinessEvidenceRecord['reviewStatus']
  >('all');

  const [category, setCategory] = useState<BusinessEvidenceRecord['category']>('Acceso físico');
  const [note, setNote] = useState('');
  const [targetProfileId, setTargetProfileId] = useState<string>(
    activeProfile?.id || activeProfiles[0]?.id || ''
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<{ title: string; url: string; mime: string } | null>(
    null
  );

  const filteredEvidences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evidences.filter((ev) => {
      if (selectedProfileId !== 'all' && ev.profileId !== selectedProfileId) return false;
      if (statusFilter !== 'all' && ev.reviewStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.profileName.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        ev.note.toLowerCase().includes(q)
      );
    });
  }, [evidences, selectedProfileId, statusFilter, searchQuery]);

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleCapabilities.canManageEvidences) {
      onNotify?.('Tu rol actual (Lector) no puede registrar ni enviar evidencias.');
      return;
    }
    const trimmed = note.trim();
    const prof = activeProfiles.find((p) => p.id === targetProfileId) || activeProfiles[0];
    if (!prof || !trimmed) {
      onNotify?.('Selecciona un perfil y describe la evidencia antes de guardar.');
      return;
    }

    setSubmitting(true);
    let mediaBlobKey: string | undefined;
    try {
      if (pendingFile) {
        mediaBlobKey = `biz-ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await storeLocalMediaBlob(mediaBlobKey, pendingFile);
      }

      const nextRecord: BusinessEvidenceRecord = {
        id: `bev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizationId,
        profileId: prof.id,
        profileName: prof.name,
        category,
        note: trimmed,
        fileName: pendingFile?.name,
        mediaBlobKey,
        reviewStatus: 'Guardada localmente',
        createdAt: new Date().toISOString(),
      };

      onAddEvidence(nextRecord);
      setNote('');
      setPendingFile(null);
      onNotify?.('Evidencia guardada localmente. Puedes solicitar revisión cuando esté lista.');
    } catch {
      if (mediaBlobKey) {
        await deleteLocalMediaBlob(mediaBlobKey).catch(() => {});
      }
      onNotify?.('No se pudo almacenar el archivo en este navegador.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReview = (ev: BusinessEvidenceRecord) => {
    if (!roleCapabilities.canManageEvidences) {
      onNotify?.('Solo Propietario o Publicador pueden solicitar revisión.');
      return;
    }
    if (ev.reviewStatus === 'Verificada') return;
    onUpdateEvidence(ev.id, { reviewStatus: 'En revisión' });
    onNotify?.('Solicitud enviada: estado actualizado a "En revisión" (validación remota pendiente).');
  };

  const handleSaveEdit = (ev: BusinessEvidenceRecord) => {
    if (!roleCapabilities.canManageEvidences) return;
    const trimmed = editNote.trim();
    if (!trimmed) return;
    onUpdateEvidence(ev.id, { note: trimmed });
    setEditingId(null);
    setEditNote('');
    onNotify?.('Nota de evidencia actualizada');
  };

  const handleOpenMediaPreview = async (ev: BusinessEvidenceRecord) => {
    if (!ev.mediaBlobKey) return;
    const blob = await loadLocalMediaBlob(ev.mediaBlobKey);
    if (!blob) {
      onNotify?.('El archivo adjunto local no está disponible en este navegador.');
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl({
      title: ev.fileName || ev.profileName,
      url,
      mime: blob.type || 'application/octet-stream',
    });
  };

  const closePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl.url);
    }
    setPreviewUrl(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-headline text-[20px] font-bold text-[#121214]">
            Evidencias de accesibilidad y titularidad
          </h2>
          <p className="font-body text-[13px] text-[#5E5E66]">
            Registra comprobantes reales por perfil comercial. Ninguna evidencia pasa automáticamente a verificada sin revisión editorial.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-1 rounded-full bg-[#F7F7F8] border border-[#E4E4E7] font-mono text-[11px] text-[#52525B]">
            Almacenamiento local · Revisión remota pendiente
          </span>
        </div>
      </div>

      {!roleCapabilities.canManageEvidences && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 px-4 py-3 text-[12.5px] text-[#92400E]">
          <strong>Rol Lector activo:</strong> puedes consultar el historial de evidencias, pero necesitas rol Propietario o Publicador para subir nuevas o solicitar revisión.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Formulario de alta */}
        <section className="xl:col-span-4 bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm space-y-3 h-fit">
          <div>
            <h3 className="font-headline text-[15px] font-bold text-[#121214]">
              Registrar nueva evidencia
            </h3>
            <p className="font-body text-[11.5px] text-[#5E5E66]">
              Fotografías o documentos guardados en IndexedDB de este navegador.
            </p>
          </div>

          <form onSubmit={handleSubmitEvidence} className="space-y-3">
            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Perfil comercial
              </span>
              <select
                value={targetProfileId}
                onChange={(e) => setTargetProfileId(e.target.value)}
                disabled={!roleCapabilities.canManageEvidences}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              >
                {activeProfiles.map((prof) => (
                  <option key={prof.id} value={prof.id}>
                    {prof.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Categoría
              </span>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as BusinessEvidenceRecord['category'])
                }
                disabled={!roleCapabilities.canManageEvidences}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              >
                {EVIDENCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Descripción verificable
              </span>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={!roleCapabilities.canManageEvidences}
                placeholder="Ej. Rampa en acceso principal con ancho de 110 cm y pendiente suave sin escalón."
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              />
            </label>

            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Archivo de soporte (imagen, video o PDF · opcional)
              </span>
              <input
                type="file"
                accept="image/*,video/*,.pdf"
                disabled={!roleCapabilities.canManageEvidences}
                onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-[12px] text-[#52525B] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#E4E4E7] file:bg-[#F7F7F8] file:text-[#121214] file:font-semibold"
              />
              {pendingFile && (
                <p className="mt-1 font-mono text-[10.5px] text-[#065F46] truncate">
                  Seleccionado: {pendingFile.name}
                </p>
              )}
            </label>

            <button
              type="submit"
              disabled={!roleCapabilities.canManageEvidences || submitting}
              className="w-full py-2.5 rounded-xl bg-[#121214] hover:bg-[#27272C] disabled:opacity-45 text-white text-[13px] font-semibold"
            >
              {submitting ? 'Guardando localmente...' : 'Guardar evidencia localmente'}
            </button>
          </form>
        </section>

        {/* Lista y estados */}
        <section className="xl:col-span-8 space-y-3">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Filtrar evidencias por perfil"
                value={selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-1.5 text-[12.5px] font-medium"
              >
                <option value="all">Todos los perfiles ({activeProfiles.length})</option>
                {activeProfiles.map((prof) => (
                  <option key={prof.id} value={prof.id}>
                    {prof.name}
                  </option>
                ))}
              </select>

              {(
                ['all', 'Guardada localmente', 'En revisión', 'Verificada'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-colors ${
                    statusFilter === st
                      ? 'bg-[#121214] text-white border-[#121214]'
                      : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F7F7F8]'
                  }`}
                >
                  {st === 'all' ? 'Todas' : st}
                </button>
              ))}
            </div>

            <span className="font-mono text-[11px] text-[#5E5E66]">
              {filteredEvidences.length} registros
            </span>
          </div>

          {filteredEvidences.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center">
              <p className="font-body text-[13.5px] text-[#5E5E66]">
                No hay evidencias que coincidan con el filtro seleccionado.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEvidences.map((ev) => {
                const isEditing = editingId === ev.id;
                return (
                  <article
                    key={ev.id}
                    className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-headline text-[14.5px] font-bold text-[#121214]">
                            {ev.profileName}
                          </h4>
                          <span className="px-2 py-0.5 rounded bg-[#F7F7F8] border border-[#E4E4E7] text-[11px] font-medium text-[#27272C]">
                            {ev.category}
                          </span>
                        </div>
                        <p className="font-mono text-[10.5px] text-[#5E5E66] mt-0.5">
                          Registrada el {new Date(ev.createdAt).toLocaleDateString('es-MX')}
                        </p>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full border font-mono text-[10.5px] font-semibold ${
                          STATUS_BADGE[ev.reviewStatus]
                        }`}
                      >
                        {ev.reviewStatus}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(ev)}
                            className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                          >
                            Guardar nota
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg bg-[#F7F7F8] border border-[#E4E4E7] text-[12px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="font-body text-[13px] text-[#27272C] leading-relaxed">
                        {ev.note}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F4F4F5]">
                      <div className="flex items-center gap-2">
                        {ev.mediaBlobKey && (
                          <button
                            type="button"
                            onClick={() => handleOpenMediaPreview(ev)}
                            className="px-2.5 py-1 rounded-lg bg-[#F7F7F8] border border-[#E4E4E7] text-[11.5px] font-semibold text-[#121214] hover:border-[#FF4D5A] inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              attachment
                            </span>
                            <span>{ev.fileName || 'Ver adjunto local'}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {roleCapabilities.canManageEvidences &&
                          ev.reviewStatus !== 'Verificada' &&
                          !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(ev.id);
                                setEditNote(ev.note);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] text-[11.5px] font-semibold text-[#52525B] hover:bg-[#F7F7F8]"
                            >
                              Editar nota
                            </button>
                          )}

                        {roleCapabilities.canManageEvidences &&
                          ev.reviewStatus === 'Guardada localmente' && (
                            <button
                              type="button"
                              onClick={() => handleRequestReview(ev)}
                              className="px-3 py-1 rounded-lg bg-[#BE1F23] hover:bg-[#FF4D5A] text-white text-[11.5px] font-semibold"
                            >
                              Solicitar revisión
                            </button>
                          )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#121214]/75 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-xl w-full overflow-hidden shadow-2xl">
            <header className="px-4 py-3 border-b border-[#E4E4E7] flex items-center justify-between gap-2">
              <p className="font-headline text-[14px] font-bold text-[#121214] truncate">
                {previewUrl.title}
              </p>
              <button
                type="button"
                onClick={closePreview}
                className="px-2.5 py-1 rounded-lg bg-[#F7F7F8] text-[12px] font-semibold"
              >
                Cerrar
              </button>
            </header>
            <div className="p-4 bg-[#121214] flex items-center justify-center max-h-[70vh]">
              {previewUrl.mime.startsWith('image/') ? (
                <img
                  src={previewUrl.url}
                  alt={previewUrl.title}
                  className="max-h-[62vh] object-contain rounded-lg"
                />
              ) : previewUrl.mime.startsWith('video/') ? (
                <video
                  src={previewUrl.url}
                  controls
                  playsInline
                  className="max-h-[62vh] w-full rounded-lg"
                />
              ) : (
                <a
                  href={previewUrl.url}
                  download={previewUrl.title}
                  className="px-4 py-2 rounded-xl bg-white text-[#121214] text-[13px] font-semibold"
                >
                  Descargar {previewUrl.title}
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
