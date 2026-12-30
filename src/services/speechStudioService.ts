import { DiscoveryPlace } from '../data/diezd10Data';

export type SpeechScriptStatus = 'borrador' | 'aprobado';

export interface SpeechFormBrief {
  objective: string;
  topic: string;
  productOrService: string;
  audience: string;
  durationSec: number;
  tone: 'Accesible' | 'Informativo' | 'Cálido' | 'Dinámico';
  differentiators: string;
  confirmedInfo: string;
  cta: string;
  restrictions: string;
}

export interface SpeechChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  linkedScriptId?: string;
  createdAt: string;
}

export interface SpeechScriptDocument {
  id: string;
  title: string;
  status: SpeechScriptStatus;
  version: number;
  estimatedDurationSec: number;
  body: string;
  placeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SpeechConversationThread {
  id: string;
  title: string;
  placeId?: string;
  profileContextLabel: string;
  messages: SpeechChatMessage[];
  brief: SpeechFormBrief;
  updatedAt: string;
}

export interface VoiceoverGenerationJob {
  id: string;
  scriptId: string;
  scriptTitle: string;
  voiceId: string;
  language: 'es-MX' | 'es-ES';
  speed: number;
  estimatedSeconds: number;
  status: 'pending_backend_integration';
  createdAt: string;
}

export interface SpeechWorkspaceState {
  customSystemInstruction: string;
  threads: SpeechConversationThread[];
  activeThreadId: string;
  scripts: SpeechScriptDocument[];
  activeScriptId: string;
  voiceoverJobs: VoiceoverGenerationJob[];
}

export const SPEECH_PROMPT_SYSTEM_CONTRACT = [
  '1. Gancho',
  '2. Introducción',
  '3. Primer cuerpo de valor',
  '4. Primer bucle abierto',
  '5. Segundo cuerpo de valor',
  '6. Segundo bucle abierto',
  '7. Último cuerpo',
  '8. Llamada a la acción',
];

export const DEFAULT_SPEECH_SYSTEM_INSTRUCTION =
  'Genera guiones hablados claros, accesibles y naturales en español. Cuando la solicitud lo permita, organiza la narración en 8 pasos (Gancho, Introducción, Primer cuerpo de valor, Primer bucle abierto, Segundo cuerpo de valor, Segundo bucle abierto, Último cuerpo, Llamada a la acción); si el usuario pide algo breve, adáptalo sin forzar relleno. Nunca inventes precios, horarios, promociones ni atributos de accesibilidad no confirmados.';

const SPEECH_WORKSPACE_PREFIX = 'd10_speech_workspace_v2';

export function createDefaultBrief(): SpeechFormBrief {
  return {
    objective: '',
    topic: '',
    productOrService: '',
    audience: '',
    durationSec: 60,
    tone: 'Accesible',
    differentiators: '',
    confirmedInfo: '',
    cta: '',
    restrictions: 'No inventar precios, horarios ni promociones no confirmadas',
  };
}

export function estimateReadingSeconds(text: string, wordsPerSecond = 2.35): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 0;
  return Math.max(4, Math.round(words / wordsPerSecond));
}

function createInitialWorkspace(spaceLabel: string): SpeechWorkspaceState {
  const now = new Date().toISOString();
  return {
    customSystemInstruction: DEFAULT_SPEECH_SYSTEM_INSTRUCTION,
    threads: [
      {
        id: 'thread-initial',
        title: 'Nueva conversación Speech',
        placeId: 'monumento-pipila',
        profileContextLabel: spaceLabel,
        brief: createDefaultBrief(),
        updatedAt: now,
        messages: [
          {
            id: 'msg-welcome',
            sender: 'assistant',
            text: '[Demo D10 Speech] Cuéntame qué quieres grabar hoy (un lugar, recorrido o consejo breve). Si quieres más detalle puedes abrir el formulario opcional arriba.',
            createdAt: now,
          },
        ],
      },
    ],
    activeThreadId: 'thread-initial',
    scripts: [],
    activeScriptId: '',
    voiceoverJobs: [],
  };
}

export function loadSpeechWorkspace(
  spaceId: string,
  spaceLabel: string
): SpeechWorkspaceState {
  try {
    const raw = localStorage.getItem(`${SPEECH_WORKSPACE_PREFIX}:${spaceId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SpeechWorkspaceState>;
      if (Array.isArray(parsed.threads) && parsed.threads.length > 0) {
        return {
          customSystemInstruction:
            parsed.customSystemInstruction || DEFAULT_SPEECH_SYSTEM_INSTRUCTION,
          threads: parsed.threads,
          activeThreadId: parsed.activeThreadId || parsed.threads[0].id,
          scripts: Array.isArray(parsed.scripts) ? parsed.scripts : [],
          activeScriptId: parsed.activeScriptId || parsed.scripts?.[0]?.id || '',
          voiceoverJobs: Array.isArray(parsed.voiceoverJobs) ? parsed.voiceoverJobs : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialWorkspace(spaceLabel);
}

export function saveSpeechWorkspace(
  spaceId: string,
  state: SpeechWorkspaceState
): void {
  try {
    localStorage.setItem(`${SPEECH_WORKSPACE_PREFIX}:${spaceId}`, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function generateDemoSpeechReplyAndScript(params: {
  userPrompt: string;
  brief: SpeechFormBrief;
  place?: DiscoveryPlace;
  systemInstruction: string;
}): {
  assistantText: string;
  scriptTitle: string;
  scriptBody: string;
  estimatedDurationSec: number;
} {
  const { userPrompt, brief, place, systemInstruction } = params;
  const trimmedPrompt = userPrompt.trim();
  const isShortFormat =
    brief.durationSec <= 25 ||
    trimmedPrompt.toLowerCase().includes('corto') ||
    trimmedPrompt.toLowerCase().includes('breve') ||
    trimmedPrompt.toLowerCase().includes('15');

  // Local demo only: use the user's idea first, not a forced destination or factual claim.
  const subject =
    brief.topic.trim() ||
    brief.productOrService.trim() ||
    (trimmedPrompt ? trimmedPrompt.slice(0, 90) : '') ||
    place?.title ||
    'Tu próxima historia';
  const idea = trimmedPrompt || brief.objective.trim() || subject;
  const confirmed = brief.confirmedInfo.trim();
  const detail = brief.differentiators.trim();
  const ctaLine = brief.cta.trim();
  const paragraphs = isShortFormat
    ? [
        '¿Qué te gustaría que la gente recuerde de esto?',
        idea,
        confirmed || detail || '[Añade un consejo o ejemplo que conozcas.]',
      ]
    : [
        'Hay una forma sencilla de contar esta historia.',
        idea,
        detail || '[Cuenta qué quieres mostrar y por qué te parece interesante.]',
        confirmed || '[Incluye un ejemplo real o una experiencia propia.]',
        '[Cierra con la idea que quieres que se lleve tu audiencia.]',
      ];
  if (ctaLine) paragraphs.push(ctaLine);
  const scriptBody = paragraphs.join('\n\n');

  const estimatedDurationSec = estimateReadingSeconds(scriptBody);
  const customNote =
    systemInstruction.trim() !== DEFAULT_SPEECH_SYSTEM_INSTRUCTION
      ? ' aplicando tu indicación personalizada'
      : '';

  return {
    assistantText: `[Demo local D10 Speech${customNote}] Preparé una propuesta para "${subject}" (${
      isShortFormat ? 'formato breve adaptado' : 'base narrativa flexible'
    }, ~${estimatedDurationSec} s). Puedes editarla, versionarla o aprobarla en la pestaña Guiones.`,
    scriptTitle: `Guion · ${subject}`,
    scriptBody,
    estimatedDurationSec,
  };
}
