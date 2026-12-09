# AGENTS.md

> **Materen — Sistema TI**: panel interno de TI (empleados, accesos y
> contraseñas, tickets/ITSM, correos compartidos, licencias, equipos).
> Vue 3 + Pinia + PrimeVue v4 Unstyled + Tailwind v4 sobre InsForge
> (Postgres + RLS + edge functions Deno). Reglas de UI: `frontend/AGENTS.md`.
> Historia completa de las reglas (el porqué de cada una, fechado):
> `docs/archivo/AGENTS-hasta-v1.md`.

**El estado del repo no se anota a mano acá** (se pudre). Fuente de verdad:

| Qué | Dónde |
| --- | --- |
| Migraciones aplicadas | `public.schema_migrations` + último número en `migrations/` |
| Esquema vivo (policies, triggers, funciones, índices) | `docs/esquema/snapshot.json` (`npm run verify:db`) |
| Continuidad, respaldos y estado del backend (cierre de InsForge, 2026-12-08) | `docs/CONTINUIDAD.md` |
| Índice de toda la documentación y reglas para mantenerla | `docs/INDICE.md` |
| Arranque local (frontend/.env, `npm run dev`, verificar el backend) | `docs/GUIA-ARRANQUE-LOCAL.md` |
| Qué cambió y cuándo | `docs/CHANGELOG.md` |
| Hallazgos abiertos/cerrados y pendientes de despliegue | `docs/HISTORIAL-AUDITORIAS.md` |
| Esquema real y decisiones | `docs/PANORAMA-SISTEMA.md` + `migrations/*.sql` |
| Sistema de diseño | `docs/SISTEMA-DISENO.md` |
| Conteo de tests | correr `cd frontend && npm test` |

⚠️ Una rama puede no tener las últimas migraciones de `main`: numerar una
nueva comparando contra `origin/main`, no contra el working tree.

**Precedencia**: `README.md` describe intención; ganan el esquema real
(`migrations/*.sql`) y, en UI, `styles/main.css` (`@theme`) y los presets
`components/ui/pt/*`.

Leer antes de tocar: `README.md` (dominio y flujos), `docs/PANORAMA-SISTEMA.md`
y — **obligatorio antes de aplicar una migración** — `docs/GOTCHAS-CLI.md`.
Puerta de entrada a la documentación: `docs/INDICE.md`.

**Estado del backend**: InsForge cerró su plataforma el 2026-12-08 y el proyecto no se
puede restaurar; `docs/CONTINUIDAD.md` lo registra. No se da por operativo ningún flujo
que dependa del backend sin comprobarlo antes (`docs/GUIA-ARRANQUE-LOCAL.md`, §5).

## Invariantes — no romper

1. **`disable_signup` = `true`, siempre.** El trigger `handle_new_staff_user`
   crea el staff **inactivo** y siembra sus **tres** `insert` (staff + 8 filas
   de `staff_modulos_permisos` + la fila de `staff_permisos`). Reescribirlo sin
   uno de los tres, o reabrir el registro, reintroduce la escalada **H-CRIT**.
2. **Contraseñas nunca en listados ni precargadas en formularios.** Todo pasa
   por `api/passwords.js` → edge function `credenciales` (cifra con claves de
   servidor, audita en `accesos_log`). Nunca cifrado en el cliente.
3. **Softdelete (`deleted_at`) en todo.** DELETE físico solo JEFE, vía RLS.
   **Excepción vigente (079):** `equipo_accesorios` y `equipos_importacion` admiten DELETE por el staff con módulo
   `equipos` (hoy la edición de accesorios borra y reinserta desde el cliente). Propuesta D2 del Ciclo 22 (pendiente del
   dueño): mantener la excepción documentada y pasar el reemplazo de accesorios a una RPC atómica; no se amplía a otras tablas.
4. **`credenciales.ver` tiene una sola fuente de verdad: `public.puede()` (migración 099).**
   `tienePermisoCredenciales()` (`functions/credenciales.ts`) llama a la RPC `puede(p_user, 'credenciales.ver')`
   por `functions/_shared/permisos.ts` (cliente admin: `auth.uid()` sería NULL; FAIL-CLOSED: un error de la RPC es
   500, solo un `false` explícito niega con 403; corta por `rol === 'JEFE'` antes). Desde la 088 no existe el gemelo
   SQL `tiene_permiso_credenciales_ver()` (huérfano); si una policy necesita el mismo chequeo, usa `puede_actual()`.
   El toggle del frontend es cosmético: la barrera es el servidor.
5. **`tienePermisoModulo()` idem:** `credenciales.ts` y `equipos-fotos.ts` ya no repiten la regla a mano: consultan
   `puede(p_user, 'modulo:<id>')`. Las policies conservan `tiene_permiso_modulo()` como wrapper de la misma regla y
   las RPC `SECURITY DEFINER` llevan su guard (en línea en la 086; `exigir_permiso()` en las posteriores a la 099).
6. **No usar `db migrations up`.** Leer `docs/GOTCHAS-CLI.md` y verificar con un
   `select` después de aplicar — siempre.
7. **No quitar `functionsUrl` de `getClient()`** (`api/client.js`): sin él, el
   SDK adivina un host que no existe (y lo cambió entre versiones menores).
8. **No fijar de memoria el conteo de tests.** La suite debe cerrar en 0 fallas.
9. **Documentación en el mismo cambio** (y una línea en `docs/CHANGELOG.md`).
   Un PR que cambia comportamiento sin tocar documentación queda incompleto.
10. **Ante conflicto entre documentación y código, gana el código.**
11. **Español en todo** y nunca tutear en la UI: impersonal en títulos,
    imperativo de usted en formularios, errores y mensajes al empleado.
12. **Commit antes que producción.** Ninguna migración se aplica ni ninguna edge
    function se redespliega sin que su commit exista ya en el repositorio
    (mergeado en la rama que corresponde). Aplicar primero y comitear después
    dejó `main` semanas desincronizado de producción (Ciclo 14, 2026-09-26; ver
    `docs/HISTORIAL-AUDITORIAS.md`). Es disciplina, no configuración.

## Documentación sensible

`README.md`, este archivo, `docs/HISTORIAL-AUDITORIAS.md` y `docs/CHANGELOG.md`
usan `<INSFORGE_PROJECT_URL>`/`<PROJECT_NAME>` en lugar de valores reales: no
reintroducirlos. Con datos reales, funcionales, que no se comparten ni se
"limpian": `frontend/vercel.json`, `frontend/public/vercel.json` (CSP con la
URL real y el DSN de Sentry), `.insforge/project.json`, `frontend/dist/**`,
`frontend/.env`. Datos de la empresa (p.ej. el Excel de activos) nunca al repo:
`*.xlsx` está en `.gitignore`. Nombres de tablas/funciones SQL no son secretos.

## Reglas de dominio

- **Diagnóstico contra producción**: preferir un branch de InsForge
  (`npx @insforge/cli branch create`). Si no es viable, limpiar los datos de
  prueba en la misma sesión y dejarlo registrado en `HISTORIAL-AUDITORIAS.md`
  o `CHANGELOG.md`. Los códigos de `sequence` (`TCK-00XX`) nunca se revierten.
- **Permisos de módulo** (`staff_modulos_permisos`, 056): controlan sidebar y
  router, y desde 068/072/079/081-083 también RLS vía `tiene_permiso_modulo()`
  (JEFE exento). **Excepción deliberada**: el SELECT de `empleados` no lleva
  gate (Equipos/Licencias/Correos embeben su nombre); solo INSERT/UPDATE.
  `categorias_ticket` y `ubicaciones` quedan en `es_staff()` a propósito
  (satélites de dos módulos, decisión pendiente).
- **Solicitudes (108)**: el trámite lo guarda el servidor; los pasos de otros módulos se marcan solos
  por triggers; permiso = `empleados` (el CHECK de 056 no admite otro). `solicitudes` no tiene
  INSERT/UPDATE de cliente: solo sus RPC. Un paso obligatorio solo lo omite un JEFE.
- **KEDB (106)**: un problema con `error_conocido` no cierra sin `workaround` o `causa_raiz`;
  `ticket_kb_usos` solo se escribe por `registrar_uso_kb_ticket`; publicar un workaround como JEFE
  deja el artículo `publicado`, otro rol lo deja `en_revision`; `crear_kb_desde_ticket` exige un
  ticket resuelto o cerrado y una solución.
- **Cambios (107)**: permiso `tickets`, más `rol:jefe` para aprobar y rechazar (no hay módulo propio: el
  CHECK de 056 admite 8). `cambios`, `cambio_eventos` y `cambio_tickets` solo se escriben por RPC. Un
  cambio no se borra, se cancela; fuera de borrador su contenido se congela; una emergencia sin
  aprobar no se cierra (plazo de 48 h). `servicios` lo escribe solo un JEFE (máximo 15 vivos).
  `deploy.mjs --cambio` valida el formato y registra `cambio_id`, pero no bloquea si el cambio no existe.
- **Portal del empleado (109)**: el enlace es un bearer token. Nunca se guarda su valor (solo `sha256`) ni se
  muestra más de una vez; su alcance nunca incluye contraseñas, URL ni notas; un token inválido responde
  siempre `no_existe`. `confirmado_por_empleado_at` solo lo escribe `portal_confirmar_equipo`;
  `portal_abrir` y `portal_confirmar_equipo` son solo `project_admin`. `functions/portal.ts` proyecta los
  campos uno a uno: un campo nuevo se agrega en la RPC, en la proyección y en el test 109b. «Mis tickets» lista solo
  los activos (abierto, en_progreso, reabierto; 122): `portal_abrir` y `maqueta/rpc-portal.js` se mueven juntos. Una
  migración que redefine algo de la 109 se agrega a la lista que `verificar-migraciones.mjs` aplica después de ella.
- **Reportes (115)**: ninguna métrica de tickets se calcula en el cliente. La fórmula vive en
  `v_ticket_hechos`; `v_kpi_*` son su corte mensual y `reporte_tickets()` la compone para un rango.
  `maqueta/rpc-reportes.js` sigue la misma aritmética (el escenario S17 del arnés lo exige). El reporte
  por técnico lo decide la RPC (solo JEFE). Un cambio de definición sube `definiciones_version`.
- **Catálogo de tickets (116)**: la prioridad inicial la fija `crear_ticket_publico` con la sugerida de la
  subcategoría (NULL = media); solo el staff manda otra. Reclasificar es por `reclasificar_ticket` (permiso
  `tickets` desde la 119; un ticket cerrado o rechazado, solo JEFE), que nunca cambia tipo ni prioridad y deja
  `categoria_cambiada`. La lista «Tickets por reclasificar» es solo JEFE. El valor `urgente` se muestra «Crítica».
- **Reportes centralizados (117)**: ningún módulo exporta ni arma reportes; todo vive en `/reportes`
  (`core/reportes.js` es el catálogo único: permiso, área y alcance). Una RPC por reporte con guard del módulo
  fuente (auditoría: `rol:jefe`) y núcleo `*_de` solo `project_admin`; la maqueta (`maqueta/rpc-reportes-*.js`)
  sigue la misma aritmética (S17 compara Inventario y Personal). Ninguna salida lleva DNI, contacto, IP ni
  user_agent. Los documentos de un registro (acta, etiquetas, expediente, hoja de vida, solicitud, cambio)
  siguen en su ficha.
- **Tablero de mesa de ayuda (118)**: «% resuelto» = de lo que ingresó en el período sin rechazar, cuánto ya está
  resuelto (nunca más de 100 %). El desglose por técnico (Tickets y Satisfacción) muestra a cada `staff.tecnico_mesa`
  y agrupa al resto en «Jefatura y otros» para que los totales cuadren; solo lo recibe el JEFE (también el técnico de
  cada respuesta de Satisfacción). La marca la cambia solo un JEFE (`trg_staff_tecnico_mesa`, 42501). Pendientes y
  tramos salen de `backlog_tickets_en()`. La situación de un solicitante usa los umbrales de `config_parametros`.
- **Cierre de tickets (120, procedimiento de TI)**: «Resolver» exige la solución (`nota_resolucion`), que la base
  publica como comentario visible; el ticket queda `resuelto` y **solo lo cierra** la calificación del solicitante
  (`responder_encuesta_ticket`, `cerrado_por = 'usuario'`) o el cierre automático a las `horas_autocierre_resuelto` (24)
  horas (`cerrar_resueltos_vencidos`, `'sistema'`, encuesta anulada, contado aparte y nunca satisfecho); sin
  solicitante se cierra al resolver (`'sin_solicitante'`). Ninguna sesión de staff hace `resuelto → cerrado`
  (whitelist con `quien`). Una calificación de 1 o 2 se revisa una vez con `revisar_calificacion_baja`: `reabierto`
  (el técnico reabre sin ser JEFE, solo por esta vía) o `nota`. Una encuesta por resolución (`resolucion_numero`).
  `cerrado_at`/`cerrado_por` solo los escribe `tickets_datos_transicion`.
- **Escalamiento (121)**: N1 Soporte, N2 Especializado, N3 Especialista interno o externo. `ticket_escalamientos` y
  `ticket_escalamiento_avances` solo se escriben por `escalar_ticket` / `devolver_nivel_ticket` /
  `registrar_avance_escalamiento` (permiso `tickets`); `tickets.nivel_atencion` es el nivel actual y, con el ticket en
  atención, solo cambia escalando o devolviendo (Iniciar fija el inicial). N2 reasigna (responsable obligatorio); N3
  conserva al responsable y avisa al JEFE. El solicitante ve nivel, fecha estimada y avances visibles, nunca el motivo
  ni el especialista; `nivel_atencion_publico()` y `NIVEL_PUBLICO` (dominio) se mueven juntos.
- **Creación de tickets cerrada (Kapo TI, 2026-11-13)**: la mesa de ayuda pasó a kapo.com.pe. `tickets` acción
  `crear` responde `creacion_cerrada` (público y staff) salvo el secret `TICKETS_CREACION_ABIERTA = 'si'`; el aviso del
  frontend sale de `CREACION_TICKETS_CERRADA` / `AVISO_NUEVO_SISTEMA` (`core/dominio-tickets.js`) y `AvisoNuevoSistema.vue`.
  Reabrir mueve juntos el secret y la constante. Los tickets existentes se siguen atendiendo y calificando.
- **Historial**: `asignaciones_cuenta` es append-only en la práctica — se
  cierran (`fecha_fin`), no se borran.
- Al editar una cuenta, `password_cambiada: true` solo si se escribió una
  contraseña nueva (si no, el update no toca `password`: preserva
  `requiere_rotacion` y `last_password_change`).
- El **token de entrega** (`entregas`) y el **token de ticket** son conceptos
  distintos. `tickets`/`ticket_satisfaccion`/`encuesta_respuestas` no tienen
  INSERT de cliente: solo escriben sus edge functions.

## Código

- Estilo: `<script setup>`, un store Pinia por módulo, capa de datos en
  `api/domains/*` con barrel `api/insforge.js` (su forma la fija
  `frontend/tests/insforge-api-shape.test.js`: un método nuevo se agrega ahí).
- **Helpers compartidos que no se vuelven a duplicar** (nacieron de copias que
  ya habían divergido, ARQ-01..08):
  1. `api/invocarFuncion.js` — `crearInvocador()`, única mecánica para llamar
     a una edge function; cada dominio aporta solo su mapa código → mensaje.
  2. `modules/equipos/ActaView.vue` + `acta-datos.js` — las actas son la ruta
     imprimible `/equipos/:id/acta/:asignacionId`; "Ver acta" es un enlace
     `target="_blank"` (se abre en el clic, sin `await` antes). Acciones de
     equipos (entregar, devolver, mover, estado, verificar) en
     `useEquiposAcciones` + `EquipoAccionesModales`, sobre las RPC de la 101.
  3. `modules/tickets/TicketCamposGestion|TicketComposer|
     TicketTimelineUnificado.vue` (feed único que reemplazó a TicketHistorial y TicketComentarios) — contenido compartido entre `TicketDetalleView` y
     `TicketDetallePanel`; las diferencias van como prop, nunca en uno solo.
  4. `stores/crearStorePaginado.js` — todo listado con paginación server-side
     (hoy: tickets, empleados, correos, equipos, licencias, kb, problemas);
     los catálogos simples salen de `crearCatalogoStore()`. Leer su regla de
     coherencia post-mutación antes de agregar un `crear`/`softDelete`.
  5. `composables/useFormularioModal.js` — todo formulario en modal (hoy 10).
  6. `composables/usePopoverFlotante.js` — popovers teletransportados
     (`NotificacionesCampana`, `AppFiltros`).
  7. `composables/useFiltrosUrl.js` — filtros V2 (vistas + chips) con la URL
     como fuente de verdad; todos los listados desde el 2026-09-25 (tabla
     por módulo en SISTEMA-DISENO §3.2.1). Un listado nuevo no se filtra con
     segmentados/selects ni lee `route.query` a mano.
     Componentes: `AppVistas` + `AppFiltros` (`docs/SISTEMA-DISENO.md` §3.2.1).
     La lógica vista ∩ chips de Tickets vive en `modules/tickets/filtrosTickets.js`.
- **Gotcha de `resetearFiltros()`** (bug de jul 2026: el store paginado
  conservaba un filtro que la pantalla ya no mostraba): Empleados, Equipos,
  Correos, KB, Licencias y Problemas lo siguen llamando en su `onMounted` y
  justo después aplican los filtros leídos de la URL (`useFiltrosUrl`): la
  URL manda. Tickets no lo llama: aplica en cada montaje TODAS las claves
  que salen de la URL y conserva el orden elegido.

## Backend

- **Migraciones**: `migrations/0XX_nombre.sql`, comentadas en español, una por
  archivo como fuente de verdad. Los rollbacks van en `migrations/rollback/`
  (fuera de la secuencia lineal). Aplicar con
  `node scripts/deploy.mjs migracion migrations/0XX_x.sql` (`--dry-run` primero:
  exige árbol limpio y HEAD en `origin/main`, ejecuta el bloque
  `-- Verificación` y registra checksum, `commit_sha` y entorno en
  `schema_migrations`); `apply-migration.mjs` es un alias en desuso. Nunca
  `db query` con cuerpos `$$`. Verificar siempre después.
- **Updates masivos en Windows**: un solo `UPDATE ... FROM (VALUES ...)` por lote.
- **Edge functions** (5: credenciales, tickets, encuestas, equipos-fotos y portal). El runtime exige UN archivo por function, así que los
  helpers comunes viven en `functions/_shared/*.ts` y se inlinan con
  `// @inline ./_shared/<modulo>.ts`: se edita la fuente (`functions/<nombre>.ts` o
  `_shared`), se corre `npm run build:functions` y se **commitea** `functions/dist/`
  (nunca se edita a mano; CI corre `check:functions`). Deploy:
  `node scripts/deploy.mjs function <nombre>` (despliega `dist/`, compara el código
  desplegado y registra en `function_deploys`).

  | Function | Qué hace | Notas |
  | --- | --- | --- |
  | `credenciales` | cifrar/revelar/entregas/auditoría; `mantenimiento` (autocierre y purga, 120) | secrets `CRED_KEY_V2`, `CRED_KEY_LEGACY`, `CRED_KEY_SENSIBLE` (accesos sensibles), `API_KEY`, `INSFORGE_BASE_URL`, `MANTENIMIENTO_SECRET`; auditoría fail-closed |
  | `tickets` | crear (cerrada desde 2026-11-13)/buscar/seguir tickets públicos, adjuntos | rate-limit por IP/DNI; secret `TICKETS_CREACION_ABIERTA` (`'si'` reabre la creación) |
  | `encuestas` | `abrir`/`responder` rondas anónimas | distinta de `ticket_satisfaccion` |
  | `equipos-fotos` | subir/borrar fotos (magic bytes + tamaño) | exige staff activo **con** módulo `equipos` |
  | `portal` | portal del empleado por enlace firmado (`abrir`, `confirmarEquipo`) | sin sesión; rate-limit por IP y por token; sin desplegar hasta aplicar la 109 |

- ⚠️ **Tope de fotos**: el `4` vive en dos lugares que se mueven juntos,
  `MAX_FOTOS_EQUIPO` (`core/dominio-equipos.js`) y `MAX_FOTOS_POR_EQUIPO`
  (`equipos-fotos.ts`). El CHECK `equipos_fotos_max` (migración 100, ya aplicada: figura en
  `docs/esquema/snapshot.json`) es la frontera dura.
- `schema_migrations`/`function_deploys` (069/070): qué está aplicado y
  desplegado; sin RLS, solo cliente admin. Acción `version` en las 5 functions.
- `functions/tsconfig.json` es solo para `deno check`; tocarlo no requiere deploy.
- **Trigger `created_by`**: `set_created_by_only()` asume esa columna; con otro
  nombre de autor (`ticket_comentarios.autor_id`) crear una función propia.

## Verificación

- `npm run lint` (raíz; cubre `frontend/src` y `functions/`).
- `npm run test:sql-local` (raíz; aplica `001…089` más las migraciones nuevas, las
  reaplica, corre `tests/db/triggers.test.sql` y los rollbacks sobre un Postgres
  en memoria con `@electric-sql/pglite`: no toca ninguna base). Obligatorio al
  escribir o cambiar una migración, antes de pedir que se aplique. No prueba RLS
  con los roles reales de InsForge, realtime ni concurrencia real.
- `npm run test:scripts` (raíz; pruebas de `deploy.mjs`, `snapshot-esquema.mjs`
  y el transporte SQL).
- `npm run verify:db` (raíz; snapshot de esquema contra producción, 0
  diferencias; cada cambio de esquema regenera `docs/esquema/snapshot.json`
  con `npm run snapshot` en el mismo PR).
- `npm run typecheck:functions` (raíz; requiere Deno — no usar `tsc`).
- `cd frontend && npm test` — 0 fallas. Los smoke de integración que se saltan
  lo hacen por secrets/cuentas que no están en el entorno local, no por estar rotos.
  Un verde de CI no se da por bueno sin mirar qué verificó (ver `test-integration` abajo).
- `cd frontend && npx vite build`.
- `node scripts/patrones-ui.mjs` (raíz): modal a mano, `<img>` sin `alt`,
  botón solo-ícono sin nombre accesible y las reglas de la versión "Expediente"
  (`docs/SISTEMA-DISENO.md`). Los incumplimientos heredados viven en
  `scripts/patrones-ui.baseline.json`, que solo puede encogerse
  (`--actualizar-baseline`); no se agregan entradas a mano.
- `npm run test:integration` (frontend) contra el backend real: requiere los
  secrets `VITE_INSFORGE_URL`, `VITE_INSFORGE_ANON_KEY`,
  `INSFORGE_TEST_STAFF_EMAIL/PASSWORD` (cuenta dedicada a CI). En CI, el job
  `test-integration` falla a propósito si falta alguno. **Que los secrets y las cuentas existan (P0-04, provisión) no
  significa que el job esté en verde**: estuvo en rojo en cada corrida desde al menos 2026-10-20 (pruebas que citaban
  métodos retirados, un empleado de prueba que ya no se podía borrar y una cuenta de pruebas con el correo sin
  verificar; ver `docs/auditorias/ciclo-23/PLAN-DE-MEJORA.md` §2b). El estado real se lee en Actions o en la API
  pública del repositorio (`.../actions/runs?branch=main`), no en esta línea. Las pruebas de `tests/integration/` solo
  corren con secrets, así que `frontend/tests/integration-metodos-vigentes.test.js` (sin secrets) exige que citen métodos que
  existen. Los fixtures de prueba son permanentes: desde la migración 102 un empleado no se puede borrar.
- `node scripts/test-db.mjs`: invariantes de triggers (SQL con rollback). **Corre contra producción y solo a mano**
  (carpeta enlazada y `insforge login` hechos; escribe y revierte, las secuencias no se revierten): **no corre en CI**
  desde el Ciclo 23 (el CLI no autentica en el runner, C13-e) y aborta si el CLI no responde en 120 s
  (`TEST_DB_TIMEOUT_MS`). Antes de aplicar una migración: `test:sql-local` (en CI) más este script (manual).
- Los discriminantes de autorización exigen un rechazo específico (SQLSTATE
  `42501`, `P0001` con el mensaje del guard, o el status HTTP real), nunca
  "hubo algún error"; sus mensajes nunca imprimen el payload.
- Prettier (`npm run format`) es de uso manual, no gate.
- Probar la function sin sesión:
  `npx @insforge/cli functions invoke credenciales --data '{"action":"entregaAbrir","token":"x"}'`
  → `{"ok":false,"code":"no_existe"}`.

<!-- INSFORGE:START -->
## InsForge backend

This project uses [InsForge](https://insforge.dev): an all-in-one, open-source Postgres-based backend (BaaS) that gives this app a database, authentication, file storage, edge functions, realtime, and payments through one platform.

- **Project:** **`<PROJECT_NAME>`** (API base `<INSFORGE_PROJECT_URL>`)
- **Skills:** these InsForge skills are installed for supported coding agents. Reach for them before implementing any InsForge feature instead of guessing the API:
 - `insforge`: app code with the `@insforge/sdk` client (database CRUD, auth, storage, edge functions, realtime, email, and Stripe payments).
 - `insforge-cli`: backend and infrastructure via the `insforge` CLI (projects, SQL, migrations, RLS policies, storage buckets, functions, secrets, payment setup, schedules, deploys).
 - `insforge-debug`: diagnosing failures (SDK/HTTP errors, RLS denials, auth and OAuth issues) and running security or performance audits.
 - `insforge-integrations`: wiring external auth providers (Clerk, Auth0, WorkOS, Better Auth, etc.) for JWT-based RLS, or the OKX x402 payment facilitator.
 - `find-skills`: discovering additional skills on demand.
- **Credentials:** app code reads keys from `frontend/.env` (Vite también lee `.env.local`, ignorado por git); the CLI reads `.insforge/project.json`. Never hardcode or commit keys.

Key patterns:

- Database inserts take an array: `insert([{ ... }])`.
- Reference users with `auth.users(id)`; use `auth.uid()` in RLS policies.
- For storage uploads, persist both the returned `url` and `key`.
<!-- INSFORGE:END -->
