import React, { useEffect, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';

interface D10SpeechSheetProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const SPEECH_QUOTA_KEY = 'd10_speech_quota_v1';
const MONTHLY_FREE_VIDEOS = 2;

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function loadSpeechUsage(): { month: string; usedVideos: number } {
  const currentMonth = getCurrentMonthKey();
  try {
    const raw = localStorage.getItem(SPEECH_QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { month?: string; usedVideos?: number };
      if (parsed.month === currentMonth && typeof parsed.usedVideos === 'number') {
        return { month: currentMonth, usedVideos: parsed.usedVideos };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { month: currentMonth, usedVideos: 0 };
}

export const D10SpeechSheet: React.FC<D10SpeechSheetProps> = ({
  open,
  onClose,
  onNotify,
}) => {
  const [selectedPlaceId, setSelectedPlaceId] = useState(DISCOVERY_PLACES[0].id);
  const [tone, setTone] = useState<'Informativo' | 'Cálido' | 'Accesible'>('Accesible');
  const [usage, setUsage] = useState(loadSpeechUsage);
  const [generatedScript, setGeneratedScript] = useState('');
  const [generatedSubtitles, setGeneratedSubtitles] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const remainingVideos = Math.max(0, MONTHLY_FREE_VIDEOS - usage.usedVideos);
  const selectedPlace =
    DISCOVERY_PLACES.find((p) => p.id === selectedPlaceId) || DISCOVERY_PLACES[0];

  const handleGenerate = () => {
    if (remainingVideos <= 0) {
      onNotify?.('Límite mensual gratuito alcanzado (2 videos de 1 min).');
      return;
    }

    const scriptLines = [
      `[00:00 - 00:12 | Tono ${tone}] Bienvenidos a ${selectedPlace.title}, ubicado en ${selectedPlace.city}.`,
      `[00:12 - 00:32] ${selectedPlace.fullDesc}`,
      `[00:32 - 00:48] Acceso y terreno: ${selectedPlace.characteristics.accessInfo} ${selectedPlace.characteristics.terrain}`,
      `[00:48 - 01:00] ${
        selectedPlace.characteristics.accessConfirmed
          ? 'Datos de acceso confirmados en ficha.'
          : 'Algunos datos de accesibilidad continúan pendientes de verificación.'
      }`,
    ];

    const srtLines = [
      `1\n00:00:00,000 --> 00:00:12,000\nBienvenidos a ${selectedPlace.title} en ${selectedPlace.city}.`,
      `2\n00:00:12,000 --> 00:00:32,000\n${selectedPlace.shortDesc}`,
      `3\n00:00:32,000 --> 00:00:48,000\n${selectedPlace.characteristics.accessInfo}`,
      `4\n00:00:48,000 --> 00:01:00,000\nConsulta detalles completos en Diezd10.`,
    ];

    setGeneratedScript(scriptLines.join('\n\n'));
    setGeneratedSubtitles(srtLines.join('\n\n'));

    const nextUsage = {
      month: getCurrentMonthKey(),
      usedVideos: usage.usedVideos + 1,
    };
    setUsage(nextUsage);
    try {
      localStorage.setItem(SPEECH_QUOTA_KEY, JSON.stringify(nextUsage));
    } catch {
      // ignore storage errors
    }
    onNotify?.('Guion y subtítulos generados (1 min)');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-speech-title"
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
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2
              id="d10-speech-title"
              className="font-headline text-[18px] font-extrabold text-[#121214]"
            >
              D10 Speech
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Guiones descriptivos y subtítulos accesibles (demostración local)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar D10 Speech"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Cuota gratuita */}
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="font-headline text-[13.5px] font-bold text-[#121214]">
                Plan gratuito incluido
              </p>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Hasta 2 videos de 1 minuto al mes con guion y subtítulos.
              </p>
            </div>
            <span className="font-mono text-[13px] font-bold text-[#BE1F23] tabular-nums shrink-0">
              {remainingVideos}/{MONTHLY_FREE_VIDEOS} disp.
            </span>
          </div>

          {/* Generación de guion y subtítulos */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="speech-place-select"
                className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1"
              >
                Lugar o experiencia base
              </label>
              <select
                id="speech-place-select"
                value={selectedPlaceId}
                onChange={(e) => setSelectedPlaceId(e.target.value)}
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2.5 text-[13.5px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
              >
                {DISCOVERY_PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block font-body text-[12.5px] font-semibold text-[#121214] mb-1">
                Enfoque narrativo
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Accesible', 'Informativo', 'Cálido'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tone === t}
                    onClick={() => setTone(t)}
                    className={`py-2 rounded-lg text-[12px] font-semibold border ${
                      tone === t
                        ? 'bg-[#121214] text-white border-[#121214]'
                        : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={remainingVideos <= 0}
              onClick={handleGenerate}
              className="w-full py-2.5 rounded-xl bg-[#BE1F23] text-white font-body text-[13.5px] font-semibold hover:bg-[#FF4D5A] disabled:opacity-45"
            >
              Generar guion y subtítulos (1 min)
            </button>
          </div>

          {generatedScript && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-[13px] font-bold text-[#121214]">
                    Guion sugerido (60 s)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedScript).catch(() => {});
                      onNotify?.('Guion copiado');
                    }}
                    className="text-[12px] font-semibold text-[#BE1F23]"
                  >
                    Copiar
                  </button>
                </div>
                <pre className="font-body text-[12px] text-[#121214] whitespace-pre-wrap">
                  {generatedScript}
                </pre>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-[13px] font-bold text-[#121214]">
                    Subtítulos (SRT)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedSubtitles).catch(() => {});
                      onNotify?.('Subtítulos SRT copiados');
                    }}
                    className="text-[12px] font-semibold text-[#BE1F23]"
                  >
                    Copiar SRT
                  </button>
                </div>
                <pre className="font-mono text-[11px] text-[#27272C] whitespace-pre-wrap">
                  {generatedSubtitles}
                </pre>
              </div>
            </div>
          )}

          {/* Voz en off exclusiva de planes de pago */}
          <section
            aria-label="Voz en off en planes de pago"
            className="rounded-2xl border border-[#E4E4E7] bg-[#F7F7F8] p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-[#52525B]" aria-hidden="true">
                  record_voice_over
                </span>
                <span className="font-headline text-[13.5px] font-bold text-[#121214]">
                  Voz en off neuronal
                </span>
              </div>
              <span className="font-mono text-[10.5px] font-semibold text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded">
                Exclusivo de planes de pago
              </span>
            </div>
            <p className="font-body text-[12px] text-[#5E5E66]">
              La generación de locución automática en audio forma parte de los planes de pago de Diezd10 y no se encuentra habilitada en esta versión.
            </p>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="w-full py-2 rounded-xl bg-[#E4E4E7] text-[#52525B] font-body text-[12.5px] font-semibold cursor-not-allowed"
            >
              Generar voz en off (Requiere plan de pago)
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
