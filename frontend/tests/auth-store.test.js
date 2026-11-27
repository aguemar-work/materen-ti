// stores/auth.js: el aviso de cuenta pendiente va en usted (F1), una consulta
// fallida del staff NO cierra la sesión (F2) y el cierre de sesión reinicia los
// demás stores (F14).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const cliente = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  getCurrentUser: vi.fn(),
  signOut: vi.fn(),
  staff: vi.fn(),
}));

vi.mock('../src/api/insforge.js', () => ({
  getClient: () => ({
    auth: {
      signInWithPassword: cliente.signInWithPassword,
      getCurrentUser: cliente.getCurrentUser,
      signOut: cliente.signOut,
    },
    database: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: () => cliente.staff() }) }),
      }),
    },
  }),
}));
vi.mock('../src/api/domains/staffModulos.js', () => ({ staffModulosApi: { misModulos: vi.fn().mockResolvedValue(['tickets']) } }));
vi.mock('../src/api/domains/staffPermisos.js', () => ({ staffPermisosApi: { misPermisos: vi.fn().mockResolvedValue([]) } }));

import { useAuthStore } from '../src/stores/auth.js';
import { useEmpresasStore } from '../src/stores/empresas.js';
import { useDashboardStore } from '../src/stores/dashboard.js';

const USUARIO = { id: 'u1', email: 'a@b.pe' };

beforeEach(() => {
  setActivePinia(createPinia());
  Object.values(cliente).forEach((f) => f.mockReset());
  cliente.signOut.mockResolvedValue({});
});

describe('login: cuenta pendiente de activación', () => {
  it('el mensaje trata de usted (no tutea) y cierra la sesión recién abierta', async () => {
    cliente.signInWithPassword.mockResolvedValue({ data: { user: USUARIO }, error: null });
    cliente.staff.mockResolvedValue({ data: { rol: 'ASISTENTE', activo: false, nombre: 'X' }, error: null });
    const auth = useAuthStore();

    await expect(auth.login('a@b.pe', 'clave')).rejects.toThrow('Su cuenta está pendiente de activación. Contacte al administrador.');
    expect(cliente.signOut).toHaveBeenCalledTimes(1);
    expect(auth.user).toBeNull();
  });
});

describe('cargarSesion', () => {
  beforeEach(() => {
    cliente.getCurrentUser.mockResolvedValue({ data: { user: USUARIO }, error: null });
  });

  it('una consulta del staff que falla por la red NO cierra la sesión: deja un aviso', async () => {
    cliente.staff.mockResolvedValue({ data: null, error: Object.assign(new TypeError('Failed to fetch'), {}) });
    const auth = useAuthStore();

    await auth.cargarSesion();

    expect(cliente.signOut).not.toHaveBeenCalled();
    expect(auth.user).toBeNull();
    expect(auth.errorSesion).toBe('Sin conexión con el servidor.');
    expect(auth.sesionCargada).toBe(true);
  });

  it('un fallo del servidor (500) tampoco cierra la sesión', async () => {
    cliente.staff.mockResolvedValue({ data: null, error: { code: 'PGRST000', message: 'boom' } });
    const auth = useAuthStore();

    await auth.cargarSesion();

    expect(cliente.signOut).not.toHaveBeenCalled();
    expect(auth.errorSesion).toBeTruthy();
  });

  it('con la sesión ya cargada, un fallo transitorio conserva usuario, rol y permisos', async () => {
    cliente.staff.mockResolvedValueOnce({ data: { rol: 'JEFE', activo: true, nombre: 'Jefe' }, error: null });
    const auth = useAuthStore();
    await auth.cargarSesion();
    expect(auth.esJefe).toBe(true);

    cliente.staff.mockResolvedValueOnce({ data: null, error: new TypeError('Failed to fetch') });
    await auth.cargarSesion();

    expect(cliente.signOut).not.toHaveBeenCalled();
    expect(auth.esJefe).toBe(true);
    expect(auth.user).toEqual(USUARIO);
    expect(auth.errorSesion).toBe('Sin conexión con el servidor.');

    cliente.staff.mockResolvedValueOnce({ data: { rol: 'JEFE', activo: true, nombre: 'Jefe' }, error: null });
    await auth.cargarSesion();
    expect(auth.errorSesion).toBeNull();
  });

  it('sin fila de staff (o inactivo) sí cierra la sesión', async () => {
    cliente.staff.mockResolvedValue({ data: null, error: null });
    const auth = useAuthStore();
    await auth.cargarSesion();
    expect(cliente.signOut).toHaveBeenCalledTimes(1);
    expect(auth.user).toBeNull();

    cliente.staff.mockResolvedValue({ data: { rol: 'ASISTENTE', activo: false, nombre: 'X' }, error: null });
    await auth.cargarSesion();
    expect(cliente.signOut).toHaveBeenCalledTimes(2);
  });
});

describe('logout', () => {
  it('reinicia el estado de los demás stores (de opciones y de setup)', async () => {
    const auth = useAuthStore();
    const empresas = useEmpresasStore();
    const dashboard = useDashboardStore();
    empresas.lista = [{ id: 'e1', nombre: 'Materen' }];
    dashboard.resumen = { total: 3 };

    await auth.logout();

    expect(cliente.signOut).toHaveBeenCalledTimes(1);
    expect(empresas.lista).toEqual([]);
    expect(dashboard.resumen).toBeNull();
    expect(auth.user).toBeNull();
  });
});
