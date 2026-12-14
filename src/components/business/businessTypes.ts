export type BusinessNavSection =
  | 'inicio'
  | 'mis-perfiles'
  | 'videos'
  | 'publicaciones'
  | 'speech'
  | 'asistente'
  | 'evidencias'
  | 'resultados'
  | 'mi-plan'
  | 'configuracion';

export const BUSINESS_NAV_LABELS: Record<BusinessNavSection, string> = {
  inicio: 'Inicio',
  'mis-perfiles': 'Mis perfiles',
  videos: 'Videos',
  publicaciones: 'Publicaciones',
  speech: 'Speech',
  asistente: 'Asistente',
  evidencias: 'Evidencias',
  resultados: 'Resultados',
  'mi-plan': 'Mi plan',
  configuracion: 'Configuración',
};

export const BUSINESS_ROLE_LABELS = {
  owner: 'Propietario',
  publisher: 'Publicador',
  lector: 'Lector',
} as const;
