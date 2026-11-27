# Plan de mejora — Ciclo 23 (propuesto, 2026-11-27)

> **Estado: propuesto, sin ejecutar.** Nace de lo que el Ciclo 22 dejó sin verificar, sin decidir o anotado como fuera
> de alcance (`docs/auditorias/ciclo-22/PLAN-DE-MEJORA.md` §8 y `docs/HISTORIAL-AUDITORIAS.md`, «Ciclo 22»).
> Ninguna corrección relaja las invariantes de `AGENTS.md`.

## Alcance y método

Este ciclo no busca hallazgos nuevos: cierra los del anterior en el orden de su riesgo. Se numera **V** (verificar),
**H** (endurecer), **P** (pendientes menores) y **D** (decisión del dueño). Evidencia: **C** confirmado leyendo el
código durante la redacción de este plan; **R** reportado por el Ciclo 22, sin reverificar.

**Contexto que cambia prioridades:** la creación de tickets está cerrada desde el 2026-11-13 (Kapo TI). Hay tickets
vivos que se siguen atendiendo y calificando, pero no llegan tickets ni tokens nuevos. Eso baja la urgencia de H1 y
sube la de V1 (lo que no se ha comprobado nunca).

## 1. Decisiones del dueño (antes de ejecutar)

| ID | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| D1 | Tokens de seguimiento (`tickets.token`, en claro y sin vencimiento) | **A)** guardar solo `sha256` (como el portal, 109) y migrar los existentes · **B)** además hacerlos vencer al cerrar el ticket (p. ej. 90 días) · **C)** aceptar el riesgo mientras no entren tickets nuevos | **A** ahora, **B** después: con la creación cerrada el universo es finito y migrarlo es barato; esperar solo lo encarece si se reabre |
| D2 | `DELETE` de accesorios por staff (079) frente a la invariante 3 | **A)** mantener la excepción documentada y pasar el reemplazo a una RPC atómica · **B)** restringir a JEFE (exige la RPC primero) | **A** (propuesta ya registrada en el Ciclo 22) |
| D3 | `encrypt` de `credenciales` exige solo staff, no `credenciales.ver` | **A)** exigir `credenciales.ver` · **B)** exigir el módulo `cuentas` · **C)** dejarlo | Decidir tras V5: primero ver qué pantallas lo llaman y con qué permiso (un staff que crea una cuenta sin `ver` hoy cifra bien) |
| D4 | CORS admite `localhost` en producción | **A)** quitarlo y abrirlo solo por un secret (`CORS_ORIGENES_EXTRA`) · **B)** dejarlo | **A**, siempre que desarrollo local no dependa de él contra la base real (confirmar con el dueño cómo se desarrolla hoy) |
| D5 | Fijar la versión de `@insforge/cli` (T8 del Ciclo 22) | qué versión | La que usó el despliegue de hoy; confirmarla con `npx @insforge/cli --version` |
| D6 | URL de producción de Vercel en `README.md` (D5 del Ciclo 22) | mantener · placeholder | Del dueño; no es un secreto |
| D7 | Protección de `main`: hoy todo push entra «saltando» las reglas | **A)** quitar el bypass al dueño · **B)** mantenerlo y asumir que CI no bloquea | **A** si se quiere que CI sea un gate real; si no, documentar en `CONTRIBUTING.md` que lo es solo por disciplina |

## 2. Fase 0 — Verificar lo que nunca se comprobó (sin tocar código)

| ID | Qué | Cómo | Criterio de cierre |
|---|---|---|---|
| V1 | **Resultado de CI en GitHub** (se hicieron ocho pushes sin leerlo; el job `scripts-y-migraciones` nunca corrió en el runner) | Pestaña Actions del último commit de `main` (el entorno no tiene `gh`; si se instala, `gh run list --branch main`) | Todos los jobs en verde. Si algo falla, **eso es el primer PR del ciclo**, antes que cualquier H |
| V2 | **CSP (S4)** en navegador real | Abrir un equipo con fotos y un ticket con captura en producción; consola sin violaciones de `img-src` | Fotos y capturas se ven; sin errores de CSP |
| V3 | **Filtros `!inner` de Equipos (F8)** | Probar «Con personas» y «En ubicaciones» en producción: la lista no debe incluir equipos sin asignación | Resultado correcto o corrección con `!inner` |
| V4 | **Pruebas de integración omitidas** | Revisar en el log del job `test-integration` que corren de verdad (los 33 omitidos locales son por secrets) | 0 omitidas en CI |
| V5 | **Quién llama a `encrypt`** | `Grep` de `'encrypt'` en `frontend/src/api` y módulos; listar pantalla y permiso | Tabla pantalla → permiso, insumo de D3 |
| V6 | Sesión de InsForge abierta en el navegador integrado | Cerrarla (o «Borrar datos de sitio») | Sin sesión |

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

1. **V1** primero y solo lectura. Si CI está rojo, un PR «CI verde» pasa delante de todo.
2. **V2-V6** en la misma sesión (son lecturas y clics).
3. **Decisiones D1-D7** (pueden contestarse por lote).
4. **PR H1+H3 (migración 124)** → aplicar → function `tickets` → verificar → H1 fase 2 (retirar `token`).
5. **PR H2+H4** (functions): `build:functions`, commit de `dist/`, desplegar las afectadas una por una.
6. **PR H5+H6+P3** (CI y pruebas).
7. **PR P1+P2** (frontend y RPC de accesorios).
8. **PR documentación**: CHANGELOG, HISTORIAL «Ciclo 23», README si D6.

Cada paso: rama desde `main`, PR, nada a producción sin su commit mergeado (invariante 12).

## 6. Verificación por PR

`npm run lint` · `cd frontend && npm test` (0 fallas) · `cd frontend && npx vite build` · `node scripts/patrones-ui.mjs` ·
`npm run typecheck:functions` y `check:functions` si toca `functions/` · `npm run test:sql-local`, `npm run snapshot` y
`npm run verify:db` si toca migraciones. **Antes de cada deploy:** leer CI del commit mergeado (V1 deja de ser
excepcional: pasa a ser parte del procedimiento).

## 7. Fuera de alcance

- Reabrir la creación de tickets (depende de Kapo TI): si ocurre, H1 pasa a bloqueante.
- Reescribir historia de git (decidido en el Ciclo 22: no).
- Rediseño visual; V2 de la organización (rama `release/v2`).
