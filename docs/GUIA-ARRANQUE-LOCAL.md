# Guía de arranque local

Cómo instalar el repo, configurar `frontend/.env`, arrancar el frontend en local y
comprobar que el backend InsForge responde. Los valores reales (URL del proyecto, claves)
no van en este documento: se leen de la CLI o de un gestor de contraseñas.

> **Estado del backend (verificado el 2026-12-09):** `GET /api/health` devuelve **HTTP 503**
> con el mensaje `No backend services available for app: …`. InsForge cerró su plataforma y el
> proyecto no se puede restaurar (ver [CONTINUIDAD.md](CONTINUIDAD.md), «Incidente 2026-12-08»).
> Mientras eso siga así, el login y los datos no funcionan contra el backend real: para
> trabajar en la interfaz, usar el modo maqueta (sección 4).

## 1. Requisitos

| Herramienta | Versión | Para qué |
| --- | --- | --- |
| Node.js | 24 (`.nvmrc`); el mínimo declarado es 22 | Frontend, scripts, lint |
| npm | el que trae Node | Instalar dependencias |
| Git | cualquiera reciente | Clonar y commitear |
| Deno | opcional | Solo `npm run typecheck:functions` (no usar `tsc`) |

La CLI de InsForge no hace falta instalarla: se usa con `npx @insforge/cli …`.

## 2. Instalar dependencias

El frontend tiene su propio `package.json`. La raíz tiene las herramientas de lint, scripts
y verificación de la base.

```powershell
cd frontend
npm install
cd ..
npm install
```

`npm install` en la raíz solo es necesario para `npm run lint`, `npm run test:sql-local`,
`npm run test:scripts` y `npm run verify:db`.

## 3. Configurar `frontend/.env`

Vite lee `frontend/.env` (ignorado por git). Partir de la plantilla:

```powershell
cd frontend
Copy-Item .env.example .env
```

Completar estas dos variables:

| Variable | Obligatoria | De dónde sale |
| --- | --- | --- |
| `VITE_INSFORGE_URL` | Sí | URL de la API del proyecto: el campo **OSS Host** de `npx @insforge/cli current` (desde la carpeta del repo, con el proyecto vinculado en `.insforge/project.json`). |
| `VITE_INSFORGE_ANON_KEY` | Sí | `npx @insforge/cli secrets get ANON_KEY` (requiere `npx @insforge/cli login`). |
| `VITE_SENTRY_DSN` | No | Dejar vacía en desarrollo: Sentry no se inicializa con `npm run dev`. |

Reglas:

- **Nunca** poner en `frontend/.env` las claves de cifrado (`CRED_KEY_*`): son secrets del
  servidor y no van al frontend.
- El `.env` no se commitea. Ningún valor real se escribe en documentación ni en un commit
  (ver «Documentación sensible» en `AGENTS.md`).
- Si `npx @insforge/cli login` falla con «Failed to refresh token» (así ocurrió el
  2026-12-09), la sesión de la CLI caducó: volver a iniciar sesión.

## 4. Arrancar el frontend

```powershell
cd frontend
npm run dev
```

Vite sirve la app en <http://localhost:5173> y abre el navegador. El puerto está fijado en
`frontend/vite.config.js`.

**Sin backend disponible** (caso actual), usar el modo maqueta:

```powershell
cd frontend
npm run dev:maqueta
```

El modo maqueta cambia el cliente de datos por uno falso (`frontend/src/maqueta/`) con datos
inventados; no toca ninguna base. Sirve para revisar pantallas y flujos de la interfaz, no
para probar permisos ni datos reales.

Notas de comportamiento en desarrollo:

- Los enlaces de entrega (`/entrega/:token`) usan `window.location.origin`: en `npm run dev`
  solo abren desde la misma máquina. En producción funcionan desde cualquier dispositivo.
- La configuración de Sentry solo tiene efecto en el build de producción
  (`import.meta.env.PROD`).

## 5. Verificar el backend InsForge

Con la URL de `VITE_INSFORGE_URL` (leída de `frontend/.env`), comprobar que la API responde.
Sustituir `<VITE_INSFORGE_URL>` por ese valor; no se guarda en la documentación:

```powershell
curl.exe -i "<VITE_INSFORGE_URL>/api/health"
```

| Respuesta | Significado |
| --- | --- |
| `200` | La API responde. Se puede iniciar sesión y probar contra datos reales. |
| `503` con `No backend services available for app` | El proyecto está caído o pausado. Ver [CONTINUIDAD.md](CONTINUIDAD.md) y usar el modo maqueta. |
| Error de red o de certificado | Revisar `VITE_INSFORGE_URL` y la conexión. |

Comprobar también la vinculación de la CLI, sin mostrar secretos:

```powershell
npx @insforge/cli current
```

La cuenta de prueba y las credenciales de staff no están en este documento: se piden al dueño
del proyecto o están en su gestor de contraseñas.

## 6. Comprobaciones antes de dar un cambio por bueno

Ejecutar desde la raíz salvo que se indique. El orden es el de `CONTRIBUTING.md`.

| Comando | Necesita backend | Qué verifica |
| --- | --- | --- |
| `npm run lint` | No | ESLint de `frontend/src` y `functions/`. |
| `cd frontend` y `npm test` | No | Suite de Vitest; debe cerrar con 0 fallas. |
| `cd frontend` y `npx vite build` | No | Que el build de producción compila. |
| `node scripts/patrones-ui.mjs` | No | Patrones de UI prohibidos; la línea base solo puede encogerse. |
| `npm run build:functions` y `npm run check:functions` | No | Que `functions/dist/` está al día con `functions/`. |
| `npm run test:sql-local` | No | Migraciones sobre un Postgres en memoria (PGlite). Obligatorio si se escribe una migración. |
| `npm run test:scripts` | No | Pruebas de `scripts/` (despliegue, snapshot, transporte SQL). |
| `npm run verify:db` | **Sí** | Esquema vivo contra la base: 0 diferencias. No se puede correr mientras el backend esté caído. |
| `cd frontend` y `npm run test:integration` | **Sí** | Smoke tests contra el backend real. Ver [CI-Y-PRUEBAS.md](CI-Y-PRUEBAS.md). |

`npm run test:sql-local` y `npm run verify:db` están descritos en `AGENTS.md` (§Verificación).

## 7. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
| --- | --- | --- |
| Login o listados vacíos, errores de red | Backend caído (503) o `VITE_INSFORGE_URL` incorrecta | Sección 5. Si el backend no responde, usar `npm run dev:maqueta`. |
| `Failed to refresh token` en la CLI | Sesión caducada | `npx @insforge/cli login`. |
| `npm run dev` abre una página en blanco | `frontend/.env` sin completar o con un valor mal copiado | Revisar las dos variables de la sección 3 y reiniciar Vite (los cambios en `.env` no se recargan en caliente). |
| Un enlace de entrega no abre desde otro equipo | Se prueba en `npm run dev` | Es esperado: `window.location.origin` solo apunta a la máquina local. |
| `npm run typecheck:functions` falla | Falta Deno | Instalar Deno; no sustituir por `tsc` (el tsconfig de Node no resuelve `npm:` ni `Deno`). |

## 8. Lo que no se hace en local

- No aplicar migraciones ni desplegar funciones desde un checkout de trabajo: el camino es
  `node scripts/deploy.mjs`, con el commit ya en `origin/main` (`AGENTS.md`, invariante 12).
- No usar `npx @insforge/cli db migrations up` (ver `GOTCHAS-CLI.md`).
- No quitar `functionsUrl` de `getClient()` (`frontend/src/api/client.js`).
- No commitear `frontend/.env`, `frontend/dist/`, `.insforge/` ni `exportaciones/`.

## Documentos relacionados

- [INDICE.md](INDICE.md): todo lo demás de la documentación.
- [DESPLIEGUE.md](DESPLIEGUE.md): cómo llega un cambio a producción.
- [CONTINUIDAD.md](CONTINUIDAD.md): respaldos, claves y estado del backend.
- [GOTCHAS-CLI.md](GOTCHAS-CLI.md): antes de aplicar una migración.
