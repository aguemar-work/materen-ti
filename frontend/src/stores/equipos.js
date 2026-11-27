import { insforgeApi } from '../api/insforge.js';
import { crearStorePaginado } from './crearStorePaginado.js';

// Cuánto se reutilizan tipos y ubicaciones sin volver a pedirlos.
export const VIGENCIA_CATALOGOS_MS = 60_000;

// Entregar, devolver, mover, cambiar el estado y verificar ya no pasan por el
// store: son RPC de una sola llamada (migración 101) que ejecuta
// modules/equipos/useEquiposAcciones.js, igual en el listado y en la hoja de
// vida; el listado recarga su página con `cargar()` tras cada una.
//
// Paginación server-side en la lista (esqueleto común en
// crearStorePaginado.js); tipos y ubicaciones se cachean en el propio store
// (catálogos pequeños, no cambian con cada página) y se piden en la MISMA
// tanda que la página, no en un viaje aparte.
export const useEquiposStore = crearStorePaginado('equipos', {
  async listarPagina(params, store) {
    // Los catálogos se reutilizan solo mientras sean recientes: antes quedaban
    // en el store para siempre y un tipo o ubicación creado en Configuración
    // no aparecía hasta recargar la página.
    const fresco = store.tipos.length > 0 && store.ubicaciones.length > 0
      && Date.now() - store._catalogosAt < VIGENCIA_CATALOGOS_MS;
    const [pageRes, tipos, ubicaciones] = await Promise.all([
      insforgeApi.listEquiposPage(params),
      fresco ? store.tipos : insforgeApi.listTiposEquipo(),
      fresco ? store.ubicaciones : insforgeApi.listUbicaciones(),
    ]);
    return {
      ...pageRes,
      extra: { tipos, ubicaciones, _catalogosAt: fresco ? store._catalogosAt : Date.now() },
    };
  },
  // Dimensiones como listas (V2): varios tipos / empresas a la vez.
  filtrosIniciales: () => ({ q: '', tipoIds: [], empresaIds: [], situacion: '' }),
  mensajeError: 'Error al cargar equipos',
  entidad: 'equipo',
  state: () => ({ tipos: [], ubicaciones: [], _catalogosAt: 0 }),

  actions: {
    async crear(datos) {
      this.error = null;
      await insforgeApi.createEquipo(datos);
      await this.cargar();
    },

    async actualizar(id, datos) {
      this.error = null;
      await insforgeApi.updateEquipo(id, datos);
      await this.cargar();
    },

    async softDelete(id) {
      this.error = null;
      await insforgeApi.softDeleteEquipo(id);
      await this.cargar();
    },
  },
});
