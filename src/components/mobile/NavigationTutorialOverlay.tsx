import React, { useEffect, useRef, useState } from 'react';

interface NavigationTutorialOverlayProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

export const NavigationTutorialOverlay: React.FC<NavigationTutorialOverlayProps> = ({
  open,
  onClose,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(dontShowAgain);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, dontShowAgain, onClose]);

  if (!open) return null;

  const directions = [
    {
      icon: 'arrow_upward',
      title: 'Deslizar arriba',
      desc: 'Descubrir siguiente contenido',
    },
    {
      icon: 'arrow_downward',
      title: 'Deslizar abajo',
      desc: 'Regresar al anterior',
    },
    {
      icon: 'arrow_back',
      title: 'Deslizar izquierda',
      desc: 'Explorar misma categoría',
    },
    {
      icon: 'arrow_forward',
      title: 'Deslizar derecha',
      desc: 'Según tu zona e intereses',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Guía de navegación gestual"
      className="fixed inset-x-0 bottom-[74px] z-40 px-3 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-[380px] bg-[#121214]/95 backdrop-blur-md text-white rounded-2xl border border-white/15 p-3.5 shadow-2xl flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-headline text-[15px] font-bold text-white">
              Explora en 4 direcciones
            </h2>
            <p className="font-body text-[11.5px] text-white/75 mt-0.5">
              Desliza sobre las zonas de Diezd10 o usa las flechas del teclado.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Cerrar guía"
            className="w-8 h-8 rounded-full bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {directions.map((dir) => (
            <div
              key={dir.title}
              className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 flex items-center gap-2"
            >
              <span className="w-7 h-7 rounded-full bg-[#FF4D5A]/20 text-[#FF4D5A] inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {dir.icon}
                </span>
              </span>
              <div className="min-w-0">
                <p className="font-body text-[11.5px] font-semibold text-white leading-tight">
                  {dir.title}
                </p>
                <p className="font-body text-[10.5px] text-white/70 leading-tight mt-0.5">
                  {dir.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex items-center gap-2 text-[11.5px] text-white/80 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded border-white/30 bg-white/10 text-[#FF4D5A] focus:ring-[#FF4D5A]"
            />
            <span>No volver a mostrar</span>
          </label>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="px-4 py-1.5 rounded-full bg-[#FF4D5A] text-white font-body text-[12px] font-semibold hover:bg-[#E83E4B] transition-colors shrink-0"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
