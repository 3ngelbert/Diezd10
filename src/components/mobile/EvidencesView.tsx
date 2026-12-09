import React, { useEffect, useMemo, useState } from 'react';
import {
  createEvidenceWithOptionalFile,
  EvidenceRecord,
  loadEvidences,
  searchSavedPlacesForEvidence,
} from '../../services/collectionsCirclesService';
import { SmartImage } from '../SmartImage';

interface EvidencesViewProps {
  savedIds: string[];
  initialPlaceId?: string;
  isRegistered: boolean;
  onRequireRegistration: (reason: 'collaborate') => void;
  onExploreToSave?: () => void;
  onNotify?: (msg: string) => void;
  onEvidencesChanged?: () => void;
}

const CATEGORIES: EvidenceRecord['category'][] = [
  'Acceso físico',
  'Sanitario',
  'Menú / formato accesible',
  'Señalización',
  'Horario / confirmación',
  'Otro',
];

export const EvidencesView: React.FC<EvidencesViewProps> = ({
  savedIds,
  initialPlaceId,
  isRegistered,
  onRequireRegistration,
  onExploreToSave,
  onNotify,
  onEvidencesChanged,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('');
  const [category, setCategory] = useState<EvidenceRecord['category']>('Acceso físico');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [evidences, setEvidences] = useState<EvidenceRecord[]>(loadEvidences);

  const matchingSavedPlaces = useMemo(
    () => searchSavedPlacesForEvidence(savedIds, searchQuery, 10),
    [savedIds, searchQuery]
  );

  useEffect(() => {
    if (initialPlaceId && savedIds.includes(initialPlaceId)) {
      setSelectedPlaceId(initialPlaceId);
    } else if (
      (!selectedPlaceId || !savedIds.includes(selectedPlaceId)) &&
      matchingSavedPlaces.length > 0
    ) {
      setSelectedPlaceId(matchingSavedPlaces[0].id);
    }
  }, [initialPlaceId, savedIds, matchingSavedPlaces, selectedPlaceId]);

  useEffect(() => {
    if (!file) {
      setFilePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const selectedPlace =
    matchingSavedPlaces.find((p) => p.id === selectedPlaceId) ||
    matchingSavedPlaces[0] ||
    null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    if (!selectedPlace) {
      onNotify?.('Selecciona primero un lugar guardado para aportar evidencia');
      return;
    }
    if (!note.trim()) {
      onNotify?.('Describe lo observado antes de guardar la evidencia');
      return;
    }
    setSubmitting(true);
    try {
      const record = await createEvidenceWithOptionalFile({
        place: selectedPlace,
        category,
        note,
        file,
      });
      setEvidences((prev) => [record, ...prev]);
      setNote('');
      setFile(null);
      onEvidencesChanged?.();
      onNotify?.('Evidencia guardada localmente');
    } catch {
      onNotify?.('No fue posible adjuntar el archivo en este dispositivo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[11.5px] text-[#52525B]">
        Las evidencias se asocian únicamente a tus <strong>lugares guardados</strong> y permanecen en revisión hasta su verificación oficial.
      </div>

      {savedIds.length === 0 ? (
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 text-center space-y-2.5">
          <span
            className="material-symbols-outlined text-[30px] text-[#FF4D5A]"
            aria-hidden="true"
          >
            bookmark_border
          </span>
          <p className="font-headline text-[14px] font-bold text-[#121214]">
            Guarda un lugar primero para aportar evidencias
          </p>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Así evitamos confusiones con nombres repetidos y asociamos la evidencia al perfil correcto.
          </p>
          {onExploreToSave && (
            <button
              type="button"
              onClick={onExploreToSave}
              className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold"
            >
              Explorar y guardar lugares
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Buscador exclusivo sobre lugares guardados (máx. 10, normalizado) */}
          <div className="space-y-1.5">
            <label
              htmlFor="ev-saved-search"
              className="block font-body text-[12px] font-semibold text-[#121214]"
            >
              Buscar entre tus lugares guardados ({savedIds.length})
            </label>
            <input
              id="ev-saved-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ej. Café San Roque, Pípila, Centro..."
              className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px] text-[#121214]"
            />
          </div>

          {matchingSavedPlaces.length === 0 ? (
            <div className="rounded-xl border border-[#FFADB5] bg-[#FFF0F1]/60 p-3 text-center space-y-1.5">
              <p className="font-body text-[12.5px] font-semibold text-[#7F1D1D]">
                No encontramos este lugar entre tus guardados
              </p>
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                Búscalo en Descubrimiento o Preferencias y guárdalo antes de subir una evidencia.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {matchingSavedPlaces.map((place) => {
                const active = selectedPlace?.id === place.id;
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => setSelectedPlaceId(place.id)}
                    aria-pressed={active}
                    className={`w-full rounded-xl border p-2 flex items-center gap-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#FF4D5A] bg-[#FFF0F1]/50'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#FAFAFB]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#121214] shrink-0">
                      <SmartImage
                        src={place.image}
                        alt={place.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-headline text-[13px] font-bold text-[#121214] truncate">
                        {place.title}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66] truncate">
                        {place.categoryLabel}
                      </p>
                    </div>
                    {active && (
                      <span
                        className="material-symbols-outlined text-[18px] text-[#FF4D5A] shrink-0"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label
              htmlFor="ev-cat"
              className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
            >
              Aspecto observado
            </label>
            <select
              id="ev-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as EvidenceRecord['category'])}
              className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px] text-[#121214]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ev-note"
              className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
            >
              Nota de evidencia
            </label>
            <textarea
              id="ev-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Describe rampas, escalones, barra de apoyo, carta braille u horarios verificados."
              className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px] text-[#121214]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ev-file"
              className="block font-body text-[12px] font-semibold text-[#121214]"
            >
              Foto o video corto opcional (almacenamiento local IndexedDB)
            </label>
            <input
              id="ev-file"
              type="file"
              accept="image/*,video/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-[12px] text-[#52525B] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#121214] file:text-white file:text-[12px] file:font-semibold"
            />
            {filePreviewUrl && file && (
              <div className="rounded-xl border border-[#E4E4E7] bg-white p-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {file.type.startsWith('image/') && (
                    <img
                      src={filePreviewUrl}
                      alt={file.name}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <span className="font-body text-[11.5px] text-[#121214] truncate">
                    {file.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="text-[11px] font-semibold text-[#DC2626] shrink-0"
                >
                  Quitar
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedPlace}
            className="w-full py-2.5 rounded-xl bg-[#BE1F23] text-white font-body text-[13.5px] font-semibold hover:bg-[#FF4D5A] disabled:opacity-45"
          >
            {submitting
              ? 'Guardando evidencia...'
              : isRegistered
              ? 'Guardar evidencia localmente'
              : 'Regístrate para aportar evidencia'}
          </button>
        </form>
      )}

      {/* Evidencias guardadas */}
      <div className="space-y-2 pt-2 border-t border-[#E4E4E7]">
        <h3 className="font-headline text-[14px] font-bold text-[#121214]">
          Evidencias registradas ({evidences.length})
        </h3>
        {evidences.length === 0 ? (
          <p className="font-body text-[12.5px] text-[#5E5E66] bg-white rounded-xl border border-[#E4E4E7] p-3">
            Aún no has guardado evidencias en este dispositivo.
          </p>
        ) : (
          evidences.map((ev) => (
            <article
              key={ev.id}
              className="rounded-xl border border-[#E4E4E7] bg-white p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-headline text-[13px] font-bold text-[#121214]">
                  {ev.placeTitle}
                </span>
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                  {ev.status}
                </span>
              </div>
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                {ev.category} · {new Date(ev.createdAt).toLocaleDateString('es-MX')}
                {ev.fileName ? ` · Adjunto: ${ev.fileName}` : ''}
              </p>
              <p className="font-body text-[12.5px] text-[#121214]">{ev.note}</p>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
