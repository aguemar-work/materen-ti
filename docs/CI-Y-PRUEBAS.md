# CI y pruebas de integración

> Movido desde `README.md` el 2026-12-09, sin cambiar su contenido (solo el título y
> la ruta de los enlaces). Explica cómo se provisionan los secrets y las cuentas de
> staff que usa `test-integration` (`.github/workflows/ci.yml`) y qué pruebas corren
> con ellos.
>
> **Estado del backend:** el proyecto InsForge está cerrado desde 2026-12-08 (HTTP 503;
> ver [CONTINUIDAD.md](CONTINUIDAD.md) y [HISTORIAL-AUDITORIAS.md](HISTORIAL-AUDITORIAS.md),
> «Incidente 2026-12-08»). Mientras no responda, ningún smoke de integración puede pasar.
> El estado real de los jobs se lee en la pestaña Actions del repositorio, no en este texto.
>
> Índice de toda la documentación: [INDICE.md](INDICE.md).

## CI: secrets del smoke de integración

**Actualización (2026-09-26) — P0-04, provisión**: las cuentas de staff
dedicadas a CI (la genérica y las de pruebas negativas de autorización) se
crearon y sus secrets se cargaron en GitHub Actions, y `test-integration`
empezó a correr contra el backend real. Al hacerlo salieron 2 bugs de test que
llevaban documentados desde agosto sin haberse visto correr
(`ENTREGACREAR-TEST-BUG` y `ACCESOS-SENSIBLES-UPDATE-DELETE-TEST`, ver
`docs/HISTORIAL-AUDITORIAS.md` Ciclo 14).

**Corrección (2026-12-07, Ciclo 23): tener los secrets no es tener el job en
verde.** `test-integration` estuvo en rojo en cada corrida desde al menos
2026-10-20, por causas distintas de los secrets: pruebas que citaban métodos ya
retirados, un empleado de prueba que seguía vivo (desde la migración 102 un
empleado no se puede borrar) y una cuenta con el correo sin verificar. El
estado real se lee en la pestaña Actions o en la API pública de Actions del
repositorio, no en esta sección; ver
`docs/auditorias/ciclo-23/PLAN-DE-MEJORA.md` §2b. El resto de esta sección se
conserva como referencia de cómo se provisionó cada cuenta.

`test-integration` (`.github/workflows/ci.yml`) corre los smoke tests de
`tests/integration/*.test.js` contra el backend real de InsForge — la única
clase de check que atrapa una desincronización esquema↔frontend (un `select`
con embed que pide una relación que una migración ya rompió; ver
`docs/HISTORIAL-AUDITORIAS.md`, Q-01, incidente 2026-08-17).

**Desde 2026-08-18 (Ciclo 10, P0-04) los 4 secrets de abajo son obligatorios:
si falta cualquiera, el job FALLA** (`::error::` + `exit 1`), ya no se omite
en verde con un aviso. Si hoy no existen en el repo, **todo push/PR quedará
en rojo en este check** hasta completar los pasos siguientes.

1. **Crear la cuenta de staff dedicada a CI** (nunca la de una persona real):
   **no por registro público** — `disable_signup = true` en `insforge.toml`
   es innegociable (cierre de H-CRIT, ver `AGENTS.md`) y no se reabre para
   esto. Crear el usuario directamente desde el **dashboard de InsForge**
   (Authentication → Users → crear usuario) con un correo propio del
   equipo para esto (ej. `ci-tests@<dominio>`, no el de una persona). La
   creación por dashboard sigue disparando el trigger `handle_new_staff_user`
   igual que el alta pública, así que el staff `ASISTENTE` nace **inactivo**
   por diseño (migración 018) — el paso 2 de abajo lo activa.
2. **Activarla**: con una sesión JEFE, ir a Configuración → Staff, buscar esa
   fila y pulsar "Activar". No hace falta rol JEFE ni ningún permiso extra en
   `staff_permisos`: los smoke tests solo hacen lecturas de nivel `staff`
   (`es_staff()`), ningún endpoint gateado por `es_jefe()`.
3. **Cargar los 4 secrets** del repo (GitHub → Settings → Secrets and
   variables → Actions → New repository secret):
   - `VITE_INSFORGE_URL` / `VITE_INSFORGE_ANON_KEY` — los mismos valores que
     ya usa el build (`.env` local; la anon key sale de
     `npx @insforge/cli secrets get ANON_KEY`, ver sección Desarrollo).
   - `INSFORGE_TEST_STAFF_EMAIL` / `INSFORGE_TEST_STAFF_PASSWORD` — las
     credenciales de la cuenta creada en el paso 1.
4. Verificar: relanzar el job `test-integration` de un PR/push — debe pasar
   de fallar por secrets faltantes a ejecutar de verdad (`npm run
   test:integration`, cubre los 4 archivos de `tests/integration/`:
   `tickets-api.smoke.test.js`, `embeds.smoke.test.js`,
   `autorizacion-anonima.smoke.test.js` y, si además se provisionan las
   cuentas de la sección siguiente, `autorizacion-roles.smoke.test.js`).

   ~~**Ojo — aun con los 4 secrets bien cargados, el job va a seguir en
   rojo, por un motivo DISTINTO**~~ **Corregido**: el hallazgo P0-05
   (`tiene_permiso_modulo(text)` sin `revoke ... from public`) ya fue
   cerrado por la migración 073 (aplicada 2026-08-18, verificada a nivel de
   esquema — ver `docs/HISTORIAL-AUDITORIAS.md` Ciclo 11/13). Con los 4
   secrets cargados, el job no debería tener este motivo adicional de rojo.

Mientras estos secrets no existan, `test-integration` falla en cada push/PR
(a propósito). El job `resumen-verificacion` (mismo workflow) sigue
consolidando en un solo lugar del resumen del run si el smoke corrió de verdad
(los tests de triggers de BD, `scripts/test-db.mjs`, ya no corren en CI desde el
Ciclo 23: el CLI no autentica en el runner; son un paso manual), y el
recordatorio semanal (`secrets-smoke-pendientes`, `on: schedule`) sigue
fallando a propósito mientras los secrets no existan.

**Protección de `main` (comprobado el 2026-12-07):** la rama exige un pull
request y 2 checks de estado, pero la cuenta del dueño puede saltarse esas
reglas y cada `git push` a `main` lo hace («Bypassed rule violations»). Por
eso, hoy, un CI en rojo no impide que un cambio entre. Quitar el bypass o
mantenerlo es una decisión del dueño (D7 del Ciclo 23) y solo tiene sentido
cuando CI esté en verde de verdad; es una configuración del repositorio, no
un cambio de código.

### Cuentas adicionales para las pruebas negativas de autorización (opcionales)

Desde 2026-08-18 (Ciclo 11), `tests/integration/` tiene dos archivos más:

- **`autorizacion-anonima.smoke.test.js`** — no necesita ninguna cuenta
  nueva, solo `VITE_INSFORGE_URL`/`VITE_INSFORGE_ANON_KEY` (los mismos de
  arriba). Corre siempre que esos dos existan.
- **`autorizacion-roles.smoke.test.js`** — necesita hasta 5 cuentas de staff
  dedicadas **distintas** de la cuenta genérica del paso 1 de arriba. **No
  son obligatorias para que el job corra**: a diferencia de los 4 secrets de
  arriba, si faltan estas, cada bloque se omite con `console.warn`, no con
  `::error::`. **Pero una cuenta cuyo secret SÍ está cargado tiene que
  funcionar**: si no puede iniciar sesión, su bloque falla y el job queda en
  rojo (es lo que pasó en el Ciclo 23 con la cuenta 2). Cada una habilita un
  bloque de pruebas por separado — se pueden ir agregando de una a la vez.
  **En todas: el correo debe quedar verificado** (si no, el inicio de sesión
  responde «Email verification required»; verificarlo en el dashboard de
  InsForge, Authentication → Users).
  1. `INSFORGE_TEST_ASISTENTE_SIN_MODULO_EMAIL`/`_PASSWORD` — cuenta creada y
     activada igual que la genérica, pero con una diferencia importante:
     **por el default "opt-out" de las migraciones 056/060, toda cuenta
     nueva nace con los 8 módulos y `credenciales.ver` ya otorgados** — hay
     que entrar como JEFE a Configuración → Staff y **revocarle** el módulo
     "Licencias", el módulo "Equipos" (2026-08-20, cierra el hallazgo de
     `equipos-fotos` sin gate de módulo) y el permiso "Ver contraseñas" a
     propósito. Sin ese paso manual, esta cuenta no sirve como caso
     negativo (se comportaría igual que la genérica).
  2. `INSFORGE_TEST_ASISTENTE_SIN_MODULO_CON_CREDENCIALES_EMAIL`/`_PASSWORD`
     — cuenta distinta de la anterior, **activada** y con el correo verificado,
     a la que se le **revocan solo los módulos "Licencias" y "Correos"** y se le
     deja intacto "Ver contraseñas" (nace otorgado, migración 060). Sirve para
     aislar `tienePermisoModulo()` de `tienePermisoCredenciales()` en
     `functions/credenciales.ts`: la cuenta 1 tiene ambos revocados y siempre se
     rechaza en el primer gate. Sin la revocación de módulos, el bloque no
     ejercita lo que dice.
  3. `INSFORGE_TEST_STAFF_INACTIVO_EMAIL`/`_PASSWORD` — crear el usuario
     desde el dashboard y **no activarlo**. Es la más simple: activo=false
     ya es el estado de alta por defecto (migración 018).
  4. `INSFORGE_TEST_JEFE_CON_FILA_EMAIL`/`_PASSWORD` y
     `INSFORGE_TEST_JEFE_SIN_FILA_EMAIL`/`_PASSWORD` — dos cuentas JEFE
     reales (no ASISTENTE). La más costosa: crear dos cuentas con rol JEFE es
     una decisión organizativa, no solo un checkbox de CI; evaluar si vale la
     pena antes de provisionarlas. La cuenta `JEFE_CON_FILA` también la usa
     `cuentas-revocar-personal.smoke.test.js`, que deja un empleado y una
     empresa de prueba **permanentes** (`__TEST_CI_077__`): un empleado ya no
     se puede borrar y el test los reutiliza en lugar de crear otros.

