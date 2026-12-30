import React from 'react';
import {
  BusinessMemberRole,
  BusinessOrganization,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { BusinessHeader } from './BusinessHeader';
import { BusinessSidebar } from './BusinessSidebar';
import { BusinessNavSection } from './businessTypes';

interface BusinessLayoutProps {
  activeNav: BusinessNavSection;
  sidebarOpen: boolean;
  organizations: BusinessOrganization[];
  activeOrganization: BusinessOrganization | null;
  usePersonalPremiumSpace: boolean;
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  activeRole: BusinessMemberRole;
  roleCapabilities: BusinessRoleCapabilities;
  permissions: PermissionsResolution;
  pendingEvidencesCount: number;
  showPrivateOperation?: boolean;
  userFullName: string;
  userAvatarUrl?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectNav: (nav: BusinessNavSection) => void;
  onSetSidebarOpen: (open: boolean) => void;
  onSelectOrganization: (orgId: string) => void;
  onTogglePersonalPremiumSpace: (usePersonal: boolean) => void;
  onCreateOrganization: (name: string, city: string) => void;
  onSelectProfile: (profileId: string) => void;
  onChangeDemoRole: (role: BusinessMemberRole) => void;
  onBackToPersonalProfile?: () => void;
  children: React.ReactNode;
}

export const BusinessLayout: React.FC<BusinessLayoutProps> = ({
  activeNav,
  sidebarOpen,
  organizations,
  activeOrganization,
  usePersonalPremiumSpace,
  profiles,
  activeProfile,
  activeRole,
  roleCapabilities,
  permissions,
  pendingEvidencesCount,
  showPrivateOperation = true,
  userFullName,
  userAvatarUrl,
  searchQuery,
  onSearchChange,
  onSelectNav,
  onSetSidebarOpen,
  onSelectOrganization,
  onTogglePersonalPremiumSpace,
  onCreateOrganization,
  onSelectProfile,
  onChangeDemoRole,
  onBackToPersonalProfile,
  children,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F7F8] text-[#121214] flex flex-col lg:flex-row">
      <BusinessSidebar
        activeNav={activeNav}
        sidebarOpen={sidebarOpen}
        profilesCount={profiles.filter((p) => !p.archived).length}
        pendingEvidencesCount={pendingEvidencesCount}
        showPrivateOperation={showPrivateOperation}
        permissions={permissions}
        roleCapabilities={roleCapabilities}
        onSelectNav={onSelectNav}
        onCloseMobile={() => onSetSidebarOpen(false)}
        onBackToPersonalProfile={onBackToPersonalProfile}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <BusinessHeader
          activeNav={activeNav}
          organizations={organizations}
          activeOrganization={activeOrganization}
          usePersonalPremiumSpace={usePersonalPremiumSpace}
          profiles={profiles}
          activeProfile={activeProfile}
          activeRole={activeRole}
          permissions={permissions}
          userFullName={userFullName}
          userAvatarUrl={userAvatarUrl}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          onOpenMobileSidebar={() => onSetSidebarOpen(true)}
          onSelectOrganization={onSelectOrganization}
          onTogglePersonalPremiumSpace={onTogglePersonalPremiumSpace}
          onCreateOrganization={onCreateOrganization}
          onSelectProfile={onSelectProfile}
          onChangeDemoRole={onChangeDemoRole}
          onNavigate={onSelectNav}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-[1360px] mx-auto flex flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
};
