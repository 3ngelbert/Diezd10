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
    objective: 'Compartir experiencia útil y verificada',
    topic: '',
    productOrService: '',
    audience: 'Visitantes y acompañantes en Guanajuato',
    durationSec: 60,
    tone: 'Accesible',
    differentiators: '',
    confirmedInfo: '',
    cta: 'Guarda el lugar o revisa su ficha en Diezd10',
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

  const subject =
    brief.topic.trim() ||
    brief.productOrService.trim() ||
    place?.title ||
    (trimmedPrompt.length > 4 ? trimmedPrompt.slice(0, 56) : 'Tu recomendación Diezd10');

  const confirmedFact = place
    ? `${place.characteristics.accessInfo} ${place.characteristics.terrain}. ${
        place.characteristics.accessConfirmed
          ? 'Datos verificados en ficha.'
          : 'Algunos detalles de accesibilidad siguen pendientes de confirmación.'
      }`
    : brief.confirmedInfo.trim() ||
      'Comparte únicamente detalles observados directamente por ti, sin inventar precios ni horarios.';

  const ctaLine =
    brief.cta.trim() || 'Guarda este contenido en Diezd10 para revisarlo con calma antes de salir.';

  let scriptBody = '';
  if (isShortFormat) {
    scriptBody = [
      `[Gancho] Si estás planeando salir hoy, esto es lo que conviene saber sobre ${subject}.`,
      `[Valor directo] ${trimmedPrompt || brief.objective}. ${confirmedFact}`,
      `[Cierre] ${ctaLine}`,
    ].join('\n\n');
  } else {
    scriptBody = [
      `1. Gancho\n¿Planeas visitar ${subject} y quieres saber cómo es llegar antes de salir de casa?`,
      `2. Introducción\nSoy tu guía en Diezd10. Con un tono ${brief.tone.toLowerCase()}, te comparto lo esencial pensado para ${brief.audience || 'visitantes'}.`,
      `3. Primer cuerpo de valor\n${
        place ? `${place.title} en ${place.city}: ${place.shortDesc}` : trimmedPrompt || brief.objective
      }`,
      `4. Primer bucle abierto\nPero lo más importante antes de decidir el horario no es la vista, sino cómo se recorre el acceso principal.`,
      `5. Segundo cuerpo de valor\n${confirmedFact}`,
      `6. Segundo bucle abierto\nAdemás hay un detalle práctico que marca diferencia según con quién vayas.`,
      `7. Último cuerpo\n${
        brief.differentiators.trim() ||
        'Llevar claras las pendientes, los descansos y qué parte sigue por confirmar evita sorpresas en ruta.'
      }`,
      `8. Llamada a la acción\n${ctaLine}`,
    ].join('\n\n');
  }

  const estimatedDurationSec = estimateReadingSeconds(scriptBody);
  const customNote =
    systemInstruction.trim() !== DEFAULT_SPEECH_SYSTEM_INSTRUCTION
      ? ' aplicando tu indicación personalizada'
      : '';

  return {
    assistantText: `[Demo local D10 Speech${customNote}] Preparé una propuesta para "${subject}" (${
      isShortFormat ? 'formato breve adaptado' : 'estructura en 8 pasos'
    }, ~${estimatedDurationSec} s). Puedes editarla, versionarla o aprobarla en la pestaña Guiones.`,
    scriptTitle: `Guion · ${subject}`,
    scriptBody,
    estimatedDurationSec,
  };
}
