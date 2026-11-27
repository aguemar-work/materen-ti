import { defineStore, getActivePinia } from 'pinia';
import { getClient } from '../api/insforge.js';
import { staffModulosApi } from '../api/domains/staffModulos.js';
import { staffPermisosApi } from '../api/domains/staffPermisos.js';
import { traducirErrorDb } from '../api/erroresDb.js';

async function cargarStaff(userId) {
  const { data, error } = await getClient().database
    .from('staff')
    .select('rol, activo, nombre')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data; // null si el usuario no tiene fila de staff
}

// Módulos habilitados para el sidebar. Solo importa para ASISTENTE (JEFE ve
// todos vía el getter puedeVerModulo) pero se consulta igual: es una sola
// fila de más y evita un camino especial por rol acá.
async function cargarModulos(userId) {
  try {
    return await staffModulosApi.misModulos(userId);
  } catch {
    return [];
  }
}

// Permisos individuales (migración 060). Solo importa para ASISTENTE (JEFE
// ve credenciales siempre vía el getter puedeVerCredenciales) pero se
// consulta igual, mismo criterio que cargarModulos.
async function cargarPermisos(userId) {
  try {
    return await staffPermisosApi.misPermisos(userId);
  } catch {
    return [];
  }
}

// Al cerrar sesión se descarta el estado de los demás stores: si no, la
// persona siguiente en el mismo navegador vería listados y fichas de la
// anterior hasta la primera recarga. Los stores de opciones se reinician con
// `$reset()`; los de setup (p. ej. dashboard) exponen `reiniciar()`.
export function reiniciarStores() {
  const stores = getActivePinia()?._s;
  if (!stores) return;
  for (const store of stores.values()) {
    if (store.$id === 'auth') continue;
    try {
      if (typeof store.reiniciar === 'function') store.reiniciar();
      else store.$reset();
    } catch {
      // store de setup sin reinicio: no hay nada que descartar
    }
  }
}

// El SDK expone error.error (código, ej. "AUTH_INVALID_CREDENTIALS") y
// error.message (texto del backend, en inglés) — mismo patrón de mapa que
// api/passwords.js#mensajeError, para no dejar pasar el mensaje crudo del
// SDK a la UI (regla del proyecto: todo mensaje en español, AGENTS.md).
function mensajeErrorLogin(error) {
  const mensajes = {
    // Verificado contra la API real (2026-09-01): login con clave incorrecta
    // devuelve {"error":"AUTH_UNAUTHORIZED","message":"Invalid credentials"} —
    // no "AUTH_INVALID_CREDENTIALS" como sugeriría el nombre más obvio.
    AUTH_UNAUTHORIZED: 'Correo o contraseña incorrectos',
  };
  return mensajes[error?.error] || `No se pudo iniciar sesión (${error?.error || 'error desconocido'})`;
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    rol: null,
    nombre: null,
    modulosVisibles: [],
    permisos: [],
    cargando: false,
    sesionCargada: false,
    // Aviso cuando la sesión es válida pero no se pudo consultar el staff
    // (red caída, error del servidor): la sesión NO se cierra, se avisa.
    errorSesion: null,
  }),

  getters: {
    esJefe: (state) => state.rol === 'JEFE',
    esStaff: (state) => state.user !== null,
    // JEFE siempre ve todos los módulos (migración 056), sin consultar
    // modulosVisibles.
    puedeVerModulo: (state) => (id) => state.rol === 'JEFE' || state.modulosVisibles.includes(id),
    // JEFE siempre puede revelar/enviar credenciales (migración 060), sin
    // consultar `permisos`. Gate cosmético: la barrera real está en
    // functions/credenciales.ts, esto solo oculta/deshabilita botones.
    puedeVerCredenciales: (state) => state.rol === 'JEFE' || state.permisos.includes('credenciales.ver'),
  },

  actions: {
    async login(email, password) {
      this.cargando = true;
      try {
        const { data, error } = await getClient().auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw new Error(mensajeErrorLogin(error));

        // Autenticarse no basta: la fila de staff debe existir y estar
        // activa (el trigger de alta crea staff con activo = false hasta
        // que el JEFE lo apruebe — auditoría H-CRIT).
        const staff = await cargarStaff(data.user.id);
        if (!staff || staff.activo === false) {
          await getClient().auth.signOut();
          throw new Error('Su cuenta está pendiente de activación. Contacte al administrador.');
        }

        this.errorSesion = null;
        this.user = data.user;
        this.rol = staff.rol;
        this.nombre = staff.nombre;
        this.modulosVisibles = await cargarModulos(data.user.id);
        this.permisos = await cargarPermisos(data.user.id);
      } finally {
        this.cargando = false;
      }
    },

    async logout() {
      await getClient().auth.signOut();
      this.user = null;
      this.rol = null;
      this.nombre = null;
      this.modulosVisibles = [];
      this.permisos = [];
      this.errorSesion = null;
      reiniciarStores();
    },

    // Flujo de reestablecer contraseña (método "code"):
    // 1. solicitarCodigoReset → envía código de 6 dígitos al correo
    // 2. verificarCodigoReset → intercambia el código por un token
    // 3. cambiarPassword      → guarda la nueva contraseña con el token
    async solicitarCodigoReset(email) {
      const { error } = await getClient().auth.sendResetPasswordEmail({ email });
      if (error) throw error;
    },

    async verificarCodigoReset(email, code) {
      const { data, error } = await getClient().auth.exchangeResetPasswordToken({ email, code });
      if (error) throw error;
      return data.token;
    },

    async cambiarPassword(token, newPassword) {
      const { error } = await getClient().auth.resetPassword({ newPassword, otp: token });
      if (error) throw error;
    },

    // Sincroniza el nombre en sesión tras editarlo (migración 061, ver
    // StaffNombreForm.vue — ese componente hace el UPDATE real, este método
    // solo refleja el resultado en el estado de sesión que lee el sidebar).
    actualizarNombre(nombre) {
      this.nombre = nombre;
    },

    async cargarSesion() {
      this.cargando = true;
      try {
        const { data, error } = await getClient().auth.getCurrentUser();
        if (error || !data?.user) {
          this.user = null;
          this.rol = null;
          this.nombre = null;
          this.modulosVisibles = [];
          this.permisos = [];
          return;
        }

        // La sesión se cierra solo si el staff no existe o está inactivo (o el
        // token venció sin refresh posible). Ante un fallo de red o del
        // servidor la consulta no prueba nada: se conserva la sesión del SDK
        // y se deja un aviso (`errorSesion`) en vez de expulsar a la persona.
        let staff;
        try {
          staff = await cargarStaff(data.user.id);
        } catch (e) {
          const t = traducirErrorDb(e);
          if (t.tipo !== 'sesion') {
            this.errorSesion = t.mensaje;
            // Ya había sesión cargada de esta misma persona: se conserva tal cual.
            if (this.user?.id === data.user.id) return;
            this.user = null;
            this.rol = null;
            this.nombre = null;
            this.modulosVisibles = [];
            this.permisos = [];
            return;
          }
          staff = null;
        }
        if (!staff || staff.activo === false) {
          await getClient().auth.signOut().catch(() => {});
          this.user = null;
          this.rol = null;
          this.nombre = null;
          this.modulosVisibles = [];
          this.permisos = [];
          return;
        }
        this.errorSesion = null;

        this.user = data.user;
        this.rol = staff.rol;
        this.nombre = staff.nombre;
        this.modulosVisibles = await cargarModulos(data.user.id);
        this.permisos = await cargarPermisos(data.user.id);
      } finally {
        this.cargando = false;
        this.sesionCargada = true;
      }
    },
  },
});
