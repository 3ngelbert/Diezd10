import {
  DISCOVERY_PLACES,
  DiscoveryPlace,
  INITIAL_BUSINESS_PROFILES,
} from '../data/diezd10Data';
import { PlanTier } from './permissionsQuotaService';

export type BusinessMemberRole = 'owner' | 'publisher' | 'lector';

export type BusinessVerificationStatus = 'Pendiente' | 'En revisión' | 'Verificado';

export interface BusinessBranch {
  id: string;
  name: string;
  address: string;
  city: string;
  hours?: string;
}

export interface BusinessCollaborator {
  id: string;
  username: string;
  displayName: string;
  role: BusinessMemberRole;
  scope: 'organization' | 'profile';
  profileId?: string;
  assignedAt: string;
}

export interface ManagedCommercialProfile {
  id: string;
  organizationId: string;
  linkedCatalogPlaceId?: string;
  name: string;
  type: 'Negocio' | 'Evento' | 'Ruta' | 'Tour' | 'Blog' | 'Servicio';
  verificationStatus: BusinessVerificationStatus;
  archived: boolean;
  city: string;
  address: string;
  shortDesc: string;
  fullDesc: string;
  hours: string | null;
  accessInfo: string;
  accessConfirmed: boolean;
  terrain: string;
  accessibility: string;
  phone: string | null;
  priceRange: string | null;
  branches: BusinessBranch[];
  demoViews: number;
  demoCompatibilityAvg: number;
  updatedAt: string;
}

export interface BusinessOrganization {
  id: string;
  name: string;
  city: string;
  planTier: PlanTier;
  contactWhatsApp: string;
  collaborators: BusinessCollaborator[];
  createdAt: string;
}

export interface BusinessEvidenceRecord {
  id: string;
  organizationId: string;
  profileId: string;
  profileName: string;
  category:
    | 'Acceso físico'
    | 'Sanitario'
    | 'Menú / formato accesible'
    | 'Señalización'
    | 'Horario y datos'
    | 'Documentación de titularidad';
  note: string;
  fileName?: string;
  mediaBlobKey?: string;
  reviewStatus: 'Guardada localmente' | 'En revisión' | 'Verificada';
  createdAt: string;
}

export interface BusinessStateSnapshot {
  organizations: BusinessOrganization[];
  activeOrganizationId: string;
  profiles: ManagedCommercialProfile[];
  activeProfileId: string;
  evidences: BusinessEvidenceRecord[];
}

export interface BusinessRoleCapabilities {
  role: BusinessMemberRole;
  canView: boolean;
  canCreateOrEditProfiles: boolean;
  canCreateOrUploadMedia: boolean;
  canPublishMedia: boolean;
  canManageEvidences: boolean;
  canConsultAssistant: boolean;
  canAdminAssistant: boolean;
  canManageCollaboratorsAndSettings: boolean;
  canManagePlan: boolean;
}

const BUSINESS_STATE_KEY = 'd10_business_workspace_v2';

function buildInitialState(): BusinessStateSnapshot {
  const defaultProfiles: ManagedCommercialProfile[] = INITIAL_BUSINESS_PROFILES.map((bp) => {
    const matchedCatalog = DISCOVERY_PLACES.find(
      (p) => p.title.toLowerCase() === bp.name.toLowerCase() || p.id === bp.id
    );
    return {
      id: bp.id,
      organizationId: 'org-gto-demo',
      linkedCatalogPlaceId: matchedCatalog?.id,
      name: bp.name,
      type: bp.type,
      verificationStatus:
        bp.status === 'Verificado'
          ? 'Verificado'
          : bp.status === 'En revisión'
          ? 'En revisión'
          : 'Pendiente',
      archived: false,
      city: matchedCatalog?.city || 'Guanajuato, México',
      address: matchedCatalog?.address || 'Zona Centro, Guanajuato, Gto.',
      shortDesc:
        matchedCatalog?.shortDesc || `Perfil comercial de ${bp.name} administrado en D10 Business.`,
      fullDesc:
        matchedCatalog?.fullDesc || `Información pública del perfil ${bp.name} en Diezd10.`,
      hours: matchedCatalog?.characteristics.hours || 'Martes a domingo, 09:00 a 20:00 h',
      accessInfo:
        matchedCatalog?.characteristics.accessInfo || 'Acceso en planta baja pendiente de detalle.',
      accessConfirmed: Boolean(matchedCatalog?.characteristics.accessConfirmed),
      terrain: matchedCatalog?.characteristics.terrain || 'Empedrado y loseta nivelada.',
      accessibility:
        matchedCatalog?.characteristics.accessibility ||
        'Información de accesibilidad en actualización.',
      phone: matchedCatalog?.characteristics.phone ?? null,
      priceRange: matchedCatalog?.characteristics.priceRange ?? null,
      branches: [
        {
          id: `br-${bp.id}-1`,
          name: 'Sede principal',
          address: matchedCatalog?.address || 'Zona Centro, Guanajuato, Gto.',
          city: matchedCatalog?.city || 'Guanajuato, Gto.',
          hours: matchedCatalog?.characteristics.hours || undefined,
        },
      ],
      demoViews: bp.views,
      demoCompatibilityAvg: bp.compatibilityAvg,
      updatedAt: bp.updatedAt,
    };
  });

  return {
    organizations: [
      {
        id: 'org-gto-demo',
        name: 'Anfitrión Guanajuato Centro',
        city: 'Guanajuato, Gto.',
        planTier: 'growth',
        contactWhatsApp: '+52 473 000 0000',
        collaborators: [
          {
            id: 'col-owner',
            username: 'tu.usuario',
            displayName: 'Tú (Propietario)',
            role: 'owner',
            scope: 'organization',
            assignedAt: '2026-12-01',
          },
          {
            id: 'col-elena',
            username: 'elena.gto',
            displayName: 'Elena Martínez',
            role: 'publisher',
            scope: 'profile',
            profileId: 'bp-1',
            assignedAt: '2026-12-05',
          },
          {
            id: 'col-carlos',
            username: 'carlos.bajio',
            displayName: 'Carlos Navarro',
            role: 'lector',
            scope: 'organization',
            assignedAt: '2026-12-06',
          },
        ],
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    activeOrganizationId: 'org-gto-demo',
    profiles: defaultProfiles,
    activeProfileId: defaultProfiles[0]?.id || 'bp-1',
    evidences: [
      {
        id: 'bev-1',
        organizationId: 'org-gto-demo',
        profileId: 'bp-1',
        profileName: 'Café San Roque',
        category: 'Menú / formato accesible',
        note: 'Carta en braille verificada en barra y terraza exterior sin escalones.',
        reviewStatus: 'Verificada',
        createdAt: '2026-12-07T11:00:00.000Z',
      },
    ],
  };
}

export function loadBusinessState(): BusinessStateSnapshot {
  try {
    const raw = localStorage.getItem(BUSINESS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BusinessStateSnapshot>;
      if (
        Array.isArray(parsed.organizations) &&
        parsed.organizations.length > 0 &&
        Array.isArray(parsed.profiles)
      ) {
        return {
          organizations: parsed.organizations,
          activeOrganizationId:
            parsed.activeOrganizationId || parsed.organizations[0].id,
          profiles: parsed.profiles,
          activeProfileId: parsed.activeProfileId || parsed.profiles[0]?.id || '',
          evidences: Array.isArray(parsed.evidences) ? parsed.evidences : [],
        };
      }
    }
  } catch {
    // ignore
  }
  return buildInitialState();
}

export function saveBusinessState(snapshot: BusinessStateSnapshot): void {
  try {
    localStorage.setItem(BUSINESS_STATE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

export function resolveBusinessRolePermissions(
  role: BusinessMemberRole
): BusinessRoleCapabilities {
  if (role === 'owner') {
    return {
      role,
      canView: true,
      canCreateOrEditProfiles: true,
      canCreateOrUploadMedia: true,
      canPublishMedia: true,
      canManageEvidences: true,
      canConsultAssistant: true,
      canAdminAssistant: true,
      canManageCollaboratorsAndSettings: true,
      canManagePlan: true,
    };
  }
  if (role === 'publisher') {
    return {
      role,
      canView: true,
      canCreateOrEditProfiles: true,
      canCreateOrUploadMedia: true,
      canPublishMedia: true,
      canManageEvidences: true,
      canConsultAssistant: true,
      canAdminAssistant: false,
      canManageCollaboratorsAndSettings: false,
      canManagePlan: false,
    };
  }
  // lector
  return {
    role: 'lector',
    canView: true,
    canCreateOrEditProfiles: false,
    canCreateOrUploadMedia: false,
    canPublishMedia: false,
    canManageEvidences: false,
    canConsultAssistant: true,
    canAdminAssistant: false,
    canManageCollaboratorsAndSettings: false,
    canManagePlan: false,
  };
}

export function toPublicPreviewPlace(profile: ManagedCommercialProfile): DiscoveryPlace {
  const baseCatalog = profile.linkedCatalogPlaceId
    ? DISCOVERY_PLACES.find((p) => p.id === profile.linkedCatalogPlaceId)
    : undefined;
  return {
    id: profile.linkedCatalogPlaceId || profile.id,
    title: profile.name,
    categoryLabel: `${profile.type} · ${profile.city}`,
    filterCategories: baseCatalog?.filterCategories || ['Negocios', 'Lugares'],
    city: profile.city,
    address: profile.address,
    googleMapsUrl: baseCatalog?.googleMapsUrl,
    tags: baseCatalog?.tags || [profile.type.toLowerCase(), 'guanajuato'],
    shortDesc: profile.shortDesc,
    fullDesc: profile.fullDesc,
    creatorHandle: baseCatalog?.creatorHandle || '@d10business',
    creatorCaption: profile.shortDesc,
    duration: baseCatalog?.duration || '1:00',
    score: profile.demoCompatibilityAvg,
    likes: baseCatalog?.likes || 420,
    likesDisplay: baseCatalog?.likesDisplay || '420',
    isDemoMetrics: true,
    image:
      baseCatalog?.image ||
      'https://lh3.googleusercontent.com/aida/ALJJyrD9MGG7uDKupAuzCG7MRXNjmqpi5cJamzT-e9ppQLDSEoo20zb9-oBMHb6vXbD2fwPVjdJHy-iOn5XRkYwDKOZB64fqu6LaMy5D1qhLaV-ko_7WwmBS3sjNcrtxfarA2lSHaydwSfGJJVsseOvrO5EYWdZCLhSo5HSIHaFf87NiB1pZwi0mIVeZ5QtpDfLBwx06AaErQA2CNOlOZ-xFUxhuzc4ggQa366sqJZgNl1ezOGYl82ibFxt1YNJEgTuiVeVkdlU',
    video: baseCatalog?.video || { provider: 'none' },
    accessBadge: {
      label: profile.accessConfirmed ? 'Acceso confirmado' : 'Información pendiente',
      confirmed: profile.accessConfirmed,
    },
    distintivoSubtitle: `${profile.type} · Vista previa comercial`,
    reasons: baseCatalog?.reasons || [
      'Perfil administrado desde D10 Business con vista pública sincronizada localmente.',
    ],
    unconfirmedItems: profile.accessConfirmed
      ? []
      : ['Algunos datos de accesibilidad u horario siguen marcados como pendientes de verificación.'],
    characteristics: {
      location: profile.address,
      placeType: `${profile.type} · Perfil comercial`,
      accessInfo: profile.accessInfo,
      accessConfirmed: profile.accessConfirmed,
      hours: profile.hours,
      terrain: profile.terrain,
      accessibility: profile.accessibility,
      phone: profile.phone,
      priceRange: profile.priceRange,
    },
    relatedVideos: baseCatalog?.relatedVideos || [],
  };
}
