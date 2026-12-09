import React, { useState } from 'react';
import { D10_IMAGES } from '../../data/diezd10Data';
import {
  BusinessMemberRole,
  BusinessOrganization,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { SmartImage } from '../SmartImage';
import { BUSINESS_NAV_LABELS, BUSINESS_ROLE_LABELS, BusinessNavSection } from './businessTypes';

interface BusinessHeaderProps {
  activeNav: BusinessNavSection;
  organizations: BusinessOrganization[];
  activeOrganization: BusinessOrganization | null;
  usePersonalPremiumSpace: boolean;
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  activeRole: BusinessMemberRole;
  permissions: PermissionsResolution;
  userFullName: string;
  userAvatarUrl?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenMobileSidebar: () => void;
  onSelectOrganization: (orgId: string) => void;
  onTogglePersonalPremiumSpace?: (usePersonal: boolean) => void;
  onCreateOrganization: (name: string, city: string) => void;
  onSelectProfile: (profileId: string) => void;
  onChangeDemoRole: (role: BusinessMemberRole) => void;
  onNavigate: (nav: BusinessNavSection) => void;
}

export const BusinessHeader: React.FC<BusinessHeaderProps> = ({
  activeNav,
  organizations,
  activeOrganization,
  usePersonalPremiumSpace,
  profiles,
  activeProfile,
  activeRole,
  permissions,
  userFullName,
  userAvatarUrl,
  searchQuery,
  onSearchChange,
  onOpenMobileSidebar,
  onSelectOrganization,
  onTogglePersonalPremiumSpace,
  onCreateOrganization,
  onSelectProfile,
  onChangeDemoRole,
  onNavigate,
}) => {
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgCity, setNewOrgCity] = useState('Guanajuato, Gto.');

  const orgProfiles = profiles.filter(
    (p) => !p.archived && (!activeOrganization || p.organizationId === activeOrganization.id)
  );

  return (
    <header className="sticky top-0 z-20 bg-[#F7F7F8]/95 backdrop-blur-md border-b border-[#EBEBEF] px-4 lg:px-8 py-3.5">
      <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile toggle + Page title + Org context */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 rounded-xl bg-white border border-[#EBEBEF] text-[#121214] hover:bg-gray-50"
            aria-label="Abrir menú lateral"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[20px] font-bold tracking-tight text-[#121214] leading-tight">
                {BUSINESS_NAV_LABELS[activeNav]}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  activeRole === 'owner'
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : activeRole === 'publisher'
                    ? 'bg-[#FFF0F1] text-[#BE1F23]'
                    : 'bg-[#F4F4F5] text-[#52525B]'
                }`}
              >
                Rol: {BUSINESS_ROLE_LABELS[activeRole]}
              </span>
            </div>
            <p className="text-[12px] text-[#52525B] truncate">
              {usePersonalPremiumSpace
                ? 'Espacio Personal Premium · Sin organización comercial requerida'
                : `${activeOrganization?.name || 'Organización'} · ${permissions.planLabel}`}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Organization Selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setNotifOpen(false);
                setOrgMenuOpen((v) => !v);
              }}
              className="flex items-center gap-2 bg-white border border-[#EBEBEF] hover:border-gray-300 rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#121214] shadow-sm"
            >
              <span className="material-symbols-outlined text-[16px] text-[#52525B]" aria-hidden="true">
                apartment
              </span>
              <span className="truncate max-w-[140px]">
                {usePersonalPremiumSpace
                  ? 'Personal Premium'
                  : activeOrganization?.name || 'Organización'}
              </span>
              <svg className="w-3.5 h-3.5 text-[#8E8E98]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {orgMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white border border-[#EBEBEF] rounded-2xl shadow-xl p-2 z-30 space-y-1.5">
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                  Espacios y organizaciones
                </div>

                {onTogglePersonalPremiumSpace && (
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePersonalPremiumSpace(true);
                      setOrgMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl text-[12.5px] flex items-center justify-between ${
                      usePersonalPremiumSpace
                        ? 'bg-[#FFF0F1] text-[#BE1F23] font-semibold'
                        : 'hover:bg-[#F7F7F8] text-[#121214]'
                    }`}
                  >
                    <span>Espacio Personal Premium</span>
                    {usePersonalPremiumSpace && <span className="w-2 h-2 rounded-full bg-[#FF4D5A]" />}
                  </button>
                )}

                {organizations.map((org) => {
                  const isCurrent = !usePersonalPremiumSpace && activeOrganization?.id === org.id;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => {
                        onTogglePersonalPremiumSpace?.(false);
                        onSelectOrganization(org.id);
                        setOrgMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-[12.5px] flex items-center justify-between ${
                        isCurrent
                          ? 'bg-[#FFF0F1] text-[#121214] font-semibold'
                          : 'hover:bg-[#F7F7F8] text-[#121214]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{org.name}</p>
                        <p className="text-[10.5px] text-[#5E5E66]">
                          {org.city} · Plan {org.planTier}
                        </p>
                      </div>
                      {isCurrent && <span className="w-2 h-2 rounded-full bg-[#FF4D5A] shrink-0" />}
                    </button>
                  );
                })}

                <div className="pt-1 border-t border-[#EBEBEF]">
                  {creatingOrg ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newOrgName.trim()) return;
                        onCreateOrganization(newOrgName.trim(), newOrgCity.trim() || 'Guanajuato, Gto.');
                        setNewOrgName('');
                        setCreatingOrg(false);
                        setOrgMenuOpen(false);
                      }}
                      className="p-1.5 space-y-1.5"
                    >
                      <input
                        type="text"
                        value={newOrgName}
                        onChange={(e) => setNewOrgName(e.target.value)}
                        placeholder="Nombre organización demo"
                        className="w-full rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                      />
                      <input
                        type="text"
                        value={newOrgCity}
                        onChange={(e) => setNewOrgCity(e.target.value)}
                        placeholder="Ciudad"
                        className="w-full rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-[12px]"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="submit"
                          className="flex-1 py-1.5 rounded-lg bg-[#121214] text-white text-[11.5px] font-semibold"
                        >
                          Crear org. demo
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreatingOrg(false)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F8] text-[11.5px] font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCreatingOrg(true)}
                      className="w-full text-left px-2.5 py-2 rounded-xl text-[12px] font-semibold text-[#BE1F23] hover:bg-[#FFF0F1]"
                    >
                      + Crear organización demo
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Active Commercial Profile Selector (only in organization mode) */}
          {!usePersonalPremiumSpace && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOrgMenuOpen(false);
                  setNotifOpen(false);
                  setProfileMenuOpen((o) => !o);
                }}
                className="flex items-center gap-2 bg-white border border-[#EBEBEF] hover:border-gray-300 rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#121214] shadow-sm"
              >
                <span className="w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                <span className="truncate max-w-[150px]">
                  {activeProfile ? `${activeProfile.name} · ${activeProfile.type}` : 'Seleccionar perfil'}
                </span>
                <svg className="w-3.5 h-3.5 text-[#8E8E98]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#EBEBEF] rounded-xl shadow-lg py-1.5 z-30">
                  <div className="px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                    Perfil comercial activo
                  </div>
                  {orgProfiles.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => {
                        onSelectProfile(prof.id);
                        setProfileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-[12.5px] font-medium text-[#121214] hover:bg-[#F7F7F8] flex items-center justify-between"
                    >
                      <span className="truncate">{prof.name} · {prof.type}</span>
                      {activeProfile?.id === prof.id && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D5A] shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Demo Role Switcher for local validation */}
          <select
            aria-label="Simular rol en organización"
            value={activeRole}
            onChange={(e) => onChangeDemoRole(e.target.value as BusinessMemberRole)}
            className="bg-white border border-[#EBEBEF] rounded-xl px-2.5 py-2 text-[12px] font-semibold text-[#121214] shadow-sm"
          >
            <option value="owner">Vista: Propietario</option>
            <option value="publisher">Vista: Publicador</option>
            <option value="lector">Vista: Lector</option>
          </select>

          {/* Search */}
          <div className="relative hidden xl:block">
            <svg
              className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filtrar perfiles o guiones..."
              className="w-[210px] bg-white border border-[#EBEBEF] rounded-xl pl-8 pr-3 py-2 text-[12.5px] text-[#121214] placeholder:text-[#8E8E98] focus:outline-none focus:border-[#FF4D5A] shadow-sm"
            />
          </div>

          {/* Plan Badge */}
          <button
            type="button"
            onClick={() => onNavigate('mi-plan')}
            className="hidden md:flex items-center gap-1.5 bg-[#FFF0F1] border border-[#FFD6D9] rounded-xl px-3 py-2 text-[12px] font-semibold text-[#FF4D5A]"
          >
            <span className="w-2 h-2 rounded-full bg-[#FF4D5A]" />
            <span>{permissions.planLabel}</span>
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOrgMenuOpen(false);
                setProfileMenuOpen(false);
                setNotifOpen((v) => !v);
              }}
              className="relative p-2 bg-white border border-[#EBEBEF] rounded-xl text-[#52525B] hover:text-[#121214] shadow-sm"
              aria-label="Notificaciones comerciales"
            >
              <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF4D5A]" />
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white border border-[#EBEBEF] rounded-2xl shadow-lg p-3 z-30">
                <p className="text-[12.5px] font-bold text-[#121214] pb-2 border-b border-[#EBEBEF]">
                  Notificaciones del espacio
                </p>
                <ul className="mt-2 space-y-2 text-[12px] text-[#52525B]">
                  <li className="p-2 rounded-lg bg-[#F7F7F8]">
                    Cuota disponible: {permissions.remaining.originalVideos} videos y {permissions.remaining.scripts} guiones.
                  </li>
                  <li className="p-2 rounded-lg bg-[#F7F7F8]">
                    Los roles y perfiles operan sobre almacenamiento local demostrativo.
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* Identity Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('configuracion')}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl hover:bg-white transition-colors"
          >
            <SmartImage
              src={userAvatarUrl || D10_IMAGES.avatar}
              alt={userFullName}
              className="w-8 h-8 rounded-full object-cover border border-[#EBEBEF]"
            />
            <span className="hidden xl:block text-[12.5px] font-semibold text-[#121214]">
              {userFullName.split(' ')[0]}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
