// Fichas y listados que no deben pisarse con una respuesta tardía (F5) ni
// quedar trabados (F6): ticketDetalle, problemaDetalle, cuentas y «Cargar más».
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const api = vi.hoisted(() => ({
  getTicket: vi.fn(), listComentariosTicket: vi.fn(), nombresStaff: vi.fn(), listEventosTicket: vi.fn(),
  listEscalamientosTicket: vi.fn(), getSatisfaccionTicket: vi.fn(), parametroEntero: vi.fn(),
  equiposPorEmpleado: vi.fn(), listArticulosRelacionados: vi.fn(), getProblemaAbiertoDeTicket: vi.fn(),
  getProblema: vi.fn(), listTicketsVinculados: vi.fn(), listAccionesCorrectivas: vi.fn(),
  listCuentasPorEmpleado: vi.fn(), listTicketsPage: vi.fn(),
}));
vi.mock('../src/api/insforge.js', () => ({ insforgeApi: api, getClient: () => ({}) }));

import { useTicketDetalleStore } from '../src/stores/ticketDetalle.js';
import { useProblemaDetalleStore } from '../src/stores/problemaDetalle.js';
import { useCuentasStore } from '../src/stores/cuentas.js';
import { useTicketsStore } from '../src/stores/tickets.js';

function diferida() {
  let resolver; let rechazar;
  const promesa = new Promise((res, rej) => { resolver = res; rechazar = rej; });
  return { promesa, resolver, rechazar };
}

beforeEach(() => {
  setActivePinia(createPinia());
  Object.values(api).forEach((f) => f.mockReset());
  api.listComentariosTicket.mockResolvedValue([]);
  api.nombresStaff.mockResolvedValue([]);
  api.listEventosTicket.mockResolvedValue([]);
  api.listEscalamientosTicket.mockResolvedValue([]);
  api.getSatisfaccionTicket.mockResolvedValue(null);
  api.equiposPorEmpleado.mockResolvedValue([]);
  api.listArticulosRelacionados.mockResolvedValue([]);
  api.getProblemaAbiertoDeTicket.mockResolvedValue(null);
  api.listTicketsVinculados.mockResolvedValue([]);
  api.listAccionesCorrectivas.mockResolvedValue([]);
});

describe('ticketDetalle.cargar: respuesta tardía', () => {
  it('si se abre otro ticket mientras el primero carga, el primero no pisa al segundo', async () => {
    const lento = diferida();
    api.getTicket.mockImplementation((id) => (id === 'A' ? lento.promesa : Promise.resolve({ id: 'B', estado: 'abierto' })));
    const store = useTicketDetalleStore();

    const primera = store.cargar('A');
    await store.cargar('B');
    lento.resolver({ id: 'A', estado: 'abierto' }); // llega tarde
    await primera;

    expect(store.ticket.id).toBe('B');
    expect(store.cargando).toBe(false);
  });

  it('un error de la carga obsoleta no pisa el estado de la vigente', async () => {
    const lento = diferida();
    api.getTicket.mockImplementation((id) => (id === 'A' ? lento.promesa : Promise.resolve({ id: 'B', estado: 'abierto' })));
    const store = useTicketDetalleStore();

    const primera = store.cargar('A').catch((e) => e);
    await store.cargar('B');
    lento.rechazar({ code: '42501', message: 'x' });
    const e = await primera;

    expect(e.message).toBe('No tiene permiso para esta acción.');
    expect(store.error).toBeNull();
    expect(store.ticket.id).toBe('B');
  });

  it('limpiar() descarta una carga en vuelo', async () => {
    const lento = diferida();
    api.getTicket.mockReturnValue(lento.promesa);
    const store = useTicketDetalleStore();
    const carga = store.cargar('A');
    store.limpiar();
    lento.resolver({ id: 'A', estado: 'abierto' });
    await carga;
    expect(store.ticket).toBeNull();
  });
});

describe('problemaDetalle.cargar: respuesta tardía', () => {
  it('el problema anterior no pisa al actual', async () => {
    const lento = diferida();
    api.getProblema.mockImplementation((id) => (id === 'A' ? lento.promesa : Promise.resolve({ id: 'B' })));
    const store = useProblemaDetalleStore();

    const primera = store.cargar('A');
    await store.cargar('B');
    lento.resolver({ id: 'A' });
    await primera;

    expect(store.problema.id).toBe('B');
  });
});

describe('cuentas.cargarPorEmpleado: respuesta tardía', () => {
  it('la lista del empleado anterior no pisa la del actual', async () => {
    const lento = diferida();
    api.listCuentasPorEmpleado.mockImplementation((id) => (id === 'e1' ? lento.promesa : Promise.resolve([{ id: 'c2' }])));
    const store = useCuentasStore();

    const primera = store.cargarPorEmpleado('e1');
    await store.cargarPorEmpleado('e2');
    lento.resolver([{ id: 'c1' }]);
    await primera;

    expect(store.lista).toEqual([{ id: 'c2' }]);
    expect(store.cargando).toBe(false);
  });
});

describe('tickets.cargarMas', () => {
  it('si un cambio de filtro cancela la petición en vuelo, «Cargar más» no queda deshabilitado', async () => {
    const store = useTicketsStore();
    store.lista = [{ id: 't1' }];
    store.total = 10;

    const lenta = diferida();
    api.listTicketsPage.mockReturnValueOnce(lenta.promesa);
    const mas = store.cargarMas();
    expect(store.cargandoMas).toBe(true);

    // Un cambio de filtro toma el relevo (incrementa _peticionId).
    api.listTicketsPage.mockResolvedValueOnce({ items: [{ id: 'n1' }], total: 10 });
    await store.aplicarFiltros({ q: 'x' });
    lenta.resolver({ items: [{ id: 'viejo' }], total: 10 });
    await mas;

    expect(store.cargandoMas).toBe(false);
    expect(store.lista).toEqual([{ id: 'n1' }]); // la respuesta obsoleta no se agregó

    api.listTicketsPage.mockResolvedValueOnce({ items: [{ id: 'n2' }], total: 10 });
    await store.cargarMas();
    expect(store.lista.map((t) => t.id)).toEqual(['n1', 'n2']);
  });

  it('un error al cargar más se traduce (no queda texto crudo en inglés)', async () => {
    const store = useTicketsStore();
    store.lista = [{ id: 't1' }];
    store.total = 10;
    api.listTicketsPage.mockRejectedValueOnce({ code: '42501', message: 'permission denied for table tickets' });

    await expect(store.cargarMas()).rejects.toMatchObject({ message: 'No tiene permiso para esta acción.' });
    expect(store.error).toBe('No tiene permiso para esta acción.');
    expect(store.cargandoMas).toBe(false);
  });
});
