export type CommentKind =
  | 'general'
  | 'experience'
  | 'useful-information'
  | 'accessibility'
  | 'correction'
  | 'question';

export type CommentStatus = 'published' | 'pending' | 'hidden' | 'deleted';

export interface Comment {
  id: string;
  profileId: string;
  contentId?: string;
  authorId: string;
  authorName: string;
  avatarUrl?: string;
  text: string;
  kind: CommentKind;
  parentId?: string;
  mentionedUserIds?: string[];
  createdAt: string;
  updatedAt?: string;
  status: CommentStatus;
  helpfulByUserIds: string[];
  isDemo?: boolean;
  reportedByUserIds?: string[];
}

export interface CommentReportRecord {
  id: string;
  commentId: string;
  profileId: string;
  contentId?: string;
  reportedAt: string;
  reason: string;
}

export const COMMENT_KIND_LABELS: Record<CommentKind, string> = {
  general: 'Comentario general',
  experience: 'Experiencia personal',
  'useful-information': 'Información útil',
  accessibility: 'Accesibilidad',
  correction: 'Corrección de información',
  question: 'Pregunta',
};

export const COMMUNITY_PENDING_KINDS: CommentKind[] = [
  'useful-information',
  'accessibility',
  'correction',
  'experience',
];

const COMMENTS_STORAGE_KEY = 'd10_comments_v1';
const COMMENT_REPORTS_STORAGE_KEY = 'd10_comment_reports_v1';

export const CURRENT_PUBLIC_USER = {
  id: 'd10-local-explorer',
  name: 'Explorador D10',
};

function readCommentsStore(): Comment[] {
  try {
    const raw = localStorage.getItem(COMMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCommentsStore(comments: Comment[]): void {
  try {
    localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(comments));
  } catch {
    // ignore storage quota errors
  }
}

function readReportsStore(): CommentReportRecord[] {
  try {
    const raw = localStorage.getItem(COMMENT_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeReportsStore(reports: CommentReportRecord[]): void {
  try {
    localStorage.setItem(COMMENT_REPORTS_STORAGE_KEY, JSON.stringify(reports));
  } catch {
    // ignore storage errors
  }
}

export function getComments(profileId: string, contentId?: string): Comment[] {
  const all = readCommentsStore();
  return all.filter((comment) => {
    if (comment.status === 'deleted' || comment.status === 'hidden') return false;
    if (comment.profileId !== profileId) return false;
    if (contentId) {
      return comment.contentId === contentId || !comment.contentId;
    }
    return true;
  });
}

export function getExactContentComments(profileId: string, contentId?: string): Comment[] {
  const all = readCommentsStore();
  return all.filter((comment) => {
    if (comment.status === 'deleted' || comment.status === 'hidden') return false;
    if (comment.profileId !== profileId) return false;
    if (contentId !== undefined) {
      return comment.contentId === contentId;
    }
    return true;
  });
}

export function getCommentCount(profileId: string, contentId?: string): number {
  return getComments(profileId, contentId).length;
}

export function getAllLocalCommentsCount(): number {
  return readCommentsStore().filter(
    (comment) => comment.status !== 'deleted' && comment.status !== 'hidden'
  ).length;
}

export interface CreateCommentPayload {
  profileId: string;
  contentId?: string;
  authorId?: string;
  authorName?: string;
  avatarUrl?: string;
  text: string;
  kind?: CommentKind;
  parentId?: string;
  mentionedUserIds?: string[];
}

export function createComment(payload: CreateCommentPayload): Comment {
  const trimmed = payload.text.trim();
  const kind: CommentKind = payload.kind || 'general';
  const now = new Date().toISOString();

  const nextComment: Comment = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    profileId: payload.profileId,
    contentId: payload.contentId,
    authorId: payload.authorId || CURRENT_PUBLIC_USER.id,
    authorName: payload.authorName || CURRENT_PUBLIC_USER.name,
    avatarUrl: payload.avatarUrl,
    text: trimmed,
    kind,
    parentId: payload.parentId,
    mentionedUserIds: payload.mentionedUserIds?.length ? payload.mentionedUserIds : undefined,
    createdAt: now,
    status: 'published',
    helpfulByUserIds: [],
    isDemo: false,
  };

  const current = readCommentsStore();
  writeCommentsStore([nextComment, ...current]);
  return nextComment;
}

export function updateComment(
  commentId: string,
  authorId: string,
  text: string,
  mentionedUserIds?: string[]
): Comment | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const current = readCommentsStore();
  let updated: Comment | null = null;

  const next = current.map((comment) => {
    if (comment.id === commentId && comment.authorId === authorId) {
      updated = {
        ...comment,
        text: trimmed,
        mentionedUserIds: mentionedUserIds ?? comment.mentionedUserIds,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    }
    return comment;
  });

  if (updated) {
    writeCommentsStore(next);
  }
  return updated;
}

export function deleteComment(commentId: string, authorId: string): boolean {
  const current = readCommentsStore();
  const target = current.find((c) => c.id === commentId);
  if (!target || target.authorId !== authorId) return false;

  const next = current.map((comment) => {
    if (comment.id === commentId || comment.parentId === commentId) {
      return { ...comment, status: 'deleted' as const };
    }
    return comment;
  });

  writeCommentsStore(next);
  return true;
}

export function replyToComment(
  parentId: string,
  payload: Omit<CreateCommentPayload, 'parentId'>
): Comment {
  return createComment({
    ...payload,
    parentId,
    kind: payload.kind || 'general',
  });
}

export function toggleHelpful(commentId: string, userId: string = CURRENT_PUBLIC_USER.id): Comment | null {
  const current = readCommentsStore();
  let updated: Comment | null = null;

  const next = current.map((comment) => {
    if (comment.id !== commentId) return comment;
    const exists = comment.helpfulByUserIds.includes(userId);
    const helpfulByUserIds = exists
      ? comment.helpfulByUserIds.filter((id) => id !== userId)
      : [...comment.helpfulByUserIds, userId];
    updated = { ...comment, helpfulByUserIds };
    return updated;
  });

  if (updated) {
    writeCommentsStore(next);
  }
  return updated;
}

export function reportComment(
  commentId: string,
  userId: string = CURRENT_PUBLIC_USER.id,
  reason: string = 'Aportación reportada para revisión'
): boolean {
  const current = readCommentsStore();
  const target = current.find((c) => c.id === commentId);
  if (!target) return false;

  const next = current.map((comment) => {
    if (comment.id !== commentId) return comment;
    const existing = comment.reportedByUserIds || [];
    if (existing.includes(userId)) return comment;
    return {
      ...comment,
      reportedByUserIds: [...existing, userId],
    };
  });
  writeCommentsStore(next);

  const reports = readReportsStore();
  const record: CommentReportRecord = {
    id: `rep-${Date.now()}`,
    commentId,
    profileId: target.profileId,
    contentId: target.contentId,
    reportedAt: new Date().toISOString(),
    reason,
  };
  writeReportsStore([record, ...reports]);
  return true;
}

export function formatRelativeCommentDate(isoString: string): string {
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) return 'Reciente';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  return `Hace ${diffDay} d`;
}
