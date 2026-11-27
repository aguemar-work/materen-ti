// @vitest-environment happy-dom
//
// F7: los formularios de Staff piden confirmación antes de descartar lo escrito
// (Cancelar, Escape, clic fuera, la X). F3: la contraseña del traspaso de cuenta
// va oculta y se puede mostrar. Mismo arnés que cuentas-dialogos.render.test.js.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import StaffNombreForm from '../../src/modules/staff/StaffNombreForm.vue';
import StaffModulosForm from '../../src/modules/staff/StaffModulosForm.vue';
import TraspasarCuentaDialog from '../../src/modules/cuentas/TraspasarCuentaDialog.vue';

vi.mock('../../src/api/insforge.js', () => ({
  insforgeApi: {
    updateStaff: vi.fn(),
    modulosDeStaff: vi.fn(),
    guardarModulos: vi.fn(),
    listEmpleados: vi.fn(),
    traspasarCuenta: vi.fn(),
  },
}));
import { insforgeApi } from '../../src/api/insforge.js';

const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const montados = [];

async function montar(componente, props) {
  const w = mount(componente, {
    props,
    attachTo: document.body,
    global: { plugins: [[PrimeVue, { unstyled: true }]], stubs: { transition: false } },
  });
  montados.push(w);
  for (let i = 0; i < 4; i += 1) await espera();
  return w;
}

const dialogos = () => [...document.querySelectorAll('[role="dialog"]')];
const dialogo = () => dialogos()[0];
const boton = (texto, raiz = document) => [...raiz.querySelectorAll('button')].find((b) => b.textContent.trim() === texto || b.getAttribute('aria-label') === texto);
async function escribir(el, valor) {
  el.value = valor;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await espera();
}

beforeEach(() => {
  setActivePinia(createPinia());
  Object.values(insforgeApi).forEach((f) => f.mockReset());
  insforgeApi.modulosDeStaff.mockResolvedValue(['tickets']);
  insforgeApi.listEmpleados.mockResolvedValue([{ id: 'e2', nombres: 'Rosa', apellidos: 'Quispe', estado: 'Activo', cargo: 'Analista' }]);
});
afterEach(() => {
  while (montados.length) {
    try { montados.pop().unmount(); } catch { /* ya desmontado */ }
  }
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('StaffNombreForm: descartar cambios', () => {
  const miembro = { user_id: 'u1', nombre: 'Ana Pérez' };

  it('sin cambios, Cancelar cierra directo', async () => {
    const w = await montar(StaffNombreForm, { miembro });
    boton('Cancelar').click();
    await espera(400);
    expect(w.emitted('cerrar')).toBeTruthy();
  });

  it('con el nombre editado, Cancelar pregunta antes y no cierra; «Seguir editando» conserva el diálogo', async () => {
    const w = await montar(StaffNombreForm, { miembro });
    await escribir(dialogo().querySelector('input[type="text"]'), 'Otro nombre');

    boton('Cancelar').click();
    await espera(50);

    expect(document.body.textContent).toContain('Hay cambios sin guardar');
    expect(w.emitted('cerrar')).toBeUndefined();

    boton('Seguir editando').click();
    await espera(400);
    expect(w.emitted('cerrar')).toBeUndefined();
    expect(document.body.textContent).not.toContain('Hay cambios sin guardar');
  });

  it('«Descartar y salir» cierra el formulario', async () => {
    const w = await montar(StaffNombreForm, { miembro });
    await escribir(dialogo().querySelector('input[type="text"]'), 'Otro nombre');
    boton('Cancelar').click();
    await espera(50);
    boton('Descartar y salir').click();
    await espera(500);
    expect(w.emitted('cerrar')).toBeTruthy();
    expect(insforgeApi.updateStaff).not.toHaveBeenCalled();
  });

  it('un error al guardar sale en español (no el texto crudo del servidor)', async () => {
    insforgeApi.updateStaff.mockRejectedValue({ code: '42501', message: 'new row violates row-level security policy' });
    await montar(StaffNombreForm, { miembro });
    await escribir(dialogo().querySelector('input[type="text"]'), 'Otro nombre');
    boton('Guardar').click();
    await espera(30);
    expect(dialogo().textContent).toContain('No tiene permiso para esta acción.');
  });
});

describe('StaffModulosForm: descartar cambios', () => {
  const miembro = { user_id: 'u1', nombre: 'Ana Pérez' };

  it('sin tocar nada, Cancelar cierra directo', async () => {
    const w = await montar(StaffModulosForm, { miembro });
    boton('Cancelar').click();
    await espera(400);
    expect(w.emitted('cerrar')).toBeTruthy();
  });

  it('marcar un módulo y Cancelar pide confirmación', async () => {
    const w = await montar(StaffModulosForm, { miembro });
    const casilla = [...dialogo().querySelectorAll('input[type="checkbox"]')].find((c) => !c.checked);
    casilla.click();
    await espera();
    boton('Cancelar').click();
    await espera(50);
    expect(document.body.textContent).toContain('Hay cambios sin guardar');
    expect(w.emitted('cerrar')).toBeUndefined();
  });
});

describe('TraspasarCuentaDialog: contraseña nueva', () => {
  const cuenta = { asignacion_id: 'ac9', cuenta_id: 'cu9', plataforma_nombre: 'Gmail', usuario: 'obra@materen.pe', tipo_cuenta: 'reutilizable' };

  it('va oculta por defecto y se puede mostrar y volver a ocultar', async () => {
    await montar(TraspasarCuentaDialog, { cuenta, empleadoId: 'e1' });
    await espera(30);
    const campo = () => dialogo().querySelector('input[autocomplete="new-password"]');
    expect(campo().type).toBe('password');

    boton('Mostrar contraseña').click();
    await espera();
    expect(campo().type).toBe('text');

    boton('Ocultar contraseña').click();
    await espera();
    expect(campo().type).toBe('password');
  });

  it('al generar una contraseña queda visible para poder anotarla', async () => {
    await montar(TraspasarCuentaDialog, { cuenta, empleadoId: 'e1' });
    await espera(30);
    boton('Generar contraseña').click();
    await espera();
    const campo = dialogo().querySelector('input[autocomplete="new-password"]');
    expect(campo.type).toBe('text');
    expect(campo.value.length).toBeGreaterThanOrEqual(12);
  });
});
