import React, { useEffect, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  buildManualCircleInvite,
  DiscoveryCircle,
  loadCircles,
  loadCollections,
  PersonalCollection,
  saveCircles,
  saveCollections,
} from '../../services/collectionsCirclesService';
import { sanitizeUsername } from '../../services/visitorAuthService';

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
  currentUsername?: string;
  isRegistered: boolean;
  onRequireRegistration: (reason: 'collaborate' | 'save') => void;
  onSelectPlace?: (placeId: string) => void;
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
  currentUsername = 'explorador',
  isRegistered,
  onRequireRegistration,
  onSelectPlace,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CommunityHubTab>(initialTab);
  const [evidences, setEvidences] = useState<LocalEvidenceRecord[]>(loadEvidences);
  const [placeId, setPlaceId] = useState(initialPlaceId || DISCOVERY_PLACES[0].id);
  const [topic, setTopic] = useState('Acceso físico o rampa');
  const [detail, setDetail] = useState('');

  // Colecciones personales
  const [collections, setCollections] = useState<PersonalCollection[]>(loadCollections);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    () => loadCollections()[0]?.id || ''
  );
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [editingColName, setEditingColName] = useState('');
  const [colPlaceToAdd, setColPlaceToAdd] = useState(DISCOVERY_PLACES[0].id);

  // Círculos de descubrimiento
  const [circles, setCircles] = useState<DiscoveryCircle[]>(loadCircles);
  const [selectedCircleId, setSelectedCircleId] = useState<string>(
    () => loadCircles()[0]?.id || ''
  );
  const [newCircleName, setNewCircleName] = useState('');
  const [newCircleVisibility, setNewCircleVisibility] = useState<'private' | 'public'>('private');
  const [memberUsernameInput, setMemberUsernameInput] = useState('');
  const [circlePlaceToShare, setCirclePlaceToShare] = useState(DISCOVERY_PLACES[0].id);
  const [circleCommentPlaceId, setCircleCommentPlaceId] = useState(DISCOVERY_PLACES[0].id);
  const [circleCommentText, setCircleCommentText] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    if (initialPlaceId) {
      setPlaceId(initialPlaceId);
      setColPlaceToAdd(initialPlaceId);
      setCirclePlaceToShare(initialPlaceId);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, initialPlaceId, onClose]);

  if (!open) return null;

  const selectedCollection =
    collections.find((c) => c.id === selectedCollectionId) || collections[0] || null;
  const selectedCircle =
    circles.find((c) => c.id === selectedCircleId) || circles[0] || null;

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

  const persistCollections = (next: PersonalCollection[]) => {
    setCollections(next);
    saveCollections(next);
  };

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
      description: newColDesc.trim() || 'Lista personal de referencias en Diezd10.',
      placeIds: [],
      privateNotesByPlaceId: {},
      updatedAt: new Date().toISOString(),
    };
    const next = [created, ...collections];
    persistCollections(next);
    setSelectedCollectionId(created.id);
    setNewColName('');
    setNewColDesc('');
    onNotify?.(`Colección "${name}" creada`);
  };

  const handleRenameCollection = () => {
    if (!selectedCollection) return;
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    const name = editingColName.trim();
    if (!name) return;
    const next = collections.map((c) =>
      c.id === selectedCollection.id
        ? { ...c, name, updatedAt: new Date().toISOString() }
        : c
    );
    persistCollections(next);
    setEditingColName('');
    onNotify?.('Colección actualizada');
  };

  const handleDeleteCollection = (colId: string) => {
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    const next = collections.filter((c) => c.id !== colId);
    persistCollections(next);
    setSelectedCollectionId(next[0]?.id || '');
    onNotify?.('Colección eliminada');
  };

  const handleAddPlaceToCollection = () => {
    if (!selectedCollection) return;
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    if (selectedCollection.placeIds.includes(colPlaceToAdd)) {
      onNotify?.('Ese lugar ya forma parte de la colección');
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
    persistCollections(next);
    onNotify?.('Referencia añadida a la colección');
  };

  const handleRemovePlaceFromCollection = (pId: string) => {
    if (!selectedCollection) return;
    if (!isRegistered) {
      onRequireRegistration('save');
      return;
    }
    const next = collections.map((c) => {
      if (c.id !== selectedCollection.id) return c;
      const notes = { ...c.privateNotesByPlaceId };
      delete notes[pId];
      return {
        ...c,
        placeIds: c.placeIds.filter((id) => id !== pId),
        privateNotesByPlaceId: notes,
        updatedAt: new Date().toISOString(),
      };
    });
    persistCollections(next);
  };

  const handleUpdatePrivateNote = (pId: string, note: string) => {
    if (!selectedCollection) return;
    const next = collections.map((c) =>
      c.id === selectedCollection.id
        ? {
            ...c,
            privateNotesByPlaceId: {
              ...c.privateNotesByPlaceId,
              [pId]: note,
            },
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persistCollections(next);
  };

  const persistCircles = (next: DiscoveryCircle[]) => {
    setCircles(next);
    saveCircles(next);
  };

  const handleCreateCircle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    const name = newCircleName.trim();
    if (!name) return;
    const created: DiscoveryCircle = {
      id: `cir-${Date.now()}`,
      name,
      visibility: newCircleVisibility,
      description: 'Círculo de demostración para compartir lugares y notas.',
      members: [
        {
          id: `owner-${Date.now()}`,
          username: currentUsername,
          displayName: `@${currentUsername}`,
          role: 'owner',
        },
      ],
      sharedPlaceIds: [],
      comments: [],
      updatedAt: new Date().toISOString(),
    };
    const next = [created, ...circles];
    persistCircles(next);
    setSelectedCircleId(created.id);
    setNewCircleName('');
    onNotify?.(`Círculo "${name}" creado`);
  };

  const handleAddCircleMember = () => {
    if (!selectedCircle) return;
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    const clean = sanitizeUsername(memberUsernameInput);
    if (clean.length < 3) {
      onNotify?.('Ingresa un @usuario de al menos 3 caracteres');
      return;
    }
    if (selectedCircle.members.some((m) => m.username === clean)) {
      onNotify?.(`@${clean} ya está en este círculo`);
      return;
    }
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            members: [
              ...c.members,
              {
                id: `mem-${Date.now()}`,
                username: clean,
                displayName: `@${clean}`,
                role: 'member' as const,
              },
            ],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persistCircles(next);
    setMemberUsernameInput('');
    onNotify?.(`@${clean} añadido en demostración`);
  };

  const handleRemoveCircleMember = (memberId: string) => {
    if (!selectedCircle || !isRegistered) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            members: c.members.filter((m) => m.id !== memberId || m.role === 'owner'),
          }
        : c
    );
    persistCircles(next);
  };

  const handleSharePlaceInCircle = () => {
    if (!selectedCircle) return;
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    if (selectedCircle.sharedPlaceIds.includes(circlePlaceToShare)) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            sharedPlaceIds: [...c.sharedPlaceIds, circlePlaceToShare],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persistCircles(next);
    onNotify?.('Referencia compartida en el círculo');
  };

  const handleAddCircleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCircle) return;
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    const trimmed = circleCommentText.trim();
    if (!trimmed) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            comments: [
              {
                id: `cc-${Date.now()}`,
                circleId: c.id,
                placeId: circleCommentPlaceId,
                authorUsername: currentUsername,
                text: trimmed,
                createdAt: new Date().toISOString(),
              },
              ...c.comments,
            ],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persistCircles(next);
    setCircleCommentText('');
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
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[90dvh]"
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
                Evidencias, colecciones personales y círculos (almacenamiento local)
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
              <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[11.5px] text-[#52525B]">
                Las aportaciones comunitarias se registran como pendientes de validación y no sustituyen información verificada en sitio.
              </div>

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
                    placeholder="Describe lo que observaste en tu visita."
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
                        <span className="font-body text-[11px] font-semibold text-[#92400E]">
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
            <div className="space-y-4">
              <form
                onSubmit={handleCreateCollection}
                className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2.5"
              >
                <h3 className="font-headline text-[14px] font-bold text-[#121214]">
                  Crear colección personal
                </h3>
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="Ej. Cafés con terraza en el centro"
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
                  className="w-full py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
                >
                  {isRegistered ? 'Crear colección' : 'Regístrate para crear colecciones'}
                </button>
              </form>

              {collections.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {collections.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap border ${
                        selectedCollection?.id === col.id
                          ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                          : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                      }`}
                    >
                      {col.name} ({col.placeIds.length})
                    </button>
                  ))}
                </div>
              )}

              {selectedCollection && (
                <div className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-headline text-[15px] font-bold text-[#121214]">
                        {selectedCollection.name}
                      </h4>
                      <p className="font-body text-[12px] text-[#5E5E66]">
                        {selectedCollection.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCollection(selectedCollection.id)}
                      className="text-[11.5px] font-semibold text-[#DC2626] shrink-0"
                    >
                      Eliminar
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editingColName}
                      onChange={(e) => setEditingColName(e.target.value)}
                      placeholder="Nuevo nombre de colección"
                      className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={handleRenameCollection}
                      className="px-3 py-1.5 rounded-lg bg-[#F7F7F8] border border-[#E4E4E7] text-[12px] font-semibold"
                    >
                      Renombrar
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <select
                      aria-label="Seleccionar lugar para añadir a colección"
                      value={colPlaceToAdd}
                      onChange={(e) => setColPlaceToAdd(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                    >
                      {DISCOVERY_PLACES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddPlaceToCollection}
                      className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold shrink-0"
                    >
                      Añadir ficha
                    </button>
                  </div>

                  <div className="space-y-2 pt-1">
                    {selectedCollection.placeIds.length === 0 ? (
                      <p className="font-body text-[12px] text-[#5E5E66]">
                        Aún no hay referencias en esta colección.
                      </p>
                    ) : (
                      selectedCollection.placeIds.map((pId) => {
                        const place = DISCOVERY_PLACES.find((p) => p.id === pId);
                        if (!place) return null;
                        return (
                          <div
                            key={pId}
                            className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectPlace?.(pId);
                                  onClose();
                                }}
                                className="font-headline text-[13px] font-bold text-[#121214] hover:text-[#FF4D5A] text-left truncate"
                              >
                                {place.title} · {place.categoryLabel}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePlaceFromCollection(pId)}
                                className="text-[11px] font-semibold text-[#5E5E66] hover:text-[#DC2626] shrink-0"
                              >
                                Quitar
                              </button>
                            </div>
                            <input
                              type="text"
                              value={selectedCollection.privateNotesByPlaceId[pId] || ''}
                              onChange={(e) =>
                                handleUpdatePrivateNote(pId, e.target.value)
                              }
                              placeholder="Nota privada personal sobre este lugar..."
                              className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11.5px] text-[#121214]"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'circulos' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateCircle}
                className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2.5"
              >
                <h3 className="font-headline text-[14px] font-bold text-[#121214]">
                  Crear círculo de descubrimiento
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCircleName}
                    onChange={(e) => setNewCircleName(e.target.value)}
                    placeholder="Nombre del círculo"
                    className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-[13px]"
                  />
                  <select
                    aria-label="Visibilidad del círculo"
                    value={newCircleVisibility}
                    onChange={(e) =>
                      setNewCircleVisibility(e.target.value as 'private' | 'public')
                    }
                    className="rounded-xl border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
                  >
                    <option value="private">Privado</option>
                    <option value="public">Público</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
                >
                  {isRegistered ? 'Crear círculo' : 'Regístrate para crear círculos'}
                </button>
              </form>

              {circles.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {circles.map((cir) => (
                    <button
                      key={cir.id}
                      type="button"
                      onClick={() => setSelectedCircleId(cir.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap border ${
                        selectedCircle?.id === cir.id
                          ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                          : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                      }`}
                    >
                      {cir.name}
                    </button>
                  ))}
                </div>
              )}

              {selectedCircle && (
                <div className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-headline text-[15px] font-bold text-[#121214]">
                        {selectedCircle.name}
                      </h4>
                      <p className="font-body text-[11.5px] text-[#5E5E66]">
                        {selectedCircle.visibility === 'private' ? 'Círculo privado' : 'Círculo público'} ·{' '}
                        {selectedCircle.members.length} miembros (demo)
                      </p>
                    </div>
                  </div>

                  {/* Invitación manual preparada sin envío real */}
                  {(() => {
                    const invite = buildManualCircleInvite(selectedCircle);
                    return (
                      <div className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] p-2.5 flex flex-wrap gap-2 items-center justify-between">
                        <span className="font-body text-[11.5px] text-[#52525B]">
                          Invitación manual lista
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(invite.message).catch(() => {});
                              onNotify?.('Enlace de invitación copiado');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] text-[11.5px] font-semibold"
                          >
                            Copiar enlace
                          </button>
                          <a
                            href={invite.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#065F46] text-white text-[11.5px] font-semibold"
                          >
                            Compartir por WhatsApp
                          </a>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Miembros demo */}
                  <div className="space-y-1.5">
                    <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                      Miembros de demostración
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={memberUsernameInput}
                        onChange={(e) => setMemberUsernameInput(e.target.value)}
                        placeholder="@usuario.demo"
                        className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCircleMember}
                        className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                      >
                        Añadir
                      </button>
                    </div>
                    <div className="space-y-1 pt-1">
                      {selectedCircle.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between text-[12px] py-1 border-b border-[#F1F1F4] last:border-b-0"
                        >
                          <span className="text-[#121214]">
                            @{m.username}{' '}
                            <span className="text-[#5E5E66]">
                              ({m.role === 'owner' ? 'Creador' : 'Invitado demo'})
                            </span>
                          </span>
                          {m.role !== 'owner' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCircleMember(m.id)}
                              className="text-[11px] text-[#DC2626] font-semibold"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Lugares compartidos */}
                  <div className="space-y-1.5">
                    <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                      Referencias compartidas
                    </p>
                    <div className="flex gap-1.5">
                      <select
                        aria-label="Lugar a compartir en círculo"
                        value={circlePlaceToShare}
                        onChange={(e) => setCirclePlaceToShare(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                      >
                        {DISCOVERY_PLACES.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleSharePlaceInCircle}
                        className="px-3 py-1.5 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold"
                      >
                        Compartir
                      </button>
                    </div>
                    <div className="space-y-1">
                      {selectedCircle.sharedPlaceIds.map((pId) => {
                        const place = DISCOVERY_PLACES.find((p) => p.id === pId);
                        if (!place) return null;
                        return (
                          <button
                            key={pId}
                            type="button"
                            onClick={() => {
                              onSelectPlace?.(pId);
                              onClose();
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#F7F7F8] text-[12px] font-semibold text-[#121214] hover:text-[#FF4D5A]"
                          >
                            {place.title} · {place.categoryLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Comentarios contextuales independientes de comentarios públicos */}
                  <form onSubmit={handleAddCircleComment} className="space-y-2 pt-1 border-t border-[#E4E4E7]">
                    <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                      Comentarios internos del círculo (independientes de los públicos)
                    </p>
                    <select
                      aria-label="Lugar comentado en círculo"
                      value={circleCommentPlaceId}
                      onChange={(e) => setCircleCommentPlaceId(e.target.value)}
                      className="w-full rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                    >
                      {DISCOVERY_PLACES.map((p) => (
                        <option key={p.id} value={p.id}>
                          Sobre: {p.title}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={circleCommentText}
                        onChange={(e) => setCircleCommentText(e.target.value)}
                        placeholder="Escribe una nota para el círculo..."
                        className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                      >
                        Enviar
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {selectedCircle.comments.map((cm) => {
                        const pTitle =
                          DISCOVERY_PLACES.find((p) => p.id === cm.placeId)?.title || cm.placeId;
                        return (
                          <div
                            key={cm.id}
                            className="rounded-lg bg-[#FAFAFB] border border-[#E4E4E7] px-2.5 py-1.5 text-[11.5px]"
                          >
                            <p className="font-semibold text-[#121214]">
                              @{cm.authorUsername} · {pTitle}
                            </p>
                            <p className="text-[#52525B]">{cm.text}</p>
                          </div>
                        );
                      })}
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
