# Despliegue y producción

> Movido desde `README.md` el 2026-12-09. Cubre las tres capas que se despliegan por
> separado (frontend en Vercel, edge functions y esquema de base de datos; ver
> `AGENTS.md`), la checklist de un despliegue y la URL de producción.
>
> **Antes de cualquier despliegue:** `AGENTS.md`, invariante 12 (el commit existe en el
> repositorio antes de aplicar nada en producción) y [GOTCHAS-CLI.md](GOTCHAS-CLI.md).
> El historial de migraciones está en [MIGRACIONES.md](MIGRACIONES.md).
>
> **Estado:** el proyecto InsForge está pausado desde 2026-12-08 y no se puede
> restaurar (ver [CONTINUIDAD.md](CONTINUIDAD.md)). Mientras no haya un destino decidido
> para el backend, ningún despliegue de base de datos ni de edge functions llega a
> producción. El frontend en Vercel sigue sirviendo, pero sin backend no hay datos.

## Backend: migraciones y función

- **Migraciones**: archivos numerados en `migrations/`. Se aplican **solo** con
  `node scripts/deploy.mjs migracion migrations/0XX_nombre.sql` (`--dry-run`
  primero: exige árbol limpio y HEAD en `origin/main`, aplica por `db import`
  —nunca `db query` con cuerpos `$$`—, ejecuta el bloque `-- Verificación` y
  registra checksum y commit en `schema_migrations`). `apply-migration.mjs` es
  solo un alias en desuso que delega ahí. Leer `docs/GOTCHAS-CLI.md` antes.
  Para updates masivos usar un solo `UPDATE ... FROM (VALUES ...)` por lote.
- **Edge functions** (5: `credenciales`, `tickets`, `encuestas`, `equipos-fotos`,
  `portal`): se edita la fuente (`functions/<nombre>.ts` o `functions/_shared/`),
  se corre `npm run build:functions` y se comitea `functions/dist/` (lo que de
  verdad se despliega; nunca se edita a mano). Despliegue:
  `node scripts/deploy.mjs function <nombre>` (despliega `dist/`, compara el
  código desplegado y registra en `function_deploys`). El CORS
  (`ORIGENES_PERMITIDOS`) es un solo archivo, `functions/_shared/cors.ts`, que
  el build inlina en cada function.
- **Gotcha del SDK**: `functions.invoke()` deriva por defecto un subdominio
  que no existe en este backend; por eso `getClient()` pasa
  `functionsUrl: baseUrl + '/functions'`. No quitar esa opción.

## Checklist de deploy

1. Aplicar las migraciones pendientes **una a una**, con
   `node scripts/deploy.mjs migracion migrations/0XX_….sql --dry-run` primero y luego sin
   `--dry-run` (exige árbol limpio y HEAD en `origin/main`: commit antes que producción,
   invariante 12 de `AGENTS.md`). Verificar con un `select` después. `apply-migration.mjs`
   quedó como alias en desuso; no usar `db query` con cuerpos `$$` (gotchas en
   `docs/GOTCHAS-CLI.md`). El job `deploy-manual` de `.github/workflows/ci.yml` se retiró en el
   Ciclo 22 (S3): el único camino de despliegue es `deploy.mjs`.
2. Redesplegar las edge functions que cambiaron (`credenciales`, `tickets`, `encuestas`,
   `equipos-fotos`, `portal`): `npm run build:functions`, commitear `functions/dist/` y
   `node scripts/deploy.mjs function <nombre>`. Todas importan `npm:@insforge/sdk@1.5.2`
   (fijo, igual que `frontend/package.json`; hallazgo H-12).
3. Push de `insforge.toml` si cambió auth/storage.
4. Build frontend: `cd frontend && npm run build`.
5. Deploy Vercel (o push a la rama conectada).
6. Verificar CORS: `ORIGENES_PERMITIDOS` (`functions/_shared/cors.ts`) incluye el dominio de producción.
7. Smoke test: login → dashboard → revelar contraseña → entrega pública → ticket público.

## Producción

- Frontend desplegado en Vercel: **https://materen-ti.vercel.app**
- SPA rewrites: `frontend/vercel.json` (copiado a `dist/` vía `public/`) — sin
  esto las rutas profundas (`/entrega/:token`, `/empleados/:id`) dan 404.
  El mismo archivo define los headers de seguridad (CSP/HSTS/anti-framing,
  S-04) — si se agrega un origen externo nuevo (fuente, CDN, API), hay que
  sumarlo a la CSP ahí o el navegador lo bloquea en silencio.
- CORS de las 5 edge functions (`credenciales`, `tickets`, `encuestas`,
  `equipos-fotos`, `portal`): allowlist con el dominio de producción + localhost
  (dev), definida una sola vez en `functions/_shared/cors.ts`. Si cambia el
  dominio, actualizar `ORIGENES_PERMITIDOS` ahí, regenerar `functions/dist/` y
  redesplegar las 5.
- **El sistema no envía avisos ni notificaciones por correo** (retirado en la
  migración 055, agosto 2026): ni confirmación de ticket al crear, ni aviso
  de la encuesta de satisfacción al cerrar. Antes existía como envío
  best-effort, pero el plan actual de InsForge (free) no tiene `emails.send()`
  habilitado, así que en la práctica siempre fallaba; se retiró en vez de
  dejarlo a medias. El canal garantizado sigue siendo la pantalla (código +
  token visibles al crear). La encuesta de satisfacción quedó sin ningún
  canal de entrega tras ese retiro (2026-08-13 a 2026-08-16); se cerró
  embebiendo el formulario en `/soporte/:token` al cerrar el ticket y con un
  botón de copiar mensaje de WhatsApp en `/tickets/:id` (ver arriba) — sigue
  sin haber correo, el canal es la pantalla y WhatsApp manual.

