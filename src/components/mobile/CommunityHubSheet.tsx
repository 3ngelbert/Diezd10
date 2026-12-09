import React, { useEffect, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';

export type CommunityHubTab = 'evidencias' | 'colecciones' | 'circulos';

export interface LocalEvidenceRecord {
  id: string;
  placeId: string;
  placeTitle: string;
  topic: string;
  detail: string;
  createdAt: string;
  status: 'Pendiente de verificación';
}

interface CommunityHubSheetProps {
  open: boolean;
  initialTab: CommunityHubTab;
  initialPlaceId?: string;
  isRegistered: boolean;
  onRequireRegistration: (reason: 'collaborate') => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const EVIDENCES_STORAGE_KEY = 'd10_local_evidences_v1';

function loadEvidences(): LocalEvidenceRecord[] {
  try {
    const raw = localStorage.getItem(EVIDENCES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CommunityHubSheet: React.FC<CommunityHubSheetProps> = ({
  open,
  initialTab,
  initialPlaceId,
  isRegistered,
  onRequireRegistration,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CommunityHubTab>(initialTab);
  const [evidences, setEvidences] = useState<LocalEvidenceRecord[]>(loadEvidences);
  const [placeId, setPlaceId] = useState(initialPlaceId || DISCOVERY_PLACES[0].id);
  const [topic, setTopic] = useState('Acceso físico o rampa');
  const [detail, setDetail] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    if (initialPlaceId) setPlaceId(initialPlaceId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, initialPlaceId, onClose]);

  if (!open) return null;

  const handleSubmitEvidence = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    const trimmed = detail.trim();
    if (!trimmed) return;
    const place =
      DISCOVERY_PLACES.find((p) => p.id === placeId) || DISCOVERY_PLACES[0];

    const record: LocalEvidenceRecord = {
      id: `ev-${Date.now()}`,
      placeId: place.id,
      placeTitle: place.title,
      topic,
      detail: trimmed,
      createdAt: new Date().toLocaleDateString('es-MX'),
      status: 'Pendiente de verificación',
    };
    const next = [record, ...evidences];
    setEvidences(next);
    try {
      localStorage.setItem(EVIDENCES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setDetail('');
    onNotify?.('Evidencia registrada como pendiente de verificación');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-community-hub-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[88dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex flex-col gap-2.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2
                id="d10-community-hub-title"
                className="font-headline text-[18px] font-extrabold text-[#121214]"
              >
                Comunidad y espacios
              </h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Evidencias locales y accesos preparados para Colecciones y Círculos
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de comunidad"
              className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-[#F7F7F8] p-1 rounded-xl">
            {(
              [
                { id: 'evidencias', label: 'Evidencias' },
                { id: 'colecciones', label: 'Colecciones' },
                { id: 'circulos', label: 'Círculos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 rounded-lg text-[12px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white text-[#121214] shadow-sm'
                    : 'text-[#52525B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {activeTab === 'evidencias' && (
            <>
              <form onSubmit={handleSubmitEvidence} className="space-y-3">
                <div>
                  <label
                    htmlFor="ev-place"
                    className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
                  >
                    Lugar
                  </label>
                  <select
                    id="ev-place"
                    value={placeId}
                    onChange={(e) => setPlaceId(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13.5px] text-[#121214]"
                  >
                    {DISCOVERY_PLACES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ev-topic"
                    className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
                  >
                    Aspecto observado
                  </label>
                  <select
                    id="ev-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13.5px] text-[#121214]"
                  >
                    <option value="Acceso físico o rampa">Acceso físico o rampa</option>
                    <option value="Sanitario o instalaciones">Sanitario o instalaciones</option>
                    <option value="Horarios recientes">Horarios recientes</option>
                    <option value="Menú / lectura accesible">Menú / lectura accesible</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ev-detail"
                    className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
                  >
                    Descripción de la evidencia
                  </label>
                  <textarea
                    id="ev-detail"
                    rows={3}
                    value={detail}
                    onChange={(e) => setDetail(e.target.value)}
                    placeholder="Describe lo que observaste en tu visita (se guardará como aportación pendiente de verificación)."
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#BE1F23] text-white font-body text-[13.5px] font-semibold hover:bg-[#FF4D5A]"
                >
                  {isRegistered
                    ? 'Enviar evidencia comunitaria'
                    : 'Regístrate para aportar evidencia'}
                </button>
              </form>

              <div className="space-y-2">
                <h3 className="font-headline text-[14px] font-bold text-[#121214]">
                  Evidencias aportadas ({evidences.length})
                </h3>
                {evidences.length === 0 ? (
                  <p className="font-body text-[12.5px] text-[#5E5E66] bg-[#F7F7F8] rounded-xl p-3">
                    Aún no has enviado evidencias desde este dispositivo.
                  </p>
                ) : (
                  evidences.map((ev) => (
                    <article
                      key={ev.id}
                      className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-headline text-[13px] font-bold text-[#121214]">
                          {ev.placeTitle}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded">
                          {ev.status}
                        </span>
                      </div>
                      <p className="font-body text-[11.5px] text-[#5E5E66]">
                        {ev.topic} · {ev.createdAt}
                      </p>
                      <p className="font-body text-[12.5px] text-[#121214]">{ev.detail}</p>
                    </article>
                  ))
                )}
              </div>
            </>
          )}

          {activeTab === 'colecciones' && (
            <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 space-y-2.5">
              <p className="font-mono text-[11px] font-semibold text-[#BE1F23]">
                Acceso preparado · Próxima iteración
              </p>
              <h3 className="font-headline text-[16px] font-bold text-[#121214]">
                Colecciones temáticas
              </h3>
              <p className="font-body text-[13px] text-[#5E5E66]">
                Aquí podrás agrupar tus lugares guardados en listas temáticas (por ejemplo, Rutas accesibles en Guanajuato o Cafés tranquilos) y compartirlas con otras personas.
              </p>
              <p className="font-body text-[12px] text-[#52525B]">
                Por ahora puedes seguir guardando tus lugares favoritos en la pestaña Guardados.
              </p>
            </div>
          )}

          {activeTab === 'circulos' && (
            <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 space-y-2.5">
              <p className="font-mono text-[11px] font-semibold text-[#BE1F23]">
                Acceso preparado · Próxima iteración
              </p>
              <h3 className="font-headline text-[16px] font-bold text-[#121214]">
                Círculos de confianza
              </h3>
              <p className="font-body text-[13px] text-[#5E5E66]">
                Permitirá coordinar recomendaciones y compatibilidad compartida con familiares, amistades o acompañantes frecuentes sin exponer información personal sensible.
              </p>
              <p className="font-body text-[12px] text-[#52525B]">
                Mientras tanto, puedes simular salidas con grupos usando Perfiles de experiencia.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
