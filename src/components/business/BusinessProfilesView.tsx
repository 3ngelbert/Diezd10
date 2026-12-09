import React, { useMemo, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  BusinessBranch,
  BusinessCollaborator,
  BusinessMemberRole,
  BusinessOrganization,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
  toPublicPreviewPlace,
} from '../../services/businessOrganizationsService';
import { loadReactionsState } from '../../services/reactionsService';
import { PublicProfileView } from '../mobile/PublicProfileView';

interface BusinessProfilesViewProps {
  organization: BusinessOrganization | null;
  profiles: ManagedCommercialProfile[];
  activeProfileId: string;
  roleCapabilities: BusinessRoleCapabilities;
  searchQuery: string;
  onSelectProfile: (profileId: string) => void;
  onSaveProfile: (profile: ManagedCommercialProfile) => void;
  onAssignCollaborator: (collaborator: BusinessCollaborator) => void;
  onRemoveCollaborator: (collaboratorId: string) => void;
  onNotify: (msg: string) => void;
}

export const BusinessProfilesView: React.FC<BusinessProfilesViewProps> = ({
  organization,
  profiles,
  activeProfileId,
  roleCapabilities,
  searchQuery,
  onSelectProfile,
  onSaveProfile,
  onAssignCollaborator,
  onRemoveCollaborator,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'Verificado' | 'En revisión' | 'Pendiente' | 'archived'>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [creatingMode, setCreatingMode] = useState<'none' | 'new' | 'claim'>('none');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<ManagedCommercialProfile['type']>('Negocio');
  const [newCity, setNewCity] = useState('Guanajuato, Gto.');
  const [newAddress, setNewAddress] = useState('');
  const [claimPlaceId, setClaimPlaceId] = useState(DISCOVERY_PLACES[0]?.id || '');

  const [previewProfile, setPreviewProfile] = useState<ManagedCommercialProfile | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [collabUsername, setCollabUsername] = useState('');
  const [collabRole, setCollabRole] = useState<BusinessMemberRole>('publisher');

  const query = (localSearch || searchQuery).trim().toLowerCase();

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (statusFilter === 'archived' && !p.archived) return false;
      if (statusFilter !== 'archived' && p.archived) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'archived' &&
        p.verificationStatus !== statusFilter
      ) {
        return false;
      }
      if (!query) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        p.type.toLowerCase().includes(query) ||
        p.city.toLowerCase().includes(query)
      );
    });
  }, [profiles, statusFilter, query]);

  const selectedProfile =
    profiles.find((p) => p.id === activeProfileId) || filteredProfiles[0] || null;

  const profileCollaborators = useMemo(() => {
    if (!organization || !selectedProfile) return [];
    return organization.collaborators.filter(
      (c) => c.scope === 'profile' && c.profileId === selectedProfile.id
    );
  }, [organization, selectedProfile]);

  const unclaimedCatalogPlaces = useMemo(() => {
    const claimedIds = new Set(profiles.map((p) => p.linkedCatalogPlaceId).filter(Boolean));
    return DISCOVERY_PLACES.filter((p) => !claimedIds.has(p.id));
  }, [profiles]);

  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleCapabilities.canCreateOrEditProfiles) {
      onNotify('Tu rol actual es de solo lectura.');
      return;
    }
    if (!newName.trim()) return;
    const created: ManagedCommercialProfile = {
      id: `bp-${Date.now()}`,
      organizationId: organization?.id || 'org-gto-demo',
      name: newName.trim(),
      type: newType,
      verificationStatus: 'Pendiente',
      archived: false,
      city: newCity.trim() || 'Guanajuato, Gto.',
      address: newAddress.trim() || 'Dirección pendiente de confirmar',
      shortDesc: `Perfil comercial de ${newName.trim()} administrado en D10 Business.`,
      fullDesc: `Ficha en preparación para ${newName.trim()} en ${newCity.trim() || 'Guanajuato'}.`,
      hours: null,
      accessInfo: 'Información de acceso pendiente de confirmación.',
      accessConfirmed: false,
      terrain: 'Por confirmar.',
      accessibility: 'Por confirmar.',
      phone: null,
      priceRange: null,
      branches: [
        {
          id: `br-${Date.now()}`,
          name: 'Sede principal',
          address: newAddress.trim() || 'Dirección por confirmar',
          city: newCity.trim() || 'Guanajuato, Gto.',
        },
      ],
      demoViews: 0,
      demoCompatibilityAvg: 80,
      updatedAt: 'Justo ahora',
    };
    onSaveProfile(created);
    onSelectProfile(created.id);
    setNewName('');
    setNewAddress('');
    setCreatingMode('none');
    onNotify(`Perfil "${created.name}" creado localmente`);
  };

  const handleClaimPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleCapabilities.canCreateOrEditProfiles) return;
    const place = DISCOVERY_PLACES.find((p) => p.id === claimPlaceId);
    if (!place) return;
    if (profiles.some((p) => p.linkedCatalogPlaceId === place.id)) {
      onNotify('Este lugar del catálogo ya está vinculado a un perfil comercial.');
      return;
    }
    const claimed: ManagedCommercialProfile = {
      id: `bp-claim-${place.id}`,
      organizationId: organization?.id || 'org-gto-demo',
      linkedCatalogPlaceId: place.id,
      name: place.title,
      type: 'Negocio',
      verificationStatus: 'En revisión',
      archived: false,
      city: place.city,
      address: place.address,
      shortDesc: place.shortDesc,
      fullDesc: place.fullDesc,
      hours: place.characteristics.hours,
      accessInfo: place.characteristics.accessInfo,
      accessConfirmed: place.characteristics.accessConfirmed,
      terrain: place.characteristics.terrain,
      accessibility: place.characteristics.accessibility,
      phone: place.characteristics.phone ?? null,
      priceRange: place.characteristics.priceRange ?? null,
      branches: [
        {
          id: `br-claim-${Date.now()}`,
          name: 'Sede catálogo',
          address: place.address,
          city: place.city,
          hours: place.characteristics.hours || undefined,
        },
      ],
      demoViews: place.likes * 3,
      demoCompatibilityAvg: place.score,
      updatedAt: 'Solicitud local enviada',
    };
    onSaveProfile(claimed);
    onSelectProfile(claimed.id);
    setCreatingMode('none');
    onNotify(`Solicitud de reclamación creada para "${place.title}" (verificación documental pendiente)`);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar */}
      <section className="bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Buscar perfil por nombre, tipo o ciudad..."
            className="w-full sm:w-64 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px]"
          />
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Activos' },
                { id: 'Verificado', label: 'Verificados' },
                { id: 'En revisión', label: 'En revisión' },
                { id: 'Pendiente', label: 'Pendientes' },
                { id: 'archived', label: 'Archivados' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border ${
                  statusFilter === f.id
                    ? 'bg-[#121214] text-white border-[#121214]'
                    : 'bg-white text-[#52525B] border-[#E4E4E7]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {roleCapabilities.canCreateOrEditProfiles && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreatingMode((m) => (m === 'claim' ? 'none' : 'claim'))}
              className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-white text-[12.5px] font-semibold text-[#121214] hover:border-[#FF4D5A]"
            >
              Reclamar del catálogo
            </button>
            <button
              type="button"
              onClick={() => setCreatingMode((m) => (m === 'new' ? 'none' : 'new'))}
              className="px-3.5 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold hover:bg-[#E83E4B]"
            >
              + Crear perfil
            </button>
          </div>
        )}
      </section>

      {creatingMode === 'new' && (
        <form
          onSubmit={handleCreateNew}
          className="bg-white rounded-2xl border border-[#FFD6D9] p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre del perfil comercial"
            className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as ManagedCommercialProfile['type'])}
            className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
          >
            <option value="Negocio">Negocio</option>
            <option value="Evento">Evento</option>
            <option value="Ruta">Ruta</option>
            <option value="Tour">Tour</option>
            <option value="Servicio">Servicio</option>
            <option value="Blog">Blog</option>
          </select>
          <input
            type="text"
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Dirección principal"
            className="rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold px-3 py-2"
            >
              Guardar perfil
            </button>
            <button
              type="button"
              onClick={() => setCreatingMode('none')}
              className="rounded-xl bg-[#F7F7F8] text-[12.5px] font-semibold px-3 py-2"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {creatingMode === 'claim' && (
        <form
          onSubmit={handleClaimPlace}
          className="bg-white rounded-2xl border border-[#E4E4E7] p-5 shadow-sm space-y-3"
        >
          <div>
            <h3 className="text-[14px] font-bold text-[#121214]">
              Solicitar reclamación de ficha pública del catálogo
            </h3>
            <p className="text-[12px] text-[#52525B]">
              Vincula el registro existente sin duplicarlo; la verificación titular y DENUE queda pendiente de validación documental.
            </p>
          </div>
          {unclaimedCatalogPlaces.length === 0 ? (
            <p className="text-[12.5px] text-[#52525B]">
              Todos los lugares base del catálogo demo ya están vinculados a esta organización.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <select
                value={claimPlaceId}
                onChange={(e) => setClaimPlaceId(e.target.value)}
                className="flex-1 min-w-[220px] rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
              >
                {unclaimedCatalogPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · {p.city}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold"
              >
                Vincular como solicitud
              </button>
            </div>
          )}
        </form>
      )}

      {/* Split layout: list + detail editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 space-y-2.5">
          {filteredProfiles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#EBEBEF] p-6 text-center text-[13px] text-[#52525B]">
              No hay perfiles que coincidan con este filtro.
            </div>
          ) : (
            filteredProfiles.map((prof) => {
              const selected = selectedProfile?.id === prof.id;
              return (
                <article
                  key={prof.id}
                  onClick={() => onSelectProfile(prof.id)}
                  className={`bg-white rounded-2xl border p-4 cursor-pointer transition-colors ${
                    selected ? 'border-[#FF4D5A] ring-2 ring-[#FF4D5A]/15' : 'border-[#EBEBEF] hover:border-[#D4D4D8]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold text-[#121214] truncate">{prof.name}</h3>
                      <p className="text-[12px] text-[#52525B]">
                        {prof.type} · {prof.branches.length} sucursal(es) · {prof.city}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        prof.verificationStatus === 'Verificado'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : prof.verificationStatus === 'En revisión'
                          ? 'bg-[#FFFBEB] text-[#D97706]'
                          : 'bg-[#F4F4F5] text-[#52525B]'
                      }`}
                    >
                      {prof.verificationStatus}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#5E5E66] mt-2 line-clamp-2">{prof.shortDesc}</p>
                </article>
              );
            })
          )}
        </div>

        {/* Selected profile editor + branches + collaborators */}
        <div className="xl:col-span-7">
          {!selectedProfile ? (
            <div className="bg-white rounded-2xl border border-[#EBEBEF] p-8 text-center text-[13px] text-[#52525B]">
              Selecciona un perfil comercial para editar sus datos, sucursales y vista pública.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#EBEBEF] p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBEBEF] pb-4">
                <div>
                  <h2 className="text-[18px] font-bold text-[#121214]">{selectedProfile.name}</h2>
                  <p className="text-[12px] text-[#52525B]">
                    {selectedProfile.linkedCatalogPlaceId
                      ? `Vinculado localmente al catálogo (${selectedProfile.linkedCatalogPlaceId})`
                      : 'Perfil creado en espacio local'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewProfile(selectedProfile)}
                    className="px-3.5 py-2 rounded-xl bg-[#121214] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      visibility
                    </span>
                    <span>Vista previa pública</span>
                  </button>
                  {roleCapabilities.canCreateOrEditProfiles && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveProfile({ ...selectedProfile, archived: !selectedProfile.archived });
                        onNotify(
                          selectedProfile.archived ? 'Perfil restaurado' : 'Perfil archivado'
                        );
                      }}
                      className="px-3 py-2 rounded-xl border border-[#E4E4E7] text-[12px] font-semibold text-[#52525B]"
                    >
                      {selectedProfile.archived ? 'Restaurar' : 'Archivar'}
                    </button>
                  )}
                </div>
              </div>

              {/* Editable profile fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Nombre público</span>
                  <input
                    type="text"
                    disabled={!roleCapabilities.canCreateOrEditProfiles}
                    value={selectedProfile.name}
                    onChange={(e) =>
                      onSaveProfile({
                        ...selectedProfile,
                        name: e.target.value,
                        updatedAt: 'Editado localmente',
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                  />
                </label>

                <label className="block">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Horario publicado</span>
                  <input
                    type="text"
                    disabled={!roleCapabilities.canCreateOrEditProfiles}
                    value={selectedProfile.hours || ''}
                    onChange={(e) =>
                      onSaveProfile({
                        ...selectedProfile,
                        hours: e.target.value || null,
                        updatedAt: 'Editado localmente',
                      })
                    }
                    placeholder="Ej. Lun–Dom 09:00 a 20:00 h"
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Descripción corta</span>
                  <textarea
                    rows={2}
                    disabled={!roleCapabilities.canCreateOrEditProfiles}
                    value={selectedProfile.shortDesc}
                    onChange={(e) =>
                      onSaveProfile({
                        ...selectedProfile,
                        shortDesc: e.target.value,
                        updatedAt: 'Editado localmente',
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Información de acceso</span>
                  <input
                    type="text"
                    disabled={!roleCapabilities.canCreateOrEditProfiles}
                    value={selectedProfile.accessInfo}
                    onChange={(e) =>
                      onSaveProfile({
                        ...selectedProfile,
                        accessInfo: e.target.value,
                        updatedAt: 'Editado localmente',
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px] disabled:bg-[#F7F7F8]"
                  />
                </label>
              </div>

              {/* Branches */}
              <div className="pt-3 border-t border-[#EBEBEF] space-y-2.5">
                <h3 className="text-[14px] font-bold text-[#121214]">
                  Sucursales ({selectedProfile.branches.length})
                </h3>
                <div className="space-y-1.5">
                  {selectedProfile.branches.map((br) => (
                    <div
                      key={br.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-3 py-2 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#121214] truncate">{br.name}</p>
                        <p className="text-[11.5px] text-[#5E5E66] truncate">
                          {br.address} · {br.city}
                        </p>
                      </div>
                      {roleCapabilities.canCreateOrEditProfiles && selectedProfile.branches.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onSaveProfile({
                              ...selectedProfile,
                              branches: selectedProfile.branches.filter((b) => b.id !== br.id),
                            })
                          }
                          className="text-[11px] font-semibold text-[#DC2626]"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {roleCapabilities.canCreateOrEditProfiles && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Nombre sucursal"
                      className="flex-1 min-w-[140px] rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                    />
                    <input
                      type="text"
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder="Dirección"
                      className="flex-1 min-w-[180px] rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!branchName.trim()) return;
                        const nextBranch: BusinessBranch = {
                          id: `br-${Date.now()}`,
                          name: branchName.trim(),
                          address: branchAddress.trim() || selectedProfile.address,
                          city: selectedProfile.city,
                        };
                        onSaveProfile({
                          ...selectedProfile,
                          branches: [...selectedProfile.branches, nextBranch],
                        });
                        setBranchName('');
                        setBranchAddress('');
                        onNotify('Sucursal añadida');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                    >
                      + Sucursal
                    </button>
                  </div>
                )}
              </div>

              {/* Collaborators delegated strictly for this profile */}
              <div className="pt-3 border-t border-[#EBEBEF] space-y-2.5">
                <div>
                  <h3 className="text-[14px] font-bold text-[#121214]">
                    Miembros autorizados para este perfil
                  </h3>
                  <p className="text-[11.5px] text-[#5E5E66]">
                    Un Publicador de este perfil no hereda acceso a otros negocios de la organización.
                  </p>
                </div>

                {profileCollaborators.length === 0 ? (
                  <p className="text-[12px] text-[#5E5E66]">
                    Sin colaboradores específicos asignados a este perfil.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {profileCollaborators.map((col) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] px-3 py-2 text-[12.5px]"
                      >
                        <div>
                          <span className="font-semibold text-[#121214]">@{col.username}</span>{' '}
                          <span className="text-[#52525B]">· Rol {col.role}</span>
                        </div>
                        {roleCapabilities.canManageCollaboratorsAndSettings && (
                          <button
                            type="button"
                            onClick={() => onRemoveCollaborator(col.id)}
                            className="text-[11px] font-semibold text-[#DC2626]"
                          >
                            Revocar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {roleCapabilities.canManageCollaboratorsAndSettings && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={collabUsername}
                      onChange={(e) => setCollabUsername(e.target.value)}
                      placeholder="@usuario"
                      className="flex-1 min-w-[140px] rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                    />
                    <select
                      value={collabRole}
                      onChange={(e) => setCollabRole(e.target.value as BusinessMemberRole)}
                      className="rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                    >
                      <option value="publisher">Publicador</option>
                      <option value="lector">Lector</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const clean = collabUsername.trim().replace(/^@+/, '').toLowerCase();
                        if (!clean) return;
                        onAssignCollaborator({
                          id: `col-${Date.now()}`,
                          username: clean,
                          displayName: `@${clean}`,
                          role: collabRole,
                          scope: 'profile',
                          profileId: selectedProfile.id,
                          assignedAt: new Date().toISOString().slice(0, 10),
                        });
                        setCollabUsername('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold"
                    >
                      Delegar en perfil
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Preview Modal reusing PublicProfileView */}
      {previewProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa pública del perfil"
          className="fixed inset-0 z-50 bg-[#121214]/80 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewProfile(null);
          }}
        >
          <div className="w-full max-w-[460px] h-[88dvh] bg-[#F7F7F8] rounded-[24px] overflow-hidden flex flex-col shadow-2xl border border-white/15">
            <PublicProfileView
              place={toPublicPreviewPlace(previewProfile)}
              activeProfileName="Vista previa Business"
              readAloudEnabled={false}
              isLiked={false}
              isSaved={false}
              reactions={loadReactionsState()}
              onToggleContentLike={() => {}}
              onBack={() => setPreviewProfile(null)}
              onToggleLike={() => onNotify('Vista previa comercial')}
              onToggleSave={() => onNotify('Vista previa comercial')}
              onOpenCompatibility={() => {}}
              onOpenComments={() => onNotify('Comentarios públicos disponibles en la app móvil')}
              onShare={() => onNotify('Vista previa local (D10 Business)')}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}
    </div>
  );
};
