# Índice de la documentación

Puerta de entrada a todo lo que documenta el repositorio. Si algo aquí contradice al código
o a las migraciones, **gana el código** (`AGENTS.md`, invariante 10).

Revisado el 2026-12-09.

## Empezar

| Necesito… | Leer |
| --- | --- |
| Entender qué es el sistema y sus flujos | [README.md](../README.md) (dominio, flujos, modelo de seguridad) |
| Las reglas que no se pueden romper | [AGENTS.md](../AGENTS.md) (invariantes, reglas de dominio, verificación) |
| Arrancar el frontend en mi equipo | [GUIA-ARRANQUE-LOCAL.md](GUIA-ARRANQUE-LOCAL.md) |
| Saber si el backend funciona hoy | [CONTINUIDAD.md](CONTINUIDAD.md) (sección de estado, arriba) y la sección 5 de la guía |
| Aplicar una migración o desplegar | [DESPLIEGUE.md](DESPLIEGUE.md), [GOTCHAS-CLI.md](GOTCHAS-CLI.md) (obligatorio antes de aplicar) |
| Entender el esquema y las decisiones de diseño de datos | [PANORAMA-SISTEMA.md](PANORAMA-SISTEMA.md) |
| Ver qué cambió y cuándo | [CHANGELOG.md](CHANGELOG.md) |
| Saber qué hallazgos siguen abiertos | [HISTORIAL-AUDITORIAS.md](HISTORIAL-AUDITORIAS.md) |
| Contribuir: commits, PR y gates | [CONTRIBUTING.md](../CONTRIBUTING.md) y `.github/pull_request_template.md` |
| Tocar la interfaz | [frontend/AGENTS.md](../frontend/AGENTS.md) y [SISTEMA-DISENO.md](SISTEMA-DISENO.md) |

## Vigentes, por tema

Cada tema tiene **una** fuente. Si otro documento repite algo, debe enlazar a esta, no copiarlo.

| Documento | Tema | Estado |
| --- | --- | --- |
| [README.md](../README.md) | Qué es el sistema, dominio, flujos, modelo de seguridad, estructura del repo | Vigente |
| [AGENTS.md](../AGENTS.md) | Invariantes, reglas de dominio, backend, verificación (contexto para agentes) | Vigente |
| [frontend/AGENTS.md](../frontend/AGENTS.md) | Reglas de interfaz y de cada helper compartido del frontend | Vigente |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Convención de commits, un commit = un cambio, antes de abrir un PR | Vigente |
| [GUIA-ARRANQUE-LOCAL.md](GUIA-ARRANQUE-LOCAL.md) | Instalar, configurar `frontend/.env`, `npm run dev`, verificar el backend | Vigente |
| [DESPLIEGUE.md](DESPLIEGUE.md) | Despliegue por capas, checklist, producción | Vigente (bloqueado: backend cerrado) |
| [MIGRACIONES.md](MIGRACIONES.md) | Una fila por migración. La fuente es `migrations/*.sql` | Vigente (referencia) |
| [GOTCHAS-CLI.md](GOTCHAS-CLI.md) | Fallos del CLI de InsForge al aplicar SQL en Windows | Vigente |
| [CI-Y-PRUEBAS.md](CI-Y-PRUEBAS.md) | Secrets y cuentas de CI, pruebas de integración | Vigente (backend caído) |
| [CONTINUIDAD.md](CONTINUIDAD.md) | Respaldos, claves de cifrado, estado del backend, pendientes del dueño | Vigente (estado: cierre de InsForge) |
| [PROTECCION-DATOS.md](PROTECCION-DATOS.md) | Datos personales: qué se guarda, plazos, anonimización y purga | Vigente |
| [PANORAMA-SISTEMA.md](PANORAMA-SISTEMA.md) | Arquitectura, modelo de datos, reglas de negocio activas, decisiones, pendientes (§7) | Vigente; §2 es una instantánea del esquema (ver su encabezado) |
| [CUADRO-SUBCATEGORIAS-TICKETS.md](CUADRO-SUBCATEGORIAS-TICKETS.md) | Procedimiento de TI: naturaleza, nivel y cierre por subcategoría | Vigente (catálogo de la migración 116) |
| [SISTEMA-DISENO.md](SISTEMA-DISENO.md) | Sistema de diseño vigente (PrimeVue v4 Unstyled + Tailwind v4) | Vigente |
| [HISTORIAL-AUDITORIAS.md](HISTORIAL-AUDITORIAS.md) | Hallazgos de auditoría, estado y pendientes de despliegue | Vigente (registro) |
| [CHANGELOG.md](CHANGELOG.md) | Una línea por cambio, de más reciente a más antiguo | Vigente (registro) |
| [esquema/snapshot.json](esquema/snapshot.json) | Esquema `public` en vivo (policies, triggers, funciones, índices) | Generado: `npm run snapshot`. No editar a mano |

## Históricos

Se conservan porque explican decisiones pasadas. No describen el estado actual: no se usan como
instrucción.

| Documento | Por qué sigue aquí |
| --- | --- |
| [NOTAS-DISENO-ANTERIOR.md](NOTAS-DISENO-ANTERIOR.md) | Principios y accesibilidad rescatados del sistema Carbon, retirado el 2026-09-05. Lo citan el código y una skill del agente, por eso no se movió. |
| [archivo/AGENTS-hasta-v1.md](archivo/AGENTS-hasta-v1.md) | `AGENTS.md` de la raíz hasta la v1 (2026-09-25). |
| [archivo/frontend-AGENTS-hasta-v1.md](archivo/frontend-AGENTS-hasta-v1.md) | `frontend/AGENTS.md` hasta la v1. |
| [archivo/CHANGELOG-apendice-diseno-v1.md](archivo/CHANGELOG-apendice-diseno-v1.md) | Apéndice de decisiones de diseño de la v1 (Carbon). |
| [archivo/PLAN-V2-TICKETS.md](archivo/PLAN-V2-TICKETS.md) | Plan de trabajo de la rama `v2/tickets-f1`; sus migraciones 090–098 no existen en `main`. |
| [auditorias/ciclo-21/](auditorias/ciclo-21/) | Auditoría de octubre de 2026 (reconocimiento, hallazgos, plan, anexos). Cada archivo lleva una instantánea con fecha. |
| [auditorias/ciclo-22/PLAN-DE-MEJORA.md](auditorias/ciclo-22/PLAN-DE-MEJORA.md) | Revisión integral de noviembre de 2026, ejecutada. |
| [auditorias/ciclo-23/PLAN-DE-MEJORA.md](auditorias/ciclo-23/PLAN-DE-MEJORA.md) | Plan del Ciclo 23, **pausado** el 2026-12-09 por el cierre de InsForge. |

## Fuera de `docs/`

| Ruta | Qué es |
| --- | --- |
| `.github/pull_request_template.md` | Plantilla de PR (gates y verificaciones). |
| `.github/workflows/` | CI (`ci.yml`) y vigilancia del backend (`healthcheck.yml`). Sus mensajes citan `docs/CONTINUIDAD.md`. |
| `.agents/skills/`, `.claude/skills/` | Skills para agentes de código. No son documentación del producto. |
| `migrations/*.sql` | Fuente de verdad del esquema. Los comentarios de cada archivo explican su migración. |
| `functions/dist/` | Código generado de las edge functions. No se edita. |

## Carpetas locales que no son documentación

- `exportaciones/` está excluida de git (`.git/info/exclude`) y contiene datos de la empresa:
  no se documenta su contenido ni se sube al repositorio.
- `frontend/.env`, `.insforge/` y `frontend/dist/` tienen datos reales y no se comparten.

## Reglas para mantener esta documentación

1. **Una fuente por tema.** Si un dato ya está en otro documento, enlazarlo en vez de copiarlo.
   Ver la tabla de «Vigentes».
2. **Estado vivo fuera de `AGENTS.md` y `README.md`.** Ambos apuntan a `CONTINUIDAD.md`,
   `HISTORIAL-AUDITORIAS.md` y `CHANGELOG.md` para el estado; no lo repiten.
3. **Histórico se archiva, no se borra.** Si un documento deja de ser vigente, va a
   `docs/archivo/` con un aviso de estado en la primera línea. Se borra solo lo que duplica
   a otro sin aportar nada (se justifica en el `CHANGELOG`).
4. **Un cambio de comportamiento tiene su línea en `docs/CHANGELOG.md`** (`AGENTS.md`,
   invariante 9).
5. **Sin datos reales.** Usar `<INSFORGE_PROJECT_URL>` y `<PROJECT_NAME>`. Las excepciones
   están listadas en «Documentación sensible» de `AGENTS.md`.
6. **Enlaces.** Los enlaces markdown deben resolver. Las rutas citadas entre comillas
   invertidas deben existir, salvo en el histórico, donde se citan tal como estaban.
