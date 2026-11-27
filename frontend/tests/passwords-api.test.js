// api/passwords.js, SIN mockear el módulo: se mockea solo el cliente del SDK,
// así que cada operación atraviesa el invocador compartido real
// (api/invocarFuncion.js). Invariante 2 de AGENTS.md: las contraseñas pasan
// siempre por la edge function `credenciales` (cifra y audita en el servidor),
// nunca se cifran en el cliente ni se conservan en el estado del módulo.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const invokeSdk = vi.hoisted(() => vi.fn());
vi.mock('../src/api/client.js', () => ({
  getClient: () => ({ functions: { invoke: invokeSdk } }),
}));

import * as passwords from '../src/api/passwords.js';
import { cancelarErrorRed } from '../src/core/error-red.js';

const ok = (extra) => invokeSdk.mockResolvedValue({ data: { ok: true, ...extra }, error: null });
const cuerpo = () => invokeSdk.mock.calls.at(-1)[1].body;

beforeEach(() => {
  invokeSdk.mockReset();
  cancelarErrorRed();
});

describe('api/passwords — todo pasa por la edge function `credenciales`', () => {
  it('cifrarPassword invoca `credenciales` con action encrypt y devuelve solo el texto cifrado', async () => {
    ok({ encrypted: 'enc2:abc' });
    await expect(passwords.cifrarPassword('Secreta-123')).resolves.toBe('enc2:abc');
    expect(invokeSdk).toHaveBeenCalledTimes(1);
    expect(invokeSdk.mock.calls[0][0]).toBe('credenciales');
    expect(cuerpo()).toEqual({ action: 'encrypt', value: 'Secreta-123' });
  });

  it('cifrarPassword y cifrarAccesoSensible con valor vacío no llaman al servidor', async () => {
    await expect(passwords.cifrarPassword('')).resolves.toBeNull();
    await expect(passwords.cifrarAccesoSensible(null)).resolves.toBeNull();
    expect(invokeSdk).not.toHaveBeenCalled();
  });

  it('revelarPassword pide el revelado con su motivo (queda auditado en el servidor)', async () => {
    ok({ password: 'la-clave' });
    await expect(passwords.revelarPassword('cta-1')).resolves.toBe('la-clave');
    expect(cuerpo()).toEqual({ action: 'revelar', cuentaId: 'cta-1', motivo: 'ver' });
    await passwords.revelarPassword('cta-1', 'copiar');
    expect(cuerpo().motivo).toBe('copiar');
  });

  it('revelarClaveLicencia, cifrarAccesoSensible y revelarAccesoSensible usan sus acciones', async () => {
    ok({ clave: 'AAAA-BBBB' });
    await expect(passwords.revelarClaveLicencia('lic-1', 'copiar')).resolves.toBe('AAAA-BBBB');
    expect(cuerpo()).toEqual({ action: 'revelarClaveLicencia', licenciaId: 'lic-1', motivo: 'copiar' });

    ok({ encrypted: 'enc2:sensible' });
    await expect(passwords.cifrarAccesoSensible('x', 'acc-9')).resolves.toBe('enc2:sensible');
    expect(cuerpo()).toEqual({ action: 'encryptSensible', value: 'x', accesoId: 'acc-9' });

    ok({ password: 'p' });
    await expect(passwords.revelarAccesoSensible('acc-9')).resolves.toBe('p');
    expect(cuerpo()).toEqual({ action: 'revelarAccesoSensible', accesoId: 'acc-9', motivo: 'ver' });
  });

  it('crearEntrega y abrirEntrega devuelven solo los campos del contrato', async () => {
    ok({ token: 'tok', expiresAt: '2026-12-01T00:00:00Z', extra: 'no sale' });
    await expect(passwords.crearEntrega('emp-1', ['c1', 'c2'])).resolves.toEqual({ token: 'tok', expiresAt: '2026-12-01T00:00:00Z' });
    expect(cuerpo()).toEqual({ action: 'entregaCrear', empleadoId: 'emp-1', cuentaIds: ['c1', 'c2'], horas: 24 });

    ok({ empleadoNombre: 'Ana', credenciales: [{ plataforma: 'P', usuario: 'u', password: 'x' }], extra: 'no sale' });
    await expect(passwords.abrirEntrega('tok')).resolves.toEqual({
      empleadoNombre: 'Ana',
      credenciales: [{ plataforma: 'P', usuario: 'u', password: 'x' }],
    });
    expect(cuerpo()).toEqual({ action: 'entregaAbrir', token: 'tok' });
  });
});

describe('api/passwords — errores del servidor', () => {
  it('{ ok:false, code } se traduce al mensaje en español y conserva el code', async () => {
    invokeSdk.mockResolvedValue({ data: { ok: false, code: 'no_autorizado' }, error: null });
    await expect(passwords.revelarPassword('cta-1')).rejects.toMatchObject({
      message: 'Sin permiso para ver esta credencial',
      code: 'no_autorizado',
    });
  });

  it('un status no-2xx con `code` en el error (403/429) usa el mismo mapa de mensajes', async () => {
    invokeSdk.mockResolvedValue({ data: null, error: { code: 'demasiados_revelados', statusCode: 429 } });
    await expect(passwords.revelarPassword('cta-1')).rejects.toMatchObject({
      message: 'Demasiadas contraseñas reveladas en poco tiempo. Espere unos minutos.',
      code: 'demasiados_revelados',
    });
  });

  it('un código desconocido cae a un mensaje genérico que incluye el code', async () => {
    invokeSdk.mockResolvedValue({ data: { ok: false, code: 'algo_raro' }, error: null });
    await expect(passwords.abrirEntrega('t')).rejects.toThrow('Error de credenciales (algo_raro)');
  });

  it('un error de la edge function nunca arrastra la contraseña enviada en su mensaje', async () => {
    invokeSdk.mockResolvedValue({ data: { ok: false, code: 'error_descifrado' }, error: null });
    const e = await passwords.cifrarPassword('Secreta-ABC-987').catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e.message).not.toContain('Secreta-ABC-987');
  });

  it('registrarAccesoDenegado no lanza ni espera: auditoría fire-and-forget sin reintento de red', async () => {
    invokeSdk.mockResolvedValue({ data: null, error: { error: 'NETWORK_ERROR' } });
    expect(passwords.registrarAccesoDenegado('/credenciales')).toBeUndefined();
    await new Promise((r) => setTimeout(r, 0));
    expect(cuerpo()).toEqual({ action: 'accesoDenegado', ruta: '/credenciales' });
    // Sin reintentarRed: un único intento, ningún fallback global de red.
    expect(invokeSdk).toHaveBeenCalledTimes(1);
  });
});

describe('api/passwords — no conserva contraseñas ni cifra en el cliente', () => {
  it('tras revelar, el módulo no guarda el valor: solo exporta funciones', async () => {
    ok({ password: 'Valor-Revelado-XYZ' });
    await passwords.revelarPassword('cta-1');
    for (const [nombre, valor] of Object.entries(passwords)) {
      expect(typeof valor, `export "${nombre}" no es una función`).toBe('function');
    }
    // Cada llamada es independiente: lo que el servidor responde ahora no depende de la anterior.
    ok({ password: 'Otro-Valor' });
    await expect(passwords.revelarPassword('cta-2')).resolves.toBe('Otro-Valor');
  });

  it('el fuente no define estado de módulo mutable ni cifra con WebCrypto/librerías', () => {
    const fuente = readFileSync(fileURLToPath(new URL('../src/api/passwords.js', import.meta.url)), 'utf8');
    expect(fuente).toMatch(/crearInvocador\(\s*'credenciales'/);
    expect(fuente).not.toMatch(/^(?:let|var)\s/m);
    expect(fuente).not.toMatch(/crypto\.subtle|CryptoJS|localStorage|sessionStorage/);
    // Ningún `const` de módulo guarda estado: solo el invocador y el mapa interno de mensajes.
    const constantes = [...fuente.matchAll(/^const\s+(\w+)/gm)].map((m) => m[1]);
    expect(constantes).toEqual(['invoke']);
  });
});
