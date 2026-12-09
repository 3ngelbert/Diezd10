import React, { useEffect, useState } from 'react';
import {
  EXPERIENCE_PROFILE_TYPE_LABELS,
  ExperienceProfile,
  ExperienceProfileType,
  mergeEffectivePreferences,
} from '../../services/experienceProfilesService';
import {
  DISCOVERY_CRITERIA_CATALOG,
  DiscoveryPreferencesMap,
  PreferenceLevel,
} from '../../services/preferencesService';

interface ExperienceProfilesSheetProps {
  open: boolean;
  profiles: ExperienceProfile[];
  activeProfileId: string;
  personalPrefs: DiscoveryPreferencesMap;
  onSelectProfile: (profileId: string) => void;
  onSaveProfile: (profile: ExperienceProfile) => void;
  onDeleteProfile: (profileId: string) => void;
  onClose: () => void;
}

const PROFILE_TYPES: ExperienceProfileType[] = [
  'solo',
  'friends',
  'couple',
  'family',
  'senior',
  'pet',
  'travel',
  'custom',
];

const QUICK_OVERLAY_CRITERIA = [
  'step_free_access',
  'senior_comfortable_pace',
  'family_friendly_space',
  'pet_friendly_area',
  'quiet_acoustics',
  'local_gastronomy',
  'interest_scenic_routes',
  'interest_culture_museums',
  'accessible_restroom',
  'clear_hours_contact',
];

export const ExperienceProfilesSheet: React.FC<ExperienceProfilesSheetProps> = ({
  open,
  profiles,
  activeProfileId,
  personalPrefs,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
  onClose,
}) => {
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [draftType, setDraftType] = useState<ExperienceProfileType>('custom');
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftTemporary, setDraftTemporary] = useState(true);
  const [draftOverlay, setDraftOverlay] = useState<Partial<Record<string, PreferenceLevel>>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const { protectedPersonalIndispensableIds } = mergeEffectivePreferences(
    personalPrefs,
    activeProfile
  );
  const criteriaById = new Map(DISCOVERY_CRITERIA_CATALOG.map((c) => [c.id, c]));

  const startCreate = (temporaryDefault: boolean) => {
    setIsCreating(true);
    setEditingProfileId(null);
    setDraftType('custom');
    setDraftName('');
    setDraftDesc('');
    setDraftTemporary(temporaryDefault);
    setDraftOverlay({});
  };

  const startEdit = (profile: ExperienceProfile) => {
    setIsCreating(false);
    setEditingProfileId(profile.id);
    setDraftType(profile.type);
    setDraftName(profile.name);
    setDraftDesc(profile.description);
    setDraftTemporary(profile.isTemporary);
    setDraftOverlay({ ...profile.overlayCriteria });
  };

  const cancelEditor = () => {
    setIsCreating(false);
    setEditingProfileId(null);
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName =
      draftName.trim() || EXPERIENCE_PROFILE_TYPE_LABELS[draftType] || 'Personalizado';
    const existing = editingProfileId
      ? profiles.find((p) => p.id === editingProfileId)
      : undefined;

    const nextProfile: ExperienceProfile = {
      id: existing ? existing.id : `profile-${Date.now()}`,
      type: draftType,
      name: cleanName,
      description:
        draftDesc.trim() ||
        `Ajuste ${draftTemporary ? 'temporal de sesión' : 'guardado'} para ${cleanName}.`,
      isTemporary: draftTemporary,
      isBuiltIn: existing?.isBuiltIn,
      overlayCriteria: draftOverlay,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    onSaveProfile(nextProfile);
    onSelectProfile(nextProfile.id);
    cancelEditor();
  };

  const setOverlayLevel = (criterionId: string, level: PreferenceLevel) => {
    setDraftOverlay((prev) => ({
      ...prev,
      [criterionId]: level,
    }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-profiles-title"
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
              id="d10-profiles-title"
              className="font-headline text-[18px] font-extrabold text-[#121214]"
            >
              Perfiles de experiencia
            </h2>
            <p className="font-body text-[12.5px] text-[#5E5E66]">
              Activo ahora: <strong className="text-[#BE1F23]">{activeProfile?.name}</strong>{' '}
              ({activeProfile?.isTemporary ? 'Temporal' : 'Guardado'})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfiles de experiencia"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {protectedPersonalIndispensableIds.length > 0 && (
            <div className="rounded-xl bg-[#FFF0F1] border border-[#FFADB5] p-3 space-y-1">
              <p className="font-headline text-[12.5px] font-bold text-[#BE1F23]">
                Necesidades personales indispensables protegidas
              </p>
              <p className="font-body text-[12px] text-[#95545C]">
                Se mantienen activas sin importar qué perfil elijas:{' '}
                {protectedPersonalIndispensableIds
                  .map((id) => criteriaById.get(id)?.label)
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          )}

          {isCreating || editingProfileId ? (
            <form onSubmit={handleSaveEditor} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-[15px] font-bold text-[#121214]">
                  {editingProfileId ? 'Editar perfil de experiencia' : 'Nuevo perfil de experiencia'}
                </h3>
                <button
                  type="button"
                  onClick={cancelEditor}
                  className="text-[12.5px] font-semibold text-[#52525B] hover:underline"
                >
                  Cancelar
                </button>
              </div>

              <div>
                <span className="block font-body text-[12px] font-semibold text-[#121214] mb-1.5">
                  Tipo de perfil
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_TYPES.map((typeKey) => {
                    const selected = draftType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setDraftType(typeKey);
                          if (!draftName.trim()) {
                            setDraftName(EXPERIENCE_PROFILE_TYPE_LABELS[typeKey]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors ${
                          selected
                            ? 'bg-[#121214] text-white border-[#121214]'
                            : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                        }`}
                      >
                        {EXPERIENCE_PROFILE_TYPE_LABELS[typeKey]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-draft-name"
                  className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
                >
                  Nombre del perfil
                </label>
                <input
                  id="profile-draft-name"
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Ej. Fin de semana con tía Elena"
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13.5px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-draft-desc"
                  className="block font-body text-[12px] font-semibold text-[#121214] mb-1"
                >
                  Descripción breve
                </label>
                <input
                  id="profile-draft-desc"
                  type="text"
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="Qué prioriza este contexto de salida"
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13.5px] text-[#121214] focus:outline-none focus:border-[#FF4D5A]"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2.5">
                <div>
                  <p className="font-body text-[13px] font-semibold text-[#121214]">
                    Perfil temporal (solo esta sesión)
                  </p>
                  <p className="font-body text-[11.5px] text-[#5E5E66]">
                    Útil para viajes puntuales sin guardar en tu lista fija.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftTemporary}
                  onClick={() => setDraftTemporary((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                    draftTemporary ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                      draftTemporary ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2">
                <p className="font-headline text-[13px] font-bold text-[#121214]">
                  Prioridades del perfil
                </p>
                {QUICK_OVERLAY_CRITERIA.map((cid) => {
                  const meta = criteriaById.get(cid);
                  if (!meta) return null;
                  const isLockedPersonal = personalPrefs[cid] === 'indispensable';
                  const effectiveLevel: PreferenceLevel = isLockedPersonal
                    ? 'indispensable'
                    : draftOverlay[cid] || personalPrefs[cid] || 'indifferent';

                  return (
                    <div
                      key={cid}
                      className="rounded-xl border border-[#E4E4E7] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-[12.5px] font-semibold text-[#121214]">
                          {meta.label}
                        </span>
                        {isLockedPersonal && (
                          <span className="font-mono text-[10.5px] font-semibold text-[#BE1F23]">
                            Protegido
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1 bg-[#F7F7F8] p-1 rounded-lg">
                        {(
                          [
                            { id: 'indifferent', label: 'Indiferente' },
                            { id: 'desirable', label: 'Deseable' },
                            { id: 'indispensable', label: 'Indispensable' },
                          ] as const
                        ).map((opt) => {
                          const active = effectiveLevel === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isLockedPersonal}
                              aria-pressed={active}
                              onClick={() => setOverlayLevel(cid, opt.id)}
                              className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-65 ${
                                active
                                  ? opt.id === 'indispensable'
                                    ? 'bg-[#BE1F23] text-white'
                                    : 'bg-[#121214] text-white'
                                  : 'text-[#52525B]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#121214] text-white font-body text-[14px] font-semibold hover:bg-[#27272C]"
              >
                Guardar y activar perfil
              </button>
            </form>
          ) : (
            <>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startCreate(false)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold hover:bg-[#27272C]"
                >
                  + Crear perfil guardado
                </button>
                <button
                  type="button"
                  onClick={() => startCreate(true)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[12.5px] font-semibold hover:bg-[#FFE6E8]"
                >
                  + Crear perfil temporal
                </button>
              </div>

              <div className="space-y-2">
                {profiles.map((profile) => {
                  const isActive = profile.id === activeProfileId;
                  return (
                    <article
                      key={profile.id}
                      className={`rounded-2xl border p-3 transition-colors ${
                        isActive
                          ? 'border-[#FF4D5A] bg-[#FFF8F8]'
                          : 'border-[#E4E4E7] bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(profile.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-headline text-[14.5px] font-bold text-[#121214]">
                              {profile.name}
                            </span>
                            <span className="font-body text-[11px] text-[#5E5E66]">
                              · {profile.isTemporary ? 'Temporal' : 'Guardado'}
                            </span>
                            {isActive && (
                              <span className="font-mono text-[11px] font-bold text-[#BE1F23]">
                                · Activo
                              </span>
                            )}
                          </div>
                          <p className="font-body text-[12px] text-[#5E5E66] mt-0.5">
                            {profile.description}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(profile)}
                            aria-label={`Editar perfil ${profile.name}`}
                            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          {!profile.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => onDeleteProfile(profile.id)}
                              aria-label={`Eliminar perfil ${profile.name}`}
                              className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#BE1F23] hover:bg-[#FFF0F1] inline-flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
