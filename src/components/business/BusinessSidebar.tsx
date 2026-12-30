import React from 'react';
import { BusinessRoleCapabilities } from '../../services/businessOrganizationsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { BusinessNavSection } from './businessTypes';

interface BusinessSidebarProps {
  activeNav: BusinessNavSection;
  sidebarOpen: boolean;
  profilesCount: number;
  pendingEvidencesCount: number;
  showPrivateOperation?: boolean;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  onSelectNav: (nav: BusinessNavSection) => void;
  onCloseMobile: () => void;
  onBackToPersonalProfile?: () => void;
}

export const BusinessSidebar: React.FC<BusinessSidebarProps> = ({
  activeNav,
  sidebarOpen,
  profilesCount,
  pendingEvidencesCount,
  showPrivateOperation = true,
  permissions,
  roleCapabilities,
  onSelectNav,
  onCloseMobile,
  onBackToPersonalProfile,
}) => {
  const navLinkClass = (id: BusinessNavSection) =>
    activeNav === id
      ? 'nav-active-pill flex items-center justify-between px-3.5 py-2.5 rounded-r-xl text-[14px] font-semibold text-white w-full text-left'
      : 'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[14px] font-medium text-white/70 hover:text-white hover:bg-[#1C1C20] transition-colors w-full text-left';

  const { limits, consumption } = permissions;
  const videoPct =
    limits.maxOriginalVideosPerMonth > 0
      ? Math.min(
          100,
          Math.round((consumption.originalVideosCount / limits.maxOriginalVideosPerMonth) * 100)
        )
      : 0;

  const canShowAssistant =
    permissions.permissions.canAdminPrivateAssistants || roleCapabilities.canConsultAssistant;
  const canShowEvidences =
    roleCapabilities.canManageEvidences || permissions.context.type === 'organization';

  const items: Array<{
    id: BusinessNavSection;
    label: string;
    visible: boolean;
    badge?: string | number;
    dot?: boolean;
    dividerBefore?: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'inicio',
      label: 'Inicio',
      visible: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      ),
    },
    {
      id: 'mis-perfiles',
      label: 'Mis perfiles',
      visible: permissions.context.type === 'organization',
      badge: profilesCount,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'videos',
      label: 'Videos',
      visible: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
          <rect x="2" y="6" width="14" height="12" rx="2" />
        </svg>
      ),
    },
    {
      id: 'publicaciones',
      label: 'Publicaciones',
      visible: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="m22 2-7 20-4-9-9-4Z" />
          <path d="M22 2 11 13" />
        </svg>
      ),
    },
    {
      id: 'speech',
      label: 'Speech',
      visible: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M8 10h8" />
          <path d="M8 14h4" />
        </svg>
      ),
    },
    {
      id: 'asistente',
      label: 'Asistente',
      visible: canShowAssistant,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M12 8V4H8" />
          <rect width="16" height="12" x="4" y="8" rx="2" />
          <path d="M2 14h2" />
          <path d="M20 14h2" />
          <path d="M15 13v2" />
          <path d="M9 13v2" />
        </svg>
      ),
    },
    {
      id: 'evidencias',
      label: 'Evidencias',
      visible: canShowEvidences,
      dot: pendingEvidencesCount > 0,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
          <path d="M14 2v4a2 2 0 0 0 2 2h4" />
          <path d="m9 15 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'resultados',
      label: 'Resultados',
      visible: permissions.permissions.canViewBusinessResults,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M3 3v18h18" />
          <path d="M18 17V9" />
          <path d="M13 17V5" />
          <path d="M8 17v-3" />
        </svg>
      ),
    },
    {
      id: 'operacion-privada',
      label: 'Operación privada',
      visible: showPrivateOperation,
      dividerBefore: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'mi-plan',
      label: 'Mi plan',
      visible: true,
      dividerBefore: !showPrivateOperation,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <rect width="20" height="14" x="2" y="5" rx="2" />
          <line x1="2" x2="22" y1="10" y2="10" />
        </svg>
      ),
    },
    {
      id: 'configuracion',
      label: 'Configuración',
      visible: true,
      icon: (
        <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ),
    },
  ];

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#121214]/50 z-30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 w-[260px] shrink-0 min-h-screen bg-[#121214] text-white flex flex-col justify-between border-r border-[#242429] transform transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 flex flex-col gap-5">
          {/* Brand Header */}
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2.5">
              <span className="text-[26px] font-extrabold tracking-tight leading-none text-white">
                D<span className="text-[#FF4D5A]">10</span>
              </span>
              <span className="text-[11px] font-semibold tracking-wider uppercase text-white/60 bg-white/10 px-2 py-0.5 rounded-full">
                Business
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-[#1C1C20]"
              aria-label="Cerrar menú lateral"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          {/* 9-item Canonical Business Menu */}
          <nav aria-label="Navegación principal D10 Business" className="flex flex-col gap-1">
            {items
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeNav === item.id;
                return (
                  <React.Fragment key={item.id}>
                    {item.dividerBefore && <div className="my-2 border-t border-[#242429]" />}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNav(item.id);
                        onCloseMobile();
                      }}
                      className={navLinkClass(item.id)}
                    >
                      <span className="flex items-center gap-3">
                        <span className={active ? 'text-[#FF4D5A]' : ''}>{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span className="text-[11px] font-semibold text-white/50 tabular-nums">
                          {item.badge}
                        </span>
                      )}
                      {item.dot && (
                        <span className="w-2 h-2 rounded-full bg-[#FF4D5A]" aria-label="Pendiente" />
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
          </nav>
        </div>

        {/* Bottom Quota Summary & Return to Personal Profile */}
        <div className="p-4 space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#1C1C20] border border-[#242429]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[12px] font-semibold text-white truncate">
                {permissions.planLabel}
              </span>
              <span className="text-[11px] font-semibold text-[#FF4D5A] tabular-nums">
                {videoPct}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mb-2">
              <div className="h-full bg-[#FF4D5A] rounded-full" style={{ width: `${videoPct}%` }} />
            </div>
            <p className="text-[11px] text-white/60 leading-snug">
              {permissions.remaining.originalVideos}/{limits.maxOriginalVideosPerMonth} originales disp. ·{' '}
              {permissions.remaining.scripts} guiones
            </p>
          </div>

          {onBackToPersonalProfile && (
            <button
              type="button"
              onClick={onBackToPersonalProfile}
              className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Volver a Mi perfil</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
