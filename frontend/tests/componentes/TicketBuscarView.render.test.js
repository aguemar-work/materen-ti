// @vitest-environment happy-dom
//
// TicketBuscarView.vue (portal público, búsqueda por DNI). Ciclo 22 (S1): la
// lista de resultados NO enlaza a la ficha del ticket. El DNI no es un
// secreto; el enlace de seguimiento es un bearer token y ya no se devuelve.
// Solo api/ticketsPublicos.js está mockeado.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createRouter, createMemoryHistory } from 'vue-router';
import PrimeVue from 'primevue/config';
import TicketBuscarView from '../../src/modules/tickets/TicketBuscarView.vue';

vi.mock('../../src/api/ticketsPublicos.js', () => ({
  buscarTicketsPorDni: vi.fn(),
  MENSAJES_ERROR_TICKETS: { dni_invalido: 'Ingrese un DNI válido (8 dígitos)' },
}));
import { buscarTicketsPorDni } from '../../src/api/ticketsPublicos.js';

const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let w;

async function montar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/soporte', name: 'soporte', component: { template: '<div />' } },
      { path: '/soporte/seguimiento/:token', name: 'ticket-seguimiento', component: { template: '<div />' } },
      { path: '/soporte/encuesta/:token', name: 'ticket-satisfaccion', component: { template: '<div />' } },
    ],
  });
  router.push('/soporte');
  await router.isReady();
  w = mount(TicketBuscarView, { attachTo: document.body, global: { plugins: [router, [PrimeVue, { unstyled: true }]] } });
  await nextTick();
  return w;
}

async function buscar(dni) {
  const input = document.querySelector('input[inputmode="numeric"]');
  input.value = dni;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
  document.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await espera();
  await nextTick();
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  w?.unmount();
  document.body.innerHTML = '';
});

describe('TicketBuscarView — resultados sin enlace de seguimiento', () => {
  it('lista código, título y estado, sin enlaces a la ficha', async () => {
    buscarTicketsPorDni.mockResolvedValue([
      { codigo: 'TCK-0001', titulo: 'No imprime', estado: 'abierto', creado: '2026-11-01T10:00:00Z', encuestaPendiente: false },
      { codigo: 'TCK-0002', titulo: 'Sin red', estado: 'resuelto', creado: '2026-11-02T10:00:00Z', encuestaPendiente: true },
    ]);
    await montar();
    await buscar('12345678');

    expect(buscarTicketsPorDni).toHaveBeenCalledWith('12345678');
    const texto = document.body.textContent;
    expect(texto).toContain('TCK-0001');
    expect(texto).toContain('No imprime');
    expect(texto).toContain('Encuesta pendiente');
    expect(document.querySelectorAll('section a[href]')).toHaveLength(0);
    expect(texto).toContain('enlace de seguimiento');
  });

  it('sin resultados no muestra el aviso del enlace', async () => {
    buscarTicketsPorDni.mockResolvedValue([]);
    await montar();
    await buscar('12345678');

    expect(document.body.textContent).toContain('No se encontraron solicitudes activas');
    expect(document.body.textContent).not.toContain('Por seguridad, el detalle');
  });
});
