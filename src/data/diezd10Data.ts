export type PlaceCategory =
  | 'Lugares'
  | 'Rutas'
  | 'Eventos'
  | 'Negocios'
  | 'Tours'
  | 'Monumentos'
  | 'Servicios'
  | 'Blogs';

export interface RelatedVideo {
  id: string;
  title: string;
  duration: string;
  image: string;
}

export interface DiscoveryPlace {
  id: string;
  title: string;
  categoryLabel: string;
  filterCategories: PlaceCategory[];
  city: string;
  address: string;
  shortDesc: string;
  fullDesc: string;
  creatorHandle: string;
  creatorCaption: string;
  duration: string;
  score: number;
  likes: number;
  likesDisplay: string;
  image: string;
  accessBadge: {
    label: string;
    confirmed: boolean;
  };
  distintivoSubtitle: string;
  reasons: string[];
  unconfirmedItems: string[];
  characteristics: {
    location: string;
    placeType: string;
    accessInfo: string;
    accessConfirmed: boolean;
    hours: string | null;
    terrain: string;
    accessibility: string;
  };
  relatedVideos: RelatedVideo[];
}

export const D10_IMAGES = {
  cerroBufa:
    'https://lh3.googleusercontent.com/aida/ALJJyrAXtcuX5z61N6O-L7rlxdxrNP_T5tHJ0ljgdkEXrejPV-Nj-4Gfv5jQdrsasUf5-KTRmdj6USHh60dvW1KmqHOfEY8wUGiJIzLZk8VNHqPCYpx0nZkOoGD_0ynOEcRry-e4JblotWoMyDi9GZFsYxfmLyDy1F8Thw9mTBxHWqnvRI29YMrLCzhL_sZhdfzag5uxx0FDH4P4aZCm028ENCc9-92lR_rBysXr7JWhJY_ferBSuvD6gpZ6WDmZk5MaMA',
  pipila:
    'https://lh3.googleusercontent.com/aida/ALJJyrDybv2xmxwcK64ILfTlWzx_jC-x4B-Mh-W3oOfcZHXDMVELj5hINM5gbZx9_O10gv6lXX_LoQjAK_qH57KzW-xKSE9CJ2jp8sPGR3LvS0dAxNGm_4S5qoPywdFtED-0Tt7C3cpaeBSKHyFV5p9YZ8VnnS0rfOtwHkcpFelyLFx2ZIOPb1ynBgMOZXjeAHfFMzsvdQFPTizcsc3tb_JsipdJPPvcWTQVxHrD7PpMl8goR52Irt-57LRB8z7T',
  centroHistorico:
    'https://lh3.googleusercontent.com/aida/ALJJyrBAfpyr0BA35dGIO4pkS342WUchUUZYg39O7niRdJWz0ldks3pESKaDGWgb5cpX-rjdMs0osrV-kukcdIN4NYi6wp4rGggwzBlMYVXQNfkgBjE4gixDsk9lM7tHbygG-nbBCJDRd_5TZR1IzxBRnPgg8-vw5PTvjxmazVEXwGPkfLZXyxe2-WSCg82KznPvSHTxI7Z6x0PGJcouZsYORCzCSZyV7VEZwiRWosw5ZlrPCXHtkvqKhBsHubpUzbjEWEOW__zqIA',
  teatroJuarez:
    'https://lh3.googleusercontent.com/aida/ALJJyrAjad08mP3VoHD8a2qw9gWeBTBRT8gF2K3Ix4vlkwCqP8sf_iuTyNzTzwrt7aFtZKq4RbXhPE2gjCuGaBXBc-oMkkOMV8-rw7dirb_L6gAQhfl4Iqo7v93Ginkkz-YSW39znpjNU4l-lAAK8YxEXPGsC1L6I1D2UoUcLwEzQCGntEu5HrI4usXi76LTfzFM4qbMo84p5NRfWb_l9U1n8QuRmNbjV8coRYBSglxCQb645z_hzzL7jmrYZBnJr0MA3_1lFA',
  cafeSanRoque:
    'https://lh3.googleusercontent.com/aida/ALJJyrD9MGG7uDKupAuzCG7MRXNjmqpi5cJamzT-e9ppQLDSEoo20zb9-oBMHb6vXbD2fwPVjdJHy-iOn5XRkYwDKOZB64fqu6LaMy5D1qhLaV-ko_7WwmBS3sjNcrtxfarA2lSHaydwSfGJJVsseOvrO5EYWdZCLhSo5HSIHaFf87NiB1pZwi0mIVeZ5QtpDfLBwx06AaErQA2CNOlOZ-xFUxhuzc4ggQa366sqJZgNl1ezOGYl82ibFxt1YNJEgTuiVeVkdlU',
  pipilaHistoria:
    'https://lh3.googleusercontent.com/aida/ALJJyrAIScd7vYaDcJZJEga0EmNn2SPEkM6QZbyvDGLm-1rz6D-_l9tdHSSzVGmTQ6cHr-tmB4UhfXXuxpQK3wpiqgNit2Mm0lAP2qrvJgv8rO-kfyZNnJZ7e6vB2ZXmPErmBoJqJIZ3KtYSNj52HX0UG7ppreB5kML8utQK_66AeyuoyH88FjmjyElLt1wlMthqwCOMcvMlhY-xmkBfVv6_4QtuHq1an6ldjZX3DFFtlR_Jj2StAlCrgel0tJY',
  pipilaMirador:
    'https://lh3.googleusercontent.com/aida/ALJJyrB_k7obD1571agLfg849xSpSQCa-wD3b_wZnNNbitGCN2PAJU_qWzHKZH660-ydSaPgzouwdgLn33dUDKd7NHPHTTAyeHvLN9mnWZqR7V5lBJ6uZu4-vrUHTa2pi1MopskscL-bg0C0YxZFgfAWHkR-NoC3eXmkCwsG_9uAzlBoNED1K7qUmZg5B7NRigumIzc1p9z3rYr8T5XAONxCHRs8SUCik4TALcHado9BrPx68UN1FD_FMTD58A',
  avatar:
    'https://lh3.googleusercontent.com/aida/ALJJyrBbEObiEP4RRDMv-vcBYhzUb7T-s5xJTGhMey_E1vvHN-GkRqzdwIzYNXYA97gPXxTNw1hJ7Q6meb00AeS5xMShO1OtsI76qhV1Qc_F_sESotL8Jg45cWCoQyVoZS8ePAGUOuzqvGOhPZezjipnDTEDIcKFgTaLlRgwFs3Hc9s2l5GLVinOD760t7uSOy4oj-CfFzQpyVoQQnBP_KFcWIqQMlaodbdREmzx3v46ylGRYyew3hua0NoRVnkGbRzq2hTrvA',
  logoD10:
    'https://lh3.googleusercontent.com/aida/ALJJyrBFAq1Rl81jg9LEnch5hDlUeTaliRaFZD83CsRw8V8nCwzwwI_Y6WfSwYdJ7egX8Ty_7AZXJu4RozZX5IvgrgUF1e-bFx1bn3FdTlAxaML4cwFqwvDNPA34Yu6fOyu3NxxcPqh2e0T-POca3cmH2LiMuf8m-bv_j4U_Bgdr5VeaoBA9gaSOIi4UfczATKqdAaZSReA0kNEmJZw-61DDmZTJznePKxg_u3TCBROkD84boE05h8tDqKSa2bDS',
};

export const DISCOVERY_PLACES: DiscoveryPlace[] = [
  {
    id: 'cerro-bufa',
    title: 'Ruta al Cerro de la Bufa',
    categoryLabel: 'Ruta · Guanajuato, Gto.',
    filterCategories: ['Rutas', 'Lugares'],
    city: 'Guanajuato, Gto.',
    address: 'Camino al Cerro de la Bufa s/n, Guanajuato, México',
    shortDesc: 'Mirador con vereda amplia y descansos.',
    fullDesc:
      'Sendero panorámico de terracería firme rodeado de vegetación de montaña, miradores naturales y zonas de descanso señalizadas en lo alto de Guanajuato.',
    creatorHandle: '@caminos.gto',
    creatorCaption: 'Vereda amplia con miradores y descansos.',
    duration: '2:18',
    score: 94,
    likes: 1200,
    likesDisplay: '1.2K',
    image: D10_IMAGES.cerroBufa,
    accessBadge: {
      label: 'Acceso confirmado',
      confirmed: true,
    },
    distintivoSubtitle: 'Rutas · Experiencias compatibles',
    reasons: [
      'Coincide con tus intereses en senderismo panorámico y rutas con descansos señalizados.',
      'Vereda amplia con miradores y puntos de descanso confirmados.',
    ],
    unconfirmedItems: ['Disponibilidad de sanitarios en el tramo superior.'],
    characteristics: {
      location: 'Camino al Cerro de la Bufa s/n, Guanajuato, México',
      placeType: 'Ruta de senderismo y mirador natural',
      accessInfo: 'Vereda amplia con acceso peatonal desde la presa de la Olla o carretera panorámica.',
      accessConfirmed: true,
      hours: 'Abierto de 06:30 a 19:00 h (luz natural recomendada)',
      terrain: 'Terracería compacta y piedra natural con bancas de descanso cada 400 m.',
      accessibility: 'Tramo inicial amplio de baja pendiente; sanitarios en el tramo superior: Información no disponible.',
    },
    relatedVideos: [
      { id: 'bufa-1', title: 'Mirador norte al amanecer', duration: '1:50', image: D10_IMAGES.cerroBufa },
      { id: 'bufa-2', title: 'Sendero por Los Picachos', duration: '2:10', image: D10_IMAGES.pipilaMirador },
      { id: 'bufa-3', title: 'Recomendaciones de calzado', duration: '1:15', image: D10_IMAGES.pipilaHistoria },
    ],
  },
  {
    id: 'monumento-pipila',
    title: 'Monumento al Pípila',
    categoryLabel: 'Monumento · Guanajuato, Gto.',
    filterCategories: ['Monumentos', 'Lugares'],
    city: 'Guanajuato, México',
    address: 'Cerro de San Miguel, Guanajuato, México',
    shortDesc: 'Explanada panorámica y acceso en funicular.',
    fullDesc:
      'Mirador emblemático en lo alto de Guanajuato dedicado a Juan José de los Reyes Martínez, con vista panorámica del centro histórico.',
    creatorHandle: '@patrimonio.gto',
    creatorCaption: 'Acceso en funicular con plataforma amplia y vista 360°.',
    duration: '1:36',
    score: 91,
    likes: 980,
    likesDisplay: '980',
    image: D10_IMAGES.pipila,
    accessBadge: {
      label: 'Acceso confirmado',
      confirmed: true,
    },
    distintivoSubtitle: 'Recomendado para ti',
    reasons: [
      'Mirador panorámico e historia local acorde a tus intereses culturales.',
      'Acceso confirmado por funicular con plataforma amplia o ruta peatonal.',
    ],
    unconfirmedItems: ['Horarios de operación y disponibilidad de sanitarios cercanos.'],
    characteristics: {
      location: 'Cerro de San Miguel s/n, Guanajuato, México',
      placeType: 'Monumento histórico y mirador panorámico',
      accessInfo: 'Acceso peatonal por callejón o funicular desde el centro.',
      accessConfirmed: true,
      hours: null,
      terrain: 'Explanada empedrada con tramos de pendiente moderada.',
      accessibility: 'Ruta por funicular con plataforma amplia; sanitarios cercanos: Información no disponible.',
    },
    relatedVideos: [
      { id: 'pipila-1', title: 'Historia del monumento', duration: '1:42', image: D10_IMAGES.pipilaHistoria },
      { id: 'pipila-2', title: 'Recorrido hacia el mirador', duration: '2:05', image: D10_IMAGES.pipilaMirador },
      { id: 'pipila-3', title: 'Vista panorámica de Guanajuato', duration: '1:18', image: D10_IMAGES.cerroBufa },
    ],
  },
  {
    id: 'tour-centro',
    title: 'Tour por el centro histórico',
    categoryLabel: 'Tour · Centro, Guanajuato',
    filterCategories: ['Tours', 'Servicios', 'Lugares'],
    city: 'Centro, Guanajuato',
    address: 'Plaza de la Paz 12, Zona Centro, Guanajuato, Gto.',
    shortDesc: 'Recorrido guiado con audiodescripción.',
    fullDesc:
      'Caminata cultural por plazas, callejones emblemáticos y fachadas barrocas con guía certificado y apoyo de audiodescripción portátil.',
    creatorHandle: '@guiagto',
    creatorCaption: 'Audiodescripción disponible y paradas en plazas planas.',
    duration: '3:04',
    score: 87,
    likes: 745,
    likesDisplay: '745',
    image: D10_IMAGES.centroHistorico,
    accessBadge: {
      label: 'Guía confirmada',
      confirmed: true,
    },
    distintivoSubtitle: 'Tours · Accesibilidad confirmada',
    reasons: [
      'Incluye audiodescripción y ritmo pausado compatible con tus preferencias.',
      'Guía certificada confirmada con grupos reducidos.',
    ],
    unconfirmedItems: ['Disponibilidad de intérprete de lengua de señas en horario vespertino.'],
    characteristics: {
      location: 'Plaza de la Paz 12, Zona Centro, Guanajuato, México',
      placeType: 'Tour cultural y recorrido arquitectónico',
      accessInfo: 'Punto de encuentro a nivel de banqueta frente a la Basílica.',
      accessConfirmed: true,
      hours: 'Salidas diarias 10:00 h y 17:00 h',
      terrain: 'Adoquín y cantera en zonas peatonales sin escalones en el circuito principal.',
      accessibility: 'Audiodescripción y sistema FM incluidos; intérprete LSM bajo solicitud.',
    },
    relatedVideos: [
      { id: 'tour-1', title: 'Plaza de la Paz y Basílica', duration: '1:28', image: D10_IMAGES.centroHistorico },
      { id: 'tour-2', title: 'Callejón del Beso y alrededores', duration: '2:14', image: D10_IMAGES.pipilaHistoria },
      { id: 'tour-3', title: 'Paradas de descanso en ruta', duration: '1:10', image: D10_IMAGES.cafeSanRoque },
    ],
  },
  {
    id: 'concierto-teatro',
    title: 'Concierto en el Teatro Juárez',
    categoryLabel: 'Evento · Teatro Juárez',
    filterCategories: ['Eventos', 'Lugares'],
    city: 'Teatro Juárez, Guanajuato',
    address: 'Sopeña s/n, Zona Centro, Guanajuato, Gto.',
    shortDesc: 'Recital acústico de cámara este sábado.',
    fullDesc:
      'Presentación de música de cámara en el recinto histórico del Teatro Juárez con acústica natural y programa vespertino.',
    creatorHandle: '@cultura.bajio',
    creatorCaption: 'Recital acústico de cámara este sábado a las 19:00 h.',
    duration: '0:34',
    score: 82,
    likes: 612,
    likesDisplay: '612',
    image: D10_IMAGES.teatroJuarez,
    accessBadge: {
      label: 'Palcos sin confirmar',
      confirmed: false,
    },
    distintivoSubtitle: 'Eventos · Cultura compatible',
    reasons: [
      'Evento musical de formato tranquilo acorde a tu perfil cultural.',
      'Acceso principal por escalinata lateral con rampa auxiliar.',
    ],
    unconfirmedItems: ['Disponibilidad de lugares en palcos bajos y elevador interno.'],
    characteristics: {
      location: 'Calle Sopeña s/n, Zona Centro, Guanajuato, México',
      placeType: 'Recinto histórico y sala de conciertos',
      accessInfo: 'Entrada principal por escalinata; acceso lateral sujeto a confirmación.',
      accessConfirmed: false,
      hours: 'Sábado 19:00 h (apertura de puertas 18:20 h)',
      terrain: 'Vestíbulo plano de mármol y pasillos alfombrados en luneta.',
      accessibility: 'Palcos bajos: Por confirmar en taquilla antes del evento.',
    },
    relatedVideos: [
      { id: 'teatro-1', title: 'Acústica del recinto por dentro', duration: '1:05', image: D10_IMAGES.teatroJuarez },
      { id: 'teatro-2', title: 'Fachada neoclásica nocturna', duration: '0:48', image: D10_IMAGES.centroHistorico },
      { id: 'teatro-3', title: 'Llegada desde Plaza Jardín Unión', duration: '1:20', image: D10_IMAGES.cafeSanRoque },
    ],
  },
  {
    id: 'cafe-san-roque',
    title: 'Café San Roque',
    categoryLabel: 'Negocio · Plaza San Roque',
    filterCategories: ['Negocios', 'Servicios', 'Blogs'],
    city: 'Plaza San Roque, Guanajuato',
    address: 'Plazuela de San Roque 14, Zona Centro, Guanajuato, Gto.',
    shortDesc: 'Terraza tranquila con menú en braille.',
    fullDesc:
      'Cafetería de especialidad en una plazuela arbolada libre de tránsito vehicular, con menú en braille, lectura en voz alta y mesas amplias.',
    creatorHandle: '@cafesanroque',
    creatorCaption: 'Terraza tranquila sin escalones y menú en braille.',
    duration: '1:12',
    score: 76,
    likes: 530,
    likesDisplay: '530',
    image: D10_IMAGES.cafeSanRoque,
    accessBadge: {
      label: 'Baño sin confirmar',
      confirmed: false,
    },
    distintivoSubtitle: 'Negocios · Espacios tranquilos',
    reasons: [
      'Ambiente acústico tranquilo con terraza en planta baja.',
      'Menú en braille y atención con carta ampliada verificada.',
    ],
    unconfirmedItems: ['Dimensiones de giro y barras de apoyo en el sanitario interior.'],
    characteristics: {
      location: 'Plazuela de San Roque 14, Zona Centro, Guanajuato, México',
      placeType: 'Cafetería de especialidad y terraza cultural',
      accessInfo: 'Acceso directo a nivel de plaza sin escalones en terraza exterior.',
      accessConfirmed: true,
      hours: 'Martes a domingo, 08:30 a 21:30 h',
      terrain: 'Piso empedrado nivelado en plazuela; loseta lisa en salón interior.',
      accessibility: 'Menú en braille confirmado; sanitario adaptado: Información no disponible.',
    },
    relatedVideos: [
      { id: 'cafe-1', title: 'Recorrido por la terraza', duration: '1:12', image: D10_IMAGES.cafeSanRoque },
      { id: 'cafe-2', title: 'Carta en braille y café de olla', duration: '0:54', image: D10_IMAGES.centroHistorico },
      { id: 'cafe-3', title: 'Cómo llegar desde Teatro Cervantes', duration: '1:30', image: D10_IMAGES.teatroJuarez },
    ],
  },
];

export const SEARCH_FILTER_CATEGORIES: Array<'Todos' | PlaceCategory> = [
  'Todos',
  'Lugares',
  'Rutas',
  'Eventos',
  'Negocios',
  'Tours',
  'Monumentos',
  'Servicios',
  'Blogs',
];

export interface BusinessProfile {
  id: string;
  name: string;
  type: 'Negocio' | 'Evento' | 'Ruta' | 'Tour' | 'Blog' | 'Servicio';
  status: 'Verificado' | 'Activo' | 'En revisión';
  updatedAt: string;
  views: number;
  compatibilityAvg: number;
}

export const INITIAL_BUSINESS_PROFILES: BusinessProfile[] = [
  { id: 'bp-1', name: 'Café San Roque', type: 'Negocio', status: 'Verificado', updatedAt: 'Hace 2 h', views: 4120, compatibilityAvg: 89 },
  { id: 'bp-2', name: 'Festival Nocturno', type: 'Evento', status: 'Activo', updatedAt: 'Hace 5 h', views: 3290, compatibilityAvg: 86 },
  { id: 'bp-3', name: 'Miradores de Gto', type: 'Ruta', status: 'Activo', updatedAt: 'Ayer', views: 2840, compatibilityAvg: 94 },
  { id: 'bp-4', name: 'Callejones Históricos', type: 'Tour', status: 'En revisión', updatedAt: 'Hace 2 días', views: 1120, compatibilityAvg: 88 },
  { id: 'bp-5', name: 'Crónicas del Bajío', type: 'Blog', status: 'Activo', updatedAt: 'Hace 3 días', views: 960, compatibilityAvg: 81 },
  { id: 'bp-6', name: 'Guía Accesible Gto', type: 'Servicio', status: 'Verificado', updatedAt: 'Hace 4 días', views: 1890, compatibilityAvg: 95 },
];

export interface BusinessScript {
  id: string;
  title: string;
  profileName: string;
  tone: string;
  durationSec: number;
  body: string;
  createdAt: string;
}

export const INITIAL_BUSINESS_SCRIPTS: BusinessScript[] = [
  {
    id: 'sc-1',
    title: 'Recorrido Café San Roque — Terraza accesible',
    profileName: 'Café San Roque',
    tone: 'Cálido y descriptivo',
    durationSec: 45,
    body: 'Bienvenidos a Café San Roque, un rincón tranquilo en el corazón de Guanajuato. Nuestra terraza a nivel de calle permite acceso cómodo, con menú en braille y espacios pensados para disfrutar sin prisa.',
    createdAt: 'Hace 14 min',
  },
  {
    id: 'sc-2',
    title: 'Miradores de Guanajuato al atardecer',
    profileName: 'Miradores de Gto',
    tone: 'Inspirador',
    durationSec: 60,
    body: 'Descubre la vereda panorámica hacia el Cerro de la Bufa con puntos de descanso señalizados y vistas abiertas de toda la cañada.',
    createdAt: 'Ayer',
  },
];

export interface AdminModerationItem {
  id: string;
  title: string;
  category: string;
  orgOrUser: string;
  region: string;
  priority: 'Prioritario' | 'En revisión' | 'Pendiente' | 'Resuelto';
  detail: string;
}

export const INITIAL_MODERATION_QUEUE: AdminModerationItem[] = [
  {
    id: 'mod-1',
    title: 'Reclamación: Hotel Casa Mina',
    category: 'Reclamaciones de perfiles',
    orgOrUser: 'Hotel Casa Mina',
    region: 'Guanajuato',
    priority: 'Prioritario',
    detail: 'Solicitud de titularidad con constancia fiscal adjunta.',
  },
  {
    id: 'mod-2',
    title: 'Evidencia de rampa en acceso norte',
    category: 'Evidencias pendientes',
    orgOrUser: 'M. Valdés',
    region: 'Guanajuato',
    priority: 'Pendiente',
    detail: 'Fotografía geolocalizada pendiente de validación visual.',
  },
  {
    id: 'mod-3',
    title: 'Reporte de horario desactualizado',
    category: 'Reportes de usuarios',
    orgOrUser: 'Teatro Juárez',
    region: 'Guanajuato',
    priority: 'Prioritario',
    detail: '3 usuarios reportaron cierre por mantenimiento dominical.',
  },
  {
    id: 'mod-4',
    title: 'Video: Sendero Los Picachos',
    category: 'Contenido pendiente',
    orgOrUser: '@senderogto',
    region: 'León',
    priority: 'En revisión',
    detail: 'Revisión automática de subtítulos y contraste completada.',
  },
  {
    id: 'mod-5',
    title: 'Discrepancia en menú braille',
    category: 'Discrepancias de información',
    orgOrUser: 'Café San Roque',
    region: 'Querétaro',
    priority: 'Resuelto',
    detail: 'Confirmado por evidencia fotográfica reciente.',
  },
];
