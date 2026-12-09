import React, { useState } from 'react';
import {
  BusinessCollaborator,
  BusinessMemberRole,
  BusinessOrganization,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import { BUSINESS_ROLE_LABELS } from './businessTypes';

interface BusinessSettingsViewProps {
  organization: BusinessOrganization | null;
  profiles: ManagedCommercialProfile[];
  roleCapabilities: BusinessRoleCapabilities;
  onUpdateOrganization: (patch: Partial<BusinessOrganization>) => void;
  onAddCollaborator: (collab: BusinessCollaborator) => void;
  onUpdateCollaboratorRole: (collabId: string, role: BusinessMemberRole) => void;
  onRemoveCollaborator: (collabId: string) => void;
  onNotify?: (msg: string) => void;
}

export const BusinessSettingsView: React.FC<BusinessSettingsViewProps> = ({
  organization,
  profiles,
  roleCapabilities,
  onUpdateOrganization,
  onAddCollaborator,
  onUpdateCollaboratorRole,
  onRemoveCollaborator,
  onNotify,
}) => {
  const [orgName, setOrgName] = useState(organization?.name || '');
  const [orgCity, setOrgCity] = useState(organization?.city || '');
  const [orgWhatsApp, setOrgWhatsApp] = useState(organization?.contactWhatsApp || '');

  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<BusinessMemberRole>('publisher');
  const [newScope, setNewScope] = useState<'organization' | 'profile'>('organization');
  const [newScopeProfileId, setNewScopeProfileId] = useState<string>(
    profiles.find((p) => !p.archived)?.id || ''
  );

  const [notifyEvidenceAlerts, setNotifyEvidenceAlerts] = useState(true);
  const [notifyAssistantUsage, setNotifyAssistantUsage] = useState(true);
  const [hideInternalTelemetry, setHideInternalTelemetry] = useState(true);

  if (!organization) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center">
        <p className="font-body text-[14px] text-[#5E5E66]">
          Selecciona o crea una organización para configurar su equipo y preferencias.
        </p>
      </div>
    );
  }

  const canEdit = roleCapabilities.canManageCollaboratorsAndSettings;

  const handleSaveOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onNotify?.('Solo el rol Propietario puede modificar la configuración de la organización.');
      return;
    }
    onUpdateOrganization({
      name: orgName.trim() || organization.name,
      city: orgCity.trim() || organization.city,
      contactWhatsApp: orgWhatsApp.trim() || organization.contactWhatsApp,
    });
    onNotify?.('Datos generales de la organización actualizados localmente.');
  };

  const handleInviteCollaborator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onNotify?.('Solo el rol Propietario puede asignar colaboradores.');
      return;
    }
    const cleanUser = newUsername.trim().replace(/^@+/, '').toLowerCase();
    if (cleanUser.length < 3) {
      onNotify?.('Ingresa un nombre de usuario válido (mínimo 3 caracteres).');
      return;
    }
    const created: BusinessCollaborator = {
      id: `col-${Date.now()}`,
      username: cleanUser,
      displayName: newDisplayName.trim() || `@${cleanUser}`,
      role: newRole,
      scope: newScope,
      profileId: newScope === 'profile' ? newScopeProfileId : undefined,
      assignedAt: new Date().toISOString().slice(0, 10),
    };
    onAddCollaborator(created);
    setNewUsername('');
    setNewDisplayName('');
    onNotify?.(`Colaborador @${cleanUser} agregado con rol ${BUSINESS_ROLE_LABELS[newRole]}.`);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-headline text-[20px] font-bold text-[#121214]">
          Configuración de organización y permisos
        </h2>
        <p className="font-body text-[13px] text-[#5E5E66]">
          Administra los datos de la organización, el equipo colaborador por @usuario y las notificaciones operativas.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 px-4 py-3 text-[12.5px] text-[#92400E]">
          <strong>Acceso de solo consulta:</strong> estás visualizando la configuración con el rol{' '}
          <strong>{BUSINESS_ROLE_LABELS[roleCapabilities.role]}</strong>. Cambia a Propietario para editar equipo o datos de organización.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Datos generales */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] p-5 shadow-sm space-y-4 h-fit">
          <div>
            <h3 className="font-headline text-[15px] font-bold text-[#121214]">
              Datos generales de la organización
            </h3>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Contacto comercial y ciudad base mostrados internamente.
            </p>
          </div>

          <form onSubmit={handleSaveOrg} className="space-y-3">
            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Nombre de organización
              </span>
              <input
                type="text"
                disabled={!canEdit}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              />
            </label>

            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                Ciudad principal
              </span>
              <input
                type="text"
                disabled={!canEdit}
                value={orgCity}
                onChange={(e) => setOrgCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              />
            </label>

            <label className="block">
              <span className="font-body text-[11.5px] font-semibold text-[#52525B]">
                WhatsApp comercial de contacto
              </span>
              <input
                type="text"
                disabled={!canEdit}
                value={orgWhatsApp}
                onChange={(e) => setOrgWhatsApp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[13px]"
              />
            </label>

            <button
              type="submit"
              disabled={!canEdit}
              className="w-full py-2.5 rounded-xl bg-[#121214] hover:bg-[#27272C] disabled:opacity-45 text-white text-[13px] font-semibold"
            >
              Guardar datos de organización
            </button>
          </form>

          <div className="pt-4 border-t border-[#E4E4E7] space-y-2.5">
            <h4 className="font-headline text-[13.5px] font-bold text-[#121214]">
              Privacidad y notificaciones (local)
            </h4>
            <label className="flex items-center justify-between gap-2 text-[12.5px] text-[#27272C]">
              <span>Alertar cuando una evidencia cambie a En revisión</span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={notifyEvidenceAlerts}
                onChange={(e) => setNotifyEvidenceAlerts(e.target.checked)}
                className="accent-[#FF4D5A]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-[12.5px] text-[#27272C]">
              <span>Avisar al alcanzar 80% de consultas del asistente</span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={notifyAssistantUsage}
                onChange={(e) => setNotifyAssistantUsage(e.target.checked)}
                className="accent-[#FF4D5A]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-[12.5px] text-[#27272C]">
              <span>Separar conocimiento privado del feed público Diezd10</span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={hideInternalTelemetry}
                onChange={(e) => setHideInternalTelemetry(e.target.checked)}
                className="accent-[#FF4D5A]"
              />
            </label>
          </div>
        </section>

        {/* Delegación por @usuario */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#E4E4E7] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-[15px] font-bold text-[#121214]">
                Equipo y delegación por @usuario ({organization.collaborators.length})
              </h3>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Asigna roles de Propietario, Publicador o Lector por organización completa o por perfil específico.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleInviteCollaborator}
            className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
          >
            <input
              type="text"
              disabled={!canEdit}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="@usuario"
              className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
            />
            <input
              type="text"
              disabled={!canEdit}
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="Nombre visible (opcional)"
              className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
            />
            <select
              aria-label="Rol del colaborador"
              disabled={!canEdit}
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as BusinessMemberRole)}
              className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
            >
              <option value="publisher">Publicador</option>
              <option value="lector">Lector</option>
              <option value="owner">Propietario</option>
            </select>
            <select
              aria-label="Alcance de delegación"
              disabled={!canEdit}
              value={newScope}
              onChange={(e) =>
                setNewScope(e.target.value as 'organization' | 'profile')
              }
              className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
            >
              <option value="organization">Toda la organización</option>
              <option value="profile">Solo un perfil</option>
            </select>

            {newScope === 'profile' ? (
              <select
                aria-label="Perfil asignado"
                disabled={!canEdit}
                value={newScopeProfileId}
                onChange={(e) => setNewScopeProfileId(e.target.value)}
                className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-[12.5px]"
              >
                {profiles
                  .filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            ) : (
              <div className="hidden lg:block" />
            )}

            <button
              type="submit"
              disabled={!canEdit}
              className="rounded-lg bg-[#BE1F23] hover:bg-[#FF4D5A] disabled:opacity-45 text-white text-[12.5px] font-semibold px-3 py-2"
            >
              + Agregar al equipo
            </button>
          </form>

          <div className="divide-y divide-[#F4F4F5] border border-[#E4E4E7] rounded-xl overflow-hidden">
            {organization.collaborators.map((col) => {
              const targetProfile = col.profileId
                ? profiles.find((p) => p.id === col.profileId)
                : null;
              return (
                <div
                  key={col.id}
                  className="p-3 bg-white flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-headline text-[13.5px] font-bold text-[#121214]">
                        {col.displayName}
                      </span>
                      <span className="font-mono text-[11px] text-[#BE1F23]">
                        @{col.username}
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-[#5E5E66]">
                      Alcance:{' '}
                      {col.scope === 'organization'
                        ? 'Toda la organización'
                        : `Perfil ${targetProfile?.name || col.profileId}`}{' '}
                      · Desde {col.assignedAt}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Rol para ${col.username}`}
                      disabled={!canEdit || col.id === 'col-owner'}
                      value={col.role}
                      onChange={(e) =>
                        onUpdateCollaboratorRole(
                          col.id,
                          e.target.value as BusinessMemberRole
                        )
                      }
                      className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-1.5 text-[12px] font-semibold"
                    >
                      <option value="owner">Propietario</option>
                      <option value="publisher">Publicador</option>
                      <option value="lector">Lector</option>
                    </select>

                    {canEdit && col.id !== 'col-owner' && (
                      <button
                        type="button"
                        onClick={() => onRemoveCollaborator(col.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#FFF0F1] text-[#BE1F23] text-[11.5px] font-semibold"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
