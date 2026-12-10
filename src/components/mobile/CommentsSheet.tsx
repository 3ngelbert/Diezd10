import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMMENT_KIND_LABELS,
  COMMUNITY_PENDING_KINDS,
  Comment,
  CommentKind,
  CURRENT_PUBLIC_USER,
  createComment,
  deleteComment,
  formatRelativeCommentDate,
  getComments,
  replyToComment,
  reportComment,
  toggleHelpful,
  updateComment,
} from '../../services/commentsService';
import {
  fetchPlaceCommentsCloud,
  postPlaceCommentCloud,
  reportCommentCloud,
  toggleCommentReactionCloud,
} from '../../services/discoveryApiService';
import {
  DemoRegisteredUser,
  isDemoPreviewMode,
} from '../../services/visitorAuthService';
import { MentionInput } from '../common/MentionInput';

export type CommentSortOrder = 'recent' | 'helpful' | 'all';

interface CommentsSheetProps {
  open: boolean;
  profileId: string;
  contentId?: string;
  placeTitle: string;
  currentUser?: DemoRegisteredUser | null;
  onClose: () => void;
  onCommentsChanged: () => void;
  onRequireWhatsApp?: () => void;
  onNotify?: (message: string) => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const KIND_OPTIONS: Array<{ value: CommentKind; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'experience', label: 'Experiencia' },
  { value: 'useful-information', label: 'Info útil' },
  { value: 'accessibility', label: 'Accesibilidad' },
  { value: 'correction', label: 'Corrección' },
  { value: 'question', label: 'Pregunta' },
];

function renderTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[a-zA-Z0-9._]{2,30})/g);
  return parts.map((part, i) =>
    part.startsWith('@') && part.length > 2 ? (
      <span key={i} className="font-semibold text-[#BE1F23]">
        {part}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export const CommentsSheet: React.FC<CommentsSheetProps> = ({
  open,
  profileId,
  contentId,
  placeTitle,
  currentUser,
  onClose,
  onCommentsChanged,
  onRequireWhatsApp,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [sortOrder, setSortOrder] = useState<CommentSortOrder>('recent');
  const [comments, setComments] = useState<Comment[]>([]);
  const [cloudLikesMap, setCloudLikesMap] = useState<Record<string, { count: number; liked: boolean }>>({});
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [draftText, setDraftText] = useState('');
  const [draftMentions, setDraftMentions] = useState<string[]>([]);
  const [selectedKind, setSelectedKind] = useState<CommentKind>('general');
  const [replyTarget, setReplyTarget] = useState<Comment | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingMentions, setEditingMentions] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [viewportOffset, setViewportOffset] = useState(0);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const useCloudMode = !isDemoPreviewMode() && UUID_REGEX.test(profileId);
  const actorAuthorId = currentUser?.id || CURRENT_PUBLIC_USER.id;
  const actorAuthorName = currentUser?.fullName || CURRENT_PUBLIC_USER.name;

  const refreshComments = useCallback(async () => {
    if (!useCloudMode) {
      setCloudError(null);
      setComments(getComments(profileId, contentId));
      return;
    }

    setLoadingCloud(true);
    setCloudError(null);
    const res = await fetchPlaceCommentsCloud(
      profileId,
      contentId && UUID_REGEX.test(contentId) ? contentId : undefined
    );
    setLoadingCloud(false);

    if (!res.ok || !res.data) {
      setCloudError(res.error?.message || 'No se pudieron cargar los comentarios.');
      setComments([]);
      return;
    }

    const likedSet = new Set(res.data.myLikedIds || []);
    const likesObj: Record<string, { count: number; liked: boolean }> = {};
    const mappedPublic: Comment[] = (res.data.comments || []).map((c) => {
      likesObj[c.id] = {
        count: Number(c.reaction_count || 0),
        liked: likedSet.has(c.id),
      };
      return {
        id: c.id,
        profileId: c.place_id,
        contentId: c.content_id || undefined,
        authorId: 'public',
        authorName: c.author_label || 'Usuario',
        text: c.body,
        kind: 'general',
        parentId: c.parent_id || undefined,
        createdAt: c.created_at,
        updatedAt: c.edited_at || undefined,
        status: 'published',
        helpfulByUserIds: likedSet.has(c.id) ? [actorAuthorId] : [],
      };
    });

    const publicIds = new Set(mappedPublic.map((c) => c.id));
    const myPending: Comment[] = (res.data.myComments || [])
      .filter(
        (m) =>
          m.place_id === profileId &&
          !publicIds.has(m.id) &&
          m.status !== 'deleted'
      )
      .map((m) => ({
        id: m.id,
        profileId: m.place_id,
        contentId: m.content_id || undefined,
        authorId: actorAuthorId,
        authorName: actorAuthorName,
        text: m.body,
        kind: 'general',
        parentId: m.parent_id || undefined,
        createdAt: m.created_at,
        updatedAt: m.edited_at || undefined,
        status: m.status === 'pending' ? 'pending' : 'hidden',
        helpfulByUserIds: [],
      }));

    setCloudLikesMap(likesObj);
    setComments([...myPending, ...mappedPublic]);
  }, [useCloudMode, profileId, contentId, actorAuthorId, actorAuthorName]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setExpanded(false);
    setReplyTarget(null);
    setEditingId(null);
    setOpenMenuId(null);
    void refreshComments();

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, refreshComments, onClose]);

  useEffect(() => {
    if (open) return;
    if (previousFocusRef.current) {
      const target = previousFocusRef.current;
      previousFocusRef.current = null;
      window.setTimeout(() => target.focus?.(), 0);
    }
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setViewportOffset(keyboardHeight);
    };
    updateOffset();
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    return () => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
      setViewportOffset(0);
    };
  }, [open]);

  const { rootComments, repliesByParentId } = useMemo(() => {
    const repliesMap = new Map<string, Comment[]>();
    const roots: Comment[] = [];

    for (const c of comments) {
      if (c.parentId) {
        const list = repliesMap.get(c.parentId) || [];
        list.push(c);
        repliesMap.set(c.parentId, list);
      } else {
        roots.push(c);
      }
    }

    for (const [pid, list] of repliesMap.entries()) {
      list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      repliesMap.set(pid, list);
    }

    const sortedRoots = [...roots].sort((a, b) => {
      if (sortOrder === 'helpful') {
        const countA = useCloudMode ? (cloudLikesMap[a.id]?.count ?? 0) : a.helpfulByUserIds.length;
        const countB = useCloudMode ? (cloudLikesMap[b.id]?.count ?? 0) : b.helpfulByUserIds.length;
        if (countB !== countA) return countB - countA;
      } else if (sortOrder === 'all') {
        const aContrib = COMMUNITY_PENDING_KINDS.includes(a.kind) ? 1 : 0;
        const bContrib = COMMUNITY_PENDING_KINDS.includes(b.kind) ? 1 : 0;
        if (bContrib !== aContrib) return bContrib - aContrib;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    return { rootComments: sortedRoots, repliesByParentId: repliesMap };
  }, [comments, sortOrder, useCloudMode, cloudLikesMap]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;

    if (!useCloudMode) {
      if (replyTarget) {
        replyToComment(replyTarget.id, {
          profileId,
          contentId,
          authorName: actorAuthorName,
          text: trimmed,
          kind: selectedKind,
          mentionedUserIds: draftMentions,
        });
        setReplyTarget(null);
      } else {
        createComment({
          profileId,
          contentId,
          authorName: actorAuthorName,
          text: trimmed,
          kind: selectedKind,
          mentionedUserIds: draftMentions,
        });
      }

      setDraftText('');
      setDraftMentions([]);
      setSelectedKind('general');
      void refreshComments();
      onCommentsChanged();
      onNotify?.('Aportación publicada');
      return;
    }

    setSubmitting(true);
    const res = await postPlaceCommentCloud({
      placeId: profileId,
      contentId: contentId && UUID_REGEX.test(contentId) ? contentId : null,
      parentId: replyTarget?.id && UUID_REGEX.test(replyTarget.id) ? replyTarget.id : null,
      text: trimmed,
      inputMethod: 'text',
    });
    setSubmitting(false);

    if (!res.ok) {
      if (res.error?.code === 'WHATSAPP_REQUIRED') {
        onNotify?.('Confirma tu WhatsApp para publicar comentarios en la comunidad.');
        onRequireWhatsApp?.();
        return;
      }
      onNotify?.(res.error?.message || 'No se pudo publicar tu comentario.');
      return;
    }

    setReplyTarget(null);
    setDraftText('');
    setDraftMentions([]);
    setSelectedKind('general');
    await refreshComments();
    onCommentsChanged();
    onNotify?.('Comentario enviado a moderación');
  };

  const handleToggleHelpful = async (commentId: string) => {
    if (!useCloudMode) {
      toggleHelpful(commentId, CURRENT_PUBLIC_USER.id);
      void refreshComments();
      onCommentsChanged();
      return;
    }

    const current = cloudLikesMap[commentId] || { count: 0, liked: false };
    const nextLiked = !current.liked;
    const res = await toggleCommentReactionCloud(commentId, nextLiked);
    if (!res.ok || !res.data) {
      if (res.error?.code === 'WHATSAPP_REQUIRED') {
        onNotify?.('Confirma tu WhatsApp para reaccionar a comentarios.');
        onRequireWhatsApp?.();
      } else {
        onNotify?.(res.error?.message || 'No se pudo actualizar tu reacción.');
      }
      return;
    }
    setCloudLikesMap((prev) => ({
      ...prev,
      [commentId]: {
        count: res.data!.reactionCount,
        liked: res.data!.liked,
      },
    }));
  };

  const handleStartEdit = (comment: Comment) => {
    setEditingId(comment.id);
    setEditingText(comment.text);
    setEditingMentions(comment.mentionedUserIds || []);
    setOpenMenuId(null);
  };

  const handleSaveEdit = (commentId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    updateComment(commentId, CURRENT_PUBLIC_USER.id, trimmed, editingMentions);
    setEditingId(null);
    setEditingText('');
    setEditingMentions([]);
    void refreshComments();
    onCommentsChanged();
    onNotify?.('Comentario actualizado');
  };

  const handleDelete = (commentId: string) => {
    deleteComment(commentId, CURRENT_PUBLIC_USER.id);
    setOpenMenuId(null);
    if (replyTarget?.id === commentId) setReplyTarget(null);
    void refreshComments();
    onCommentsChanged();
    onNotify?.('Comentario eliminado');
  };

  const handleCopy = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setOpenMenuId(null);
    onNotify?.('Texto copiado al portapapeles');
  };

  const handleReport = async (commentId: string) => {
    setOpenMenuId(null);
    if (!useCloudMode) {
      reportComment(commentId, CURRENT_PUBLIC_USER.id);
      void refreshComments();
      onNotify?.('Aportación reportada para revisión local');
      return;
    }

    const res = await reportCommentCloud(commentId, 'other');
    if (!res.ok) {
      onNotify?.(res.error?.message || 'No se pudo enviar el reporte.');
      return;
    }
    onNotify?.('Reporte enviado al equipo de moderación');
  };

  const renderCommentCard = (comment: Comment, isReply = false) => {
    const isMine = !useCloudMode && comment.authorId === CURRENT_PUBLIC_USER.id;
    const cloudReaction = cloudLikesMap[comment.id];
    const likeCount = useCloudMode
      ? (cloudReaction?.count ?? 0)
      : comment.helpfulByUserIds.length;
    const isHelpful = useCloudMode
      ? Boolean(cloudReaction?.liked)
      : comment.helpfulByUserIds.includes(CURRENT_PUBLIC_USER.id);
    const isPendingModeration = comment.status === 'pending';
    const isPendingVerification = COMMUNITY_PENDING_KINDS.includes(comment.kind);
    const isEditing = editingId === comment.id;

    return (
      <article
        key={comment.id}
        className={`rounded-2xl border border-[#E4E4E7] bg-white p-3 ${
          isReply ? 'ml-6 bg-[#FAFAFB]' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-headline text-[13px] font-bold text-[#121214]">
                {comment.authorName}
              </span>
              <span className="font-body text-[11px] text-[#5E5E66]">
                · {formatRelativeCommentDate(comment.createdAt)}
                {comment.updatedAt ? ' (editado)' : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {isPendingModeration && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] font-body text-[10.5px] font-semibold">
                  En revisión antes de publicación
                </span>
              )}
              {comment.kind !== 'general' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F4F4F6] text-[#27272C] font-body text-[10.5px] font-semibold">
                  {COMMENT_KIND_LABELS[comment.kind]}
                </span>
              )}
              {isPendingVerification && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] font-body text-[10.5px] font-semibold">
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    verified_user
                  </span>
                  <span>Aportación de la comunidad · Pendiente de verificación</span>
                </span>
              )}
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenMenuId((prev) => (prev === comment.id ? null : comment.id))
              }
              aria-label="Opciones del comentario"
              aria-expanded={openMenuId === comment.id}
              className="w-8 h-8 rounded-full text-[#52525B] hover:bg-[#F7F7F8] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                more_horiz
              </span>
            </button>

            {openMenuId === comment.id && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-40 rounded-xl bg-white border border-[#E4E4E7] shadow-lg py-1 z-20 text-left"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCopy(comment.text)}
                  className="w-full px-3 py-2 text-left font-body text-[12.5px] text-[#121214] hover:bg-[#F7F7F8]"
                >
                  Copiar texto
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleReport(comment.id)}
                  className="w-full px-3 py-2 text-left font-body text-[12.5px] text-[#121214] hover:bg-[#F7F7F8]"
                >
                  Reportar
                </button>
                {isMine && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleStartEdit(comment)}
                      className="w-full px-3 py-2 text-left font-body text-[12.5px] text-[#121214] hover:bg-[#F7F7F8]"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleDelete(comment.id)}
                      className="w-full px-3 py-2 text-left font-body text-[12.5px] text-[#BE1F23] font-semibold hover:bg-[#FFF0F1]"
                    >
                      Eliminar
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="mt-2 flex flex-col gap-2">
            <MentionInput
              multiline
              rows={2}
              value={editingText}
              onChange={setEditingText}
              onMentionedUsersChange={setEditingMentions}
              placeId={profileId}
              currentUser={currentUser}
              ariaLabel="Editar comentario"
              inputClassName="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 font-body text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditingText('');
                }}
                className="px-3 py-1 rounded-lg text-[12px] font-semibold text-[#52525B] hover:bg-[#F7F7F8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSaveEdit(comment.id)}
                className="px-3 py-1 rounded-lg bg-[#121214] text-white text-[12px] font-semibold hover:bg-[#27272C]"
              >
                Guardar
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-2 font-body text-[13.5px] text-[#121214] leading-snug whitespace-pre-wrap break-words">
            {renderTextWithMentions(comment.text)}
          </p>
        )}

        {!isPendingModeration && (
          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleToggleHelpful(comment.id)}
              aria-pressed={isHelpful}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                isHelpful
                  ? 'bg-[#FFF0F1] border-[#FFADB5] text-[#BE1F23]'
                  : 'bg-[#F7F7F8] border-[#E4E4E7] text-[#52525B] hover:border-[#FF4D5A]/50'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                thumb_up
              </span>
              <span>Útil</span>
              {likeCount > 0 && (
                <span className="font-mono tabular-nums">({likeCount})</span>
              )}
            </button>

            {!isReply && (
              <button
                type="button"
                onClick={() => {
                  setReplyTarget(comment);
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold text-[#52525B] hover:bg-[#F7F7F8]"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  reply
                </span>
                <span>Responder</span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-comments-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] shadow-2xl border-t border-[#E4E4E7] flex flex-col transition-[height,max-height] duration-200"
        style={{
          height: expanded ? '92dvh' : '65dvh',
          maxHeight:
            viewportOffset > 0
              ? `calc(100dvh - ${viewportOffset}px)`
              : expanded
                ? '92dvh'
                : '65dvh',
          paddingBottom:
            viewportOffset > 0
              ? `${viewportOffset}px`
              : 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="pt-2 pb-1 flex justify-center shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Contraer panel de comentarios' : 'Expandir panel de comentarios'}
            className="w-11 h-1.5 rounded-full bg-[#D4D4D8] hover:bg-[#A1A1AA]"
          />
        </div>

        <header className="px-4 pb-3 border-b border-[#E4E4E7] shrink-0 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="d10-comments-title"
                  className="font-headline text-[17px] font-extrabold text-[#121214]"
                >
                  Comentarios
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#F4F4F6] text-[#121214] font-mono text-[11.5px] font-semibold tabular-nums">
                  {comments.length}
                </span>
              </div>
              <p className="font-body text-[11.5px] text-[#5E5E66] truncate">
                {placeTitle}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Reducir altura' : 'Expandir altura'}
                className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {expanded ? 'close_fullscreen' : 'open_in_full'}
                </span>
              </button>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Cerrar comentarios"
                className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'recent', label: 'Más recientes' },
                { id: 'helpful', label: 'Más útiles' },
                { id: 'all', label: 'Todas las aportaciones' },
              ] as const
            ).map((tab) => {
              const active = sortOrder === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSortOrder(tab.id)}
                  aria-pressed={active}
                  className={`shrink-0 px-3 py-1 rounded-full font-body text-[11.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#121214] text-white'
                      : 'bg-[#F7F7F8] text-[#52525B] hover:bg-[#E4E4E7]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-[#F7F7F8]">
          {loadingCloud ? (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center text-[13px] text-[#5E5E66]">
              Cargando comentarios…
            </div>
          ) : cloudError ? (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 text-center space-y-2">
              <p className="font-body text-[13px] text-[#BE1F23] font-semibold">{cloudError}</p>
              <button
                type="button"
                onClick={() => void refreshComments()}
                className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
              >
                Reintentar
              </button>
            </div>
          ) : rootComments.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-2 my-4">
              <span
                className="w-11 h-11 rounded-full bg-[#FFF0F1] text-[#FF4D5A] inline-flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[22px]">
                  chat_bubble_outline
                </span>
              </span>
              <p className="font-body text-[14px] font-semibold text-[#121214] text-pretty max-w-[260px]">
                Sé la primera persona en compartir información sobre este lugar.
              </p>
              <p className="font-body text-[12px] text-[#5E5E66] max-w-[270px]">
                Los comentarios pasan por moderación antes de publicarse para la comunidad.
              </p>
            </div>
          ) : (
            rootComments.map((root) => {
              const replies = repliesByParentId.get(root.id) || [];
              return (
                <div key={root.id} className="space-y-2">
                  {renderCommentCard(root, false)}
                  {replies.map((reply) => renderCommentCard(reply, true))}
                </div>
              );
            })
          )}
        </div>

        <footer className="px-3.5 pt-2.5 pb-3 bg-white border-t border-[#E4E4E7] shrink-0 space-y-2">
          {useCloudMode && currentUser && !currentUser.whatsappVerified && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[11.5px]">
              <span>Para comentar se requiere confirmar tu WhatsApp.</span>
              {onRequireWhatsApp && (
                <button
                  type="button"
                  onClick={onRequireWhatsApp}
                  className="font-semibold underline shrink-0"
                >
                  Confirmar
                </button>
              )}
            </div>
          )}

          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#FFF0F1] border border-[#FFADB5]">
              <span className="font-body text-[11.5px] font-semibold text-[#BE1F23] truncate">
                Respondiendo a {replyTarget.authorName}
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-[11.5px] font-semibold text-[#BE1F23] hover:underline shrink-0"
              >
                Cancelar
              </button>
            </div>
          )}

          {!useCloudMode && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {KIND_OPTIONS.map((opt) => {
                const active = selectedKind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedKind(opt.value)}
                    aria-pressed={active}
                    className={`shrink-0 px-2.5 py-1 rounded-full font-body text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-[#121214] text-white border-[#121214]'
                        : 'bg-[#F7F7F8] text-[#52525B] border-[#E4E4E7] hover:border-[#FF4D5A]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <MentionInput
              inputRefExternal={inputRef}
              value={draftText}
              onChange={setDraftText}
              onMentionedUsersChange={setDraftMentions}
              placeId={profileId}
              currentUser={currentUser}
              placeholder={
                replyTarget
                  ? 'Escribe tu respuesta (usa @ para mencionar)...'
                  : 'Comparte una experiencia o dato útil...'
              }
              ariaLabel="Escribir comentario"
              inputClassName="w-full bg-[#F7F7F8] border border-[#E4E4E7] rounded-full px-3.5 py-2.5 text-[13.5px] text-[#121214] placeholder:text-[#5E5E66] focus:outline-none focus:border-[#FF4D5A]"
            />
            <button
              type="submit"
              disabled={!draftText.trim() || submitting}
              aria-label="Publicar comentario"
              className="w-10 h-10 rounded-full bg-[#BE1F23] text-white inline-flex items-center justify-center shrink-0 hover:bg-[#FF4D5A] disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_upward
              </span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
};
