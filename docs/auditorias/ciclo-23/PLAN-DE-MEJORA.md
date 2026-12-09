# Plan de mejora — Ciclo 23 (propuesto, 2026-11-27)

> **Estado: PAUSADO el 2026-12-09.** InsForge cierra su plataforma y el backend de producción está caído sin posibilidad
> de restauración (ver `docs/HISTORIAL-AUDITORIAS.md`, «Incidente 2026-12-08»). Hechos: C1, C3, C4, C6, C7, C8, C9 y C10;
> abiertos: C2, C5, D1–D9, V2–V5 y H1–H7, cuya prioridad depende del destino del sistema (decisión del dueño). Lo que
> sigue lo marca ese destino, no este plan.
>
> Estado original: propuesto, sin ejecutar. Nace de lo que el Ciclo 22 dejó sin verificar, sin decidir o anotado como fuera
> de alcance (`docs/auditorias/ciclo-22/PLAN-DE-MEJORA.md` §8 y `docs/HISTORIAL-AUDITORIAS.md`, «Ciclo 22»).
> Ninguna corrección relaja las invariantes de `AGENTS.md`.

## Alcance y método

Este ciclo no busca hallazgos nuevos: cierra los del anterior en el orden de su riesgo. Se numera **V** (verificar),
**H** (endurecer), **P** (pendientes menores) y **D** (decisión del dueño). Evidencia: **C** confirmado leyendo el
código durante la redacción de este plan; **R** reportado por el Ciclo 22, sin reverificar.

**Contexto que cambia prioridades:** la creación de tickets está cerrada desde el 2026-11-13 (Kapo TI). Hay tickets
vivos que se siguen atendiendo y calificando, pero no llegan tickets ni tokens nuevos. Eso baja la urgencia de H1 y
sube la de V1 (lo que no se ha comprobado nunca).

**Resultado de V1 (2026-11-27, leído por la API pública de GitHub):** CI en `main` lleva en rojo desde antes del
Ciclo 22: ninguna de las últimas 60 corridas (desde 2026-10-20) terminó en verde. Por eso este plan abre con un PR
«CI verde» (§2b) antes que cualquier endurecimiento.

## 1. Decisiones del dueño (antes de ejecutar)

| ID | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| D1 | Tokens de seguimiento (`tickets.token`, en claro y sin vencimiento) | **A)** guardar solo `sha256` (como el portal, 109) y migrar los existentes · **B)** además hacerlos vencer al cerrar el ticket (p. ej. 90 días) · **C)** aceptar el riesgo mientras no entren tickets nuevos | **A** ahora, **B** después: con la creación cerrada el universo es finito y migrarlo es barato; esperar solo lo encarece si se reabre |
| D2 | `DELETE` de accesorios por staff (079) frente a la invariante 3 | **A)** mantener la excepción documentada y pasar el reemplazo a una RPC atómica · **B)** restringir a JEFE (exige la RPC primero) | **A** (propuesta ya registrada en el Ciclo 22) |
| D3 | `encrypt` de `credenciales` exige solo staff, no `credenciales.ver` | **A)** exigir `credenciales.ver` · **B)** exigir el módulo `cuentas` · **C)** dejarlo | Decidir tras V5: primero ver qué pantallas lo llaman y con qué permiso (un staff que crea una cuenta sin `ver` hoy cifra bien) |
| D4 | CORS admite `localhost` en producción | **A)** quitarlo y abrirlo solo por un secret (`CORS_ORIGENES_EXTRA`) · **B)** dejarlo | **A**, siempre que desarrollo local no dependa de él contra la base real (confirmar con el dueño cómo se desarrolla hoy) |
| D5 | Fijar la versión de `@insforge/cli` (T8 del Ciclo 22) | qué versión | La que usó el despliegue de hoy; confirmarla con `npx @insforge/cli --version` |
| D6 | URL de producción de Vercel en `README.md` (D5 del Ciclo 22) | mantener · placeholder | Del dueño; no es un secreto |
| D7 | Protección de `main`: hoy todo push entra «saltando» las reglas | **A)** quitar el bypass al dueño · **B)** mantenerlo y asumir que CI no bloquea | **A** si se quiere que CI sea un gate real, pero **solo después del PR «CI verde»** (con CI rojo, A bloquearía todo); si no, documentar en `CONTRIBUTING.md` que lo es solo por disciplina |
| D8 ✅ **decidida: A** (2026-11-27) | ¿Debe CI ejecutar `scripts/test-db.mjs` contra **producción** en cada push y cada día? (hoy se cuelga y lo cancela GitHub) | **A)** quitarlo de CI y dejarlo como paso manual antes de cada migración (`test:sql-local` ya cubre el SQL en memoria) · **B)** moverlo a un branch de InsForge · **C)** arreglar el cuelgue y mantenerlo contra producción | **A** o **B**: un test que escribe en producción (aunque revierta) y se corta a mitad cada día es el peor de los tres mundos. Decidir tras C1 |
| D9 | ¿Cómo absorber los avisos nuevos de `npm audit` que ponen CI en rojo sin cambio de código? (dos en tres días: `ws` y `dompurify`) | **A)** dejar el gate como está y atender cada aviso al aparecer · **B)** que el gate solo falle por avisos con arreglo disponible y gravedad crítica, y reportar el resto sin fallar · **C)** revisión semanal programada (cron) que abra un aviso aparte y deje el push en verde si el código no cambió | **A** mientras el volumen sea bajo; **C** si sigue ocurriendo, para no enterarse por un push. No bajar el nivel `high` sin decidirlo |

## 2. Fase 0 — Verificar lo que nunca se comprobó (sin tocar código)

| ID | Qué | Cómo | Criterio de cierre |
|---|---|---|---|
| V1 | **Resultado de CI en GitHub** ✅ **hecho** | API pública: `curl https://api.github.com/repos/aguemar-work/materen-ti/actions/runs?branch=main` (el repositorio es público; sin `gh`) | Resultado: rojo continuo desde 2026-10-20. Pasa el trabajo a §2b |
| V2 | **CSP (S4)** en navegador real | Abrir un equipo con fotos y un ticket con captura en producción; consola sin violaciones de `img-src` | Fotos y capturas se ven; sin errores de CSP |
| V3 | **Filtros `!inner` de Equipos (F8)** | Probar «Con personas» y «En ubicaciones» en producción: la lista no debe incluir equipos sin asignación | Resultado correcto o corrección con `!inner` |
| V4 | **Pruebas de integración omitidas** | Revisar en el log del job `test-integration` que corren de verdad (los 33 omitidos locales son por secrets) | 0 omitidas en CI |
| V5 | **Quién llama a `encrypt`** | `Grep` de `'encrypt'` en `frontend/src/api` y módulos; listar pantalla y permiso | Tabla pantalla → permiso, insumo de D3 |
| V6 | Sesión de InsForge abierta en el navegador integrado | Cerrarla (o «Borrar datos de sitio») | Sin sesión |

## 2b. PR «CI verde» (primer PR del ciclo)

**Estado medido (V1):** pasan `build-y-tests`, `lint-y-typecheck`, `drift-esquema` y `scripts-y-migraciones` (el job
nuevo del Ciclo 22 ya corrió en el runner). Fallan `tests-db` y `test-integration`. Hasta que ambos estén verdes, CI no
vale como gate y D7-A no es viable.

| ID | Hallazgo | Ev. | Corrección |
|---|---|---|---|
| C1 ✅ **hecho** (job retirado de `ci.yml`; `test-db.mjs` con tope de 120 s por bloque; docs al día; pendiente de merge) | **`tests-db` se cuelga**: antes del Ciclo 22 corría hasta el tope de 6 h (361 min) y GitHub lo cancelaba; con `timeout-minutes: 15` ahora falla a los 15 min. Corre `scripts/test-db.mjs` | C | ✅ **Diagnosticado (2026-11-27, sin tocar producción).** **Causa: C13-e, no un bloque lento.** El CLI de InsForge ignora `INSFORGE_ACCESS_TOKEN` y cae a OAuth interactivo (`docs/CONTINUIDAD.md` §6, `ci.yml:266-278`), y `test-db.mjs` llama al CLI con `spawnSync` **sin timeout** (`scripts/test-db.mjs:39,43`) una vez por cada uno de los 85 bloques `do $$`. **`tests-db` nunca pudo correr en el runner**: lo que se ve en verde en ciertos días es la rama «sin secret → exit 0 sin verificar nada», y con el secret presente se cuelga. Corrección: (1) timeout por bloque y mensaje claro («el CLI no autenticó»), para que nunca más espere horas; (2) según D8, quitarlo de CI (recomendado: `test:sql-local` ya cubre el SQL en memoria y `test-db.mjs` queda como paso manual con la carpeta enlazada) o llevarlo al transporte HTTP de `scripts/lib/insforge-sql.mjs` (exige el secret admin `INSFORGE_API_KEY`, que **hoy no está cargado**) |
| C9 ✅ **hecho** (pendiente de merge) | **`build-y-tests` falla en «Vulnerabilidades conocidas en dependencias de producción»** desde que se publicó el aviso GHSA-37g9-w4hg-h9qr (`ws` 8.0.0–8.22.2, DoS por memoria), que entra por `@insforge/sdk → socket.io-client → engine.io-client → ws`. No lo causó ningún cambio del ciclo | C (corrida `46929883057`; reproducido con `npm audit --omit=dev --audit-level=high`) | `overrides: { "ws": "8.23.1" }` en `frontend/package.json` y la entrada `ws` del lockfile (solo esas 3 líneas; `npm install` reescribía además el bloque opcional de `@tailwindcss/oxide-wasm32-wasi`, ruido que se descartó). `npm ci` limpio, `audit` en 0, build y 2006 pruebas OK. Quitar el override cuando `@insforge/sdk` traiga `ws` ≥ 8.23 por sí solo |
| C10 ✅ **hecho** (pendiente de merge) | **`build-y-tests` vuelve a fallar en `npm audit`**: `dompurify` ≤ 3.4.17 (GHSA-qm7q-q8h9-jg8q y GHSA-hrxw-jjj6-2g2j, bypass de `SAFE_FOR_TEMPLATES`, gravedad alta). Entra como dependencia **opcional** de `jspdf` 4.2.1 (rango `^3.3.1`), que solo usa `core/pdfActa.js`; la aplicación no usa `dompurify` ni esa opción, así que el riesgo real es bajo. Segundo aviso nuevo en tres días (el anterior, `ws`, C9) | C (corrida `47391711922`; reproducido con `npm audit --omit=dev --audit-level=high`) | Subir `dompurify` a 3.5.1 en el lockfile (solo su entrada: versión, URL y hash; sin override ni cambio de `package.json`, porque 3.5.1 entra en el rango de `jspdf`). `npm ci` limpio, `audit` en 0, build y 2006 pruebas OK. **Recurrencia:** mientras `npm audit` bloquee el job, cada aviso nuevo pone CI en rojo sin que el código cambie; considerar una revisión semanal de dependencias en vez de enterarse por un push (decisión del dueño, ver D9) |
| C8 ✅ **hecho** (job retirado; pendiente de merge) | **`drift-esquema` está en verde pero no verificó nada**: su anotación dice «El CLI no pudo consultar la base en CI (C13-e)… El drift NO se verificó». Dura 125 s (el timeout del CLI) y termina en `exit 0`. Es el mismo C13-e | C (anotación del job de la corrida `46048785538`) | Es un falso verde: hoy el gate real es solo `npm run verify:db` local. O se carga el transporte HTTP (decisión sobre guardar `INSFORGE_API_KEY` en GitHub, ligada a H5), o el job falla duro/se retira para no aparentar verificación. No se puede contar como «verde real» al medir el criterio de cierre **Resuelto retirando el job** y el cron diario de las 09:17 UTC que solo existía para él (un cron dispara todos los jobs de `schedule`, así que repetía a diario un CI completo contra producción). `secrets-smoke-pendientes` deja de exigir `INSFORGE_ACCESS_TOKEN`, que ningún job lee ya. Gate real: `npm run verify:db` local. Volver a CI exige cargar `INSFORGE_PROJECT_URL` + `INSFORGE_API_KEY` (clave de administración, ver H5) y verificar el transporte HTTP: queda anotado en `docs/CONTINUIDAD.md` §7 |
| C2 | `autorizacion-roles.smoke`: «Email verification required» al iniciar sesión con la cuenta «ASISTENTE sin módulo, con credenciales.ver» | C | Verificar el correo de esa cuenta de CI (o crearla ya verificada vía el flujo de siembra); revisar las demás cuentas dedicadas con la misma prueba |
| C3 ✅ **hecho** (pendiente de merge de la 2.ª corrección). **Diagnóstico (selects de solo lectura, 2026-12-02):** el residuo era **un empleado** (`__TEST_CI_077__ Fixture`, DNI `99999077`, vivo) **y una empresa** creados el **2026-10-05**; el DNI fijo ocupaba `empleados_dni_key` y toda corrida posterior fallaba. **Causa de fondo: desde la migración 102 un empleado ya no se puede borrar**: todo INSERT escribe una fila en `empleado_eventos` (trigger `evento_empleado_cambios`), inmutable (`trg_empleado_eventos_inmutable`) y con FK sin `ON DELETE`; la empresa queda retenida por `empleados.empresa_id` (RESTRICT). Un DELETE bloqueado no lanza error en el SDK, así que el cleanup del test fallaba en silencio. **1.ª corrección (8245ae3) fue un error mío:** DNI único por corrida + «borrar por marcadores» hacía pasar el test pero **dejaba un empleado y una empresa nuevos por cada corrida de CI**; la corrida de ese push creó uno (2026-12-02 17:57). **2.ª corrección:** el empleado y su empresa son un fixture **permanente** (se buscan por marcador y solo se crean si no existen; nunca se borran); lo que sí se limpia por marcador son las cuentas, asignaciones y la plataforma de prueba. **Estado de producción:** 2 empleados y 2 empresas de prueba vivos (uno de cada por la corrida errónea); no se borran, el test reutiliza el más antiguo. Quedan sin uso; darlos de baja (soft-delete por `dar_baja_empleado`) es decisión del dueño. Pendiente de comprobar en la próxima corrida de CI (no debe crear filas nuevas) | `cuentas-revocar-personal.smoke`: `empleados_dni_key` duplicado al crear el empleado de prueba: residuo de una corrida anterior en producción (o DNI fijo) | C (el error) / origen sin confirmar | `select` de solo lectura de los empleados de prueba; DNI único por corrida y limpieza en `finally`/`afterAll`; borrar el residuo solo con permiso explícito y dejarlo anotado en HISTORIAL |
| C4 ✅ **hecho** (pendiente de merge; el efecto en CI se confirma en la corrida del push) | `embeds.smoke`: llama a `insforgeApi.listPendientes` (ya no existe) y a `obtenerReporteTickets` sin `desde` (hoy obligatorio, `api/domains/reportes.js:30`) | C | Actualizar las dos pruebas a la API actual (la forma la fija `insforge-api-shape.test.js`) |
| C5 | Las anotaciones sólo mostraron cuatro pruebas; puede haber más fallas detrás | R | Con C2-C4 resueltos, correr `npm run test:integration` local con los secrets y arreglar lo que quede; no declarar verde hasta ver la corrida en el runner |
| C6 ✅ **hecho** (pendiente de merge) | **`AGENTS.md` y README afirman que P0-04 está resuelto y que las pruebas de integración «corren de verdad»**: corren y fallan siempre | C | Corregir el texto en el mismo PR (invariante 9); cuando C1-C5 estén verdes, decir la fecha del primer verde **Hecho:** `AGENTS.md`, `README.md` y `docs/PANORAMA-SISTEMA.md` dejan de afirmar que corre «de verdad» y dicen que el estado real se lee en Actions; el README documenta la **quinta cuenta de prueba** (`ASISTENTE_SIN_MODULO_CON_CREDENCIALES`: activada, correo verificado, revocados **solo «Licencias» y «Correos»**, «Ver contraseñas» intacto), que todas las cuentas deben tener el correo verificado, que una cuenta con secret cargado debe funcionar, y que los fixtures `__TEST_CI_077__` son permanentes; y corrige la protección de `main` (existe, con bypass del dueño) y que `test-db.mjs` ya no corre en CI |
| C7 ✅ **hecho** (pendiente de comprobar en el runner) | Ruido: cada día una corrida programada falla y avisa; aviso de Node 20 deprecado en `actions/checkout@v4` y `setup-node@v4` | C | Subir las dos actions a la versión vigente sobre Node 24; mantener el cron solo mientras sirva (revisar tras D8) **Hecho:** `actions/checkout` v4→v5, `actions/setup-node` v4→v5 (5 usos de cada uno en `ci.yml` y `healthcheck.yml`) y `actions/github-script` v7→v8 (`healthcheck.yml`). Se comprobó en el `action.yml` de cada tag que v4/v7 declaran `node20` y que v5/v8 declaran `node24`; `denoland/setup-deno@v2` ya era `node24`. Elegidas las mayores mínimas (no v6) para acotar el cambio. Riesgos revisados: v5 exige runner ≥ 2.327.1 (los `ubuntu-latest` de GitHub lo cumplen); el cambio incompatible de `setup-node` v5 (caché automática si `package.json` trae `packageManager`) no aplica: ni la raíz ni `frontend/` lo tienen, y los jobs ya fijan `cache: npm`. El cron semanal se conservó (revisado en C8). `github-script` v8 solo se ejercita por completo cuando hay un incidente de healthcheck; el script carga y termina cada hora, así que un error de carga se vería enseguida |

**Criterio de cierre:** tres corridas seguidas de `ci.yml` en verde en `main` (un push, una programada y otra más),
leídas en la API pública o en Actions, **y con cada job marcando en el resumen qué verificó de verdad**: un job que se
omite o expira sin verificar (C1, C8) no cuenta como verde. Desde ese momento rige la regla: **se lee CI antes de cada deploy y de cada
migración** (queda en `CONTRIBUTING.md`). Después se puede decidir D7.

**Qué no se toca en este PR:** ninguna migración ni function; solo `.github/workflows`, `scripts/test-db.mjs` o su
reemplazo, pruebas de `frontend/tests/integration/`, y la documentación citada. Producción solo por lecturas, salvo la
verificación de la cuenta de CI (C2) y la limpieza del residuo (C3), que se piden aparte.

## 3. Fase 1 — Endurecimiento

| ID | Hallazgo | Ev. | Corrección | Archivos |
|---|---|---|---|---|
| H1 | Tokens de seguimiento guardados y comparados en claro; sin vencimiento. Quien lea la tabla (o un backup) puede abrir cualquier ficha | C (`functions/tickets.ts:323,511` comparan `eq('token', token)`) | Según D1-A: columna `token_hash` (sha256), relleno de los existentes, búsqueda por hash en `seguimiento`, `calificar` y las RPC con `p_token`; `crear` sigue devolviendo el token **una sola vez**; después, retirar la columna `token`. Con B: vencimiento al cerrar | migración 124 (numerar contra `origin/main`), `functions/tickets.ts`, RPC de encuesta (120), maqueta `rpc-*.js`, tests de handler y 109b-estilo |
| H2 | `encrypt` exige solo sesión de staff | C (`credenciales.ts:574`) | Según D3, con prueba que exija 403 específico | `functions/credenciales.ts`, tests |
| H3 | Rate-limit «contar y luego insertar»: dos peticiones simultáneas pasan el límite | R | RPC atómica (`insert … on conflict` con contador, o `select … for update`) que cuenta e inserta en una sola sentencia; mismo contrato de respuesta | `functions/_shared/ratelimit.ts:18-28`, migración 124 |
| H4 | CORS admite `localhost` | C (`_shared/cors.ts:6-11`) | Según D4; `npm run build:functions` y redeploy de las 5 | `functions/_shared/cors.ts`, `functions/dist/` |
| H5 | `INSFORGE_API_KEY` de administración cargada en cada push y en el healthcheck | R | Separar: el healthcheck usa solo el ping público de `version`; el gate que necesita admin (`verify:db`, `test-db`) corre en un job aparte con `environment` | `.github/workflows/*.yml` |
| H6 | Pruebas de autorización contra el espejo JS, no contra el SQL | R | Ampliar `tests/db/triggers.test.sql` con rechazos `42501` por rol real en las RPC más sensibles (cambios, reportes, solicitudes); el espejo queda solo para la UI de demo | `tests/db/` |
| H7 | Posible colisión de numeración con `v2/tickets-f1` (090-095) | R | Antes de la 124: `git ls-tree origin/main migrations/` y comparar con la rama; registrar el orden de aplicación | `docs/HISTORIAL-AUDITORIAS.md` |

**Migración 124**: H1 y H3 (y lo que salga de D1). Con bloque `-- Verificación`, rollback en `migrations/rollback/`,
`npm run test:sql-local`, `npm run snapshot` y `npm run verify:db` en el mismo PR. Aplicar como siempre: `--dry-run`,
luego real, luego `select`.

## 4. Fase 2 — Pendientes menores

| ID | Qué | Corrección |
|---|---|---|
| P1 | F4 parcial: `e?.message` crudo en `useTicketDetalleLogica` y `EncuestaDetalleView` (y los 9 stores que queden) | `traducirErrorDb`; `Grep` de `e\?\.message` en `frontend/src` para listar los restantes |
| P2 | F9: reemplazo atómico de accesorios (si D2-A) | RPC transaccional; `api/domains/equipos.js` deja de borrar y reinsertar; actualizar la invariante 3 (la excepción pasa a «solo vía RPC») |
| P3 | T8: versión fija del CLI (D5) | `ci.yml`, `scripts/test-db.mjs`, `scripts/lib/insforge-sql.mjs`; documentar cómo subirla |
| P4 | D6: `README.md` | Según la decisión |
| P5 | Dos `git stash` antiguos sin relación | Revisar (`git stash list`) y descartar o rescatar |
| P6 | La conversación de este ciclo contiene un token de un objeto huérfano ya borrado | Sin acción técnica; el objeto no existe. Solo anotarlo en HISTORIAL si se quiere trazabilidad |

## 5. Orden

1. ~~**V1**~~ hecho: CI está rojo. **PR «CI verde» (§2b)** pasa delante de todo, empezando por C1 (diagnóstico de `tests-db`).
2. **V2-V6** en la misma sesión (son lecturas y clics).
3. **Decisiones D1-D8** (pueden contestarse por lote; D8 después de C1).
4. **PR H1+H3 (migración 124)** → aplicar → function `tickets` → verificar → H1 fase 2 (retirar `token`).
5. **PR H2+H4** (functions): `build:functions`, commit de `dist/`, desplegar las afectadas una por una.
6. **PR H5+H6+P3** (CI y pruebas).
7. **PR P1+P2** (frontend y RPC de accesorios).
8. **PR documentación**: CHANGELOG, HISTORIAL «Ciclo 23», README si D6.

Cada paso: rama desde `main`, PR, nada a producción sin su commit mergeado (invariante 12).

## 6. Verificación por PR

`npm run lint` · `cd frontend && npm test` (0 fallas) · `cd frontend && npx vite build` · `node scripts/patrones-ui.mjs` ·
`npm run typecheck:functions` y `check:functions` si toca `functions/` · `npm run test:sql-local`, `npm run snapshot` y
`npm run verify:db` si toca migraciones. **Antes de cada deploy:** leer CI del commit mergeado (sin `gh`:
`curl https://api.github.com/repos/aguemar-work/materen-ti/actions/runs?branch=main&per_page=3`). Se vuelve regla al
cerrar §2b; antes, CI rojo es el estado de partida y no distingue un cambio bueno de uno malo, así que cada PR del
ciclo lleva además su verificación local completa.

## 7. Fuera de alcance

- Reabrir la creación de tickets (depende de Kapo TI): si ocurre, H1 pasa a bloqueante.
- Reescribir historia de git (decidido en el Ciclo 22: no).
- Rediseño visual; V2 de la organización (rama `release/v2`).
