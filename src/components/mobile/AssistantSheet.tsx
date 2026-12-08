import React, { useState } from 'react';
import { DISCOVERY_PLACES, DiscoveryPlace } from '../../data/diezd10Data';

interface AssistantMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  suggestedPlaceId?: string;
}

interface AssistantSheetProps {
  open: boolean;
  contextPlace?: DiscoveryPlace | null;
  onClose: () => void;
  onOpenSearch: (query: string) => void;
  onOpenProfile: (placeId: string) => void;
}

export const AssistantSheet: React.FC<AssistantSheetProps> = ({
  open,
  contextPlace,
  onClose,
  onOpenSearch,
  onOpenProfile,
}) => {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'm-1',
      sender: 'assistant',
      text: contextPlace
        ? `Estoy aquí para ayudarte con "${contextPlace.title}" o para encontrar lugares compatibles en Guanajuato. ¿Qué te gustaría consultar?`
        : 'Hola, soy el Asistente Diezd10. Pregúntame por rutas, accesibilidad confirmada, monumentos o eventos este fin de semana.',
    },
  ]);

  if (!open) return null;

  const handleSend = (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();

    let reply =
      'Encontré opciones en Guanajuato incluyendo Casa Mercedes, Vamos con Lalo, el Museo Iconográfico del Quijote y el Museo de las Momias de Guanajuato.';
    let suggestedPlaceId: string | undefined = 'casa-mercedes';

    if (lower.includes('mercedes') || lower.includes('restaurante') || lower.includes('cenar') || lower.includes('comer')) {
      reply =
        'Casa Mercedes en San Javier, Guanajuato ha sido considerado entre las 100 Experiencias Imperdibles y uno de los 120 mejores restaurantes de México.';
      suggestedPlaceId = 'casa-mercedes';
    } else if (lower.includes('lalo') || lower.includes('brunch') || lower.includes('desayun')) {
      reply =
        'Vamos con Lalo en El Cerrito, Guanajuato ofrece brunch y desayunos. Puedes ver su contenido audiovisual directamente en el feed.';
      suggestedPlaceId = 'vamos-con-lalo';
    } else if (lower.includes('quijote') || lower.includes('iconog') || lower.includes('arte') || lower.includes('literatura')) {
      reply =
        'El Museo Iconográfico del Quijote (Cantarranas 1, Zona Centro) reúne la mayor colección inspirada en don Quijote de la Mancha y cartelera cultural.';
      suggestedPlaceId = 'museo-iconografico-del-quijote';
    } else if (lower.includes('momia') || lower.includes('panteón') || lower.includes('panteon') || lower.includes('histór') || lower.includes('histor')) {
      reply =
        'El Museo de las Momias de Guanajuato se ubica en Explanada del Panteón Municipal s/n y documenta la historia patrimonial iniciada en la década de 1860.';
      suggestedPlaceId = 'momias-de-guanajuato';
    } else if (lower.includes('pípila') || lower.includes('pipila') || lower.includes('funicular')) {
      reply =
        'El Monumento al Pípila cuenta con acceso confirmado por funicular con plataforma amplia y vista panorámica del centro histórico (91% de compatibilidad).';
      suggestedPlaceId = 'monumento-pipila';
    } else if (lower.includes('café') || lower.includes('cafe') || lower.includes('braille') || lower.includes('tranquilo')) {
      reply =
        'Café San Roque en Plaza San Roque ofrece terraza tranquila sin escalones y menú en braille confirmado. El baño interior aún está por confirmar.';
      suggestedPlaceId = 'cafe-san-roque';
    } else if (lower.includes('teatro') || lower.includes('concierto') || lower.includes('sábado') || lower.includes('evento')) {
      reply =
        'Este sábado a las 19:00 h hay un recital acústico de cámara en el Teatro Juárez. Ten en cuenta que los palcos bajos están por confirmar.';
      suggestedPlaceId = 'concierto-teatro';
    } else if (lower.includes('tour') || lower.includes('centro') || lower.includes('audiodescripción')) {
      reply =
        'El Tour por el centro histórico incluye audiodescripción portátil y guía confirmada con salidas desde Plaza de la Paz a las 10:00 y 17:00 h.';
      suggestedPlaceId = 'tour-centro';
    }

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed },
      { id: `a-${Date.now() + 1}`, sender: 'assistant', text: reply, suggestedPlaceId },
    ]);
    setInput('');
  };

  const quickChips = [
    '¿Qué puedo hacer este fin de semana en Guanajuato?',
    '¿El Monumento al Pípila tiene funicular?',
    'Cafés tranquilos con menú en braille',
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asistente conversacional Diezd10"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[390px] bg-white text-[#121214] rounded-t-3xl border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[82vh]">
        <div className="px-4 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#BE1F23] text-white inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                auto_awesome
              </span>
            </span>
            <div>
              <h2 className="font-headline text-[16px] font-bold text-[#121214] leading-tight">
                Asistente Diezd10
              </h2>
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                Descubrimiento y accesibilidad verificada
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] inline-flex items-center justify-center hover:bg-[#E4E4E7]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#F7F7F8]">
          {messages.map((msg) => {
            const matchedPlace = msg.suggestedPlaceId
              ? DISCOVERY_PLACES.find((p) => p.id === msg.suggestedPlaceId)
              : undefined;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-snug ${
                    msg.sender === 'user'
                      ? 'bg-[#121214] text-white'
                      : 'bg-white text-[#121214] border border-[#E4E4E7] shadow-sm'
                  }`}
                >
                  {msg.text}
                </div>
                {matchedPlace && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(matchedPlace.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[12px] font-semibold hover:bg-[#FFE6E8]"
                    >
                      Ver {matchedPlace.title} ({matchedPlace.score}%)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSearch('¿Qué puedo hacer este fin de semana en Guanajuato?');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[#121214] text-[12px] font-medium hover:bg-[#F7F7F8]"
                    >
                      Ver resultados
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-3.5 pt-2.5 pb-4 bg-white border-t border-[#E4E4E7] space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleSend(chip)}
                className="shrink-0 px-2.5 py-1.5 rounded-full bg-[#F7F7F8] border border-[#E4E4E7] text-[11.5px] font-medium text-[#121214] hover:border-[#FF4D5A]"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pregunta sobre lugares, accesibilidad o rutas..."
              className="flex-1 bg-[#F7F7F8] border border-[#E4E4E7] rounded-full px-3.5 py-2 text-[13.5px] text-[#121214] placeholder:text-[#5E5E66] focus:outline-none focus:border-[#FF4D5A]"
            />
            <button
              type="submit"
              className="w-10 h-10 rounded-full bg-[#BE1F23] text-white inline-flex items-center justify-center shrink-0 hover:bg-[#FF4D5A] transition-colors"
              aria-label="Enviar consulta"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_upward
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
