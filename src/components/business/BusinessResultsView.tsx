import React, { useMemo, useState } from 'react';
import { DISCOVERY_PLACES } from '../../data/diezd10Data';
import {
  BusinessOrganization,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import { getCommentCount } from '../../services/commentsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import {
  getPopularVideosForPlace,
  loadReactionsState,
} from '../../services/reactionsService';
import { loadVideoProjects } from '../../services/videosStudioService';

interface BusinessResultsViewProps {
  organizations: BusinessOrganization[];
  activeOrganization: BusinessOrganization | null;
  profiles: ManagedCommercialProfile[];
  permissions: PermissionsResolution;
  searchQuery: string;
}

type PeriodFilter = '7d' | '30d' | '90d';
type ChannelFilter = 'all' | 'diezd10' | 'youtube' | 'meta' | 'tiktok';
type ContentTypeFilter = 'all' | 'video' | 'profile';

const PERIOD_FACTOR: Record<PeriodFilter, number> = {
  '7d': 0.28,
  '30d': 1,
  '90d': 2.65,
};

export const BusinessResultsView: React.FC<BusinessResultsViewProps> = ({
  organizations,
  activeOrganization,
  profiles,
  permissions,
  searchQuery,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [orgFilter, setOrgFilter] = useState<string>(activeOrganization?.id || 'all');
  const [profileFilter, setProfileFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [contentType, setContentType] = useState<ContentTypeFilter>('all');
  const [sortBy, setSortBy] = useState<'hearts' | 'comments' | 'views'>('hearts');

  const reactions = useMemo(() => loadReactionsState(), []);
  const localProjects = useMemo(
    () => loadVideoProjects(permissions.context.spaceId).filter((p) => !p.archived),
    [permissions.context.spaceId]
  );

  const visibleProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (p.archived) return false;
      if (orgFilter !== 'all' && p.organizationId !== orgFilter) return false;
      if (profileFilter !== 'all' && p.id !== profileFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q);
    });
  }, [profiles, orgFilter, profileFilter, searchQuery]);

  const rows = useMemo(() => {
    const factor = PERIOD_FACTOR[period];
    const items: Array<{
      id: string;
      title: string;
      profileName: string;
      kind: 'video' | 'profile';
      channel: string;
      d10Hearts: number;
      localComments: number;
      demoViews: number;
      dataOrigin: 'Local + Demo' | 'Sesión local' | 'Demo catálogo';
    }> = [];

    for (const prof of visibleProfiles) {
      const catalogPlace =
        (prof.linkedCatalogPlaceId
          ? DISCOVERY_PLACES.find((d) => d.id === prof.linkedCatalogPlaceId)
          : undefined) ||
        DISCOVERY_PLACES.find((d) => d.title.toLowerCase() === prof.name.toLowerCase());

      if (contentType === 'all' || contentType === 'profile') {
        const placeIdForMetrics = catalogPlace?.id || prof.id;
        const userLikedPlace = reactions.likedPlaceIds.includes(placeIdForMetrics);
        const baseLikes = catalogPlace ? catalogPlace.likes : 140;
        items.push({
          id: `prof-${prof.id}`,
          title: `Perfil público · ${prof.name}`,
          profileName: prof.name,
          kind: 'profile',
          channel: 'diezd10',
          d10Hearts: baseLikes + (userLikedPlace ? 1 : 0),
          localComments: getCommentCount(placeIdForMetrics),
          demoViews: Math.round(prof.demoViews * factor),
          dataOrigin: userLikedPlace ? 'Local + Demo' : 'Demo catálogo',
        });
      }

      if ((contentType === 'all' || contentType === 'video') && catalogPlace) {
        const popVideos = getPopularVideosForPlace(catalogPlace, reactions);
        popVideos.forEach((vid) => {
          const ch = vid.video.provider === 'youtube' ? 'youtube' : 'diezd10';
          if (channelFilter !== 'all' && channelFilter !== ch && channelFilter !== 'diezd10') {
            return;
          }
          items.push({
            id: `vid-${prof.id}-${vid.contentId}`,
            title: vid.title,
            profileName: prof.name,
            kind: 'video',
            channel: ch === 'youtube' ? 'Diezd10 · YouTube' : 'Diezd10',
            d10Hearts: vid.totalHearts,
            localComments: getCommentCount(catalogPlace.id, vid.contentId),
            demoViews: Math.round((vid.baseHearts * 9 + 420) * factor),
            dataOrigin: vid.userLiked ? 'Local + Demo' : 'Demo catálogo',
          });
        });
      }
    }

    if (contentType === 'all' || contentType === 'video') {
      localProjects.forEach((proj) => {
        const destinations = proj.publishDestinations.length
          ? proj.publishDestinations
          : ['youtube'];
        if (
          channelFilter !== 'all' &&
          !destinations.some((d) =>
            channelFilter === 'meta'
              ? d === 'facebook' || d === 'instagram'
              : d === channelFilter
          )
        ) {
          return;
        }
        items.push({
          id: `loc-${proj.id}`,
          title: `${proj.title} (borrador estudio)`,
          profileName: activeOrganization?.name || 'Espacio activo',
          kind: 'video',
          channel: destinations.join(', '),
          d10Hearts: reactions.likedContentIds.includes(proj.id) ? 1 : 0,
          localComments: 0,
          demoViews: 0,
          dataOrigin: 'Sesión local',
        });
      });
    }

    const filteredByChannel =
      channelFilter === 'all'
        ? items
        : items.filter((it) => it.channel.toLowerCase().includes(channelFilter));

    return filteredByChannel.sort((a, b) => {
      if (sortBy === 'comments') return b.localComments - a.localComments;
      if (sortBy === 'views') return b.demoViews - a.demoViews;
      return b.d10Hearts - a.d10Hearts;
    });
  }, [
    visibleProfiles,
    period,
    contentType,
    channelFilter,
    reactions,
    localProjects,
    activeOrganization?.name,
    sortBy,
  ]);

  const totalHearts = rows.reduce((acc, r) => acc + r.d10Hearts, 0);
  const totalLocalComments = rows.reduce((acc, r) => acc + r.localComments, 0);
  const totalDemoViews = rows.reduce((acc, r) => acc + r.demoViews, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-headline text-[20px] font-bold text-[#121214]">
            Resultados y rendimiento audiovisual
          </h2>
          <p className="font-body text-[13px] text-[#5E5E66]">
            Analítica detallada por perfil, contenido y corazones Diezd10 separados de las redes externas pendientes de API.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] font-mono text-[11px] font-semibold text-[#92400E] w-fit">
          Corazones/comentarios reales en sesión · YouTube/Meta/TikTok Insights pendientes de API
        </span>
      </div>

      {/* Filtros reales */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Periodo</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="7d">Últimos 7 días</option>
            <option value="30d">Últimos 30 días</option>
            <option value="90d">Últimos 90 días</option>
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Organización</span>
          <select
            value={orgFilter}
            onChange={(e) => setOrgFilter(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="all">Todas</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Perfil comercial</span>
          <select
            value={profileFilter}
            onChange={(e) => setProfileFilter(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="all">Todos los perfiles</option>
            {profiles
              .filter((p) => !p.archived)
              .map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name}
                </option>
              ))}
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Canal</span>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="all">Todos los canales</option>
            <option value="diezd10">Diezd10</option>
            <option value="youtube">YouTube</option>
            <option value="meta">Facebook / Instagram</option>
            <option value="tiktok">TikTok</option>
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Tipo</span>
          <select
            value={contentType}
            onChange={(e) => setContentType(e.target.value as ContentTypeFilter)}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="all">Videos y perfiles</option>
            <option value="video">Solo videos</option>
            <option value="profile">Solo perfiles</option>
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-[#5E5E66]">Ordenar por</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'hearts' | 'comments' | 'views')}
            className="mt-1 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] px-2.5 py-2 text-[12.5px]"
          >
            <option value="hearts">Corazones Diezd10</option>
            <option value="comments">Comentarios locales</option>
            <option value="views">Vistas (DEMO)</option>
          </select>
        </label>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm">
          <p className="font-mono text-[10.5px] uppercase text-[#5E5E66]">
            Corazones Diezd10 acumulados
          </p>
          <p className="font-headline text-[28px] font-bold text-[#FF4D5A] tabular-nums mt-1">
            {totalHearts.toLocaleString('es-MX')}
          </p>
          <p className="font-body text-[11.5px] text-[#5E5E66] mt-0.5">
            Incluye reacciones de tu sesión actual sobre videos y perfiles.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm">
          <p className="font-mono text-[10.5px] uppercase text-[#5E5E66]">
            Comentarios registrados localmente
          </p>
          <p className="font-headline text-[28px] font-bold text-[#121214] tabular-nums mt-1">
            {totalLocalComments.toLocaleString('es-MX')}
          </p>
          <p className="font-body text-[11.5px] text-[#065F46] mt-0.5">
            Datos locales sin relleno artificial.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm">
          <p className="font-mono text-[10.5px] uppercase text-[#5E5E66]">
            Vistas estimadas (DEMO)
          </p>
          <p className="font-headline text-[28px] font-bold text-[#121214] tabular-nums mt-1">
            {totalDemoViews.toLocaleString('es-MX')}
          </p>
          <p className="font-body text-[11.5px] text-[#92400E] mt-0.5">
            YouTube/Meta/TikTok Analytics pendiente de backend OAuth.
          </p>
        </div>
      </div>

      {/* Tabla detallada */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E4E7] flex items-center justify-between">
          <h3 className="font-headline text-[15px] font-bold text-[#121214]">
            Desglose por contenido ({rows.length})
          </h3>
          <span className="font-mono text-[11px] text-[#5E5E66]">
            Fuente Diezd10 · Sin APIs externas conectadas
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#5E5E66]">
            No existen registros para los filtros seleccionados (por ejemplo, canales externos aún sin publicación real).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#FAFAFB] font-mono text-[10.5px] uppercase text-[#5E5E66]">
                  <th className="py-2.5 px-4">Contenido / Perfil</th>
                  <th className="py-2.5 px-3">Canal</th>
                  <th className="py-2.5 px-3 text-right">Corazones D10</th>
                  <th className="py-2.5 px-3 text-right">Comentarios</th>
                  <th className="py-2.5 px-3 text-right">Vistas (DEMO)</th>
                  <th className="py-2.5 px-4 text-right">Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F5]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-[#121214]">{row.title}</p>
                      <p className="text-[11px] text-[#5E5E66]">{row.profileName}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#27272C] capitalize">{row.channel}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#FF4D5A] tabular-nums">
                      {row.d10Hearts.toLocaleString('es-MX')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#121214] tabular-nums">
                      {row.localComments}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#52525B] tabular-nums">
                      {row.demoViews.toLocaleString('es-MX')}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                          row.dataOrigin === 'Sesión local'
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : row.dataOrigin === 'Local + Demo'
                            ? 'bg-[#FFF0F1] text-[#BE1F23]'
                            : 'bg-[#F4F4F5] text-[#52525B]'
                        }`}
                      >
                        {row.dataOrigin}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
