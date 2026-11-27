-- ============================================================
-- MIGRACIÓN 123 — Endurecimiento del Ciclo 22 (revisión integral, 2026-11-27)
-- Hallazgos: S2 (URL de acceso con esquema peligroso), S5 (KB publicada sin
-- revisión) y S7 (comando de emergencia de la 018).
-- Depende de: 002 (cuentas), 031 (kb_articulos), 061 (trigger de staff),
--   099 (puede_actual), 106 (KEDB: las RPC de publicación no cambian).
--
-- ⚠️ NO APLICADA. Escrita y probada solo en local (npm run test:sql-local).
--
-- ── S2: cuentas.url ────────────────────────────────────────────────────────
--   La URL de acceso es texto libre y el frontend la pinta como enlace
--   (CorreosView, EntregaView —página pública—, EmpleadoCustodia). Un valor
--   `javascript:` o `data:` guardado por alguien con permiso se ejecutaría en
--   el origen de la app al hacer clic. El frontend ya valida (core/url-segura.js)
--   y no pinta como enlace lo que no sea http(s); este CHECK es la frontera
--   dura. Se agrega NOT VALID: no recorre las filas existentes (no bloquea la
--   migración), pero toda fila que se inserte o se modifique desde ahora debe
--   cumplirlo. Para validarlo (después de corregir las filas que no cumplan):
--     select id, left(url, 60) from public.cuentas where url is not null and url <> '' and url !~* '^https?://[^[:space:][:cntrl:]]+$';
--     alter table public.cuentas validate constraint cuentas_url_http;
--   Mientras tanto, editar una cuenta cuya URL ya no cumple exige corregirla
--   (el error 23514 lo traduce api/erroresDb.js).
--
-- ── S5: kb_articulos INSERT ────────────────────────────────────────────────
--   La política de INSERT (031, luego 072) nunca restringió `estado`: un staff
--   con el módulo base_conocimiento podía crear un artículo ya `publicado`,
--   aunque publicar es del JEFE (la 099 solo cerró el UPDATE). Ahora un
--   no-JEFE solo inserta en borrador o en revisión, igual que el WITH CHECK
--   del UPDATE. Las RPC de la 106 son SECURITY DEFINER y no pasan por esta
--   política (publicar un workaround como JEFE sigue dejándolo publicado).
--
-- ── S7: trigger de la 061 ──────────────────────────────────────────────────
--   check_staff_autoedicion_solo_nombre bloquea rol/activo si no es JEFE,
--   también para una sesión sin auth.uid(): el comando de emergencia de la 018
--   (`update staff set activo = false` desde la consola SQL, con el rol de
--   servicio) fallaba. Se exceptúa la sesión sin usuario, igual que
--   check_staff_tecnico_mesa (118). Un cliente no puede llegar ahí: sin
--   JWT, la política de UPDATE de staff (user_id = auth.uid() o es_jefe())
--   rechaza la fila antes de que dispare el trigger.
--
-- ── CÓMO APLICAR ───────────────────────────────────────────────────────────
--   Cuerpo con dollar-quoting (docs/GOTCHAS-CLI.md): `node scripts/deploy.mjs
--   migracion migrations/123_endurecimiento_ciclo22.sql` (--dry-run primero);
--   nunca `db query` a mano. Correr el bloque «Verificación». Idempotente.
--   Orden: después de la 122. Frontend: puede ir antes o después (ya valida).
--
-- Rollback: migrations/rollback/123_rollback.sql.
-- ============================================================


-- ============================================================
-- 0) Precondiciones
-- ============================================================

do $$
declare
  v_fuera bigint;
begin
  if to_regclass('public.cuentas') is null
     or to_regclass('public.kb_articulos') is null
     or to_regclass('public.staff') is null then
    raise exception 'La migración 123 requiere cuentas (002), kb_articulos (031) y staff. Aplique las anteriores primero.';
  end if;
  if to_regprocedure('public.puede_actual(text)') is null then
    raise exception 'La migración 123 requiere public.puede_actual(text) (099). Aplique la 099 primero.';
  end if;

  -- Aviso (no bloquea): filas que el CHECK rechazaría si se modificaran.
  select count(*) into v_fuera
    from public.cuentas
   where url is not null and url <> ''
     and url !~* '^https?://[^[:space:][:cntrl:]]+$';
  if v_fuera > 0 then
    raise notice '123: % fila(s) de cuentas tienen una URL que no es http(s); corríjalas antes de validar cuentas_url_http.', v_fuera;
  end if;
end;
$$;


-- ============================================================
-- 1) S2: cuentas.url solo http(s)
-- ============================================================

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'cuentas_url_http'
       and conrelid = 'public.cuentas'::regclass
  ) then
    alter table public.cuentas
      add constraint cuentas_url_http
      check (url is null or url = '' or url ~* '^https?://[^[:space:][:cntrl:]]+$')
      not valid;
  end if;
end;
$$;

comment on constraint cuentas_url_http on public.cuentas is
  'La URL de acceso es http(s) sin espacios ni caracteres de control (o vacía). Frontera dura de core/url-segura.js (123). NOT VALID hasta corregir las filas heredadas.';


-- ============================================================
-- 2) S5: kb_articulos INSERT — un no-JEFE crea en borrador o en revisión
-- ============================================================

drop policy if exists "staff puede crear articulos kb" on public.kb_articulos;
create policy "staff puede crear articulos kb"
  on public.kb_articulos for insert
  with check (
    public.puede_actual('rol:jefe')
    or (
      public.puede_actual('modulo:base_conocimiento')
      and estado in ('borrador', 'en_revision')
    )
  );


-- ============================================================
-- 3) S7: trigger de la 061 — la sesión sin usuario (consola SQL) no se bloquea
-- ============================================================

create or replace function public.check_staff_autoedicion_solo_nombre()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 123: sin sesión (consola SQL con el rol de servicio, migraciones) no se
  -- bloquea; un cliente sin JWT ya no llega aquí (RLS de UPDATE de staff).
  if auth.uid() is not null and not es_jefe() then
    if new.rol is distinct from old.rol then
      raise exception 'Solo el jefe puede cambiar el rol.';
    end if;
    if new.activo is distinct from old.activo then
      raise exception 'Solo el jefe puede activar/desactivar staff.';
    end if;
  end if;
  return new;
end;
$$;


-- ============================================================
-- Verificación — correr DESPUÉS de aplicar (db query, una por línea)
-- ============================================================
-- 1) El CHECK existe (esperado: cuentas_url_http, convalidated = false):
--    select conname, convalidated from pg_constraint where conname = 'cuentas_url_http';
--
-- 2) Filas heredadas que lo incumplen (esperado: ninguna, o las que haya que corregir):
--    select id, left(url, 60) as url from public.cuentas where url is not null and url <> '' and url !~* '^https?://[^[:space:][:cntrl:]]+$';
--
-- 3) La política de INSERT de KB exige estado (esperado: with_check con en_revision):
--    select policyname, with_check from pg_policies where schemaname = 'public' and tablename = 'kb_articulos' and cmd = 'INSERT';
--
-- 4) El trigger exceptúa la sesión sin usuario (esperado: true):
--    select position('auth.uid() is not null' in pg_get_functiondef('public.check_staff_autoedicion_solo_nombre()'::regprocedure)) > 0 as sin_sesion_exenta;
--
-- 5) Tracking: scripts/deploy.mjs registra la fila; si se aplicó a mano:
--    select version, nombre_archivo, aplicada_en from public.schema_migrations where version = '123';
-- ============================================================
-- FIN DE MIGRACIÓN 123
-- ============================================================
