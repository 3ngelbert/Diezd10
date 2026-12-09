export type AssistantOwnershipKind = 'own' | 'shared';

export interface AssistantPermission {
  canConsult: boolean;
  canShare: boolean;
  canAdminConfiguration: boolean;
}

export interface AssistantOwner {
  ownerUserId: string;
  ownerDisplayName: string;
  ownerSpaceId: string;
  ownerSpaceLabel: string;
  organizationId?: string;
  responsibleSubscriptionTier: 'personal_premium' | 'growth';
}

export interface AssistantConfiguration {
  tone: string;
  allowedModalities: Array<'text' | 'voice'>;
  // Las instrucciones internas y documentos privados no se exponen a usuarios con solo permiso de consulta
  redactedForConsultOnly: boolean;
}

export interface AssistantMembership {
  userId: string;
  username: string;
  accessLabel: string;
  permissions: AssistantPermission;
  joinedAt: string;
}

export interface AssistantInvitation {
  id: string;
  assistantId: string;
  targetUsername: string;
  grantedPermissions: AssistantPermission;
  status: 'pending_manual' | 'accepted_demo' | 'revoked';
  createdAt: string;
}

export interface Assistant {
  id: string;
  name: string;
  avatarText: string;
  ownershipKind: AssistantOwnershipKind;
  shortDescription: string;
  owner: AssistantOwner;
  configuration: AssistantConfiguration;
  membership: AssistantMembership;
  lastUserActivity: string;
}

export interface AssistantConversationMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  createdAt: string;
}

export interface AssistantConversation {
  assistantId: string;
  userId: string;
  messages: AssistantConversationMessage[];
  updatedAt: string;
}

export interface AssistantUsageEvent {
  id: string;
  assistantId: string;
  actorUserId: string;
  chargedOwnerSpaceId: string;
  modality: 'text' | 'voice';
  createdAt: string;
}

const CONVERSATIONS_STORAGE_KEY = 'd10_private_assistant_conversations_v1';
const USAGE_EVENTS_STORAGE_KEY = 'd10_private_assistant_usage_v1';

/**
 * Catálogo de demostración para previsualizar asistentes privados en Bloque 01.
 * La administración completa, documentos y compartición en D10 Business pertenecen al Bloque 02.
 */
export const DEMO_AUTHORIZED_ASSISTANTS: Assistant[] = [
  {
    id: 'ast-personal-anfitrion',
    name: 'Asistente personal de rutas',
    avatarText: 'AR',
    ownershipKind: 'own',
    shortDescription: 'Organiza salidas accesibles con notas y horarios personales autorizados.',
    owner: {
      ownerUserId: 'demo-owner-self',
      ownerDisplayName: 'Tu espacio personal',
      ownerSpaceId: 'space-personal-demo',
      ownerSpaceLabel: 'Suscripción Personal Premium',
      responsibleSubscriptionTier: 'personal_premium',
    },
    configuration: {
      tone: 'Claro y estructurado',
      allowedModalities: ['text', 'voice'],
      redactedForConsultOnly: false,
    },
    membership: {
      userId: 'demo-owner-self',
      username: 'tu.usuario',
      accessLabel: 'Propietario · Consulta y configuración',
      permissions: {
        canConsult: true,
        canShare: true,
        canAdminConfiguration: true,
      },
      joinedAt: '2026-12-01',
    },
    lastUserActivity: 'Hoy · Consulta personal',
  },
  {
    id: 'ast-shared-san-roque',
    name: 'Concierge Café San Roque',
    avatarText: 'SR',
    ownershipKind: 'shared',
    shortDescription: 'Responde dudas de menú, terraza y acceso autorizadas por el establecimiento.',
    owner: {
      ownerUserId: 'org-san-roque-owner',
      ownerDisplayName: 'Café San Roque',
      ownerSpaceId: 'org-san-roque',
      ownerSpaceLabel: 'Organización Café San Roque (Growth)',
      organizationId: 'org-san-roque',
      responsibleSubscriptionTier: 'growth',
    },
    configuration: {
      tone: 'Hospitalario',
      allowedModalities: ['text'],
      // Un usuario autorizado para consultar NO accede a documentos originales ni organización
      redactedForConsultOnly: true,
    },
    membership: {
      userId: 'demo-invited-user',
      username: 'invitado',
      accessLabel: 'Compartido contigo · Solo consulta',
      permissions: {
        canConsult: true,
        canShare: false,
        canAdminConfiguration: false,
      },
      joinedAt: '2026-12-05',
    },
    lastUserActivity: 'Ayer · 2 mensajes',
  },
];

export function getAuthorizedPrivateAssistantsForUser(params: {
  isRegistered: boolean;
  includeDemoAssistants: boolean;
  plan: 'free' | 'personal_premium' | 'growth';
}): Assistant[] {
  if (!params.isRegistered) return [];
  if (params.includeDemoAssistants) {
    return DEMO_AUTHORIZED_ASSISTANTS;
  }
  if (params.plan === 'personal_premium' || params.plan === 'growth') {
    return DEMO_AUTHORIZED_ASSISTANTS.filter((a) => a.ownershipKind === 'own');
  }
  return [];
}

export function loadAssistantConversation(
  assistantId: string,
  userId: string
): AssistantConversation {
  try {
    const raw = localStorage.getItem(`${CONVERSATIONS_STORAGE_KEY}:${assistantId}:${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as AssistantConversation;
      if (Array.isArray(parsed.messages)) return parsed;
    }
  } catch {
    // ignore storage errors
  }

  return {
    assistantId,
    userId,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

export function saveAssistantConversation(conversation: AssistantConversation): void {
  try {
    localStorage.setItem(
      `${CONVERSATIONS_STORAGE_KEY}:${conversation.assistantId}:${conversation.userId}`,
      JSON.stringify(conversation)
    );
  } catch {
    // ignore storage errors
  }
}

export function recordAssistantUsageToOwnerSpace(event: AssistantUsageEvent): void {
  try {
    const raw = localStorage.getItem(USAGE_EVENTS_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as AssistantUsageEvent[]) : [];
    const next = [event, ...(Array.isArray(list) ? list : [])].slice(0, 50);
    localStorage.setItem(USAGE_EVENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function buildDemoPrivateAssistantReply(
  assistant: Assistant,
  userQuery: string
): string {
  const q = userQuery.toLowerCase();
  if (assistant.id === 'ast-shared-san-roque') {
    if (q.includes('braille') || q.includes('menu') || q.includes('menú')) {
      return '[Demo asistente privado] Café San Roque dispone de carta en braille y lectura asistida en terraza exterior. Los datos internos y documentos de administración permanecen reservados al propietario.';
    }
    if (q.includes('baño') || q.includes('sanitario')) {
      return '[Demo asistente privado] La dimensión exacta del sanitario interior sigue marcada como pendiente de confirmación en la ficha pública.';
    }
    return `[Demo asistente privado · Café San Roque] Recibí tu consulta ("${userQuery.trim()}"). El consumo de esta interacción se asigna al espacio propietario (${assistant.owner.ownerSpaceLabel}), sin requerir cuota de organización en tu cuenta personal.`;
  }

  return `[Demo asistente privado · ${assistant.name}] Puedo ayudarte a organizar esta visita manteniendo tus conversaciones privadas separadas del conocimiento público de Diezd10.`;
}
