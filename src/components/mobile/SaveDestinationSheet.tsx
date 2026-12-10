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
import {
  CloudCollection,
  CloudCollectionItem,
  createCollectionCloud,
  removeCollectionItemCloud,
  saveCollectionCardCloud,
} from '../../services/discoveryApiService';
import { isDemoPreviewMode } from '../../services/visitorAuthService';
import { SmartImage } from '../SmartImage';

interface SaveDestinationSheetProps {
  open: boolean;
  place: DiscoveryPlace | null;
  savedIds: string[];
  currentUsername?: string;
  isRegistered: boolean;
  cloudCollections?: CloudCollection[];
  cloudItems?: CloudCollectionItem[];
  onClose: () => void;
  onConfirmSave: (params: {
    placeId: string;
    inSaved: boolean;
    selectedCollectionIds: string[];
    selectedCircleIds: string[];
  }) => void;
  onCloudCollectionsUpdated?: () => Promise<void> | void;
  onRequireRegistrationForSave: (placeId: string) => void;
  onNotify?: (msg: string) => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SaveDestinationSheet: React.FC<SaveDestinationSheetProps> = ({
  open,
  place,
  savedIds,
  currentUsername = 'tu.usuario',
  isRegistered,
  cloudCollections = [],
  cloudItems = [],
  onClose,
  onConfirmSave,
  onCloudCollectionsUpdated,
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
  const [saving, setSaving] = useState(false);

  const useCloudMode = Boolean(
    !isDemoPreviewMode() && isRegistered && place && UUID_REGEX.test(place.id)
  );

  useEffect(() => {
    if (!open || !place) return;
    if (useCloudMode) {
      const cols: PersonalCollection[] = cloudCollections.map((c) => ({
        id: c.id,
        name: c.title,
        description: c.description || '',
        isPrivate: c.visibility !== 'public',
        placeIds: cloudItems
          .filter((i) => i.collection_id === c.id && i.place_id)
          .map((i) => i.place_id as string),
        privateNotesByPlaceId: {},
        updatedAt: c.updated_at,
      }));
      setCollections(cols);
      setCircles([]);
      const colMatches = cols.filter((c) => c.placeIds.includes(place.id)).map((c) => c.id);
      setSelectedColIds(colMatches);
      setSelectedCircleIds([]);
      setInSaved(savedIds.includes(place.id) || colMatches.length === 0);
    } else {
      const cols = loadCollections();
      const cirs = loadCircles().filter((c) => c.status !== 'archived');
      setCollections(cols);
      setCircles(cirs);
      const colMatches = cols.filter((c) => c.placeIds.includes(place.id)).map((c) => c.id);
      const cirMatches = cirs.filter((c) => c.sharedPlaceIds.includes(place.id)).map((c) => c.id);
      setSelectedColIds(colMatches);
      setSelectedCircleIds(cirMatches);
      setInSaved(savedIds.includes(place.id) || (colMatches.length === 0 && cirMatches.length === 0));
    }

    setCreatingType('none');
    setNewName('');
  }, [open, place, savedIds, useCloudMode, cloudCollections, cloudItems]);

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

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    if (useCloudMode && creatingType === 'collection') {
      setSaving(true);
      const res = await createCollectionCloud(trimmed, 'private');
      setSaving(false);
      if (!res.ok || !res.data?.id) {
        onNotify?.(
          res.error?.message || 'No se pudo crear la colección en Supabase.'
        );
        return;
      }
      const created: PersonalCollection = {
        id: res.data.id,
        name: trimmed,
        description: '',
        isPrivate: true,
        placeIds: [],
        privateNotesByPlaceId: {},
        updatedAt: new Date().toISOString(),
      };
      setCollections((prev) => [created, ...prev]);
      setSelectedColIds((prev) => [...prev, created.id]);
      setInSaved(true);
      onNotify?.(`Colección "${trimmed}" creada`);
      await onCloudCollectionsUpdated?.();
    } else if (creatingType === 'collection') {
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
    } else if (creatingType === 'circle' && !useCloudMode) {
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

  const handleConfirm = async () => {
    if (!isRegistered) {
      onRequireRegistrationForSave(place.id);
      return;
    }

    if (useCloudMode) {
      setSaving(true);
      const effectiveSaved = inSaved || selectedColIds.length > 0;
      const existingForPlace = cloudItems.filter((i) => i.place_id === place.id);

      if (!effectiveSaved) {
        for (const item of existingForPlace) {
          await removeCollectionItemCloud(item.id);
        }
      } else {
        // Ensure every selected collection has this place; remove unchecked collections
        const targets = [...selectedColIds];
        if (targets.length === 0 && collections.length > 0) {
          const fav =
            collections.find((c) => c.name.toLowerCase() === 'favoritos') || collections[0];
          if (fav) targets.push(fav.id);
        }

        if (targets.length === 0) {
          const res = await saveCollectionCardCloud({ placeId: place.id });
          if (!res.ok) {
            setSaving(false);
            onNotify?.(res.error?.message || 'No se pudo guardar en Supabase.');
            return;
          }
        } else {
          for (const colId of targets) {
            const already = existingForPlace.some((i) => i.collection_id === colId);
            if (!already) {
              const res = await saveCollectionCardCloud({
                collectionId: colId,
                placeId: place.id,
              });
              if (!res.ok) {
                setSaving(false);
                onNotify?.(res.error?.message || 'No se pudo guardar en Supabase.');
                return;
              }
            }
          }
          for (const item of existingForPlace) {
            if (!targets.includes(item.collection_id)) {
              await removeCollectionItemCloud(item.id);
            }
          }
        }
      }

      setSaving(false);
      await onCloudCollectionsUpdated?.();
      onConfirmSave({
        placeId: place.id,
        inSaved: effectiveSaved,
        selectedCollectionIds: selectedColIds,
        selectedCircleIds: [],
      });
      onClose();
      return;
    }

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
                  Tu biblioteca personal y acceso rápido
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
                  disabled={saving}
                  className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold shrink-0"
                >
                  Crear
                </button>
              </form>
            )}

            <div className="space-y-1.5">
              {collections.length === 0 ? (
                <p className="font-body text-[12px] text-[#5E5E66]">
                  Se creará automáticamente tu lista privada &ldquo;Favoritos&rdquo; al confirmar.
                </p>
              ) : (
                collections.map((col) => {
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
                          {col.placeIds.length} lugares · {col.isPrivate ? 'Privada' : 'Pública'}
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
                })
              )}
            </div>
          </section>

          {!useCloudMode && (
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
          )}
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
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="flex-1 py-2.5 rounded-xl bg-[#BE1F23] text-white font-body text-[13px] font-semibold hover:bg-[#FF4D5A] disabled:opacity-55"
          >
            {saving
              ? 'Guardando…'
              : isRegistered
                ? 'Confirmar'
                : 'Activar cuenta y guardar'}
          </button>
        </footer>
      </div>
    </div>
  );
};
