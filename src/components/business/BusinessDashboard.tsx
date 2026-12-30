import React, { useEffect, useMemo, useRef, useState } from 'react';
import { D10_IMAGES } from '../../data/diezd10Data';
import {
  BusinessCollaborator,
  BusinessEvidenceRecord,
  BusinessMemberRole,
  BusinessOrganization,
  loadBusinessState,
  ManagedCommercialProfile,
  resolveBusinessRolePermissions,
  saveBusinessState,
} from '../../services/businessOrganizationsService';
import {
  getEffectiveEntitlements,
  loadStudioDemoPreviewState,
  PlanTier,
  StudioDemoPreviewState,
} from '../../services/permissionsQuotaService';
import { loadVisitorSession, VisitorSessionSnapshot } from '../../services/visitorAuthService';
import { PrivateBusinessPanel } from './PrivateBusinessPanel';
import { getIntegrationCapabilities,type IntegrationCapabilities } from '../../services/privateIntegrationService';
import { BusinessAssistantView } from './BusinessAssistantView';
import { BusinessEvidencesView } from './BusinessEvidencesView';
import { BusinessLayout } from './BusinessLayout';
import { BusinessOverviewView } from './BusinessOverviewView';
import { BusinessPlanView } from './BusinessPlanView';
import { BusinessProfilesView } from './BusinessProfilesView';
import { BusinessResultsView } from './BusinessResultsView';
import { BusinessSettingsView } from './BusinessSettingsView';
import { BusinessSpeechView } from './BusinessSpeechView';
import { BusinessNavSection } from './businessTypes';
import { BusinessPublicationsView } from './BusinessPublicationsView';
import { BusinessVideosView } from './BusinessVideosView';

interface BusinessDashboardProps {
  visitorSession?: VisitorSessionSnapshot;
  demoPreview?: StudioDemoPreviewState;
  onBackToPersonalProfile?: () => void;
  onNotify?: (msg: string) => void;
}

export const BusinessDashboard: React.FC<BusinessDashboardProps> = ({
  visitorSession: propVisitorSession,
  demoPreview: propDemoPreview,
  onBackToPersonalProfile,
  onNotify,
}) => {
  const visitorSession = useMemo(
    () => propVisitorSession ?? loadVisitorSession(),
    [propVisitorSession]
  );
  const demoPreview = useMemo(
    () => propDemoPreview ?? loadStudioDemoPreviewState(),
    [propDemoPreview]
  );

  const [privateCapabilities,setPrivateCapabilities]=useState<IntegrationCapabilities|null>(null);
  useEffect(()=>{let live=true;void getIntegrationCapabilities().then(r=>{if(live&&r.ok&&r.data)setPrivateCapabilities(r.data)});return()=>{live=false}},[visitorSession]);
  const [bizState, setBizState] = useState(() => loadBusinessState());
  const [activeNav, setActiveNav] = useState<BusinessNavSection>('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRole, setActiveRole] = useState<BusinessMemberRole>('owner');
  const [usePersonalPremiumSpace, setUsePersonalPremiumSpace] = useState(false);
  const [quotaVersion, setQuotaVersion] = useState(0);
  const [localToast, setLocalToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveBusinessState(bizState);
  }, [bizState]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const notify = (msg: string) => {
    if (onNotify) {
      onNotify(msg);
      return;
    }
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setLocalToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setLocalToast(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  const activeOrganization = useMemo(
    () =>
      bizState.organizations.find((o) => o.id === bizState.activeOrganizationId) ||
      bizState.organizations[0] ||
      null,
    [bizState.organizations, bizState.activeOrganizationId]
  );

  const orgProfiles = useMemo(() => {
    if (!activeOrganization) return bizState.profiles;
    return bizState.profiles.filter((p) => p.organizationId === activeOrganization.id);
  }, [bizState.profiles, activeOrganization]);

  const activeProfile = useMemo(
    () =>
      orgProfiles.find((p) => p.id === bizState.activeProfileId && !p.archived) ||
      orgProfiles.find((p) => !p.archived) ||
      orgProfiles[0] ||
      null,
    [orgProfiles, bizState.activeProfileId]
  );

  const orgEvidences = useMemo(() => {
    if (!activeOrganization) return bizState.evidences;
    return bizState.evidences.filter((e) => e.organizationId === activeOrganization.id);
  }, [bizState.evidences, activeOrganization]);

  const pendingEvidencesCount = useMemo(
    () =>
      orgEvidences.filter(
        (ev) => ev.reviewStatus === 'Guardada localmente' || ev.reviewStatus === 'En revisión'
      ).length,
    [orgEvidences]
  );

  const roleCapabilities = useMemo(
    () => resolveBusinessRolePermissions(activeRole),
    [activeRole]
  );

  const userFullName = visitorSession.user?.fullName || 'Anfitrión Demo D10';
  const currentUsername = visitorSession.user?.username || 'tu.usuario';
  const userAvatarUrl = visitorSession.user?.avatarUrl || D10_IMAGES.avatar;

  const permissions = useMemo(() => {
    void quotaVersion;
    if (usePersonalPremiumSpace) {
      const personalId = visitorSession.user?.id || 'guest-demo';
      return getEffectiveEntitlements({
        isRegistered: true,
        identityLabel: userFullName,
        context: {
          type: 'personal',
          spaceId: `personal-${personalId}`,
          spaceLabel: 'Espacio Personal Premium',
          ownerUserId: personalId,
        },
        plan: 'personal_premium',
        demoPreview: undefined,
      });
    }

    const orgId = activeOrganization?.id || 'org-gto-demo';
    return getEffectiveEntitlements({
      isRegistered: true,
      identityLabel: userFullName,
      context: {
        type: 'organization',
        spaceId: `org-${orgId}`,
        spaceLabel: activeOrganization?.name || 'Organización D10',
        organizationId: orgId,
      },
      plan: activeOrganization?.planTier || 'growth',
      demoPreview: demoPreview.enabled ? demoPreview : undefined,
    });
  }, [
    quotaVersion,
    usePersonalPremiumSpace,
    visitorSession.user?.id,
    userFullName,
    activeOrganization,
    demoPreview,
  ]);

  // Fallback seguro si un rol o plan oculta el módulo actualmente abierto
  useEffect(() => {
    if (activeNav === 'mi-plan' && !roleCapabilities.canManagePlan) {
      setActiveNav('inicio');
      notify('Sección "Mi plan" restringida al rol Propietario.');
    }
  }, [activeNav, roleCapabilities.canManagePlan]);

  const handleSelectOrganization = (orgId: string) => {
    const firstProf = bizState.profiles.find(
      (p) => p.organizationId === orgId && !p.archived
    );
    setBizState((prev) => ({
      ...prev,
      activeOrganizationId: orgId,
      activeProfileId: firstProf?.id || prev.activeProfileId,
    }));
    setSearchQuery('');
  };

  const handleCreateOrganization = (name: string, city: string) => {
    const newOrgId = `org-${Date.now()}`;
    const newOrg: BusinessOrganization = {
      id: newOrgId,
      name: name.trim(),
      city: city.trim() || 'Guanajuato, Gto.',
      planTier: 'free',
      contactWhatsApp: visitorSession.user?.whatsappNumber || '+52 473 000 0000',
      collaborators: [
        {
          id: 'col-owner',
          username: currentUsername,
          displayName: `${userFullName} (Propietario)`,
          role: 'owner',
          scope: 'organization',
          assignedAt: new Date().toISOString().slice(0, 10),
        },
      ],
      createdAt: new Date().toISOString(),
    };
    setBizState((prev) => ({
      ...prev,
      organizations: [newOrg, ...prev.organizations],
      activeOrganizationId: newOrgId,
    }));
    notify(`Organización "${newOrg.name}" creada con plan Business Free.`);
  };

  const handleSaveProfile = (profile: ManagedCommercialProfile) => {
    setBizState((prev) => {
      const exists = prev.profiles.some((p) => p.id === profile.id);
      const profiles = exists
        ? prev.profiles.map((p) => (p.id === profile.id ? profile : p))
        : [profile, ...prev.profiles];
      return {
        ...prev,
        profiles,
        activeProfileId: profile.archived ? prev.activeProfileId : profile.id,
      };
    });
  };

  const handleAssignCollaborator = (collab: BusinessCollaborator) => {
    if (!activeOrganization) return;
    setBizState((prev) => ({
      ...prev,
      organizations: prev.organizations.map((org) =>
        org.id === activeOrganization.id
          ? { ...org, collaborators: [...org.collaborators, collab] }
          : org
      ),
    }));
  };

  const handleUpdateCollaboratorRole = (collabId: string, role: BusinessMemberRole) => {
    if (!activeOrganization) return;
    setBizState((prev) => ({
      ...prev,
      organizations: prev.organizations.map((org) =>
        org.id === activeOrganization.id
          ? {
              ...org,
              collaborators: org.collaborators.map((c) =>
                c.id === collabId ? { ...c, role } : c
              ),
            }
          : org
      ),
    }));
  };

  const handleRemoveCollaborator = (collabId: string) => {
    if (!activeOrganization) return;
    setBizState((prev) => ({
      ...prev,
      organizations: prev.organizations.map((org) =>
        org.id === activeOrganization.id
          ? {
              ...org,
              collaborators: org.collaborators.filter((c) => c.id !== collabId),
            }
          : org
      ),
    }));
  };

  const handleUpdateOrganization = (patch: Partial<BusinessOrganization>) => {
    if (!activeOrganization) return;
    setBizState((prev) => ({
      ...prev,
      organizations: prev.organizations.map((org) =>
        org.id === activeOrganization.id ? { ...org, ...patch } : org
      ),
    }));
  };

  const handleAddEvidence = (evidence: BusinessEvidenceRecord) => {
    setBizState((prev) => ({
      ...prev,
      evidences: [evidence, ...prev.evidences],
    }));
  };

  const handleUpdateEvidence = (
    evidenceId: string,
    patch: Partial<BusinessEvidenceRecord>
  ) => {
    setBizState((prev) => ({
      ...prev,
      evidences: prev.evidences.map((ev) =>
        ev.id === evidenceId ? { ...ev, ...patch } : ev
      ),
    }));
  };

  const fallbackPrivateCapabilities: IntegrationCapabilities = privateCapabilities || {
    contractVersion: 1,
    privatePreview: true,
    rag: true,
    business: true,
    knowledge: true,
    stripeTest: true,
    adminImport: false,
    speechQueue: true,
    publishQueue: true,
    pub02Upload: true,
    brandLogo: true,
    brandCards: true,
    voiceQueue: true,
    voices: { es: ['alloy', 'nova'], en: ['alloy', 'nova'] },
  };

  return (
    <>
      <BusinessLayout
        activeNav={activeNav}
        sidebarOpen={sidebarOpen}
        organizations={bizState.organizations}
        activeOrganization={activeOrganization}
        usePersonalPremiumSpace={usePersonalPremiumSpace}
        profiles={orgProfiles}
        activeProfile={activeProfile}
        activeRole={activeRole}
        roleCapabilities={roleCapabilities}
        permissions={permissions}
        pendingEvidencesCount={pendingEvidencesCount}
        showPrivateOperation={Boolean(privateCapabilities?.business || roleCapabilities.canManagePlan)}
        userFullName={userFullName}
        userAvatarUrl={userAvatarUrl}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectNav={setActiveNav}
        onSetSidebarOpen={setSidebarOpen}
        onSelectOrganization={handleSelectOrganization}
        onTogglePersonalPremiumSpace={(val) => {
          setUsePersonalPremiumSpace(val);
          setQuotaVersion((v) => v + 1);
        }}
        onCreateOrganization={handleCreateOrganization}
        onSelectProfile={(profileId) =>
          setBizState((prev) => ({ ...prev, activeProfileId: profileId }))
        }
        onChangeDemoRole={(nextRole) => {
          setActiveRole(nextRole);
          notify(`Vista previa de permisos cambiada a rol: ${nextRole}`);
        }}
        onBackToPersonalProfile={onBackToPersonalProfile}
      >
        {activeNav === 'inicio' && (
          <BusinessOverviewView
            organization={activeOrganization}
            profiles={orgProfiles}
            activeProfile={activeProfile}
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            pendingEvidencesCount={pendingEvidencesCount}
            searchQuery={searchQuery}
            onNavigate={setActiveNav}
            onSelectProfile={(profileId) =>
              setBizState((prev) => ({ ...prev, activeProfileId: profileId }))
            }
          />
        )}

        {activeNav === 'mis-perfiles' && (
          <BusinessProfilesView
            organization={activeOrganization}
            profiles={orgProfiles}
            activeProfileId={activeProfile?.id || ''}
            roleCapabilities={roleCapabilities}
            searchQuery={searchQuery}
            onSelectProfile={(profileId) =>
              setBizState((prev) => ({ ...prev, activeProfileId: profileId }))
            }
            onSaveProfile={handleSaveProfile}
            onAssignCollaborator={handleAssignCollaborator}
            onRemoveCollaborator={handleRemoveCollaborator}
            onNotify={notify}
          />
        )}

        {activeNav === 'videos' && (
          <BusinessVideosView
            profiles={orgProfiles}
            activeProfile={activeProfile}
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            onQuotaUpdated={() => setQuotaVersion((v) => v + 1)}
            onNotify={notify}
          />
        )}

        {activeNav === 'publicaciones' && (
          <BusinessPublicationsView
            organization={activeOrganization}
            profiles={orgProfiles}
            activeProfile={activeProfile}
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            onNavigateToVideos={() => setActiveNav('videos')}
            onNotify={notify}
          />
        )}

        {activeNav === 'speech' && (
          <BusinessSpeechView
            profiles={orgProfiles}
            activeProfile={activeProfile}
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            onQuotaUpdated={() => setQuotaVersion((v) => v + 1)}
            onNotify={notify}
          />
        )}

        {activeNav === 'asistente' && (
          <BusinessAssistantView
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            currentUsername={currentUsername}
            onQuotaUpdated={() => setQuotaVersion((v) => v + 1)}
            onNotify={notify}
          />
        )}

        {activeNav === 'evidencias' && (
          <BusinessEvidencesView
            organizationId={activeOrganization?.id || 'org-gto-demo'}
            profiles={orgProfiles}
            activeProfile={activeProfile}
            evidences={orgEvidences}
            roleCapabilities={roleCapabilities}
            searchQuery={searchQuery}
            onAddEvidence={handleAddEvidence}
            onUpdateEvidence={handleUpdateEvidence}
            onNotify={notify}
          />
        )}

        {activeNav === 'resultados' && (
          <BusinessResultsView
            organizations={bizState.organizations}
            activeOrganization={activeOrganization}
            profiles={orgProfiles}
            permissions={permissions}
            searchQuery={searchQuery}
          />
        )}

        {activeNav === 'operacion-privada' && (
          <PrivateBusinessPanel
            capabilities={fallbackPrivateCapabilities}
            onBack={() => setActiveNav('inicio')}
          />
        )}

        {activeNav === 'mi-plan' && (
          <BusinessPlanView
            organization={activeOrganization}
            permissions={permissions}
            roleCapabilities={roleCapabilities}
            usePersonalPremiumSpace={usePersonalPremiumSpace}
            onChangeOrganizationPlan={(tier: PlanTier) => {
              handleUpdateOrganization({ planTier: tier });
              setQuotaVersion((v) => v + 1);
            }}
            onTogglePersonalPremiumSpace={(val) => {
              setUsePersonalPremiumSpace(val);
              setQuotaVersion((v) => v + 1);
            }}
            onNotify={notify}
          />
        )}

        {activeNav === 'configuracion' && (
          <BusinessSettingsView
            organization={activeOrganization}
            profiles={orgProfiles}
            roleCapabilities={roleCapabilities}
            onUpdateOrganization={handleUpdateOrganization}
            onAddCollaborator={handleAssignCollaborator}
            onUpdateCollaboratorRole={handleUpdateCollaboratorRole}
            onRemoveCollaborator={handleRemoveCollaborator}
            onNotify={notify}
          />
        )}
      </BusinessLayout>

      {localToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#121214] text-white text-[12.5px] font-medium border border-white/15 shadow-lg"
        >
          {localToast}
        </div>
      )}
    </>
  );
};
