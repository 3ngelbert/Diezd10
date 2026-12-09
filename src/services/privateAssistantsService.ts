import { PlanTier } from './permissionsQuotaService';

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
  responsibleSubscriptionTier: PlanTier;
}

export interface AssistantDocument {
  id: string;
  title: string;
  kind: 'Archivo local' | 'Nota operativa' | 'Enlace';
  fileName?: string;
  sizeBytes?: number;
  mediaBlobKey?: string;
  contentSnippet: string;
  updatedAt: string;
}

export interface AssistantConfiguration {
  tone: string;
  welcomeMessage: string;
  systemInstructions: string;
  allowedModalities: Array<'text' | 'voice'>;
  whatsappChannelEnabled: boolean;
  webChannelEnabled: boolean;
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
  status: 'active' | 'revoked';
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
  sharedUsers: AssistantMembership[];
  documents: AssistantDocument[];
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
const MANAGED_ASSISTANTS_STORAGE_KEY = 'd10_managed_assistants_v2';

const DEFAULT_MANAGED_ASSISTANTS: Assistant[] = [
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
      welcomeMessage: 'Hola, te ayudo a organizar rutas tranquilas y datos confirmados.',
      systemInstructions: 'Responde solo con datos confirmados en el conocimiento privado personal.',
      allowedModalities: ['text', 'voice'],
      whatsappChannelEnabled: false,
      webChannelEnabled: true,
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
    sharedUsers: [],
    documents: [
      {
        id: 'doc-rutas-gto',
        title: 'Notas personales de accesibilidad Guanajuato',
        kind: 'Nota operativa',
        contentSnippet: 'Priorizar horarios matutinos y confirmación de rampas o funicular.',
        updatedAt: '2026-12-07',
      },
    ],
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
      ownerSpaceId: 'org-gto-demo',
      ownerSpaceLabel: 'Organización Café San Roque (Growth)',
      organizationId: 'org-gto-demo',
      responsibleSubscriptionTier: 'growth',
    },
    configuration: {
      tone: 'Hospitalario',
      welcomeMessage: 'Bienvenido al asistente privado de Café San Roque. ¿En qué te ayudo?',
      systemInstructions:
        'Información reservada al propietario: política interna de reservas grupales y carta braille.',
      allowedModalities: ['text', 'voice'],
      whatsappChannelEnabled: true,
      webChannelEnabled: true,
      redactedForConsultOnly: true,
    },
    membership: {
      userId: 'demo-invited-user',
      username: 'tu.usuario',
      accessLabel: 'Compartido contigo · Solo consulta',
      permissions: {
        canConsult: true,
        canShare: false,
        canAdminConfiguration: false,
      },
      joinedAt: '2026-12-05',
    },
    sharedUsers: [
      {
        userId: 'm-2',
        username: 'elena.gto',
        accessLabel: 'Solo consulta',
        permissions: { canConsult: true, canShare: false, canAdminConfiguration: false },
        joinedAt: '2026-12-06',
      },
    ],
    documents: [
      {
        id: 'doc-sr-carta',
        title: 'Protocolo interno de terraza y menú braille',
        kind: 'Nota operativa',
        contentSnippet: 'Terraza exterior a nivel de plaza; carta braille disponible en barra.',
        updatedAt: '2026-12-08',
      },
    ],
    lastUserActivity: 'Ayer · 2 mensajes',
  },
];

export const DEMO_AUTHORIZED_ASSISTANTS = DEFAULT_MANAGED_ASSISTANTS;

export function loadManagedAssistants(): Assistant[] {
  try {
    const raw = localStorage.getItem(MANAGED_ASSISTANTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_MANAGED_ASSISTANTS;
}

export function saveManagedAssistants(list: Assistant[]): void {
  try {
    localStorage.setItem(MANAGED_ASSISTANTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function grantAssistantAccessByUsername(params: {
  assistantId: string;
  username: string;
  permissions: AssistantPermission;
}): Assistant[] {
  const cleanUsername = params.username.trim().replace(/^@+/, '').toLowerCase();
  const list = loadManagedAssistants();
  const next = list.map((ast) => {
    if (ast.id !== params.assistantId) return ast;
    const accessLabel = params.permissions.canAdminConfiguration
      ? 'Consulta, comparte y administra'
      : params.permissions.canShare
      ? 'Consulta y comparte'
      : 'Solo consulta';
    const existingIdx = ast.sharedUsers.findIndex(
      (u) => u.username.toLowerCase() === cleanUsername
    );
    const updatedMember: AssistantMembership = {
      userId: `usr-${cleanUsername}`,
      username: cleanUsername,
      accessLabel,
      permissions: params.permissions,
      joinedAt: new Date().toISOString().slice(0, 10),
    };
    const nextShared =
      existingIdx >= 0
        ? ast.sharedUsers.map((m, idx) => (idx === existingIdx ? updatedMember : m))
        : [...ast.sharedUsers, updatedMember];
    return { ...ast, sharedUsers: nextShared };
  });
  saveManagedAssistants(next);
  return next;
}

export function revokeAssistantAccess(assistantId: string, username: string): Assistant[] {
  const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
  const list = loadManagedAssistants();
  const next = list.map((ast) => {
    if (ast.id !== assistantId) return ast;
    return {
      ...ast,
      sharedUsers: ast.sharedUsers.filter((m) => m.username.toLowerCase() !== cleanUsername),
    };
  });
  saveManagedAssistants(next);
  return next;
}

export function getAuthorizedPrivateAssistantsForUser(params: {
  isRegistered: boolean;
  includeDemoAssistants: boolean;
  plan: PlanTier;
  currentUsername?: string;
}): Assistant[] {
  if (!params.isRegistered) return [];
  const all = loadManagedAssistants();
  const cleanCurrent = (params.currentUsername || 'tu.usuario')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

  const isOwnPlanEligible = params.plan === 'personal_premium' || params.plan === 'growth';

  return all
    .map((ast) => {
      if (ast.ownershipKind === 'own') {
        if (isOwnPlanEligible || params.includeDemoAssistants) {
          return ast;
        }
        return null;
      }

      // Asistente compartido de organización/tercero: validar si el usuario actual fue autorizado o modo demo
      const explicitShare = ast.sharedUsers.find(
        (m) => m.username.toLowerCase() === cleanCurrent
      );
      if (explicitShare) {
        return {
          ...ast,
          configuration: {
            ...ast.configuration,
            redactedForConsultOnly: !explicitShare.permissions.canAdminConfiguration,
          },
          membership: explicitShare,
        };
      }
      if (params.includeDemoAssistants) {
        return {
          ...ast,
          configuration: {
            ...ast.configuration,
            redactedForConsultOnly: true,
          },
        };
      }
      return null;
    })
    .filter((item): item is Assistant => item !== null);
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
    const next = [event, ...(Array.isArray(list) ? list : [])].slice(0, 80);
    localStorage.setItem(USAGE_EVENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadAssistantUsageEvents(ownerSpaceId?: string): AssistantUsageEvent[] {
  try {
    const raw = localStorage.getItem(USAGE_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return ownerSpaceId
      ? list.filter((e) => e.chargedOwnerSpaceId === ownerSpaceId)
      : list;
  } catch {
    return [];
  }
}

export function buildDemoPrivateAssistantReply(
  assistant: Assistant,
  userQuery: string
): string {
  const q = userQuery.toLowerCase();
  if (assistant.id === 'ast-shared-san-roque') {
    if (q.includes('braille') || q.includes('menu') || q.includes('menú')) {
      return '[Demo asistente privado] Café San Roque dispone de carta en braille y lectura asistida en terraza exterior. Los documentos internos de administración permanecen reservados al propietario.';
    }
    if (q.includes('baño') || q.includes('sanitario')) {
      return '[Demo asistente privado] La dimensión exacta del sanitario interior sigue marcada como pendiente de confirmación en la ficha pública.';
    }
    return `[Demo asistente privado · ${assistant.name}] Recibí tu consulta ("${userQuery.trim()}"). El consumo se imputa al espacio propietario (${assistant.owner.ownerSpaceLabel}), sin exigir cuota comercial en tu cuenta personal.`;
  }

  return `[Demo asistente privado · ${assistant.name}] Respuesta de prueba (${assistant.configuration.tone}) manteniendo tus conversaciones y documentos privados separados del conocimiento público de Diezd10.`;
}
