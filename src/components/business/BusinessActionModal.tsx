import React, { useState } from 'react';
import { BusinessProfile, BusinessScript } from '../../data/diezd10Data';

export type BusinessModalType =
  | 'script'
  | 'video'
  | 'speech'
  | 'subtitles'
  | 'document'
  | 'profile'
  | 'bot'
  | null;

interface BusinessActionModalProps {
  type: BusinessModalType;
  profiles: BusinessProfile[];
  onClose: () => void;
  onCreateScript: (script: BusinessScript) => void;
  onCreateProfile: (profile: BusinessProfile) => void;
  onLogActivity: (title: string, detail: string) => void;
}

export const BusinessActionModal: React.FC<BusinessActionModalProps> = ({
  type,
  profiles,
  onClose,
  onCreateScript,
  onCreateProfile,
  onLogActivity,
}) => {
  const [title, setTitle] = useState('');
  const [selectedProfile, setSelectedProfile] = useState(
    profiles[0]?.name || 'Café San Roque'
  );
  const [tone, setTone] = useState('Cálido y accesible');
  const [profileType, setProfileType] = useState<BusinessProfile['type']>('Negocio');
  const [botDomain, setBotDomain] = useState('cafesanroque.mx');
  const [generatedPreview, setGeneratedPreview] = useState('');

  if (!type) return null;

  const titles: Record<Exclude<BusinessModalType, null>, string> = {
    script: 'Crear guion con IA (Speech)',
    video: 'Subir y procesar video',
    speech: 'Estudio Speech · Generador de guiones',
    subtitles: 'Generar subtítulos accesibles',
    document: 'Añadir documento de respaldo',
    profile: 'Crear nuevo perfil público',
    bot: 'Integrar bot Diezd10 en sitio web',
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'script' || type === 'speech') {
      const scriptTitle = title.trim() || `Guion accesible — ${selectedProfile}`;
      const body =
        generatedPreview ||
        `Descubre ${selectedProfile} en Guanajuato. Conoce su acceso confirmado, puntos de descanso y detalles pensados para disfrutar una visita cómoda y clara.`;
      onCreateScript({
        id: `sc-${Date.now()}`,
        title: scriptTitle,
        profileName: selectedProfile,
        tone,
        durationSec: 45,
        body,
        createdAt: 'Justo ahora',
      });
      onLogActivity('Se generó un nuevo guion', `${scriptTitle} · Justo ahora`);
      onClose();
      return;
    }

    if (type === 'profile') {
      const name = title.trim() || 'Nuevo Espacio Cultural';
      onCreateProfile({
        id: `bp-${Date.now()}`,
        name,
        type: profileType,
        status: 'En revisión',
        updatedAt: 'Justo ahora',
        views: 120,
        compatibilityAvg: 88,
      });
      onLogActivity('Se creó un perfil público', `${name} (${profileType}) · Justo ahora`);
      onClose();
      return;
    }

    if (type === 'video') {
      onLogActivity(
        'Video enviado a procesamiento',
        `${title.trim() || selectedProfile} · Subtítulos y resumen IA`
      );
      onClose();
      return;
    }

    if (type === 'subtitles') {
      onLogActivity(
        'Subtítulos generados',
        `${selectedProfile} · Español e inglés`
      );
      onClose();
      return;
    }

    if (type === 'document') {
      onLogActivity(
        'Documento indexado',
        `${title.trim() || 'Ficha de accesibilidad'} · ${selectedProfile}`
      );
      onClose();
      return;
    }

    if (type === 'bot') {
      onLogActivity(
        'Bot Diezd10 configurado',
        `Dominio autorizado: ${botDomain} · Activo`
      );
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#121214]/55 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-[#EBEBEF] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 id="business-modal-title" className="text-[17px] font-bold text-[#121214]">
              {titles[type]}
            </h3>
            <p className="text-[12.5px] text-[#52525B] mt-0.5">
              Cuenta Business Pro · {selectedProfile}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-[#52525B] hover:bg-[#F7F7F8]"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {type !== 'bot' && (
            <div>
              <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                Perfil vinculado
              </label>
              <select
                value={selectedProfile}
                onChange={(e) => setSelectedProfile(e.target.value)}
                className="w-full rounded-xl border border-[#EBEBEF] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({p.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(type === 'script' || type === 'speech') && (
            <>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                  Título o enfoque del guion
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Recorrido sin escalones en terraza"
                  className="w-full rounded-xl border border-[#EBEBEF] bg-white px-3 py-2 text-[13px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                  Tono narrativo
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border border-[#EBEBEF] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214]"
                >
                  <option>Cálido y accesible</option>
                  <option>Informativo y conciso</option>
                  <option>Inspirador para turismo cultural</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setGeneratedPreview(
                      `En ${selectedProfile}, cada detalle está pensado para una visita tranquila (${tone.toLowerCase()}). Te mostramos el acceso principal, los horarios y la experiencia completa en menos de un minuto.`
                    )
                  }
                  className="text-[12.5px] font-semibold text-[#FF4D5A] hover:underline"
                >
                  Previsualizar borrador IA
                </button>
              </div>
              {generatedPreview && (
                <div className="p-3 rounded-xl bg-[#FFF0F1] border border-[#FFD6D9] text-[12.5px] text-[#121214]">
                  {generatedPreview}
                </div>
              )}
            </>
          )}

          {type === 'profile' && (
            <>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                  Nombre del perfil
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Museo Casa Diego Rivera"
                  className="w-full rounded-xl border border-[#EBEBEF] bg-white px-3 py-2 text-[13px] text-[#121214]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                  Categoría
                </label>
                <select
                  value={profileType}
                  onChange={(e) =>
                    setProfileType(e.target.value as BusinessProfile['type'])
                  }
                  className="w-full rounded-xl border border-[#EBEBEF] bg-[#F7F7F8] px-3 py-2 text-[13px] text-[#121214]"
                >
                  <option value="Negocio">Negocio</option>
                  <option value="Evento">Evento</option>
                  <option value="Ruta">Ruta</option>
                  <option value="Tour">Tour</option>
                  <option value="Blog">Blog</option>
                  <option value="Servicio">Servicio</option>
                </select>
              </div>
            </>
          )}

          {(type === 'video' || type === 'subtitles' || type === 'document') && (
            <div>
              <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                {type === 'video'
                  ? 'Título del video'
                  : type === 'subtitles'
                    ? 'Idiomas de subtítulos'
                    : 'Nombre del documento o evidencia'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'subtitles'
                    ? 'Español (MX) + Inglés (EN)'
                    : 'Ej. Ficha técnica de acceso en planta baja'
                }
                className="w-full rounded-xl border border-[#EBEBEF] bg-white px-3 py-2 text-[13px] text-[#121214]"
              />
            </div>
          )}

          {type === 'bot' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#121214] mb-1">
                  Dominio web autorizado
                </label>
                <input
                  type="text"
                  value={botDomain}
                  onChange={(e) => setBotDomain(e.target.value)}
                  className="w-full rounded-xl border border-[#EBEBEF] bg-white px-3 py-2 text-[13px] text-[#121214]"
                />
              </div>
              <div className="p-3 rounded-xl bg-[#121214] text-white/90 font-mono text-[11px] overflow-x-auto">
                {`<script src="https://cdn.diezd10.mx/bot.js" data-site="${botDomain}" async></script>`}
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#EBEBEF] text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#FF4D5A] hover:bg-[#E83E4B] text-white text-[13px] font-semibold"
            >
              Confirmar y guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
