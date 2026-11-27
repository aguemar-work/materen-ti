// @vitest-environment happy-dom
//
// useRealtimeRefresco: un refresco que falla no deja una promesa rechazada ni
// bloquea los siguientes (F11), y desmontar mientras conecta no deja la
// suscripción viva.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';

const { getClient } = vi.hoisted(() => ({ getClient: vi.fn() }));
vi.mock('../src/api/client.js', () => ({ getClient }));

import { crearRefrescoDebounced, useRealtimeRefresco } from '../src/composables/useRealtimeRefresco.js';

beforeEach(() => {
  getClient.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('crearRefrescoDebounced con un refresco que falla', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('rechazo async: se avisa, no escapa y el siguiente evento vuelve a ejecutar', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue();
    const noRecogida = vi.fn();
    process.on('unhandledRejection', noRecogida);
    const refrescar = crearRefrescoDebounced(fn, { delayMs: 10 });

    refrescar('a');
    await vi.advanceTimersByTimeAsync(20);
    refrescar('b');
    await vi.advanceTimersByTimeAsync(20);
    process.off('unhandledRejection', noRecogida);

    expect(fn).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalled();
    expect(noRecogida).not.toHaveBeenCalled();
  });

  it('un lanzamiento síncrono tampoco deja `enCurso` encendido', async () => {
    const fn = vi.fn().mockImplementationOnce(() => { throw new Error('sync'); }).mockResolvedValue();
    const refrescar = crearRefrescoDebounced(fn, { delayMs: 10 });

    refrescar('a');
    await vi.advanceTimersByTimeAsync(20);
    refrescar('b');
    await vi.advanceTimersByTimeAsync(20);

    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('useRealtimeRefresco: desmontar mientras conecta', () => {
  it('si la suscripción llega después del desmontaje, se suelta y no se escucha', async () => {
    let completar;
    const realtime = {
      isConnected: true,
      connect: vi.fn(),
      subscribe: vi.fn(() => new Promise((res) => { completar = res; })),
      on: vi.fn(),
      off: vi.fn(),
      unsubscribe: vi.fn(),
    };
    getClient.mockReturnValue({ realtime });
    const Vista = defineComponent({
      setup() { useRealtimeRefresco('tickets:list', () => {}); return () => h('div'); },
    });

    const w = mount(Vista);
    await flushPromises();
    w.unmount();
    realtime.unsubscribe.mockClear();

    completar({ ok: true });
    await flushPromises();

    expect(realtime.on).not.toHaveBeenCalled();
    expect(realtime.unsubscribe).toHaveBeenCalledWith('tickets:list');
  });
});
