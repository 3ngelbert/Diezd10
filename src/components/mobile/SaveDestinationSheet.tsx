import React, { useEffect, useState } from 'react';
import { DiscoveryPlace } from '../../data/diezd10Data';
import {
  DiscoveryCircle,
  loadCircles,
  loadCollections,
  PersonalCollection,
  saveCircles,
  saveCollections,
} from '../../services/collectionsCirclesService';
import { SmartImage } from '../SmartImage';

interface SaveDestinationSheetProps {
  open: boolean;
  place: DiscoveryPlace | null;
  savedIds: string[];
  currentUsername?: string;
  isRegistered: boolean;
  onClose: () => void;
  onConfirmSave: (params: {
    placeId: string;
    inSaved: boolean;
    selectedCollectionIds: string[];
    selectedCircleIds: string[];
  }) => void;
  onRequireRegistrationForSave: (placeId: string) => void;
  onNotify?: (msg: string) => void;
}

export const SaveDestinationSheet: React.FC<SaveDestinationSheetProps> = ({
  open,
  place,
  savedIds,
  currentUsername = 'tu.usuario',
  isRegistered,
  onClose,
  onConfirmSave,
  onRequireRegistrationForSave,
  onNotify,
}) => {
  const [inSaved, setInSaved] = useState(true);
  const [collections, setCollections] = useState<PersonalCollection[]>([]);
  const [circles, setCircles] = useState<DiscoveryCircle[]>([]);
  const [selectedColIds, setSelectedColIds] = useState<string[]>([]);
  const [selectedCircleIds, setSelectedCircleIds] = useState<string[]>([]);

  const [creatingType, setCreatingType] = useState<'none' | 'collection' | 'circle'>('none');
  const [newName, setNewName] = useState('');
  const [newCircleVisibility, setNewCircleVisibility] = useState<'private' | 'public'>('private');

  useEffect(() => {
    if (!open || !place) return;
    const cols = loadCollections();
    const cirs = loadCircles().filter((c) => c.status !== 'archived');
    setCollections(cols);
    setCircles(cirs);

    const colMatches = cols
      .filter((c) => c.placeIds.includes(place.id))
      .map((c) => c.id);
    const cirMatches = cirs
      .filter((c) => c.sharedPlaceIds.includes(place.id))
      .map((c) => c.id);

    setSelectedColIds(colMatches);
    setSelectedCircleIds(cirMatches);
    // Si aún no está guardado, preseleccionar Mis guardados para que un toque confirme rápido
    setInSaved(savedIds.includes(place.id) || (colMatches.length === 0 && cirMatches.length === 0));
    setCreatingType('none');
    setNewName('');
  }, [open, place, savedIds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !place) return null;

  const toggleCollection = (colId: string) => {
    setSelectedColIds((prev) => {
      const next = prev.includes(colId)
        ? prev.filter((id) => id !== colId)
        : [...prev, colId];
      if (next.length > 0) setInSaved(true);
      return next;
    });
  };

  const toggleCircle = (cirId: string) => {
    setSelectedCircleIds((prev) => {
      const next = prev.includes(cirId)
        ? prev.filter((id) => id !== cirId)
        : [...prev, cirId];
      if (next.length > 0) setInSaved(true);
      return next;
    });
  };

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    if (creatingType === 'collection') {
      const created: PersonalCollection = {
        id: `col-${Date.now()}`,
        name: trimmed,
        description: 'Colección personal creada al guardar.',
        isPrivate: true,
        placeIds: [],
        privateNotesByPlaceId: {},
        updatedAt: new Date().toISOString(),
      };
      const nextCols = [created, ...collections];
      setCollections(nextCols);
      saveCollections(nextCols);
      setSelectedColIds((prev) => [...prev, created.id]);
      setInSaved(true);
      onNotify?.(`Colección "${trimmed}" creada`);
    } else if (creatingType === 'circle') {
      const created: DiscoveryCircle = {
        id: `cir-${Date.now()}`,
        name: trimmed,
        visibility: newCircleVisibility,
        status: 'active',
        description: 'Círculo de descubrimiento.',
        members: [
          {
            id: `owner-${Date.now()}`,
            username: currentUsername,
            displayName: currentUsername === 'tu.usuario' ? 'Tú' : `@${currentUsername}`,
            role: 'owner',
          },
        ],
        sharedPlaceIds: [],
        comments: [],
        updatedAt: new Date().toISOString(),
      };
      const nextCirs = [created, ...loadCircles()];
      setCircles(nextCirs.filter((c) => c.status !== 'archived'));
      saveCircles(nextCirs);
      setSelectedCircleIds((prev) => [...prev, created.id]);
      setInSaved(true);
      onNotify?.(`Círculo "${trimmed}" creado`);
    }

    setCreatingType('none');
    setNewName('');
  };

  const handleConfirm = () => {
    if (!isRegistered) {
      onRequireRegistrationForSave(place.id);
      return;
    }

    // Actualizar colecciones sin afectar círculos
    const nextCollections = collections.map((col) => {
      const shouldInclude = selectedColIds.includes(col.id);
      const currentlyIncluded = col.placeIds.includes(place.id);
      if (shouldInclude && !currentlyIncluded) {
        return {
          ...col,
          placeIds: [place.id, ...col.placeIds],
          updatedAt: new Date().toISOString(),
        };
      }
      if (!shouldInclude && currentlyIncluded) {
        return {
          ...col,
          placeIds: col.placeIds.filter((id) => id !== place.id),
          updatedAt: new Date().toISOString(),
        };
      }
      return col;
    });
    saveCollections(nextCollections);

    // Actualizar círculos sin afectar colecciones
    const allCircles = loadCircles();
    const nextCircles = allCircles.map((cir) => {
      const shouldInclude = selectedCircleIds.includes(cir.id);
      const currentlyIncluded = cir.sharedPlaceIds.includes(place.id);
      if (shouldInclude && !currentlyIncluded) {
        return {
          ...cir,
          sharedPlaceIds: [place.id, ...cir.sharedPlaceIds],
          updatedAt: new Date().toISOString(),
        };
      }
      if (!shouldInclude && currentlyIncluded) {
        return {
          ...cir,
          sharedPlaceIds: cir.sharedPlaceIds.filter((id) => id !== place.id),
          updatedAt: new Date().toISOString(),
        };
      }
      return cir;
    });
    saveCircles(nextCircles);

    const effectiveSaved =
      inSaved || selectedColIds.length > 0 || selectedCircleIds.length > 0;

    onConfirmSave({
      placeId: place.id,
      inSaved: effectiveSaved,
      selectedCollectionIds: selectedColIds,
      selectedCircleIds,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-destination-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[86dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-center gap-3 shrink-0">
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#121214] shrink-0">
            <SmartImage
              src={place.image}
              alt={place.title}
              fallbackLabel={place.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="save-destination-title"
              className="font-headline text-[16px] font-extrabold text-[#121214] truncate"
            >
              Guardar lugar
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66] truncate">
              {place.title} · {place.city}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de guardado"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* Opción principal: Mis guardados */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] cursor-pointer">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
                bookmark
              </span>
              <div className="min-w-0">
                <p className="font-headline text-[13.5px] font-bold text-[#121214]">
                  Mis guardados
                </p>
                <p className="font-body text-[11px] text-[#5E5E66]">
                  Tu biblioteca personal y acceso rápido para evidencias
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={inSaved}
              onChange={(e) => {
                const next = e.target.checked;
                setInSaved(next);
                if (!next) {
                  setSelectedColIds([]);
                  setSelectedCircleIds([]);
                }
              }}
              className="w-4 h-4 accent-[#FF4D5A]"
            />
          </label>

          {/* Colecciones */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[13px] font-bold text-[#121214]">
                Colecciones personales ({collections.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setCreatingType((prev) => (prev === 'collection' ? 'none' : 'collection'))
                }
                className="font-body text-[11.5px] font-semibold text-[#BE1F23] hover:underline"
              >
                + Nueva colección
              </button>
            </div>

            {creatingType === 'collection' && (
              <form
                onSubmit={handleQuickCreate}
                className="flex gap-1.5 bg-[#FFF0F1]/50 p-2 rounded-xl border border-[#FFADB5]"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre de la colección"
                  className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12.5px]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold shrink-0"
                >
                  Crear
                </button>
              </form>
            )}

            <div className="space-y-1.5">
              {collections.map((col) => {
                const checked = selectedColIds.includes(col.id);
                return (
                  <label
                    key={col.id}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#FF4D5A] bg-[#FFF0F1]/40'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#FAFAFB]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-body text-[13px] font-semibold text-[#121214] truncate">
                        {col.name}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66]">
                        {col.placeIds.length} lugares · Privada
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCollection(col.id)}
                      className="w-4 h-4 accent-[#FF4D5A]"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Círculos autorizados */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[13px] font-bold text-[#121214]">
                Círculos ({circles.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setCreatingType((prev) => (prev === 'circle' ? 'none' : 'circle'))
                }
                className="font-body text-[11.5px] font-semibold text-[#BE1F23] hover:underline"
              >
                + Nuevo círculo
              </button>
            </div>

            {creatingType === 'circle' && (
              <form
                onSubmit={handleQuickCreate}
                className="flex flex-wrap gap-1.5 bg-[#FFF0F1]/50 p-2 rounded-xl border border-[#FFADB5]"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre del círculo"
                  className="flex-1 min-w-[140px] rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12.5px]"
                />
                <select
                  aria-label="Visibilidad del nuevo círculo"
                  value={newCircleVisibility}
                  onChange={(e) =>
                    setNewCircleVisibility(e.target.value as 'private' | 'public')
                  }
                  className="rounded-lg border border-[#E4E4E7] bg-white px-2 py-1.5 text-[12px]"
                >
                  <option value="private">Privado</option>
                  <option value="public">Público</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                >
                  Crear
                </button>
              </form>
            )}

            <div className="space-y-1.5">
              {circles.map((cir) => {
                const checked = selectedCircleIds.includes(cir.id);
                return (
                  <label
                    key={cir.id}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#FF4D5A] bg-[#FFF0F1]/40'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#FAFAFB]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-body text-[13px] font-semibold text-[#121214] truncate">
                        {cir.name}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66]">
                        {cir.visibility === 'private' ? 'Privado' : 'Público'} ·{' '}
                        {cir.members.length} miembros
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCircle(cir.id)}
                      className="w-4 h-4 accent-[#FF4D5A]"
                    />
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        <footer className="px-4 py-3 border-t border-[#E4E4E7] flex items-center gap-2 bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] font-body text-[13px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-2.5 rounded-xl bg-[#BE1F23] text-white font-body text-[13px] font-semibold hover:bg-[#FF4D5A]"
          >
            {isRegistered ? 'Confirmar' : 'Activar cuenta y guardar'}
          </button>
        </footer>
      </div>
    </div>
  );
};
