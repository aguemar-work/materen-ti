-- ============================================================
-- ROLLBACK de la MIGRACIÓN 123 (endurecimiento del Ciclo 22):
--   - quita el CHECK cuentas_url_http,
--   - la política de INSERT de kb_articulos vuelve a la de la 072 (staff con el
--     módulo, sin restricción de estado),
--   - check_staff_autoedicion_solo_nombre vuelve al cuerpo de la 061 (bloquea
--     también la sesión sin usuario).
-- Idempotente.
-- ============================================================

alter table if exists public.cuentas drop constraint if exists cuentas_url_http;

do $rb$
begin
  if to_regclass('public.kb_articulos') is null then
    return;
  end if;
  drop policy if exists "staff puede crear articulos kb" on public.kb_articulos;
  create policy "staff puede crear articulos kb"
    on public.kb_articulos for insert
    with check (public.es_jefe() or (public.es_staff() and public.tiene_permiso_modulo('base_conocimiento')));
end;
$rb$;

create or replace function public.check_staff_autoedicion_solo_nombre()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not es_jefe() then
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
