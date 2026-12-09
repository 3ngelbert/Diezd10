import React, { useMemo, useState } from 'react';
import { D10_IMAGES, DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  buildManualCircleInvite,
  canManageCircle,
  canShareInCircle,
  CircleContextComment,
  CircleMember,
  DiscoveryCircle,
  getUserRoleInCircle,
  loadCircles,
  saveCircles,
} from '../../services/collectionsCirclesService';
import { DemoRegisteredUser, sanitizeUsername } from '../../services/visitorAuthService';
import { MentionInput } from '../common/MentionInput';
import { SmartImage } from '../SmartImage';

interface CirclesViewProps {
  isRegistered: boolean;
  currentUsername?: string;
  currentUser?: DemoRegisteredUser | null;
  initialCircleId?: string;
  onRequireRegistration: (reason: 'collaborate') => void;
  onSelectPlace?: (placeId: string) => void;
  onNotify?: (msg: string) => void;
  onCirclesChanged?: () => void;
}

const COVER_PRESETS = [
  D10_IMAGES.pipilaMirador,
  D10_IMAGES.centroHistorico,
  D10_IMAGES.cerroBufa,
  D10_IMAGES.cafeSanRoque,
];

function formatMembersSummary(members: CircleMember[]): string {
  if (members.length === 0) return 'Sin miembros aún';
  const top3 = members.slice(0, 3).map((m) => m.displayName.split(' ')[0] || `@${m.username}`);
  const remaining = members.length - 3;
  if (remaining > 0) {
    return `Están ${top3[0]}, ${top3[1]}, ${top3[2]} y ${remaining} ${
      remaining === 1 ? 'persona más' : 'personas más'
    }`;
  }
  if (top3.length === 1) return `Está ${top3[0]}`;
  if (top3.length === 2) return `Están ${top3[0]} y ${top3[1]}`;
  return `Están ${top3[0]}, ${top3[1]} y ${top3[2]}`;
}

export const CirclesView: React.FC<CirclesViewProps> = ({
  isRegistered,
  currentUsername = 'tu.usuario',
  currentUser,
  initialCircleId,
  onRequireRegistration,
  onSelectPlace,
  onNotify,
  onCirclesChanged,
}) => {
  const [circles, setCircles] = useState<DiscoveryCircle[]>(loadCircles);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(
    initialCircleId || null
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [newCircleName, setNewCircleName] = useState('');
  const [newCircleVisibility, setNewCircleVisibility] = useState<'private' | 'public'>('private');

  // Estado del detalle
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingNameOpen, setEditingNameOpen] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [memberUsernameInput, setMemberUsernameInput] = useState('');
  const [circlePlaceToShare, setCirclePlaceToShare] = useState(DISCOVERY_PLACES[0].id);

  // Comentarios internos del círculo
  const [commentPlaceId, setCommentPlaceId] = useState(DISCOVERY_PLACES[0].id);
  const [commentText, setCommentText] = useState('');
  const [commentMentions, setCommentMentions] = useState<string[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  const persist = (next: DiscoveryCircle[]) => {
    setCircles(next);
    saveCircles(next);
    onCirclesChanged?.();
  };

  const selectedCircle = useMemo(
    () => circles.find((c) => c.id === selectedCircleId) || null,
    [circles, selectedCircleId]
  );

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
      status: 'active',
      coverImageUrl: COVER_PRESETS[0],
      description: 'Círculo de descubrimiento colaborativo en Diezd10.',
      members: [
        {
          id: `owner-${Date.now()}`,
          username: currentUsername,
          displayName: currentUser?.fullName || 'Tú',
          role: 'owner',
        },
      ],
      sharedPlaceIds: [],
      comments: [],
      updatedAt: new Date().toISOString(),
    };
    const next = [created, ...circles];
    persist(next);
    setNewCircleName('');
    setCreateOpen(false);
    setSelectedCircleId(created.id);
    onNotify?.(`Círculo "${name}" creado`);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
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
    if (selectedCircle.members.some((m) => m.username.toLowerCase() === clean)) {
      onNotify?.(`@${clean} ya forma parte del círculo`);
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
    persist(next);
    setMemberUsernameInput('');
    onNotify?.(`@${clean} añadido al círculo`);
  };

  const handleRemoveMember = (memberId: string) => {
    if (!selectedCircle) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            members: c.members.filter((m) => m.id !== memberId || m.role === 'owner'),
          }
        : c
    );
    persist(next);
  };

  const handleArchiveToggle = () => {
    if (!selectedCircle) return;
    const nextStatus = selectedCircle.status === 'archived' ? 'active' : 'archived';
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? { ...c, status: nextStatus as 'active' | 'archived', updatedAt: new Date().toISOString() }
        : c
    );
    persist(next);
    setMenuOpen(false);
    onNotify?.(
      nextStatus === 'archived' ? 'Círculo archivado' : 'Círculo reactivado'
    );
  };

  const handleLeaveCircle = () => {
    if (!selectedCircle) return;
    const clean = currentUsername.trim().toLowerCase();
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            members: c.members.filter(
              (m) => m.username.toLowerCase() !== clean && m.id !== 'm-1'
            ),
          }
        : c
    );
    persist(next);
    setMenuOpen(false);
    setSelectedCircleId(null);
    onNotify?.('Saliste del círculo');
  };

  const handleSharePlace = () => {
    if (!selectedCircle) return;
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    if (selectedCircle.sharedPlaceIds.includes(circlePlaceToShare)) {
      onNotify?.('Este lugar ya está compartido en el círculo');
      return;
    }
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            sharedPlaceIds: [circlePlaceToShare, ...c.sharedPlaceIds],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist(next);
    onNotify?.('Lugar compartido en el círculo');
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCircle) return;
    if (!isRegistered) {
      onRequireRegistration('collaborate');
      return;
    }
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const nextComment: CircleContextComment = {
      id: `cc-${Date.now()}`,
      circleId: selectedCircle.id,
      placeId: commentPlaceId,
      authorUsername: currentUsername,
      authorDisplayName: currentUser?.fullName || `@${currentUsername}`,
      text: trimmed,
      mentionedUserIds: commentMentions,
      createdAt: new Date().toISOString(),
    };
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            comments: [nextComment, ...c.comments],
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist(next);
    setCommentText('');
    setCommentMentions([]);
  };

  const handleSaveCommentEdit = (commentId: string) => {
    if (!selectedCircle || !editingCommentText.trim()) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            comments: c.comments.map((cm) =>
              cm.id === commentId
                ? {
                    ...cm,
                    text: editingCommentText.trim(),
                    updatedAt: new Date().toISOString(),
                  }
                : cm
            ),
          }
        : c
    );
    persist(next);
    setEditingCommentId(null);
    setEditingCommentText('');
  };

  const handleDeleteComment = (commentId: string) => {
    if (!selectedCircle) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? { ...c, comments: c.comments.filter((cm) => cm.id !== commentId) }
        : c
    );
    persist(next);
    onNotify?.('Comentario eliminado del círculo');
  };

  const handleReportComment = (commentId: string) => {
    if (!selectedCircle) return;
    const next = circles.map((c) =>
      c.id === selectedCircle.id
        ? {
            ...c,
            comments: c.comments.map((cm) =>
              cm.id === commentId
                ? {
                    ...cm,
                    reportedByUserIds: [
                      ...(cm.reportedByUserIds || []),
                      currentUsername,
                    ],
                  }
                : cm
            ),
          }
        : c
    );
    persist(next);
    onNotify?.('Comentario del círculo reportado localmente');
  };

  // NIVEL 2: DETALLE DEL CÍRCULO (Orden estricto: 1. Foto portada -> 2. Nombre + menú -> 3. Miembros -> 4. Lugares -> 5. Comentarios)
  if (selectedCircle) {
    const role = getUserRoleInCircle(selectedCircle, currentUsername);
    const isManager = canManageCircle(selectedCircle, currentUsername);
    const canSharePlace = canShareInCircle(selectedCircle, currentUsername);
    const invite = buildManualCircleInvite(selectedCircle);

    return (
      <div className="space-y-3.5">
        <button
          type="button"
          onClick={() => {
            setSelectedCircleId(null);
            setMenuOpen(false);
            setMembersModalOpen(false);
          }}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#121214] hover:text-[#BE1F23]"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Círculos</span>
        </button>

        {/* 1. Foto de portada */}
        <div className="relative w-full h-36 rounded-2xl overflow-hidden bg-[#121214] border border-[#E4E4E7]">
          <SmartImage
            src={selectedCircle.coverImageUrl || COVER_PRESETS[0]}
            alt={`Portada de ${selectedCircle.name}`}
            fallbackLabel={selectedCircle.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
          <div className="absolute bottom-2.5 left-3 flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#121214] font-mono text-[10px] font-semibold">
              {selectedCircle.visibility === 'private' ? 'Privado' : 'Público'}
            </span>
            {selectedCircle.status === 'archived' && (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-mono text-[10px] font-semibold">
                Archivado
              </span>
            )}
          </div>
          {isManager && (
            <button
              type="button"
              onClick={() => {
                const currentIdx = COVER_PRESETS.indexOf(selectedCircle.coverImageUrl || '');
                const nextCover = COVER_PRESETS[(currentIdx + 1) % COVER_PRESETS.length];
                persist(
                  circles.map((c) =>
                    c.id === selectedCircle.id ? { ...c, coverImageUrl: nextCover } : c
                  )
                );
                onNotify?.('Portada actualizada');
              }}
              className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#121214]/80 text-white text-[11px] font-semibold border border-white/20"
            >
              Cambiar portada
            </button>
          )}
        </div>

        {/* 2. Nombre del círculo + menú de acciones contextuales filtrado por rol */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-headline text-[19px] font-extrabold text-[#121214] leading-tight">
              {selectedCircle.name}
            </h3>
            <p className="font-body text-[12px] text-[#5E5E66] mt-0.5">
              {selectedCircle.description}
            </p>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Opciones del círculo"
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
                className="absolute right-0 mt-1 w-48 rounded-xl bg-white border border-[#E4E4E7] shadow-xl py-1 z-30"
              >
                {isManager && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setEditNameValue(selectedCircle.name);
                      setEditingNameOpen(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#121214] hover:bg-[#F7F7F8]"
                  >
                    Editar nombre
                  </button>
                )}
                {(isManager || selectedCircle.visibility === 'public') && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      navigator.clipboard?.writeText(invite.message).catch(() => {});
                      setMenuOpen(false);
                      onNotify?.('Enlace de invitación copiado');
                    }}
                    className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#121214] hover:bg-[#F7F7F8]"
                  >
                    Copiar invitación manual
                  </button>
                )}
                {role === 'owner' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleArchiveToggle}
                    className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#92400E] hover:bg-[#FFFBEB]"
                  >
                    {selectedCircle.status === 'archived'
                      ? 'Reactivar círculo'
                      : 'Archivar círculo'}
                  </button>
                )}
                {role !== 'owner' && role !== null && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLeaveCircle}
                    className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-[#DC2626] hover:bg-[#FFF0F1]"
                  >
                    Salir del círculo
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {editingNameOpen && isManager && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editNameValue.trim()) return;
              persist(
                circles.map((c) =>
                  c.id === selectedCircle.id
                    ? { ...c, name: editNameValue.trim(), updatedAt: new Date().toISOString() }
                    : c
                )
              );
              setEditingNameOpen(false);
              onNotify?.('Nombre del círculo actualizado');
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={editNameValue}
              onChange={(e) => setEditNameValue(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12.5px]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
            >
              Guardar
            </button>
          </form>
        )}

        {/* 3. Sección de miembros con avatares y resumen clicable */}
        <button
          type="button"
          onClick={() => setMembersModalOpen(true)}
          className="w-full rounded-2xl border border-[#E4E4E7] bg-white p-3 flex items-center gap-3 text-left hover:border-[#FF4D5A] transition-colors"
        >
          <div className="flex -space-x-2 shrink-0">
            {selectedCircle.members.slice(0, 3).map((mem) => (
              <span
                key={mem.id}
                className="w-8 h-8 rounded-full bg-[#121214] text-white border-2 border-white font-headline text-[11px] font-bold inline-flex items-center justify-center"
              >
                {mem.displayName.slice(0, 2).toUpperCase()}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-body text-[12.5px] font-semibold text-[#121214] leading-snug">
              {formatMembersSummary(selectedCircle.members)}
            </p>
            <p className="font-body text-[11px] text-[#5E5E66]">
              Toca para ver los {selectedCircle.members.length} miembros e invitaciones
            </p>
          </div>
          <span className="material-symbols-outlined text-[18px] text-[#52525B]" aria-hidden="true">
            chevron_right
          </span>
        </button>

        {/* 4. Lugares compartidos en el círculo */}
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-headline text-[14px] font-bold text-[#121214]">
              Lugares compartidos ({selectedCircle.sharedPlaceIds.length})
            </h4>
          </div>

          {canSharePlace && (
            <div className="flex gap-1.5">
              <select
                aria-label="Seleccionar lugar para compartir en círculo"
                value={circlePlaceToShare}
                onChange={(e) => setCirclePlaceToShare(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2 text-[12px]"
              >
                {DISCOVERY_PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSharePlace}
                className="px-3.5 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12px] font-semibold shrink-0"
              >
                Compartir
              </button>
            </div>
          )}

          {selectedCircle.sharedPlaceIds.length === 0 ? (
            <p className="font-body text-[12px] text-[#5E5E66]">
              Todavía no hay lugares compartidos en este círculo.
            </p>
          ) : (
            <div className="space-y-1.5">
              {selectedCircle.sharedPlaceIds.map((pId) => {
                const place = DISCOVERY_PLACES.find((p) => p.id === pId);
                if (!place) return null;
                return (
                  <div
                    key={pId}
                    className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-2 flex items-center gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPlace?.(pId)}
                      className="w-10 h-10 rounded-lg overflow-hidden bg-[#121214] shrink-0"
                    >
                      <SmartImage
                        src={place.image}
                        alt={place.title}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectPlace?.(pId)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="font-headline text-[13px] font-bold text-[#121214] truncate hover:text-[#BE1F23]">
                        {place.title}
                      </p>
                      <p className="font-body text-[11px] text-[#5E5E66] truncate">
                        {place.categoryLabel}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Comentarios contextuales del círculo (al final del detalle, independientes de los públicos) */}
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 space-y-2.5">
          <div>
            <h4 className="font-headline text-[14px] font-bold text-[#121214]">
              Comentarios del círculo ({selectedCircle.comments.length})
            </h4>
            <p className="font-body text-[11px] text-[#5E5E66]">
              Conversación privada del grupo; no se publica en las fichas generales
            </p>
          </div>

          <form onSubmit={handleAddComment} className="space-y-2">
            <select
              aria-label="Lugar comentado en el círculo"
              value={commentPlaceId}
              onChange={(e) => setCommentPlaceId(e.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-2 text-[12px]"
            >
              {DISCOVERY_PLACES.map((p) => (
                <option key={p.id} value={p.id}>
                  Sobre: {p.title}
                </option>
              ))}
            </select>

            <div className="flex gap-1.5 items-center">
              <MentionInput
                value={commentText}
                onChange={setCommentText}
                onMentionedUsersChange={setCommentMentions}
                circle={selectedCircle}
                placeId={commentPlaceId}
                currentUser={currentUser}
                placeholder={
                  selectedCircle.visibility === 'private'
                    ? 'Comenta aquí (usa @ para mencionar a un miembro)...'
                    : 'Comenta aquí (usa @usuario para mencionar)...'
                }
                ariaLabel="Comentario en círculo"
                inputClassName="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[12.5px] text-[#121214]"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold disabled:opacity-40 shrink-0"
              >
                Enviar
              </button>
            </div>
          </form>

          <div className="space-y-2 pt-1">
            {selectedCircle.comments.map((cm) => {
              const placeTitle =
                DISCOVERY_PLACES.find((p) => p.id === cm.placeId)?.title || cm.placeId;
              const isMine =
                cm.authorUsername.toLowerCase() === currentUsername.toLowerCase();

              return (
                <article
                  key={cm.id}
                  className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-[12px] font-bold text-[#121214]">
                      @{cm.authorUsername}{' '}
                      <span className="font-body font-normal text-[#5E5E66]">
                        · {placeTitle}
                      </span>
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      {isMine ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(cm.id);
                              setEditingCommentText(cm.text);
                            }}
                            className="font-semibold text-[#52525B] hover:text-[#121214]"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(cm.id)}
                            className="font-semibold text-[#DC2626]"
                          >
                            Eliminar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleReportComment(cm.id)}
                          className="font-semibold text-[#52525B] hover:text-[#DC2626]"
                        >
                          Reportar
                        </button>
                      )}
                    </div>
                  </div>

                  {editingCommentId === cm.id ? (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={editingCommentText}
                        onChange={(e) => setEditingCommentText(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] bg-white px-2 py-1 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveCommentEdit(cm.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#121214] text-white text-[11px] font-semibold"
                      >
                        Guardar
                      </button>
                    </div>
                  ) : (
                    <p className="font-body text-[12.5px] text-[#27272C]">{cm.text}</p>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Modal completo de Miembros */}
        {membersModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Miembros del círculo"
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/70"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMembersModalOpen(false);
            }}
          >
            <div className="w-full max-w-[460px] bg-white rounded-t-[24px] p-4 space-y-3.5 max-h-[82dvh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2.5">
                <h3 className="font-headline text-[16px] font-extrabold text-[#121214]">
                  Miembros ({selectedCircle.members.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setMembersModalOpen(false)}
                  aria-label="Cerrar lista de miembros"
                  className="w-8 h-8 rounded-full bg-[#F7F7F8] inline-flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {isManager && (
                <form onSubmit={handleAddMember} className="flex gap-1.5">
                  <input
                    type="text"
                    value={memberUsernameInput}
                    onChange={(e) => setMemberUsernameInput(e.target.value)}
                    placeholder="Agregar por @usuario"
                    className="flex-1 min-w-0 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[12.5px]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold"
                  >
                    Añadir
                  </button>
                </form>
              )}

              <div className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] p-2.5 flex items-center justify-between gap-2">
                <span className="font-body text-[11.5px] text-[#52525B]">
                  Invitación manual
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(invite.message).catch(() => {});
                      onNotify?.('Enlace copiado');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] text-[11px] font-semibold"
                  >
                    Copiar enlace
                  </button>
                  <a
                    href={invite.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-[#065F46] text-white text-[11px] font-semibold"
                  >
                    WhatsApp
                  </a>
                </div>
              </div>

              <div className="space-y-1.5">
                {selectedCircle.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between py-2 border-b border-[#F1F1F4] last:border-b-0"
                  >
                    <div>
                      <p className="font-headline text-[13px] font-bold text-[#121214]">
                        {m.displayName}{' '}
                        <span className="font-body font-normal text-[#5E5E66]">
                          @{m.username}
                        </span>
                      </p>
                      <p className="font-mono text-[10.5px] text-[#5E5E66]">
                        {m.role === 'owner'
                          ? 'Propietario'
                          : m.role === 'moderator'
                          ? 'Moderador'
                          : 'Miembro'}
                      </p>
                    </div>
                    {isManager && m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.id)}
                        className="text-[11.5px] font-semibold text-[#DC2626]"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // NIVEL 1: LISTADO SIMPLE DE CÍRCULOS
  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-[16px] font-extrabold text-[#121214]">
            Tus círculos ({circles.length})
          </h3>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Grupos para compartir lugares y coordinar salidas
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-[#121214] text-white font-body text-[12px] font-semibold shrink-0"
        >
          {createOpen ? 'Cerrar' : '+ Nuevo'}
        </button>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateCircle}
          className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2.5"
        >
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
            className="w-full py-2 rounded-xl bg-[#BE1F23] text-white text-[12.5px] font-semibold"
          >
            {isRegistered ? 'Crear círculo' : 'Regístrate para crear círculos'}
          </button>
        </form>
      )}

      {circles.length === 0 ? (
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 text-center">
          <p className="font-body text-[13.5px] font-semibold text-[#121214]">
            Aún no perteneces a ningún círculo
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {circles.map((cir) => (
            <button
              key={cir.id}
              type="button"
              onClick={() => setSelectedCircleId(cir.id)}
              className="w-full rounded-2xl border border-[#E4E4E7] bg-white px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#FF4D5A] transition-colors shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-[18px] text-[#FF4D5A]"
                    aria-hidden="true"
                  >
                    diversity_3
                  </span>
                  <p className="font-headline text-[14px] font-bold text-[#121214] truncate">
                    {cir.name}
                  </p>
                </div>
                <p className="font-body text-[11.5px] text-[#5E5E66] mt-0.5 truncate">
                  {cir.visibility === 'private' ? 'Privado' : 'Público'} ·{' '}
                  {cir.members.length} miembros · {cir.sharedPlaceIds.length} lugares
                  {cir.status === 'archived' ? ' · Archivado' : ''}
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
