# Materen — Sistema TI

Panel interno de TI para registrar empleados, administrar sus credenciales de
acceso a plataformas (Gmail, Bitrix24, VPN, ERP, etc.) y entregarlas de forma
segura. No es solo un almacén de contraseñas: el corazón del sistema es el
**historial de asignaciones** — quién tuvo qué acceso, desde cuándo, hasta
cuándo y si la contraseña se rotó después.

> **Documentación:** la puerta de entrada es [docs/INDICE.md](docs/INDICE.md). Para
> arrancar el frontend en local, [docs/GUIA-ARRANQUE-LOCAL.md](docs/GUIA-ARRANQUE-LOCAL.md).
>
> **Estado del backend (2026-12-09):** el proyecto InsForge está cerrado desde el 2026-12-08
> y responde 503; no se puede restaurar. Ver [docs/CONTINUIDAD.md](docs/CONTINUIDAD.md) antes
> de dar por operativo cualquier flujo que dependa de la base o de las edge functions.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Vue 3 + Vite + Pinia + vue-router (`frontend/`) |
| Backend | [InsForge](https://insforge.dev) (BaaS sobre Postgres) — proyecto `<PROJECT_NAME>`, API `<INSFORGE_PROJECT_URL>` — **cerrado desde 2026-12-08** (ver [CONTINUIDAD](docs/CONTINUIDAD.md)) |
| Seguridad | Edge function `credenciales` (`functions/credenciales.ts`) — cifrado AES-256-GCM en servidor, auditoría y entregas de un solo uso |
| Soporte | Edge function `tickets` (`functions/tickets.ts`) — mesa de ayuda interna, reemplaza el helpdesk externo (Bitrix24) |
| Encuestas | Edge function `encuestas` (`functions/encuestas.ts`) — encuestas anónimas reutilizables (plantilla + rondas), distintas de la encuesta de satisfacción por ticket |
| Fotos de equipos | Edge function `equipos-fotos` (`functions/equipos-fotos.ts`) — subir/borrar fotos con validación de magic bytes y tamaño |
| Portal del empleado | Edge function `portal` (`functions/portal.ts`) — portal por enlace firmado, sin sesión (migración 109) |

> `<PROJECT_NAME>`/`<INSFORGE_PROJECT_URL>` son placeholders a propósito — ver
> ["Documentación sensible" en `AGENTS.md`](AGENTS.md#documentación-sensible)
> antes de compartir este README o pegarlo en una IA externa.

Las 5 edge functions corren en **Deno Subhosting** (no Node) — de ahí
`Deno.env.get(...)` y el especificador de import `npm:@insforge/sdk`.
Type-check con `deno check` (`functions/tsconfig.json`, ver AGENTS.md
§Verificación), no `tsc`: un tsconfig de Node no resuelve `npm:` ni conoce el
global `Deno`.

## Conceptos del dominio

- **Empleado**: persona inventariada. No inicia sesión en el sistema. Tiene
  estado `Activo / Inactivo / Suspendido` y pertenece a una **empresa**.
  Su **área/obra** (función/asignación laboral, catálogo `areas_obras`) y su
  **ubicación** (lugar físico, catálogo `ubicaciones` — el mismo que usan los
  equipos) son dos ejes independientes desde la migración 059: ninguno se
  deriva del otro. Antes de esa migración estaban mezclados (`areas_obras`
  tenía una `ubicacion_id` opcional) — se separaron porque no eran el mismo
  concepto: "Almacén" es un área funcional de logística, no un lugar.
- **Staff**: quien sí inicia sesión (tabla `staff`, 1:1 con `auth.users`).
  Dos roles: **JEFE** (todo: eliminar, staff, auditoría) y **ASISTENTE**
  (operativo). Aplicado con RLS en todas las tablas.
- **Permisos de módulo** (`staff_modulos_permisos`, migración 056): además
  del rol, cada ASISTENTE tiene una lista de módulos operativos habilitados
  (Tickets, Empleados, Correos, Licencias, Equipos, Base de Conocimiento,
  Problemas, Encuestas). Un módulo sin fila para ese usuario se oculta del
  sidebar y bloquea la navegación directa por URL (router guard) — eso
  sigue siendo solo control de UI. Pero desde la migración 068, licencias,
  equipos y correos (cuentas) **también lo exigen en RLS**
  (`tiene_permiso_modulo('...')`, JEFE exento siempre): un ASISTENTE sin el
  módulo ya no puede leer/escribir esas tablas vía SDK directo, no solo que
  desaparecen del sidebar. `empleados` es la excepción a propósito: el
  SELECT sigue abierto a cualquier staff activo (Equipos/Licencias/Correos
  embeben el nombre del empleado asignado), solo alta/edición quedan
  gateadas por el módulo. JEFE siempre ve los 8 módulos, sin excepción.
- **Cuenta**: una credencial en una plataforma. Tres tipos (`tipo_cuenta`):
  - `personal` — de una sola persona; **se da de baja junto con el empleado**
    (un trigger de BD impide dos titulares activos, igual que `reutilizable`).
  - `reutilizable` — un titular a la vez; al salir el titular queda **Libre**
    para heredarse al siguiente (mismo trigger de exclusividad).
  - `compartida` — varios titulares simultáneos.
- **Asignación** (`asignaciones_cuenta`): quién tiene/tuvo cada cuenta.
  `fecha_fin NULL` = activa. Nunca se borra: es el historial.
- **Rotación**: cuando una cuenta reutilizable/compartida pierde un titular,
  un trigger la marca `requiere_rotacion = true` (badge "Rotar contraseña" y
  pendiente en el Dashboard) hasta que alguien cambie la contraseña. Es
  advertencia, no bloqueo.
- **Entrega**: enlace de un solo uso (`/entrega/<token>`) con las credenciales
  de un empleado. Expira en 24 h o al abrirse. Es lo que se envía por WhatsApp
  (nunca contraseñas en el mensaje).
- **Licencia**: software comprado con N asientos (`cantidad`). Dos variantes:
  - **Con login** (`cuenta_id`) — el usuario de acceso es un correo compartido
    del módulo Correos (ej: `autocad@inacons.com.pe`). Si el software tiene
    **contraseña propia** distinta a la del correo (caso AutoCAD), va cifrada
    en `clave`; si `clave` es NULL se entra con la contraseña del correo. Los
    usuarios de la licencia son las asignaciones de ese correo y un trigger
    impide asignar más personas que asientos. Se asigna con el mismo botón
    "Asignar a un empleado" de la lista de Licencias que las licencias sin
    login (`licenciasApi.asignarUsuario`, delega en `asignarCuentaExistente`
    del módulo Correos) — no hace falta ir a otro módulo.
  - **Sin login** (`clave`) — clave/serial cifrada en servidor (revelado
    auditado); los usuarios van en `asignaciones_licencia`, con el mismo tope.

  Las suscripciones con `fecha_vencimiento` a ≤30 días aparecen como pendiente
  en el Dashboard. La baja de empleado también libera sus asientos.

- **Ticket**: reporte de soporte, público y sin sesión (el empleado **nunca**
  entra al sistema). **Desde el 2026-11-13 la creación está cerrada** (la mesa
  de ayuda pasó a Kapo TI: la acción `crear` responde `creacion_cerrada` salvo
  el secret `TICKETS_CREACION_ABIERTA = 'si'`); los tickets existentes se
  siguen atendiendo y calificando. Se creaba desde `/soporte/nuevo` pidiendo el **DNI** del
  empleado: el backend intenta emparejar por DNI contra `empleados` (si no
  hay match, el ticket se crea igual con `vinculado = false` para revisión
  manual — el emparejamiento nunca bloquea el envío). Ya no existe la ruta de
  entrada con **token de entrega** en la URL (autorresolvía el empleado sin
  pedirle DNI) — se retiró el 2026-08-17 (migración 067, ver
  `docs/HISTORIAL-AUDITORIAS.md`); el único token de este flujo es el
  **token de ticket** (seguimiento del reporte). El staff
  también puede abrir tickets internos desde `/tickets` (a nombre propio o de
  un empleado), donde además tiene botones para copiar los enlaces públicos
  de reportar (`/soporte/nuevo`) y de búsqueda por DNI (`/soporte/buscar`) para
  difundirlos a los empleados. Cada ticket tiene código (`TCK-####`) y token
  propio; con el token el empleado sigue su caso en `/soporte/:token` (solo ve
  comentarios no internos) sin volver a autenticarse, con CTAs para copiar el
  enlace/código, o puede recuperarlo en `/soporte/buscar` (por DNI, tickets
  activos y los resueltos por calificar, limitado por IP). Flujo de estados
  guiado por botones (no un select libre):
  desde `abierto`, el staff elige **Rechazar** (estado terminal `rechazado`,
  pide motivo obligatorio visible al empleado, sin encuesta) o **Iniciar
  atención** (pasa a `en_progreso`, exige elegir de una vez prioridad + nivel
  de atención N1/N2/N3 + asignado a — precargado con quien inicia, editable).
  **Cierre según el procedimiento de TI (migración 120)**: en curso, **Resolver**
  pide la **solución aplicada** (obligatoria; la base la publica como comentario
  **visible** para el empleado, «Solución aplicada: …») y deja el ticket en
  `resuelto`, esperando al empleado: **calificar la atención (1 a 5) lo cierra**
  (`cerrado_por = 'usuario'`). Si no califica en **24 horas corridas**
  (parámetro `horas_autocierre_resuelto`), `cerrar_resueltos_vencidos()` lo
  cierra como **«Cerrado automático – Sin validación»** (`cerrado_por =
  'sistema'`, encuesta anulada; se cuenta aparte y nunca como satisfecho). Sin
  empleado vinculado nadie puede calificar: se cierra al resolver
  (`sin_solicitante`). Ningún staff cierra un resuelto (la whitelist lo
  rechaza), y ya no hay «Cerrar seleccionados». Una **calificación de 1 o 2**
  avisa al técnico asignado (notificación `ticket_calificacion_baja`) y entra
  en **Calificaciones por revisar** (`/tickets/calificaciones`): a más tardar
  el día hábil siguiente, el técnico **reabre** el ticket (sin ser JEFE, solo
  por esta vía) o deja una **nota interna**; las dos quedan en el historial
  (`calificacion_revisada`) y en el reporte de Satisfacción. La condición de
  cierre del procedimiento (p. ej. el registro en KAPO Almacén) vive fuera del
  sistema: la solución debe citarla; mientras se espera a Almacén o a un
  proveedor el ticket sigue en curso con una nota. Fuera de la revisión, solo
  el **JEFE** puede **Reabrir** un ticket resuelto/cerrado/rechazado
  (`reabrir_ticket`: estado y motivo como nota interna en una transacción) —
  conserva prioridad/nivel/asignado previos. Al resolverse con empleado
  vinculado, se reutiliza el **mismo token** del ticket para el enlace de
  encuesta (`/soporte/:token/satisfaccion`; una encuesta por cada resolución) — a diferencia de
  Bitrix24, el empleado no tiene que anotar ningún ID. Esa página consulta
  primero si ya se respondió (`encuestaEstado`) antes de mostrar el
  formulario, para que un refresco después de enviar no la haga parecer
  reenviable. `ticket_eventos` es la hoja de vida append-only del ticket
  (asignaciones, cambios de estado/prioridad/nivel de atención, fallos de
  correo, envío/respuesta de encuesta). **Canal de entrega de la encuesta**
  (sin correo, ver más abajo): el mismo formulario (`EncuestaSatisfaccionForm.vue`)
  se **embebe** en `/soporte/:token` en cuanto el ticket pasa a `resuelto` —
  el empleado ya tiene ese enlace de seguimiento desde que creó el ticket, no
  hace falta que navegue a otra URL. Si la encuesta no existe todavía para
  ese ticket (sin empleado vinculado) o falla la consulta, el bloque
  simplemente no aparece — no rompe una página de seguimiento que por lo
  demás carga bien. Además, en `/tickets/:id` el staff tiene un botón
  **"Copiar mensaje de WhatsApp"** (junto a "Satisfacción", visible mientras
  la encuesta esté sin responder) que copia al portapapeles un mensaje con
  el enlace directo — mismo patrón de copiar-y-pegar que el enlace de
  soporte (`copiarEnlaceSoporte()`, `TicketsView.vue`), sin abrir WhatsApp
  por su cuenta. El consolidado histórico (`/tickets/satisfaccion`, sin
  recorte de periodo) tiene buscador propio + chip **"Solo insatisfechos"**
  (nivel ≤ 3) sobre "Todas las respuestas"; "Por solicitante"
  (Respondidas/Pendientes) y "Por técnico" (Total/Respondidas) muestran
  además el desglose de respuestas por nivel (1 a 5), calculado en el
  cliente sobre el histórico ya cargado — sin tocar la RPC. Botón
  **"Descargar PDF"** con KPIs + esas dos tablas + "Todas las respuestas"
  (40 más recientes) + una sección aparte de "Respuestas con baja
  satisfacción" ordenada peor-primero. *(Esa pantalla y su PDF se retiraron al
  centralizar los reportes en `/reportes`, migración 117: `/tickets/satisfaccion`
  redirige a `/reportes/satisfaccion` y `reporteSatisfaccion.js` y
  `core/pdfReporte.js` ya no existen.)* **Workspace de 3 columnas** (`/tickets`, modo
  Triage — por defecto desde el Plan Maestro v2, Frente 2, 2026-09-04; el
  modo Tabla sigue disponible; la selección múltiple y la reasignación en
  lote se retiraron el 2026-10-21): Bandejas + lista angosta + `TicketDetallePanel.vue`, que a su vez
  gana una 3ra columna de **contexto** (equipos asignados al solicitante,
  artículos de KB relacionados, problema vinculado — colapsable, con botón
  propio en el header del panel) y una sección de **Acciones rápidas** con
  2 macros para copiar al portapapeles: "Pedir más información" (nueva) y
  "Resuelto + encuesta" (la misma de arriba, ahora también disponible acá).

- **Equipo**: activo físico con código de inventario único (etiqueta), tipo
  (catálogo `tipos_equipo` con plantilla de specs y accesorios por tipo),
  serie, garantía y costo. El estado guardado es **solo el físico**
  (`operativo / en_reparacion / de_baja / perdido`); "Disponible/Asignado" se
  **deriva** de la asignación activa — nunca se escribe a mano. Regla clave:
  **la baja de empleado NO cierra asignaciones de equipos** — quedan
  "pendientes de devolución" (rojo en el Dashboard) hasta registrar la
  devolución física con su condición. `eventos_equipo` es la hoja de vida
  append-only del activo (escrita por triggers, inmutable desde el cliente).
  Un equipo se asigna a una **persona o a una ubicación** (catálogo
  `ubicaciones`: almacenes, áreas, sedes — exactamente uno de los dos por
  asignación). Mover entre ubicaciones es libre; si lo tiene una persona,
  se exige registrar la devolución primero. En `/equipos`, 3 tarjetas KPI
  (Libres para entregar / Ocupados / En reparación, sobre todo el
  inventario, no solo la página filtrada) resumen la disponibilidad de un
  vistazo y filtran la lista al hacer clic. La "Hoja de vida" (histórico de
  eventos + fotos + especificaciones técnicas + accesorios) se abre en un
  panel lateral (drawer), no en un modal centrado — mismo componente
  `AppDialog.vue` compartido (`components/ui/`, antes `Modal.vue`), con su prop `lateral`.

- **Notificación**: aviso persistente para el staff sobre eventos
  concretos: los 4 de la migración 045 (`ticket_creado`, `cuenta_creada`,
  `empleado_alta`, `empleado_baja`) y los que se sumaron después, sobre todo de
  tickets (asignación, cambio de estado, comentario nuevo, calificación baja y
  escalamiento) y `empleado_suspendido`; la lista vigente es el CHECK
  `notificaciones_tipo_check` (11 valores, uno de ellos retirado: `ticket_correo_fallido`).
  Cada evento tiene su propio trigger explícito — no es un
  motor de reglas genérico (decisión deliberada, migración 045). Cada
  usuario de staff tiene su propio estado leído/no-leído
  (`notificaciones_lecturas`) sobre la misma notificación. Se muestra en la
  campana del layout (`NotificacionesCampana.vue`) vía el canal realtime
  `notificaciones:nuevas`. Distinto del aviso emergente de "ticket nuevo"
  (canal `tickets:nuevos`, migración 044), que es solo un toast efímero con
  sonido, sin persistencia ni estado de lectura. **Ese canal `tickets:nuevos`
  se retiró en la migración 052**: hoy el aviso sale de `notificaciones:nuevas`.
- **Encuesta** (módulo `/encuestas`, JEFE crea/edita): plantilla reutilizable
  de preguntas (5 tipos: texto corto/largo, opción única, escala 1-5, sí/no)
  que se relanza como **ronda** (`encuesta_rondas`) cada vez que se quiere
  recolectar feedback, con su propio link público (`/encuesta/:slug`) y sus
  propias respuestas anónimas (`encuesta_respuestas`) — las rondas nunca
  mezclan respuestas entre sí. Las preguntas de una plantilla quedan
  congeladas en cuanto tiene alguna ronda. **No confundir con la encuesta de
  satisfacción de un ticket** (`ticket_satisfaccion`): esa es automática,
  por ticket cerrado y con el empleado vinculado; esta es manual, genérica
  (p. ej. clima laboral) y sin relación con tickets.

## Flujos principales

1. **Alta guiada**: Empleados → "Registrar empleado" → guarda → aterriza en la
   ficha (`/empleados/:id?nuevo=1`) con guía de 5 pasos: registrado → cuenta de
   correo → **credenciales entregadas** (enviar por WhatsApp — requisito, no
   opcional: tener la cuenta creada no es lo mismo que el empleado ya la
   conozca) → equipo y licencia (ofrecidos, no exigidos). Cada paso pendiente
   trae su propio botón, que abre directo el formulario/acción que corresponde
   (`core/dominio-empleados.js`, `pasosAlta()`).
2. **Baja**: botón "Dar de baja" → modal con resumen de qué pasará con cada
   cuenta (personales se dan de baja, reutilizables quedan libres, compartidas
   pierden a ese usuario) → confirmar. Al confirmar, un checklist animado
   (retardo fijo de 300ms por ítem) muestra cada escritura del RPC atómico
   `dar_baja_empleado()` marcándose una por una — el último ítem solo se marca
   listo cuando el RPC real también resolvió, nunca antes. Las cuentas
   heredables quedan marcadas "Rotar contraseña"; los equipos, aparte, quedan
   como último ítem "pendiente" (no "hecho": la baja nunca los toca, ver
   Modelo de seguridad).
3. **Auditoría**: cada vez que alguien **ve, copia o envía** una contraseña
   queda registrado en `accesos_log`. El JEFE lo consulta en `/actividad`.
4. **Soporte por ticket**: el empleado reporta un problema en `/soporte/nuevo`
   (con o sin token de entrega) → recibe su código y token en pantalla → el
   staff lo triaga en `/tickets` (asignar, priorizar, comentar interno/visible
   vía Timeline) → al cerrar, se genera la encuesta de satisfacción
   reutilizando el mismo token (sin aviso por correo: el sistema no envía
   avisos/notificaciones por correo, ver nota más abajo). Canal real: el
   formulario se embebe solo en `/soporte/:token` (el empleado ya tiene ese
   enlace) y el staff puede copiar un mensaje de WhatsApp con el enlace
   directo desde `/tickets/:id`.

## Modelo de seguridad

- Las contraseñas se cifran **en el servidor** (AES-256-GCM). Las claves viven
  en los secrets de InsForge: `CRED_KEY_V2` (formato `enc2:`) y
  `CRED_KEY_LEGACY` (formato histórico `enc:`). **Ninguna clave llega al
  navegador.**
- Los listados no traen contraseñas (ni cifradas). Se revelan bajo demanda vía
  la edge function (`frontend/src/api/passwords.js`), que verifica staff activo
  y audita cada revelado. Desde la migración 060, revelar/enviar una
  contraseña de Cuentas o Licencias exige además el permiso individual
  `credenciales.ver` (`staff_permisos`) — JEFE siempre lo tiene; a un
  ASISTENTE se le otorga/revoca desde Configuración·Staff. El gate real vive
  en `functions/credenciales.ts` (única fuente de verdad desde la migración
  088, ver `AGENTS.md`); el del frontend es cosmético.
- `accesos_log` no tiene políticas de escritura para usuarios: solo la edge
  function (cliente admin) escribe. Ni el JEFE puede alterar la auditoría.
- En formularios de edición, el campo contraseña vacío significa "mantener la
  actual" — la contraseña vigente nunca se precarga.
- La página `/entrega/:token` es pública (sin sesión) e incluye la política de
  soporte: solo por ticket, con enlace a `/soporte/nuevo` (pide DNI como
  cualquier otro ingreso; desde 2026-08-17 ya no propaga el token de entrega
  como query param — quedaba en el historial/URL del navegador reutilizando
  un secreto ya consumido; la ruta `/ticket/nuevo` quedó solo como redirección
  a `/soporte/nuevo`) — ya no enlaza al helpdesk externo de Bitrix24.
- Las tablas `tickets` y `ticket_satisfaccion` no tienen política de INSERT
  para clientes: solo la edge function `tickets` (cliente admin) escribe,
  igual que `entregas`. `ticket_eventos` es append-only por trigger.
- **Sin registro público**: `disable_signup = true` en `insforge.toml`. El
  staff lo aprovisiona solo el JEFE desde el dashboard; el trigger de auto-alta
  crea la fila `staff` **inactiva** (`activo = false`) y el JEFE la activa a
  mano (defensa en profundidad, migración 018).
- **Política de contraseñas** de staff: mínimo 12 caracteres con número,
  minúscula, mayúscula y símbolo (`insforge.toml`).
- **Rate-limits**: el revelado de contraseñas está topado por usuario
  (40 / 5 min, vía `accesos_log`); la búsqueda pública por DNI, por IP y por
  DNI (`ticket_busqueda_intentos`); la creación pública de tickets, por IP
  (8 / 10 min, `ticket_creacion_intentos`, migración 037 — no aplica a
  tickets creados por staff autenticado); las respuestas a encuestas
  públicas, por IP (`encuesta_respuesta_intentos`, migración 043).
- **Tickets públicos**: `titulo`/`descripcion` tienen tope de longitud en
  servidor (200 / 5000 caracteres).
- **Baja de empleado atómica** (migración 038): las 4 escrituras (cerrar
  asignaciones de cuenta/licencia, dar de baja cuentas personales, marcar
  Inactivo) corren en una sola transacción de servidor vía RPC
  (`dar_baja_empleado`), no como 4 updates secuenciales desde el cliente.
- **Integridad de tickets** (migración 019): un ticket `cerrado`/`rechazado`
  solo sale de ese estado si el JEFE lo reabre; `token`, `codigo`, `origen` y
  `creado_por` son inmutables tras la creación.
- El historial de auditorías (seguridad estática 2026-07-07 + auditoría
  integral 2026-08-05, arquitectura/UX/seguridad/QA/DevOps/performance/datos)
  vive consolidado con el estado de cada hallazgo en
  `docs/HISTORIAL-AUDITORIAS.md`.

## Estructura del repo

```
├── frontend/               # SPA Vue 3
│   └── src/
│       ├── api/
│       │   ├── insforge.js    # capa de datos (PostgREST vía SDK)
│       │   └── passwords.js   # todo lo que toca contraseñas → edge function
│       ├── styles/
│       │   ├── main.css        # @theme de Tailwind (único lugar con tokens)
│       │   └── componentes.css # primitivas oficiales (.campo, .notif, .cred...)
│       ├── components/
│       │   ├── ui/             # wrappers de PrimeVue + componentes base (AppButton, AppTable, AppPortal...)
│       │   └── shared/         # AppLayout, AppNav, ConfirmDialog, MenuAcciones, ...
│       ├── core/              # dominio-*.js, formatters, toast, utils, paginacionRender.js, tagRol.js
│       ├── maqueta/           # datos inventados para `npm run dev:maqueta` (sin backend)
│       ├── modules/           # una carpeta por módulo de UI
│       │   ├── accesosSensibles/ # accesos sensibles con visibilidad por fila (JEFE con permiso)
│       │   ├── actividad/     # auditoría (solo JEFE)
│       │   ├── auth/          # login + reestablecer contraseña (código por email)
│       │   ├── configuracion/ # /configuracion con pestañas: Empresas, Plataformas,
│       │   │                  #   Tipos de equipo, Ubicaciones, Staff (JEFE)
│       │   ├── correos/       # cuentas reutilizables/compartidas
│       │   ├── cuentas/       # panel de accesos de un empleado + formularios
│       │   ├── cambios/       # gestión de cambios (107)
│       │   ├── dashboard/     # stats + pendientes accionables
│       │   ├── empleados/     # lista, ficha (/empleados/:id), alta, baja
│       │   ├── empresas/  plataformas/  staff/   # paneles embebidos en Configuración
│       │   ├── licencias/     # licencias de software con tope de asientos
│       │   ├── equipos/       # inventario físico: entrega/devolución/hoja de vida
│       │   ├── entregas/      # página pública /entrega/:token
│       │   ├── tickets/       # mesa de ayuda: público (nuevo/seguimiento/encuesta) + staff (bandeja/detalle)
│       │   ├── kb/            # Base de Conocimiento
│       │   ├── problemas/     # Gestión de Problemas (Fase 2) y KEDB (106)
│       │   ├── portal/        # portal del empleado por enlace (/mi/:token, 109)
│       │   ├── reportes/      # /reportes: catálogo único de reportes (117)
│       │   ├── solicitudes/   # solicitudes de servicio (108)
│       │   ├── encuestas/     # encuestas anónimas reutilizables (plantilla + rondas)
│       │   └── soporte/       # portal público de tickets
│       ├── router/            # rutas + guards (meta.public para entregas y tickets)
│       └── stores/            # Pinia (incluye `notificaciones` — campana del layout)
├── functions/
│   ├── credenciales.ts     # edge function: encrypt / revelar / entregaCrear / entregaAbrir / version
│   ├── tickets.ts          # edge function: catalogo / crear / seguimiento / buscarPorDni /
│   │                       #   encuestaEstado / encuesta / version
│   ├── encuestas.ts        # edge function: abrir / responder / version (rondas de encuesta pública)
│   ├── equipos-fotos.ts    # edge function: subirFoto / eliminarFoto / version (staff, valida magic bytes)
│   ├── portal.ts           # edge function: abrir / confirmarEquipo / version (portal del empleado, sin sesión)
│   ├── _shared/            # helpers comunes que el build inlina en cada function
│   └── dist/               # lo que se despliega (generado con `npm run build:functions`; se comitea, no se edita)
├── migrations/             # 001..089 + 099..123 (090–098 reservadas al plan V2 de Tickets, sin archivo; no hay 105) — esquema completo, en orden, comentado
│   └── rollback/           # rollbacks fuera de la secuencia lineal (075)
├── docs/                   # documentación: empezar por docs/INDICE.md
│   ├── INDICE.md              # índice de toda la documentación y reglas para mantenerla
│   ├── GUIA-ARRANQUE-LOCAL.md # instalar, configurar frontend/.env y arrancar en local
│   ├── DESPLIEGUE.md          # despliegue por capas, checklist y producción
│   ├── MIGRACIONES.md         # historial de migraciones (la fuente es migrations/)
│   ├── CI-Y-PRUEBAS.md        # secrets y cuentas de CI, pruebas de integración
│   ├── CONTINUIDAD.md         # respaldos, claves de cifrado y estado del backend
│   ├── PROTECCION-DATOS.md    # datos personales: qué guarda, cuánto, quién accede, cómo se purga
│   ├── PANORAMA-SISTEMA.md    # arquitectura, modelo de datos y decisiones verificadas
│   ├── CUADRO-SUBCATEGORIAS-TICKETS.md # procedimiento de TI por subcategoría de ticket
│   ├── GOTCHAS-CLI.md         # gotchas del CLI de InsForge: leer antes de aplicar una migración
│   ├── SISTEMA-DISENO.md      # sistema de diseño vigente: tokens, componentes, recetas de página
│   ├── NOTAS-DISENO-ANTERIOR.md # (histórico) qué se rescató del sistema Carbon anterior
│   ├── HISTORIAL-AUDITORIAS.md # hallazgos de auditoría con estado y pendientes de despliegue
│   ├── CHANGELOG.md           # qué cambió y cuándo (documentación, producto, diseño)
│   ├── esquema/snapshot.json  # esquema vivo (generado con `npm run snapshot`; no se edita a mano)
│   ├── archivo/               # historia retirada (versiones v1 de AGENTS.md, apéndices de diseño, planes superados)
│   └── auditorias/            # revisiones por ciclo (ciclo-21, 22, 23); el estado vigente vive en HISTORIAL-AUDITORIAS.md
├── AGENTS.md               # contexto para agentes de código
└── insforge.toml           # config del backend (auth por código, contraseña mínima de 12)
```

## Arranque local

Instalar, configurar `frontend/.env` y arrancar el frontend: ver
[docs/GUIA-ARRANQUE-LOCAL.md](docs/GUIA-ARRANQUE-LOCAL.md). Sin backend disponible,
`npm run dev:maqueta` abre la interfaz con datos inventados.

## Operación

| Tema | Documento |
| --- | --- |
| Estado del backend, respaldos y claves de cifrado | [docs/CONTINUIDAD.md](docs/CONTINUIDAD.md) |
| Despliegue por capas, checklist y producción | [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md) |
| Historial de migraciones | [docs/MIGRACIONES.md](docs/MIGRACIONES.md) |
| CI, secrets y cuentas de prueba | [docs/CI-Y-PRUEBAS.md](docs/CI-Y-PRUEBAS.md) |
| Gotchas del CLI de InsForge (leer antes de aplicar una migración) | [docs/GOTCHAS-CLI.md](docs/GOTCHAS-CLI.md) |
| Índice completo de la documentación | [docs/INDICE.md](docs/INDICE.md) |

Los pendientes vigentes están en [docs/PANORAMA-SISTEMA.md](docs/PANORAMA-SISTEMA.md) §7;
el estado de cada hallazgo, en [docs/HISTORIAL-AUDITORIAS.md](docs/HISTORIAL-AUDITORIAS.md).
