# Plan de mejora — Ciclo 22 (revisión integral, 2026-11-27)

> **Estado (2026-11-27): ejecutado en la rama `ciclo-22/mejoras`, sin comitear, mergear ni desplegar.** Las decisiones D1-D4 se tomaron con la recomendación de la tabla; D5 queda del dueño. Quedan fuera T8, F9 y S6, y todo lo que toca producción (aplicar la 123, desplegar `tickets`, bucket, `npm run snapshot`). Cada ítem cambia de estado en
> `docs/HISTORIAL-AUDITORIAS.md` (sección «Ciclo 22») cuando su commit exista en `main` y, si toca
> producción, cuando se haya desplegado con `scripts/deploy.mjs` (invariante 12).

## Alcance y método

Revisión de solo lectura de todo el repositorio, en ocho frentes: documentación central; historial y changelog;
diseño, auditorías y archivo; CI, configuración, scripts y edge functions; `frontend/src` (api, core, stores,
composables, router); módulos y componentes; migraciones; pruebas. Se corrió `npx vitest run` (133 archivos,
1875 pruebas, 0 fallas, 33 omitidas por falta de secrets, P0-04) y `scripts/sql-local/verificar-migraciones.mjs`
(195 OK, 0 fallas).

Cada hallazgo lleva su nivel de evidencia:

- **C** — confirmado leyendo el código o el archivo citado durante esta revisión.
- **R** — reportado por la revisión de su frente y coherente con lo leído, pero no reverificado línea por línea.

**Contexto que cambia prioridades:** desde el 2026-11-13 la creación de tickets está cerrada y la mesa de ayuda
pasó a Kapo TI. Los tickets existentes se siguen atendiendo y calificando, así que lo que expone datos de tickets
sigue siendo urgente; las mejoras de comodidad del flujo de creación, no.

## 0. Qué no cambia

Ninguna corrección relaja las invariantes de `AGENTS.md`. En particular: `disable_signup = true`; contraseñas solo
por `credenciales`; softdelete; commit antes que producción; numerar la migración nueva contra `origin/main`
(última: **122**, así que la siguiente es **123**).

## 1. Decisiones del dueño (antes de ejecutar)

| ID | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| D1 | ¿Qué devuelve la búsqueda pública por DNI? | **A)** solo código, título, estado y fecha, sin token · **B)** exigir DNI **y** código del ticket para devolver el enlace · **C)** retirar la página `/soporte/buscar` | **A**: la creación está cerrada; quien conserva su enlace sigue entrando, y la búsqueda ya no abre la ficha de otra persona |
| D2 | `DELETE` de `equipo_accesorios` y `equipos_importacion` por staff con módulo (079) contradice la invariante 3 | **A)** documentar la excepción en la invariante 3 ahora y pasar el reemplazo de accesorios a una RPC atómica después · **B)** restringir a JEFE ya | **A**: hoy editar accesorios borra y reinserta desde el cliente (`api/domains/equipos.js:270-289`); restringir a JEFE sin la RPC rompe la edición |
| D3 | Job `deploy-manual` de `ci.yml` | **A)** retirarlo · **B)** dejarlo solo para `refs/heads/main` con `environment` que exija aprobación | **A**: el Ciclo 21 (§7.3) ya decidió que `scripts/deploy.mjs` lo reemplaza; quedó vivo por omisión |
| D4 | Datos personales en documentación ya comiteada | **A)** redactar el árbol actual · **B)** además reescribir el historial de git | **A**, salvo que el repositorio sea público: reescribir historia obliga a coordinar todos los clones |
| D5 | URL de producción de Vercel en `README.md:609` y `:633` | mantener · reemplazar por un placeholder | Decisión del dueño: no es un secreto, pero no está en la lista de placeholders |

## 2. Fase 1 — Seguridad

| ID | Hallazgo | Ev. | Corrección | Archivos |
|---|---|---|---|---|
| S1 | La búsqueda pública por DNI devuelve el token de seguimiento de cada ticket y la vista lo enlaza: con un DNI se abre la ficha de otra persona (comentarios, URL firmada de la captura). Los límites por IP y DNI frenan, no impiden | C | Según D1. Con **A**: `buscarPorDni` deja de seleccionar y devolver `token`; la vista muestra la lista sin enlace y un texto que remita al enlace original o a Kapo TI | `functions/tickets.ts:411-491`, `frontend/src/api/ticketsPublicos.js`, `frontend/src/modules/tickets/TicketBuscarView.vue:117-134`, `functions/dist/tickets.ts` (build), tests de handler y de la vista |
| S2 | `cuentas.url` es texto libre y se pinta en `href`/`window.open` (incluida la página pública de entrega). Un `javascript:` guardado se ejecuta en el origen de la app | C (render) / R (sin validación en servidor) | Helper único `esUrlSegura()` (solo `http:`/`https:`) en `core/`; validar en `CuentaForm` y `CorreoForm`; en el render, sin esquema válido se muestra el texto, no el enlace. En base: `CHECK (url is null or url ~* '^https?://')` como `NOT VALID` en la 123, listar las filas que no cumplen y validar el CHECK después de limpiarlas | `frontend/src/core/`, `modules/cuentas/CuentaForm.vue:315-322`, `modules/correos/CorreoForm.vue:262-270`, `modules/correos/CorreosView.vue:403,448`, `modules/entregas/EntregaView.vue:130`, `modules/empleados/EmpleadoCustodia.vue:178`, migración 123 |
| S3 | `deploy-manual` aplica migraciones y despliega functions desde cualquier ref, sin árbol limpio ni `origin/main`, sin aprobación, e interpola el nombre del archivo en SQL | C | Según D3. Con **A**: quitar el job y las entradas de `workflow_dispatch`; documentar que todo despliegue es `node scripts/deploy.mjs` | `.github/workflows/ci.yml:34-60` y `:246-330` |
| S4 | La CSP tiene `img-src 'self' data:`, pero las fotos de equipos (`subida.url` de `equipos-fotos`) y la captura del ticket (URL firmada) salen del host de storage de InsForge | C (CSP y origen de la URL) / no verificado en el navegador | Primero confirmar en producción (consola: violación de CSP al abrir un equipo con fotos). Luego agregar el host de `<INSFORGE_PROJECT_URL>` a `img-src` en los **dos** `vercel.json` (son copias idénticas) | `frontend/vercel.json:12`, `frontend/public/vercel.json:12` |
| S5 | Un staff con módulo `base_conocimiento` puede insertar un artículo ya `publicado`: la política de INSERT (031, luego 072) nunca restringió `estado`; la 099 solo cerró el UPDATE | C | En la 123: política de INSERT `puede_actual('rol:jefe') or (puede_actual('modulo:base_conocimiento') and estado in ('borrador','en_revision'))`, con el mismo estilo que la 099. Las RPC de la 106 son `SECURITY DEFINER` y no se ven afectadas | migración 123, `tests/db/triggers.test.sql` |
| S6 | El bucket `tickets-adjuntos` sigue público (HISTORIAL, Ciclo 21: «Parcial»; última comprobación conocida 2026-11-12) | R | Paso manual del panel, después de confirmar que todos los adjuntos están migrados (`migrar-adjuntos.mjs`). Registrar la fecha en HISTORIAL | panel de InsForge |
| S7 | El trigger de la 061 bloquea cambios de `rol`/`activo` también sin sesión: el comando de emergencia de la 018 (`update staff set activo = false` desde la consola SQL) ya no funciona | C | En la 123: exceptuar `auth.uid() is null`, igual que `check_staff_tecnico_mesa` (118:198-199) | migración 123 |

**Migración 123** (`migrations/123_endurecimiento_ciclo22.sql`): S2 (CHECK `NOT VALID`), S5 y S7, con su bloque
`-- Verificación` (políticas en `pg_policies`, CHECK en `pg_constraint`, conteo de URL que no cumplen), rollback en
`migrations/rollback/123_rollback.sql`, bloques nuevos en `tests/db/triggers.test.sql` y `npm run snapshot` en el mismo PR.

## 3. Fase 2 — Calidad del frontend

| ID | Hallazgo | Ev. | Corrección |
|---|---|---|---|
| F1 | Tuteo en el login: «Tu cuenta está pendiente de activación. Contacta al administrador.» | C | «Su cuenta está pendiente de activación. Contacte al administrador.» (`stores/auth.js:91`) |
| F2 | `cargarSesion` cierra la sesión si falla la consulta del staff por cualquier motivo, incluida la red | C | Cerrar sesión solo si el staff no existe o está inactivo; ante error de red, conservar la sesión y mostrar el aviso (`stores/auth.js:153-169`) |
| F3 | Contraseña en `type="text"` sin máscara | C (`CuentaForm.vue:284`) / R (`TraspasarCuentaDialog.vue:110`) | Campo de contraseña con mostrar/ocultar, como el resto de formularios |
| F4 | Errores crudos (`e.message`, a veces en inglés) en páginas públicas y en nueve stores | R | `traducirErrorDb` / `crearInvocador` en `TicketNuevoView`, `LoginView`, `EntregaView`, `EncuestaPublicaView`, `stores/catalogos.js`, `useCrudCatalogo.js` y los stores con `this.error = e?.message`; no reconstruir `Error` perdiendo `code` (`api/domains/cuentas.js:190`, `correos.js:125,150`) |
| F5 | Fichas que pueden mostrar el registro anterior al navegar rápido (estado asignado tras `await` sin guardia) | R | Guardia por id de petición, como `stores/tickets.js` (`ticketDetalle.js:115-161`, `problemaDetalle.js:43-67`, `cuentas.js:27-39`) |
| F6 | «Cargar más» puede quedar deshabilitado hasta recargar | R | Reiniciar `cargandoMas` en todo cierre de petición (`stores/tickets.js:45-74`) |
| F7 | Formularios de catálogo que descartan lo escrito con Escape o clic fuera | R | `confirmarCierre` de `useFormularioModal` en `EmpresasView`, `PlataformasView`, `AreasObrasPanel`, `ServiciosPanel`, `TiposEquipoPanel`, `UbicacionesPanel`, `StaffModulosForm`, `StaffNombreForm` |
| F8 | Filtros «Con personas» / «En ubicaciones» sin `!inner`: PostgREST filtra el embebido, no la fila padre | C (código) / no probado contra la API | Probar contra la API; si se confirma, usar `asignaciones_equipo!inner(...)` (`api/domains/equipos.js:68-80`) |
| F9 | Reemplazo de accesorios no atómico: un INSERT fallido deja el equipo sin accesorios | R | RPC transaccional (sigue a D2) (`api/domains/equipos.js:270-289`) |
| F10 | CSV sin neutralizar fórmulas (`=`, `+`, `-`, `@`) | C | Anteponer `'` a esas celdas en `core/exportar.js:5` |
| F11 | Promesas rechazadas sin `catch` y suscripción realtime que no se deshace si el componente se desmonta durante la conexión | R | `useRealtimeRefresco.js:26,73-96`, `useBusqueda.js:256-262` |
| F12 | Helpers duplicados o muertos | C | Un solo `enmascararDni` (`core/dni.js`; quitar el de `core/formatters.js:36`); quitar `esc()` sin usos de `core/utils.js:1` |
| F13 | `ConfirmDialog` importa `primevue/dialog` directo, contra la regla del wrapper | R | Montarlo sobre `AppDialog` o documentar la excepción en `frontend/AGENTS.md` |
| F14 | Menores | R | `URL.revokeObjectURL` en `TicketNuevoView.vue:90`; `opener = null` en `TicketSolicitante.vue:51-57`; avisos de error que no se cierren a los 2,4 s (`core/toast.js:6`); títulos solo con espacios (`ProblemaDetalleView.vue:63-78`, `KbArticuloDetalleView.vue:309`); `stores/equipos.js:191-197` con caché permanente; logout que no reinicia los demás stores |
| F15 | La maqueta usa un nombre y un correo corporativo que parecen de una persona real | R | Datos ficticios evidentes (`maqueta/datos.js:46-47`, `maqueta/cambios-datos.js:38-39`) |

**Descartado:** «`integrations: []` desactiva las integraciones por defecto de Sentry» (`main.js:30`). En
`@sentry/vue` 10, un arreglo se suma a las integraciones por defecto; solo `defaultIntegrations: false` las quita.
El comentario de `main.js:21-23` es correcto.

## 4. Fase 3 — Pruebas y CI

| ID | Hallazgo | Ev. | Corrección |
|---|---|---|---|
| T1 | Nada prueba la invariante 1 (H-CRIT, regresó dos veces): que `handle_new_staff_user` cree el staff inactivo con sus 8 filas de módulos y la de `staff_permisos` | R | Bloque en `tests/db/triggers.test.sql`: insertar en `auth.users` y afirmar las tres cosas antes de tocar nada |
| T2 | La guarda del P0 de 2026-08-19 solo detecta `token,` abreviado | R | Ampliar la expresión de `frontend/tests/credenciales.test.js:134` a `token:` y comprobar unicidad de verdad (`:129`) |
| T3 | El helper de autorización cuenta una lectura vacía como rechazo | R | Exigir el código o el status (`frontend/tests/integration/_autorizacion-helpers.js:95`) |
| T4 | Rechazos afirmados sin código ni mensaje | R | `dashboard-store.test.js:70`, `erroresDb.test.js:165`, `maqueta-reportes.test.js:141-142` |
| T5 | Sin pruebas | R | `composables/useFiltrosUrl.js`; `api/passwords.js` (hoy solo se mockea) |
| T6 | CI no corre `test:scripts` ni `test:sql-local`, que AGENTS declara obligatorio antes de aplicar una migración | R | Job para cada uno, con `timeout-minutes` (también en el job de `test-db.mjs`, que puede colgarse) |
| T7 | `healthcheck.yml` hace ping a 4 functions; falta `portal` (pendiente desde el Ciclo 21) | R | Agregar `portal` (`.github/workflows/healthcheck.yml:70`) |
| T8 | `npx @insforge/cli` sin versión fija en CI y scripts | R | Fijar la versión (`ci.yml`, `scripts/test-db.mjs:43`, `scripts/lib/insforge-sql.mjs:132`) |
| T9 | La línea base de `patrones-ui` tiene entradas de `ActividadView.vue` que ya se corrigieron | R | `node scripts/patrones-ui.mjs --actualizar-baseline` (solo encoge) |

## 5. Fase 4 — Documentación

Regla: código gana (invariante 10). Cada documento se corrige contra el código, no contra otro documento.

**`AGENTS.md`**
- Tabla de functions: agregar `CRED_KEY_SENSIBLE` (credenciales) y `TICKETS_CREACION_ABIERTA` (tickets). C
- «Acción `version` en las 4 functions» → 5. R
- Helper 3: `TicketComentarios` y `TicketHistorial` no existen en `modules/tickets/`. C
- Invariantes 4 y 5: desde la 099 la regla es `puede()` por RPC, no consultas directas a `staff_permisos`. R
- «La migración 100 (sin aplicar)»: el CHECK `equipos_fotos_max` ya está en `docs/esquema/snapshot.json`. C
- Invariante 3 según D2. Estado de P0-04 coherente con README. `.env.local` (línea 278) frente a `frontend/.env`. R

**`README.md`** — despliegue por `scripts/deploy.mjs` y `functions/dist/` (no `functions deploy` desde la fuente ni
`db query` con `$$`); 5 edge functions; `Modal.vue` → `AppDialog.vue`; contraseña mínima 12 (`insforge.toml`);
`/ticket/nuevo` → `/soporte/nuevo`; ruta de token de entrega retirada; tabla de migraciones con la 122 y en orden;
`test:sql-local` cubre 001-122; ancla rota en `:20-21`; referencias a `core/pdfReporte.js` y `docs/propuestas/`,
que no existen; lista de módulos sin portal, solicitudes, cambios ni reportes; notificaciones (4 o 8 tipos); D5.

**`CONTRIBUTING.md` y `.github/pull_request_template.md`** — apuntar a `docs/SISTEMA-DISENO.md`, no a
`NOTAS-DISENO-ANTERIOR.md`; despliegue por `deploy.mjs`; listar los gates: `npm run lint`, `test:sql-local` (si hay
migración), `verify:db`, `patrones-ui`.

**`docs/PANORAMA-SISTEMA.md`** — ids de grupos del menú que ya no existen; KB-Problemas y catálogo de cambios ya
existen (106, 107); firma de `dar_baja_empleado` de la 102; quitar el conteo fijo de tests (invariante 8); P0-04.

**`docs/PROTECCION-DATOS.md`** — la purga diaria existe desde el 2026-10-22 (`CONTINUIDAD.md:176-178`); estado de la
112; quitar el correo del ticket (retirado en la 055).

**`docs/CUADRO-SUBCATEGORIAS-TICKETS.md`** — la 120 está aplicada; `nivel_sugerido` existe desde la 121.

**`docs/GOTCHAS-CLI.md`** — qué hace hoy `apply-migration.mjs`; «tres gotchas» sobre una tabla de cuatro; tono.

**`docs/PLAN-V2-TICKETS.md` y `docs/NOTAS-DISENO-ANTERIOR.md`** — banner de estado (superado / histórico) o
mover a `docs/archivo/`.

**`docs/SISTEMA-DISENO.md`** — las piezas del expediente sí están adoptadas (aparecen en 40 archivos de
`modules/`); `.modal-*` ya no existe en `componentes.css`; la «sección UI/UX» de `frontend/AGENTS.md` no existe
(también citada en `styles/main.css:3-4`).

**`docs/HISTORIAL-AUDITORIAS.md`**
- Redactar el correo personal (`:674`) y el UUID de la cuenta cloud (`:677`, `:714`). C (correo)
- 115: aplicada (`:1719`, `:1724`) — coherente con `CHANGELOG.md:165`. C
- 077: la reserva como rollback (`:628-639`) contradice `migrations/077_revocar_cuenta_personal_atomico.sql`. C
- Títulos repetidos «Ciclo 14» (`:774`, `:1098`) y «Ciclo 15» (`:803`, `:1185`): desambiguar sin renumerar. C
- Estados abiertos que ya están cerrados (ENTREGACREAR-TEST-BUG, ACCESOS-SENSIBLES, protección de rama, H-12,
  REPORTE-TICKETS, EMPLEADOS/CUENTAS-SIN-AUDITORIA, PROC-CIERRE-03/05); ARQ-08 cita composables que ya no existen;
  la fecha de «última reconciliación» (`:19`). R
- Agregar la sección «Ciclo 22» con los IDs de este plan.

**`docs/CHANGELOG.md`** — redactar el correo (`:2649`); la entrada de la 122 «sin aplicar» bajo la de «aplicada»
(`:36-40`); la fecha de Geist (`:2180-2183`); GUIA-UX-UI como lectura principal (`:15`). R

**`docs/auditorias/ciclo-21/*`** — banner «instantánea al 2026-10-05; estado vigente en HISTORIAL» en cada archivo;
reemplazar en los mockups de `PLAN-DE-MEJORA.md` el DNI, teléfono, correo y la cadena con forma de contraseña por
placeholders evidentes; `docs/V2-ORGANIZACION.md` citado pero inexistente. R

**`docs/archivo/AGENTS-hasta-v1.md` y `frontend-AGENTS-hasta-v1.md`** — banner de histórico (como el de
`CHANGELOG-apendice-diseno-v1.md`) y enlaces relativos con `../`. C (sin banner)

## 6. Orden de ejecución y despliegue

Cada paso es una rama desde `main` y un PR; nada llega a producción sin su commit mergeado (invariante 12).

1. **PR seguridad-frontend**: S1 (vista sin depender del token), S2 (helper, formularios y render), S3, S4, F1.
   El frontend va primero para que, al desplegar la function, la vista ya no necesite el token.
2. **PR migración 123**: S2 (CHECK), S5, S7 + rollback + `test:sql-local` + snapshot. Aplicar con
   `node scripts/deploy.mjs migracion migrations/123_endurecimiento_ciclo22.sql --dry-run`, luego sin `--dry-run`,
   y verificar con `select`. Limpiar las URL que no cumplen y validar el CHECK en una migración posterior.
3. **PR function tickets**: S1 en `functions/tickets.ts` + `npm run build:functions` + `functions/dist/` comiteado.
   Desplegar con `node scripts/deploy.mjs function tickets` y comprobar que `buscarPorDni` ya no devuelve `token`.
4. **Panel**: S6 (bucket privado) cuando los adjuntos estén migrados.
5. **PR calidad del frontend**: F2-F15.
6. **PR pruebas y CI**: T1-T9.
7. **PR documentación**: Fase 4 completa, con una línea en `CHANGELOG.md` y el «Ciclo 22» en HISTORIAL.

## 7. Verificación por PR

`npm run lint` · `cd frontend && npm test` (0 fallas) · `cd frontend && npx vite build` ·
`node scripts/patrones-ui.mjs` · `npm run typecheck:functions` y `check:functions` si toca `functions/` ·
`npm run test:sql-local`, `npm run snapshot` y `npm run verify:db` si toca migraciones.

## 8. Fuera de alcance (anotado, sin plan)

- Tokens de seguimiento de tickets guardados y comparados en claro, sin vencimiento (`functions/tickets.ts:320,506`).
  Con la creación cerrada, S1 reduce la exposición; hashearlos exige migrar los existentes.
- Carrera «contar y luego insertar» en el rate-limit (`functions/_shared/ratelimit.ts:18-28`).
- `encrypt` de `credenciales` exige solo sesión de staff, no `credenciales.ver` (`functions/credenciales.ts:574`).
- CORS que admite `localhost` en producción (`functions/_shared/cors.ts:6-11`).
- `INSFORGE_API_KEY` de administración cargada en cada push a `main` y en el healthcheck.
- Pruebas de autorización que comparan contra el espejo de `src/maqueta/rpc-*.js` y no contra el SQL.
- Colisión posible de numeración con la rama `v2/tickets-f1` (usa 090-095) y orden de aplicación 109 → 112 que no
  es numérico (documentado en `verificar-migraciones.mjs:19-22`).
