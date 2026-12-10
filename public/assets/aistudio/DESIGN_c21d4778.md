# DESIGN — Sistema visual inicial para Stitch (propuesta)

No es el archivo exportado oficialmente por Stitch. Se puede pegar como contexto inicial y luego sustituir por DESIGN.md exportado/aprobado. No asumir identidad gráfica final; usar logotipo real cuando el fundador lo facilite.

## Personalidad y superficies

D10 consumidor: dinámico, humano, urbano, audiovisual y confiable. Evitar estética clínica o exclusiva de discapacidad. El protagonista es el video horizontal. D10 Business: misma marca, orientación productividad, lenguaje simple, panel limpio. Tipografía sans legible; 16 px cuerpo recomendado, títulos jerárquicos y densidad moderada; texto no truncado en datos esenciales. Mantener contraste y adaptar temas claros/oscuros; no fijar paleta final sin aprobación. Botón de voz rojo, siempre acompañado por icono y nombre accesible. Reservar rojo para acción de voz o errores claramente diferenciados por texto; no usarlo como única señal.

## Componentes reutilizables

`VideoCard`, `NativeVideoPlayer`, `YouTubeEmbed`, `SearchBar`, `VoiceControl`, `PlaceAvatar`, `CompatibilityStatus`, `EvidenceRing`, `D10Badge`, `PlaceCard`, `PermissionNotice`, `RegistrationGate`, `ExperienceProfileSelector`, `OrganizationSwitcher`, `PlanCard`, `QuotaMeter`, `JobStatus`, `FileUpload`, `ScriptEditor`, `SourceBadge`, `ErrorNotice`, `ConfirmDialog`, `EmptyState`. Nombres sugeridos, no obligatorios. Definir variantes normal, hover, focus-visible, disabled, loading, pressed, error. Mantener 8 px de separación base como propuesta. Zonas táctiles cómodas y controles con etiquetas. Reproductor propio y YouTube son componentes separados.

## Tokens candidatos (propuesta, revisar contraste en contexto)

`surface`, `surface-muted`, `text`, `text-muted`, `border`, `action`, `voice`, `focus`, `success`, `warning`, `error`, `unknown`, `declared`. Usar estados con icono y texto. Compatibilidad no debe depender de color; el aro incluye valor/denominador y explicación. Evitar animaciones que distraigan; respetar prefers-reduced-motion. Usar SVG/iconos con nombres accesibles; fotos de prueba con alt.

## Wireframe textual inicio

```text
[Diezd10]                             [Config]
[ Buscar qué necesitas hoy                  ]
[             VIDEO 16:9                     ]
[ controles del reproductor / subtítulos     ]
[voz roja] [Avatar + nombre y dirección] [D10]
           [Compatibilidad] [Cobertura]
[Mapa / llegar] [Perfil] [Anterior / siguiente]
```

Los controles propios pueden superponerse únicamente a reproductor propio si no impiden accesibilidad; para YouTube mantener fuera. Al tercer video propio aparece invitación de registro que conserva contexto; no bloquea embed YouTube. Layout definitivo después de Stitch.

## Wireframe textual panel comercial

```text
[Marca D10 Business] [Organización ▼] [Cuenta]
[Plan / cuotas / estado de reclamación]
[ Crear guion ]   [ Cargar video ]
[Trabajos recientes: etapa, estado, resultado]
[ Biblioteca ] [ Ficha pública ] [ Accesibilidad ]
[ Resultados ] [ Plan y facturación ]
```

## Checklist de aprobación

- [ ] IDs y rutas anotados, versión de diseño, screenshots y enlace exportado.
- [ ] Flujo móvil de principio a fin y panel escritorio.
- [ ] Estados vacío/carga/error/sin permiso/sin red/cuota/pendiente.
- [ ] Orden de teclado y foco visible, etiquetas, contraste, zoom, lectores de pantalla.
- [ ] No solapar controles del video ni audio; permisos contextuales.
- [ ] Datos demo rotulados y estados reales compatibles con SQL.
- [ ] Comparación con 03; diferencias aprobadas en 09.

## v1.2 · Social

Conservar sistema visual de feed actual y mockups aprobados; sólo adaptar navegación. Tarjeta universal 16:9, título, categoría, lugar/fecha cuando proceda, compatibilidad y evidencia sólo reales. Iconos con etiquetas Comentar, Guardar, Compartir, Participar sólo donde aplica. Propuesta inferior Explorar/Guardados/Crear/Círculos/Perfil; añadir guardado bottom sheet y comentarios contextualizados; notas privadas y control público/privado visibles, no usar color como único indicador. Registro de tres contenidos con retorno; nombre/@usuario/WhatsApp entrante, sin OTP saliente. No incluir chat/seguidores ni voz en off Free. No aplicar iconos/overlays sobre YouTube.
