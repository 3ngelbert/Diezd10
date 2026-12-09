import React, { useMemo, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  buildCollectionPlacePublicSharePayload,
  loadCollections,
  PersonalCollection,
  reorderCollectionPlaces,
  saveCollections,
} from '../../services/collectionsCirclesService';
import { SmartImage } from '../SmartImage';

interface CollectionsViewProps {
  isRegistered: boolean;
  initialCollectionId?: string;
  onRequireRegistration: (reason: 'save') => void;
  onSelectPlace?: (placeId: string) => void;
  onNotify?: (msg: string) => void;
  onCollectionsChanged?: () => void;
}

export const CollectionsView: React.FC<CollectionsViewProps> = ({
  isRegistered,
  initialCollectionId,
  onRequireRegistration,
  onSelectPlace,
  onNotify,
  onCollectionsChanged,
}) => {
  const [collections, setCollections] = useState<PersonalCollection[]>(loadCollections);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(
    initialCollectionId || null
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');

  // Estado de detalle
  const [menuOpen, setMenuOpen] = useState(false);
  const [renamingOpen, setRenamingOpen] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [colPlaceToAdd, setColPlaceToAdd] = useState(DISCOVERY_PLACES[0].id);

  const persist = (next: PersonalCollection[]) => {
    setCollections(next);
    saveCollections(next);
    onCollectionsChanged?.();
  };

  const selectedCollection = useMemo(
    () => collections.find((c) => c.id === selectedCollectionId) || null,
    [collections, selectedCollectionId]
  );

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    const name = newColName.trim();
    if (!name) return;
    const created: PersonalCollection = {
      id: `col-${Date.now()}`,
      name,
      description: newColDesc.trim() || 'Colección privada personal en Diezd10.',
      isPrivate: true,
      placeIds: [],
      privateNotesByPlaceId: {},
      updatedAt: new Date().toISOString(),
    };
    const next = [created, ...collections];
    persist(next);
    setNewColName('');
    setNewColDesc('');
    setCreateOpen(false);
    setSelectedCollectionId(created.id);
    onNotify?.(`Colección "${name}" creada`);
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCollection || !renameText.trim()) return;
    const next = collections.map((c) =>
      c.id === selectedCollection.id
        ? { ...c, name: renameText.trim(), updatedAt: new Date().toISOString() }
        : c
    );
    persist(next);
    setRenamingOpen(false);
    setRenameText('');
    onNotify?.('Nombre actualizado');
  };

  const handleConfirmDelete = () => {
    if (!selectedCollection) return;
    const next = collections.filter((c) => c.id !== selectedCollection.id);
    persist(next);
    setConfirmDeleteOpen(false);
    setSelectedCollectionId(null);
    onNotify?.('Colección eliminada');
  };

  const handleAddPlace = () => {
    if (!selectedCollection) return;
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    if (selectedCollection.placeIds.includes(colPlaceToAdd)) {
      onNotify?.('Este lugar ya está en la colección');
      return;
    }
    const next = collections.map((c) =>
      c.id === selectedCollection.id
        ? {
            ...c,
            placeIds: [...c.placeIds, colPlaceToAdd],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist(next);
    onNotify?.('Lugar añadido a la colección');
  };

  const handleRemovePlace = (placeId: string) => {
    if (!selectedCollection) return;
    const next = collections.map((c) => {
      if (c.id !== selectedCollection.id) return c;
      const notes = { ...c.privateNotesByPlaceId };
      delete notes[placeId];
      return {
        ...c,
        placeIds: c.placeIds.filter((id) => id !== placeId),
        privateNotesByPlaceId: notes,
        updatedAt: new Date().toISOString(),
      };
    });
    persist(next);
  };

  const handleReorderPlace = (placeId: string, direction: 'up' | 'down') => {
    if (!selectedCollection) return;
    const updated = reorderCollectionPlaces(selectedCollection, placeId, direction);
    persist(collections.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleNoteChange = (placeId: string, note: string) => {
    if (!selectedCollection) return;
    const next = collections.map((c) =>
      c.id === selectedCollection.id
        ? {
            ...c,
            privateNotesByPlaceId: {
              ...c.privateNotesByPlaceId,
              [placeId]: note,
            },
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist(next);
  };

  const handleShareSinglePlace = async (placeId: string) => {
    const place = DISCOVERY_PLACES.find((p) => p.id === placeId);
    if (!place) return;
    const payload = buildCollectionPlacePublicSharePayload(place);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch {
        // fallback clipboard
      }
    }
    navigator.clipboard?.writeText(`${payload.text} ${payload.url}`).catch(() => {});
    onNotify?.('Enlace público del lugar copiado (sin notas privadas)');
  };

  // NIVEL 2: DETALLE DE COLECCIÓN
  if (selectedCollection) {
    const normalizedQuery = filterQuery
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const placesInCollection = selectedCollection.placeIds
      .map((id) => DISCOVERY_PLACES.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .filter((p) => {
        if (!normalizedQuery) return true;
        const hay = `${p.title} ${p.city} ${p.categoryLabel}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return hay.includes(normalizedQuery);
      });

    return (
      <div className="space-y-3.5">
        {/* Cabecera del detalle con menú contextual */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCollectionId(null);
              setMenuOpen(false);
              setRenamingOpen(false);
              setConfirmDeleteOpen(false);
              setFilterQuery('');
            }}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#121214] hover:text-[#BE1F23]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Colecciones</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Opciones de la colección"
              aria-expanded={menuOpen}
              className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                more_horiz
              </span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-44 rounded-xl bg-white border border-[#E4E4E7] shadow-xl py-1 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRenameText(selectedCollection.name);
                    setRenamingOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#121214] hover:bg-[#F7F7F8]"
                >
                  Renombrar colección
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setConfirmDeleteOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#DC2626] hover:bg-[#FFF0F1]"
                >
                  Eliminar colección
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-headline text-[17px] font-extrabold text-[#121214]">
              {selectedCollection.name}
            </h3>
            <span className="px-2 py-0.5 rounded bg-[#F7F7F8] border border-[#E4E4E7] font-mono text-[10px] text-[#52525B] shrink-0">
              Privada · {selectedCollection.placeIds.length}
            </span>
          </div>
          <p className="font-body text-[12px] text-[#5E5E66]">
            {selectedCollection.description}
          </p>

          {renamingOpen && (
            <form onSubmit={handleSaveRename} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                placeholder="Nuevo nombre"
                className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12.5px]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setRenamingOpen(false)}
                className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F8] text-[12px] font-semibold"
              >
                Cancelar
              </button>
            </form>
          )}

          {confirmDeleteOpen && (
            <div className="rounded-xl bg-[#FFF0F1] border border-[#FFADB5] p-3 space-y-2">
              <p className="font-body text-[12px] font-semibold text-[#7F1D1D]">
                ¿Eliminar "{selectedCollection.name}"? Tus lugares seguirán en Mis guardados.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="flex-1 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[12px] font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="flex-1 py-1.5 rounded-lg bg-[#DC2626] text-white text-[12px] font-semibold"
                >
                  Confirmar eliminación
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Buscador interno + añadir lugar */}
        <div className="space-y-2">
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Buscar dentro de esta colección..."
            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px] text-[#121214]"
          />

          <div className="flex gap-1.5">
            <select
              aria-label="Seleccionar lugar para añadir a colección"
              value={colPlaceToAdd}
              onChange={(e) => setColPlaceToAdd(e.target.value)}
              className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12px]"
            >
              {DISCOVERY_PLACES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddPlace}
              className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold shrink-0"
            >
              Añadir
            </button>
          </div>
        </div>

        {/* Lista ordenada con notas privadas y compartición individual sin notas */}
        {placesInCollection.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 text-center">
            <p className="font-body text-[13px] text-[#5E5E66]">
              {selectedCollection.placeIds.length === 0
                ? 'Aún no hay lugares en esta colección.'
                : 'Ningún lugar coincide con tu búsqueda en esta colección.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {placesInCollection.map((place, index) => (
              <article
                key={place.id}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-3 space-y-2 shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectPlace?.(place.id)}
                    className="w-12 h-12 rounded-xl overflow-hidden bg-[#121214] shrink-0"
                  >
                    <SmartImage
                      src={place.image}
                      alt={place.title}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPlace?.(place.id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p className="font-headline text-[13.5px] font-bold text-[#121214] hover:text-[#BE1F23] truncate">
                      {place.title}
                    </p>
                    <p className="font-body text-[11.5px] text-[#5E5E66] truncate">
                      {place.categoryLabel}
                    </p>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {!normalizedQuery && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleReorderPlace(place.id, 'up')}
                          aria-label={`Subir ${place.title}`}
                          className="w-7 h-7 rounded-lg text-[#52525B] hover:bg-[#F7F7F8] disabled:opacity-30 inline-flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            arrow_upward
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={index === placesInCollection.length - 1}
                          onClick={() => handleReorderPlace(place.id, 'down')}
                          aria-label={`Bajar ${place.title}`}
                          className="w-7 h-7 rounded-lg text-[#52525B] hover:bg-[#F7F7F8] disabled:opacity-30 inline-flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            arrow_downward
                          </span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleShareSinglePlace(place.id)}
                      aria-label={`Compartir ${place.title}`}
                      className="w-7 h-7 rounded-lg text-[#121214] hover:bg-[#F7F7F8] inline-flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        share
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePlace(place.id)}
                      aria-label={`Quitar ${place.title}`}
                      className="w-7 h-7 rounded-lg text-[#DC2626] hover:bg-[#FFF0F1] inline-flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`note-${place.id}`}
                    className="block font-mono text-[10px] text-[#5E5E66]"
                  >
                    Nota privada personal (nunca se comparte al enviar el lugar)
                  </label>
                  <input
                    id={`note-${place.id}`}
                    type="text"
                    value={selectedCollection.privateNotesByPlaceId[place.id] || ''}
                    onChange={(e) => handleNoteChange(place.id, e.target.value)}
                    placeholder="Añade un recordatorio personal sobre este lugar..."
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-1.5 text-[12px] text-[#121214]"
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  // NIVEL 1: LISTADO SIMPLE DE COLECCIONES
  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-[16px] font-extrabold text-[#121214]">
            Tus colecciones ({collections.length})
          </h3>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Listas privadas con tus notas personales
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-[#121214] text-white font-body text-[12px] font-semibold shrink-0"
        >
          {createOpen ? 'Cerrar' : '+ Nueva'}
        </button>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateCollection}
          className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2.5"
        >
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="Ej. Cafés con terraza en Guanajuato"
            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            value={newColDesc}
            onChange={(e) => setNewColDesc(e.target.value)}
            placeholder="Descripción breve (opcional)"
            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[12.5px]"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-[#BE1F23] text-white text-[12.5px] font-semibold"
          >
            {isRegistered ? 'Crear colección' : 'Regístrate para crear colecciones'}
          </button>
        </form>
      )}

      {collections.length === 0 ? (
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 text-center space-y-2">
          <p className="font-body text-[13.5px] font-semibold text-[#121214]">
            Aún no tienes colecciones
          </p>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Crea una colección para organizar lugares con tus notas privadas.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {collections.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => setSelectedCollectionId(col.id)}
              className="w-full rounded-2xl border border-[#E4E4E7] bg-white px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#FF4D5A] transition-colors shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-[18px] text-[#FF4D5A]"
                    aria-hidden="true"
                  >
                    collections_bookmark
                  </span>
                  <p className="font-headline text-[14px] font-bold text-[#121214] truncate">
                    {col.name}
                  </p>
                </div>
                <p className="font-body text-[11.5px] text-[#5E5E66] mt-0.5 truncate">
                  {col.placeIds.length} lugares · Privada
                </p>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-[#52525B] shrink-0"
                aria-hidden="true"
              >
                chevron_right
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
