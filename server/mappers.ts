export interface ReviewVideoCatalogItem {
  id: string;
  placeName: string;
  municipality: string;
  youtubeId: string;
  youtubeUrl: string;
}

/**
 * Catálogo de los 15 videos iniciales en estado borrador en Supabase (§26)
 * para verificación técnica de reproducción en ?test_videos=1.
 * La disponibilidad técnica no otorga derechos editoriales de publicación.
 */
export const INITIAL_REVIEW_VIDEO_CATALOG: ReviewVideoCatalogItem[] = [
  {
    id: 'draft-amatxi',
    placeName: 'Amatxi Cocina Auténtica',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'DBRVZoaBVkw',
    youtubeUrl: 'https://www.youtube.com/watch?v=DBRVZoaBVkw',
  },
  {
    id: 'draft-calle-subterranea',
    placeName: 'Calle Subterránea Miguel Hidalgo',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'uiSO_Tp2dNM',
    youtubeUrl: 'https://www.youtube.com/watch?v=uiSO_Tp2dNM',
  },
  {
    id: 'draft-casa-mercedes',
    placeName: 'Casa Mercedes',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'rQE1R1DkdRY',
    youtubeUrl: 'https://www.youtube.com/watch?v=rQE1R1DkdRY',
  },
  {
    id: 'draft-cerro-bufa',
    placeName: 'Cerro de la Bufa',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'Jof_YYxpG4I',
    youtubeUrl: 'https://www.youtube.com/watch?v=Jof_YYxpG4I',
  },
  {
    id: 'draft-guanajuato-grill',
    placeName: 'Guanajuato Grill',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'Koo6uTAVX9M',
    youtubeUrl: 'https://www.youtube.com/watch?v=Koo6uTAVX9M',
  },
  {
    id: 'draft-mercado-hidalgo',
    placeName: 'Mercado Hidalgo',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'VIao_MGbs6s',
    youtubeUrl: 'https://www.youtube.com/watch?v=VIao_MGbs6s',
  },
  {
    id: 'draft-monumento-pipila',
    placeName: 'Monumento al Pípila',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'jiv4wb5axBo',
    youtubeUrl: 'https://www.youtube.com/watch?v=jiv4wb5axBo',
  },
  {
    id: 'draft-momias',
    placeName: 'Museo de las Momias de Guanajuato',
    municipality: 'Guanajuato, Gto.',
    youtubeId: '5JMNmQv_oHA',
    youtubeUrl: 'https://www.youtube.com/watch?v=5JMNmQv_oHA',
  },
  {
    id: 'draft-quijote',
    placeName: 'Museo Iconográfico del Quijote',
    municipality: 'Guanajuato, Gto.',
    youtubeId: '751W7UmLnpc',
    youtubeUrl: 'https://www.youtube.com/watch?v=751W7UmLnpc',
  },
  {
    id: 'draft-presa-olla',
    placeName: 'Presa de la Olla',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'tQlg3aSSCoM',
    youtubeUrl: 'https://www.youtube.com/watch?v=tQlg3aSSCoM',
  },
  {
    id: 'draft-santo-cafe',
    placeName: 'Santo Café',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'AtX1rvs2N4M',
    youtubeUrl: 'https://www.youtube.com/watch?v=AtX1rvs2N4M',
  },
  {
    id: 'draft-cristo-rey',
    placeName: 'Santuario de Cristo Rey del Cubilete',
    municipality: 'Silao, Gto.',
    youtubeId: 'YrqwZPSooUw',
    youtubeUrl: 'https://www.youtube.com/watch?v=YrqwZPSooUw',
  },
  {
    id: 'draft-teatro-juarez',
    placeName: 'Teatro Juárez',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'vlSHaErSPRg',
    youtubeUrl: 'https://www.youtube.com/watch?v=vlSHaErSPRg',
  },
  {
    id: 'draft-templo-compania',
    placeName: 'Templo de la Compañía',
    municipality: 'Guanajuato, Gto.',
    youtubeId: 'eVz7Pkd0hCI',
    youtubeUrl: 'https://www.youtube.com/watch?v=eVz7Pkd0hCI',
  },
  {
    id: 'draft-vamos-con-lalo',
    placeName: 'Vamos con Lalo',
    municipality: 'Guanajuato, Gto.',
    youtubeId: '3ljvLkql5bM',
    youtubeUrl: 'https://www.youtube.com/watch?v=3ljvLkql5bM',
  },
];

export interface PublicPlaceRow {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  postal_code: string | null;
  public_phone: string | null;
  public_website: string | null;
  public_whatsapp: string | null;
  public_hours: unknown;
  latitude: number | null;
  longitude: number | null;
  category_id: string | null;
  zone_id: string | null;
  area_id: string | null;
  country_code: string | null;
}

export interface PublicFeedRow {
  content_id: string;
  place_id: string | null;
  title: string;
  description: string | null;
  language: string | null;
  published_at: string | null;
  asset_id: string;
  hosting_provider: string;
  playback_type: string;
  external_video_id: string | null;
  public_url: string | null;
  duration_seconds: number | null;
  width_px: number | null;
  height_px: number | null;
  last_availability_check: string | null;
}

export interface PublicAccessibilityRow {
  observation_id: string;
  place_id: string;
  criterion_id: string;
  code: string;
  label: string;
  value_type: string;
  unit: string | null;
  observed_value: unknown;
  verification_status: string;
  observed_at: string | null;
  valid_until: string | null;
  public_summary: string | null;
}

export interface PublicCoverageRow {
  place_id: string;
  applicable_count: number;
  evidence_count: number;
  unknown_applicability_count: number;
  evidence_coverage_percent: number | null;
}

export interface PublicBadgeRow {
  place_id: string;
  badge_code: string;
  granted_at: string;
  valid_until: string;
}

export interface PublicEvidenceRow {
  id: string;
  place_id: string;
  criterion_id: string;
  external_url: string;
  created_at: string;
}

export interface PublicCategoryRow {
  id: string;
  code: string;
  name: string;
  parent_id: string | null;
}

const CATEGORY_FILTER_MAP: Record<string, 'Lugares' | 'Rutas' | 'Eventos' | 'Negocios' | 'Tours' | 'Monumentos' | 'Servicios' | 'Blogs'> = {
  restaurant: 'Negocios',
  cafe: 'Negocios',
  food: 'Negocios',
  business: 'Negocios',
  negocios: 'Negocios',
  route: 'Rutas',
  trail: 'Rutas',
  rutas: 'Rutas',
  event: 'Eventos',
  eventos: 'Eventos',
  tour: 'Tours',
  tours: 'Tours',
  monument: 'Monumentos',
  monumentos: 'Monumentos',
  museum: 'Lugares',
  park: 'Lugares',
  service: 'Servicios',
  servicios: 'Servicios',
  blog: 'Blogs',
  blogs: 'Blogs',
};

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatPublicHours(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === 'string') return raw.trim() || null;
  if (typeof raw === 'object') {
    const entries = Object.entries(raw as Record<string, unknown>)
      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
      .map(([k, val]) => `${k}: ${String(val)}`);
    return entries.length > 0 ? entries.join(' · ') : null;
  }
  return null;
}

function buildMapsUrl(place: PublicPlaceRow): string | undefined {
  if (place.latitude != null && place.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${place.latitude},${place.longitude}`
    )}`;
  }
  if (place.name) {
    const q = place.address ? `${place.name} ${place.address}` : place.name;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }
  return undefined;
}

function mapCategoryTags(category?: PublicCategoryRow | null) {
  const code = (category?.code || '').toLowerCase();
  const mapped = CATEGORY_FILTER_MAP[code] || 'Lugares';
  return mapped === 'Lugares' ? ['Lugares'] : [mapped, 'Lugares'];
}

export function mapPlaceAndMediaToDto(params: {
  place: PublicPlaceRow;
  primaryFeed?: PublicFeedRow | null;
  allFeedsForPlace?: PublicFeedRow[];
  category?: PublicCategoryRow | null;
  observations?: PublicAccessibilityRow[];
  coverage?: PublicCoverageRow | null;
  badges?: PublicBadgeRow[];
  evidences?: PublicEvidenceRow[];
}) {
  const {
    place,
    primaryFeed,
    allFeedsForPlace = [],
    category,
    observations = [],
    coverage,
    badges = [],
    evidences = [],
  } = params;

  const verifiedCount = observations.filter(
    (o) => o.verification_status === 'verified' || o.verification_status === 'evidence_reviewed'
  ).length;
  const declaredCount = observations.filter((o) => o.verification_status === 'declared').length;
  const hasBadge = badges.length > 0;
  const coveragePct =
    coverage?.evidence_coverage_percent != null
      ? Math.round(Number(coverage.evidence_coverage_percent))
      : null;

  const accessConfirmed = hasBadge || verifiedCount > 0;
  const accessBadgeLabel = hasBadge
    ? 'Distintivo D10 activo'
    : verifiedCount > 0
      ? 'Acceso con evidencia'
      : declaredCount > 0
        ? 'Declarado por revisar'
        : 'Información pendiente';

  const reasons = observations
    .filter((o) => o.verification_status !== 'unknown' && (o.public_summary || o.label))
    .slice(0, 4)
    .map((o) =>
      o.public_summary
        ? `${o.label}: ${o.public_summary}`
        : `${o.label} (${
            o.verification_status === 'verified' || o.verification_status === 'evidence_reviewed'
              ? 'confirmado'
              : 'declarado'
          })`
    );

  const unconfirmedItems = observations
    .filter((o) => o.verification_status === 'unknown')
    .map((o) => `${o.label}: por confirmar`);

  if (unconfirmedItems.length === 0 && !accessConfirmed) {
    unconfirmedItems.push('Características de accesibilidad pendientes de verificación en sitio.');
  }

  const ytThumb = primaryFeed?.external_video_id
    ? `https://i.ytimg.com/vi/${primaryFeed.external_video_id}/hqdefault.jpg`
    : '';

  const relatedVideos = allFeedsForPlace
    .filter((f) => f.content_id !== primaryFeed?.content_id)
    .map((f) => ({
      id: f.content_id,
      title: f.title,
      duration: formatDuration(f.duration_seconds),
      image: f.external_video_id ? `https://i.ytimg.com/vi/${f.external_video_id}/hqdefault.jpg` : '',
      video: {
        id: f.content_id,
        provider: f.playback_type === 'youtube' ? 'youtube' : f.playback_type === 'html5' ? 'html5' : 'none',
        youtubeId: f.external_video_id || undefined,
        playbackUrl: f.public_url || undefined,
        videoUrl: f.external_video_id ? `https://www.youtube.com/watch?v=${f.external_video_id}` : f.public_url || undefined,
        embedUrl: f.external_video_id ? `https://www.youtube.com/embed/${f.external_video_id}` : undefined,
        thumbnailUrl: f.external_video_id ? `https://i.ytimg.com/vi/${f.external_video_id}/hqdefault.jpg` : undefined,
        durationSeconds: f.duration_seconds || undefined,
        availabilityStatus: 'available',
        authorizationType: f.playback_type === 'youtube' ? 'official_embed' : 'r2_prepared',
        profileId: place.id,
      },
    }));

  return {
    id: place.id,
    placeId: place.id,
    contentId: primaryFeed?.content_id || null,
    title: place.name,
    categoryLabel: `${category?.name || 'Lugar'} · Guanajuato, México`,
    filterCategories: mapCategoryTags(category),
    city: 'Guanajuato, México',
    address: place.address || 'Dirección no confirmada',
    googleMapsUrl: buildMapsUrl(place),
    tags: category?.name ? [category.name] : [],
    shortDesc: place.description || primaryFeed?.description || 'Información en actualización.',
    fullDesc: place.description || primaryFeed?.description || 'Información en actualización.',
    creatorHandle: '',
    creatorCaption: primaryFeed?.description || place.description || '',
    duration: formatDuration(primaryFeed?.duration_seconds),
    // Real backend doesn't fabricate scores or vanity like counts:
    score: coveragePct ?? 0,
    hasConfirmedCompatibilityScore: coveragePct !== null && (verifiedCount > 0 || hasBadge),
    likes: 0,
    likesDisplay: '',
    isDemoMetrics: false,
    image: ytThumb,
    video: primaryFeed
      ? {
          id: primaryFeed.content_id,
          provider:
            primaryFeed.playback_type === 'youtube'
              ? 'youtube'
              : primaryFeed.playback_type === 'html5'
                ? 'html5'
                : 'none',
          youtubeId: primaryFeed.external_video_id || undefined,
          playbackUrl: primaryFeed.public_url || undefined,
          videoUrl: primaryFeed.external_video_id
            ? `https://www.youtube.com/watch?v=${primaryFeed.external_video_id}`
            : primaryFeed.public_url || undefined,
          embedUrl: primaryFeed.external_video_id
            ? `https://www.youtube.com/embed/${primaryFeed.external_video_id}`
            : undefined,
          thumbnailUrl: ytThumb || undefined,
          durationSeconds: primaryFeed.duration_seconds || undefined,
          availabilityStatus: 'available',
          authorizationType:
            primaryFeed.playback_type === 'youtube' ? 'official_embed' : 'r2_prepared',
          profileId: place.id,
        }
      : { provider: 'none' },
    accessBadge: {
      label: accessBadgeLabel,
      confirmed: accessConfirmed,
    },
    distintivoSubtitle: coveragePct !== null
      ? 'Características documentadas disponibles'
      : 'Información de accesibilidad pendiente',
    reasons,
    unconfirmedItems,
    characteristics: {
      location: place.address || 'Ubicación pendiente de confirmar',
      placeType: category?.name || 'Establecimiento',
      accessInfo:
        reasons[0] || 'Información de accesibilidad pendiente de verificación en sitio.',
      accessConfirmed,
      hours: formatPublicHours(place.public_hours),
      terrain: 'Consultar observaciones publicadas.',
      accessibility:
        observations.length > 0
          ? observations.map((o) => `${o.label}: ${o.public_summary || o.verification_status}`).join(' · ')
          : 'Información pendiente de verificación.',
      phone: place.public_phone || null,
      whatsapp: place.public_whatsapp || null,
      website: place.public_website || null,
      priceRange: null,
    },
    relatedVideos,
    accessibilityDetails: observations,
    coverage,
    badges,
    evidences,
  };
}
