import React, { useMemo } from 'react';
import { getAllLocalCommentsCount } from '../../services/commentsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { loadVideoProjects } from '../../services/videosStudioService';

interface PersonalResultsViewProps {
  open: boolean;
  permissions: PermissionsResolution;
  likedContentCount: number;
  savedCount: number;
  onClose: () => void;
  onOpenVideosStudio: () => void;
}

export const PersonalResultsView: React.FC<PersonalResultsViewProps> = ({
  open,
  permissions,
  likedContentCount,
  savedCount,
  onClose,
  onOpenVideosStudio,
}) => {
  const projects = useMemo(() => {
    if (!open) return [];
    return loadVideoProjects(permissions.context.spaceId);
  }, [open, permissions.context.spaceId]);

  const localCommentsCount = useMemo(() => {
    if (!open) return 0;
    return getAllLocalCommentsCount();
  }, [open]);

  if (!open) return null;

  const activeProjects = projects.filter((p) => !p.archived);
  const preparedCount = activeProjects.filter(
    (p) => p.status !== 'Borrador'
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="personal-results-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-[#F7F7F8] text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 bg-white border-b border-[#E4E4E7] rounded-t-[24px] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2
              id="personal-results-title"
              className="font-headline text-[18px] font-extrabold text-[#121214]"
            >
              Resultados personales
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Plan {permissions.planLabel} · Espacio personal
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resultados personales"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          <div className="rounded-xl border border-[#E4E4E7] bg-white p-3 text-[12px] text-[#52525B]">
            <strong className="text-[#121214]">Transparencia de métricas:</strong> los proyectos e interacciones registradas aquí reflejan actividad local en este dispositivo; la telemetría agregada externa queda marcada como integración pendiente.
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white rounded-xl border border-[#E4E4E7] p-3">
              <span className="font-body text-[11px] text-[#5E5E66]">
                Proyectos en D10 Videos
              </span>
              <p className="font-headline text-[22px] font-bold text-[#121214] tabular-nums mt-0.5">
                {activeProjects.length}
              </p>
              <span className="font-mono text-[10px] text-[#065F46]">
                Actividad local registrada
              </span>
            </div>

            <div className="bg-white rounded-xl border border-[#E4E4E7] p-3">
              <span className="font-body text-[11px] text-[#5E5E66]">
                Piezas listas / en cola
              </span>
              <p className="font-headline text-[22px] font-bold text-[#121214] tabular-nums mt-0.5">
                {preparedCount}
              </p>
              <span className="font-mono text-[10px] text-[#5E5E66]">
                Publicación pendiente de backend
              </span>
            </div>

            <div className="bg-white rounded-xl border border-[#E4E4E7] p-3">
              <span className="font-body text-[11px] text-[#5E5E66]">
                Reacciones a videos
              </span>
              <p className="font-headline text-[22px] font-bold text-[#FF4D5A] tabular-nums mt-0.5">
                {likedContentCount}
              </p>
              <span className="font-mono text-[10px] text-[#5E5E66]">
                Corazones Diezd10 (local)
              </span>
            </div>

            <div className="bg-white rounded-xl border border-[#E4E4E7] p-3">
              <span className="font-body text-[11px] text-[#5E5E66]">
                Aportaciones y guardados
              </span>
              <p className="font-headline text-[22px] font-bold text-[#121214] tabular-nums mt-0.5">
                {localCommentsCount + savedCount}
              </p>
              <span className="font-mono text-[10px] text-[#5E5E66]">
                {savedCount} guardados · {localCommentsCount} coment.
              </span>
            </div>
          </div>

          <section className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[14px] font-bold text-[#121214]">
                Tus videos personales
              </h3>
              <button
                type="button"
                onClick={onOpenVideosStudio}
                className="font-body text-[12px] font-semibold text-[#BE1F23] hover:underline"
              >
                Abrir D10 Videos
              </button>
            </div>

            {activeProjects.length === 0 ? (
              <div className="rounded-xl bg-[#F7F7F8] p-4 text-center space-y-2">
                <p className="font-body text-[13px] text-[#52525B]">
                  Aún no has creado videos personales en este dispositivo.
                </p>
                <button
                  type="button"
                  onClick={onOpenVideosStudio}
                  className="px-3.5 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold"
                >
                  Subir mi primer video
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {activeProjects.map((proj) => (
                  <article
                    key={proj.id}
                    className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-headline text-[13px] font-bold text-[#121214] truncate">
                        {proj.title}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66]">
                        {proj.status} · {Math.round(proj.durationSeconds)} s · {proj.outputAspect}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white border border-[#E4E4E7] font-mono text-[10px] text-[#52525B] shrink-0">
                      {proj.downloadsCount} desc.
                    </span>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
