// useFiltrosUrl (V2): la URL es la fuente de verdad de los filtros de un
// listado. Se prueba con un router REAL en memoria (sin DOM): leer la URL →
// filtros, escribir filtros → URL (replace, no push), limpiar, claves ajenas
// o inválidas, y el recuerdo por sesión (`recordar`, con un sessionStorage falso).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createRouter, createMemoryHistory } from 'vue-router';
import { useFiltrosUrl } from '../../src/composables/useFiltrosUrl.js';

const ESQUEMA = {
  q: { tipo: 'texto' },
  vista: { tipo: 'valor', defecto: 'todos' },
  estado: { tipo: 'valor' },
  empresa: { tipo: 'lista' },
};

async function montar(urlInicial, esquema = ESQUEMA, opciones) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/lista', component: { template: '<i />' } },
      { path: '/otra', component: { template: '<i />' } },
    ],
  });
  const app = createApp({ render: () => null });
  app.use(router);
  await router.push(urlInicial);
  await router.isReady();
  const resultado = app.runWithContext(() => useFiltrosUrl(esquema, opciones));
  return { router, ...resultado };
}

// Deja correr los watchers y la navegación `router.replace` que disparan.
async function asentar(router) {
  await nextTick();
  await router.isReady();
  await new Promise((r) => setTimeout(r, 0));
  await nextTick();
}

describe('useFiltrosUrl — leer la URL', () => {
  it('sin query: cada clave toma su valor por defecto (lista vacía, defecto o texto vacío)', async () => {
    const { filtros } = await montar('/lista');
    expect(filtros).toEqual({ q: '', vista: 'todos', estado: '', empresa: [] });
  });

  it('con query: valor, texto y lista (a,b,c) se leen a los filtros', async () => {
    const { filtros } = await montar('/lista?q=laptop&vista=mios&estado=Inactivo&empresa=a,b,c');
    expect(filtros).toEqual({ q: 'laptop', vista: 'mios', estado: 'Inactivo', empresa: ['a', 'b', 'c'] });
  });

  it('una clave repetida en la URL usa la primera ocurrencia', async () => {
    const { filtros } = await montar('/lista?estado=A&estado=B');
    expect(filtros.estado).toBe('A');
  });

  it('una lista con comas sobrantes descarta los elementos vacíos', async () => {
    const { filtros } = await montar('/lista?empresa=a,,b,');
    expect(filtros.empresa).toEqual(['a', 'b']);
  });

  it('claves que no están en el esquema se ignoran en los filtros y se conservan en la URL', async () => {
    const { filtros, router } = await montar('/lista?basura=1&estado=X');
    expect(filtros).not.toHaveProperty('basura');
    expect(Object.keys(filtros).sort()).toEqual(['empresa', 'estado', 'q', 'vista']);
    filtros.estado = 'Y';
    await asentar(router);
    expect(router.currentRoute.value.query).toEqual({ basura: '1', estado: 'Y' });
  });

  it('un valor vacío (?estado=) vuelve al defecto', async () => {
    const { filtros } = await montar('/lista?estado=&vista=');
    expect(filtros.estado).toBe('');
    expect(filtros.vista).toBe('todos');
  });
});

describe('useFiltrosUrl — escribir filtros a la URL', () => {
  it('cambiar un filtro reescribe la query con router.replace (sin entrada nueva de historial)', async () => {
    const { filtros, router } = await montar('/lista');
    const replace = vi.spyOn(router, 'replace');
    const push = vi.spyOn(router, 'push');
    filtros.estado = 'Activo';
    filtros.empresa = ['a', 'b'];
    await asentar(router);
    expect(router.currentRoute.value.query).toEqual({ estado: 'Activo', empresa: 'a,b' });
    expect(replace).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('un valor igual al defecto no viaja a la URL (y se retira si ya estaba)', async () => {
    const { filtros, router } = await montar('/lista?vista=mios');
    filtros.vista = 'todos';
    await asentar(router);
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('una lista que queda vacía retira su clave de la URL', async () => {
    const { filtros, router } = await montar('/lista?empresa=a,b');
    filtros.empresa = [];
    await asentar(router);
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('si la URL ya refleja los filtros no navega de nuevo', async () => {
    const { filtros, router } = await montar('/lista?estado=X');
    const replace = vi.spyOn(router, 'replace');
    filtros.estado = 'X';
    await asentar(router);
    expect(replace).not.toHaveBeenCalled();
  });

  it('un cambio de la URL desde afuera (atrás/enlace) actualiza los filtros', async () => {
    const { filtros, router } = await montar('/lista?estado=A');
    await router.push('/lista?estado=B&empresa=z');
    await asentar(router);
    expect(filtros.estado).toBe('B');
    expect(filtros.empresa).toEqual(['z']);
  });

  it('al navegar a OTRA ruta no reescribe la URL de destino', async () => {
    const { filtros, router } = await montar('/lista?estado=A');
    await router.push('/otra?x=1');
    await asentar(router);
    expect(router.currentRoute.value.fullPath).toBe('/otra?x=1');
    filtros.estado = 'Z';
    await asentar(router);
    expect(router.currentRoute.value.fullPath).toBe('/otra?x=1');
  });
});

describe('useFiltrosUrl — limpiar y hayActivos', () => {
  it('limpiar() devuelve todas las claves a su defecto y deja la URL sin filtros', async () => {
    const { filtros, limpiar, hayActivos, router } = await montar('/lista?q=a&vista=mios&estado=X&empresa=a,b&otra=1');
    expect(hayActivos()).toBe(true);
    limpiar();
    await asentar(router);
    expect(filtros).toEqual({ q: '', vista: 'todos', estado: '', empresa: [] });
    expect(hayActivos()).toBe(false);
    expect(router.currentRoute.value.query).toEqual({ otra: '1' });
  });

  it('limpiar([claves]) solo toca esas claves', async () => {
    const { filtros, limpiar } = await montar('/lista?q=a&estado=X&empresa=a');
    limpiar(['estado', 'empresa']);
    expect(filtros).toMatchObject({ q: 'a', estado: '', empresa: [] });
  });

  it('hayActivos([claves]) mira solo esas claves; el defecto de `vista` no cuenta como activo', async () => {
    const { hayActivos } = await montar('/lista?estado=X');
    expect(hayActivos(['q', 'vista', 'empresa'])).toBe(false);
    expect(hayActivos(['estado'])).toBe(true);
  });

  it('una clave inexistente del esquema en limpiar/hayActivos falla de forma explícita, no en silencio', async () => {
    const { limpiar, hayActivos } = await montar('/lista');
    expect(() => limpiar(['no_existe'])).toThrow();
    expect(() => hayActivos(['no_existe'])).toThrow();
  });
});

describe('useFiltrosUrl — recordar (sessionStorage por pestaña)', () => {
  let almacen;
  beforeEach(() => {
    almacen = new Map();
    vi.stubGlobal('sessionStorage', {
      getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
      setItem: (k, v) => { almacen.set(k, String(v)); },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('guarda los filtros vigentes (también los que llegaron por enlace)', async () => {
    await montar('/lista?estado=X', ESQUEMA, { recordar: 'prueba' });
    expect(JSON.parse(almacen.get('sistema-ti-filtros-prueba'))).toEqual({ estado: 'X' });
  });

  it('sin filtros en la URL restaura lo recordado y lo escribe en la URL', async () => {
    almacen.set('sistema-ti-filtros-prueba', JSON.stringify({ estado: 'Inactivo', empresa: 'a,b' }));
    const { filtros, router } = await montar('/lista', ESQUEMA, { recordar: 'prueba' });
    await asentar(router);
    expect(filtros).toMatchObject({ estado: 'Inactivo', empresa: ['a', 'b'] });
    expect(router.currentRoute.value.query).toEqual({ estado: 'Inactivo', empresa: 'a,b' });
  });

  it('un enlace con aunque sea un filtro manda sobre lo recordado', async () => {
    almacen.set('sistema-ti-filtros-prueba', JSON.stringify({ estado: 'Inactivo' }));
    const { filtros } = await montar('/lista?q=hola', ESQUEMA, { recordar: 'prueba' });
    expect(filtros.estado).toBe('');
    expect(filtros.q).toBe('hola');
  });

  it('sin `recordar` no toca el storage', async () => {
    await montar('/lista?estado=X');
    expect(almacen.size).toBe(0);
  });

  it('un storage con JSON corrupto o que lanza no rompe: simplemente no recuerda', async () => {
    almacen.set('sistema-ti-filtros-prueba', '{no es json');
    const { filtros } = await montar('/lista', ESQUEMA, { recordar: 'prueba' });
    expect(filtros.estado).toBe('');
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('bloqueado'); },
    });
    await expect(montar('/lista?estado=X', ESQUEMA, { recordar: 'otra' })).resolves.toBeTruthy();
  });
});
