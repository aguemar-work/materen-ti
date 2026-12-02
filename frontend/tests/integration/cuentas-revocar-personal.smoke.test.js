// Smoke test de INTEGRACIÓN: revocar_cuenta_personal() (migración 077),
// contra el backend real — no tests/db/triggers.test.sql, porque esa
// conexión (project_admin, BYPASSRLS, sin auth.uid()) solo puede probar el
// guard de rechazo, nunca la lógica de negocio real (ver bloque [077] de
// ese archivo). Acá se verifica lo que sí importa: que cerrar la
// asignación y hacer soft-delete de la cuenta ocurre en la MISMA llamada,
// y que eso realmente libera el usuario+plataforma para volver a
// registrarlo — el bug original (2026-08-20, reportado con
// almacen.nufago.06@gmail.com / VPN) era exactamente que esto NO pasaba.
//
// Reutiliza la cuenta JEFE ya documentada en el README
// (INSFORGE_TEST_JEFE_CON_FILA_EMAIL/_PASSWORD, pensada originalmente para
// el caso "accesos_sensibles fila por fila") en vez de provisionar una
// cuenta nueva: el fixture de este archivo necesita insertar en
// empresas/empleados/plataformas/cuentas/asignaciones_cuenta, lo que exige
// los módulos "correos" y "empleados" a la vez — un JEFE real evita tener
// que otorgar dos módulos a una cuenta de prueba solo para el setup. No
// depende de nada específico de la fila de accesos_sensibles de esa cuenta.
//
// Toda la evidencia de fixtures usa el prefijo "__test_ci_077__" y se
// limpia en afterAll, incluida la cuenta soft-eliminada (delete real, no
// soft-delete, para no dejar basura de prueba en producción).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getClient } from '../../src/api/client.js';
import { insforgeApi } from '../../src/api/insforge.js';

const EMAIL_JEFE = process.env.INSFORGE_TEST_JEFE_CON_FILA_EMAIL;
const PASSWORD_JEFE = process.env.INSFORGE_TEST_JEFE_CON_FILA_PASSWORD;
const BASE_URL = import.meta.env.VITE_INSFORGE_URL;
const ANON_KEY = import.meta.env.VITE_INSFORGE_ANON_KEY;
const listo = Boolean(EMAIL_JEFE && PASSWORD_JEFE && BASE_URL && ANON_KEY);

if (!listo) {
  // eslint-disable-next-line no-console
  console.warn(
    '[integración] Falta INSFORGE_TEST_JEFE_CON_FILA_EMAIL/PASSWORD (cuenta JEFE real, ver README): se omiten las pruebas de revocar_cuenta_personal.',
  );
}

const PLATAFORMA_ID = '__test_ci_077__';
const USUARIO = '__test_ci_077__@correo.test';
const NOMBRE_EMPRESA = '__TEST_CI_077__ Empresa';
const NOMBRES_EMPLEADO = '__TEST_CI_077__';
const APELLIDOS_EMPLEADO = 'Fixture';

// DNI propio de cada corrida (Ciclo 23, C3). Antes era fijo ('99999077'): una
// sola corrida que no limpiara dejaba el DNI ocupado y TODAS las siguientes
// fallaban con `empleados_dni_key` (pasó desde 2026-10-05). Ocho dígitos, como
// exige `empleados_dni_formato`.
const DNI_FIXTURE = `99${String(Date.now() % 1_000_000).padStart(6, '0')}`;

// Borra por MARCADORES exactos de este archivo (no por el id guardado en memoria):
// así barre también lo que dejó una corrida anterior que murió a medias y la
// cuenta ya soft-eliminada por el propio test — no queremos basura de prueba ni
// siquiera "borrada". Un fallo de limpieza se avisa (console.warn) en vez de
// ignorarse: que quede basura tiene que verse en el log de CI.
async function limpiarFixtures(db) {
  const intentar = async (que, consulta) => {
    const { error } = await consulta;
    if (error) {
      console.warn(`[integración] 077: no se pudo limpiar ${que}: ${error.message}`);
    }
  };
  const { data: cuentas } = await db.from('cuentas').select('id').eq('plataforma_id', PLATAFORMA_ID);
  const idsCuentas = (cuentas || []).map((c) => c.id);
  if (idsCuentas.length) {
    await intentar('asignaciones_cuenta', db.from('asignaciones_cuenta').delete().in('cuenta_id', idsCuentas));
    await intentar('cuentas', db.from('cuentas').delete().in('id', idsCuentas));
  }
  await intentar('plataformas', db.from('plataformas').delete().eq('id', PLATAFORMA_ID));
  // Empleados antes que empresas: empleados.empresa_id es ON DELETE RESTRICT.
  await intentar(
    'empleados',
    db.from('empleados').delete().eq('nombres', NOMBRES_EMPLEADO).eq('apellidos', APELLIDOS_EMPLEADO),
  );
  await intentar('empresas', db.from('empresas').delete().eq('nombre', NOMBRE_EMPRESA));
}

describe.skipIf(!listo)('revocar_cuenta_personal (migración 077)', () => {
  let empresaId;
  let empleadoId;

  beforeAll(async () => {
    const { error: eLogin } = await getClient().auth.signInWithPassword({ email: EMAIL_JEFE, password: PASSWORD_JEFE });
    if (eLogin) throw new Error(`No se pudo iniciar sesión con la cuenta JEFE de prueba: ${eLogin.message}`);

    const db = getClient().database;
    await limpiarFixtures(db); // residuo de corridas anteriores, si lo hay

    const { data: empresa, error: e1 } = await db
      .from('empresas').insert([{ nombre: NOMBRE_EMPRESA }]).select('id').single();
    if (e1) throw new Error(`No se pudo crear la empresa fixture: ${e1.message}`);
    empresaId = empresa.id;

    const { data: empleado, error: e2 } = await db
      .from('empleados')
      .insert([{ nombres: NOMBRES_EMPLEADO, apellidos: APELLIDOS_EMPLEADO, dni: DNI_FIXTURE, empresa_id: empresaId }])
      .select('id').single();
    if (e2) throw new Error(`No se pudo crear el empleado fixture: ${e2.message}`);
    empleadoId = empleado.id;

    await db.from('plataformas').upsert([{ id: PLATAFORMA_ID, nombre: '__TEST_CI_077__ Plataforma' }]);
  });

  afterAll(async () => {
    await limpiarFixtures(getClient().database);
    await getClient().auth.signOut();
  });

  it('cierra la asignación Y hace soft-delete de la cuenta en la misma llamada', async () => {
    const db = getClient().database;
    const { data: cuenta, error: eC } = await db
      .from('cuentas')
      .insert([{ plataforma_id: PLATAFORMA_ID, usuario: USUARIO, tipo_cuenta: 'personal' }])
      .select('id').single();
    if (eC) throw new Error(`No se pudo crear la cuenta fixture: ${eC.message}`);

    const { data: asignacion, error: eA } = await db
      .from('asignaciones_cuenta')
      .insert([{ cuenta_id: cuenta.id, empleado_id: empleadoId }])
      .select('id').single();
    if (eA) throw new Error(`No se pudo crear la asignación fixture: ${eA.message}`);

    await insforgeApi.revocarCuentaPersonal(asignacion.id);

    const { data: asigDespues } = await db
      .from('asignaciones_cuenta').select('fecha_fin').eq('id', asignacion.id).single();
    const { data: cuentaDespues } = await db
      .from('cuentas').select('deleted_at').eq('id', cuenta.id).single();

    expect(asigDespues?.fecha_fin, 'revocar_cuenta_personal no cerró la asignación').not.toBeNull();
    expect(cuentaDespues?.deleted_at, 'revocar_cuenta_personal no hizo soft-delete de la cuenta').not.toBeNull();
  });

  it('libera usuario+plataforma para volver a registrarlo (el caso reportado)', async () => {
    // Reutiliza el mismo usuario+plataforma del test anterior a propósito:
    // es exactamente el escenario reportado ("elimino la cuenta y sigo sin
    // poder crearla de nuevo"). Si uq_cuentas_usuario_plataforma todavía
    // contara la fila soft-eliminada, este insert fallaría con 23505.
    const db = getClient().database;
    const { data: cuenta, error } = await db
      .from('cuentas')
      .insert([{ plataforma_id: PLATAFORMA_ID, usuario: USUARIO, tipo_cuenta: 'personal' }])
      .select('id').single();
    expect(error, `no se pudo recrear usuario+plataforma tras revocar_cuenta_personal: ${error?.message}`).toBeNull();
  });

  it('rechaza una cuenta tipo "reutilizable" sin tocar nada', async () => {
    const db = getClient().database;
    const { data: cuenta, error: eC } = await db
      .from('cuentas')
      .insert([{ plataforma_id: PLATAFORMA_ID, usuario: `reutilizable-${USUARIO}`, tipo_cuenta: 'reutilizable' }])
      .select('id').single();
    if (eC) throw new Error(`No se pudo crear la cuenta reutilizable fixture: ${eC.message}`);

    const { data: asignacion, error: eA } = await db
      .from('asignaciones_cuenta')
      .insert([{ cuenta_id: cuenta.id, empleado_id: empleadoId }])
      .select('id').single();
    if (eA) throw new Error(`No se pudo crear la asignación fixture: ${eA.message}`);

    const { error } = await db.rpc('revocar_cuenta_personal', { p_asignacion_id: asignacion.id });
    expect(error, 'revocar_cuenta_personal no rechazó una cuenta tipo "reutilizable"').toBeTruthy();
    expect(error?.message || '', 'el rechazo no fue por tipo_cuenta (mensaje inesperado)').toMatch(/tipo.*personal/i);

    // Confirma que "sin tocar nada" es real: ni se cerró la asignación
    // ni se soft-eliminó la cuenta.
    const { data: asigDespues } = await db
      .from('asignaciones_cuenta').select('fecha_fin').eq('id', asignacion.id).single();
    const { data: cuentaDespues } = await db
      .from('cuentas').select('deleted_at').eq('id', cuenta.id).single();
    expect(asigDespues?.fecha_fin, 'el rechazo cerró la asignación de todos modos').toBeNull();
    expect(cuentaDespues?.deleted_at, 'el rechazo hizo soft-delete de la cuenta de todos modos').toBeNull();
  });
});
