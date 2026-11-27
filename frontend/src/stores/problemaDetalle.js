import { defineStore } from 'pinia';
import { insforgeApi } from '../api/insforge.js';
import { anotarErrorDb } from '../api/erroresDb.js';
import { gettersStaff } from './gettersStaff.js';

// Contador de cargas de la ficha (no reactivo): una respuesta tardía de un
// problema anterior no pisa al actual. Misma idea que stores/ticketDetalle.js.
let peticionActual = 0;

// Detalle de un problema: título/descripción/causa raíz, tickets vinculados
// y acciones correctivas. Mismo patrón que stores/ticketDetalle.js: state
// plano, actions async que lanzan (la vista captura y muestra el toast) —
// el bloqueo de cierre con acciones pendientes lo aplica el trigger de la
// BD (migración 033), no este store.
export const useProblemaDetalleStore = defineStore('problemaDetalle', {
  state: () => ({
    problema: null,
    ticketsVinculados: [],
    accionesCorrectivas: [],
    staffLista: [],
    cargando: false,
    error: null,
  }),

  getters: { ...gettersStaff },

  actions: {
    async cargar(id) {
      const mia = ++peticionActual;
      const vigente = () => mia === peticionActual;
      this.cargando = true;
      this.error = null;
      try {
        const [problema, staff] = await Promise.all([
          insforgeApi.getProblema(id),
          insforgeApi.nombresStaff(),
        ]);
        if (!vigente()) return;
        this.problema = problema;
        this.staffLista = staff;
        if (problema) {
          const [tickets, acciones] = await Promise.all([
            insforgeApi.listTicketsVinculados(id),
            insforgeApi.listAccionesCorrectivas(id),
          ]);
          if (!vigente()) return;
          this.ticketsVinculados = tickets;
          this.accionesCorrectivas = acciones;
        }
      } catch (e) {
        const traducido = anotarErrorDb(e, { entidad: 'problema', porDefecto: 'Error al cargar el problema' });
        if (vigente()) this.error = traducido.message;
        throw traducido;
      } finally {
        if (vigente()) this.cargando = false;
      }
    },

    async actualizarCampos(datos) {
      this.problema = await insforgeApi.actualizarProblema(this.problema.id, datos);
    },

    async vincularTicket(ticketId) {
      await insforgeApi.vincularTicket(this.problema.id, ticketId);
      this.ticketsVinculados = await insforgeApi.listTicketsVinculados(this.problema.id);
    },

    async desvincularTicket(vinculoId) {
      await insforgeApi.desvincularTicket(vinculoId);
      this.ticketsVinculados = await insforgeApi.listTicketsVinculados(this.problema.id);
    },

    async crearAccion(datos) {
      await insforgeApi.crearAccionCorrectiva(this.problema.id, datos);
      this.accionesCorrectivas = await insforgeApi.listAccionesCorrectivas(this.problema.id);
    },

    async actualizarAccion(id, datos) {
      await insforgeApi.actualizarAccionCorrectiva(id, datos);
      this.accionesCorrectivas = await insforgeApi.listAccionesCorrectivas(this.problema.id);
    },

    async eliminarAccion(id) {
      await insforgeApi.softDeleteAccionCorrectiva(id);
      this.accionesCorrectivas = await insforgeApi.listAccionesCorrectivas(this.problema.id);
    },

    // KEDB (migración 106): publica el workaround en la Base de conocimiento y
    // deja el problema como error conocido. Devuelve el artículo (su `estado`
    // dice si quedó publicado —jefe— o en revisión). Se recarga el problema
    // porque el servidor fijó error_conocido, workaround y kb_articulo_id.
    async publicarWorkaround(datos = {}) {
      let articulo;
      try {
        articulo = await insforgeApi.publicarWorkaroundProblema(this.problema.id, datos);
      } catch (e) {
        throw anotarErrorDb(e, { entidad: 'problema' });
      }
      this.problema = await insforgeApi.getProblema(this.problema.id);
      return articulo;
    },

    async eliminarProblema() {
      await insforgeApi.softDeleteProblema(this.problema.id);
    },

    limpiar() {
      peticionActual++; // descarta lo que esté en vuelo
      this.$reset();
    },
  },
});
