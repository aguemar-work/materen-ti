// useBusqueda: una búsqueda que falla no deja una promesa rechazada sin recoger.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { useBusqueda } from '../../src/composables/useBusqueda.js';

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('useBusqueda', () => {
  it('con debounce: onBuscar que rechaza se avisa por consola y `cargando` vuelve a false', async () => {
    const onBuscar = vi.fn().mockRejectedValue(new Error('red'));
    const { termino, cargando } = useBusqueda({ onBuscar, debounceMs: 100 });

    termino.value = 'impresora';
    await nextTick();
    expect(cargando.value).toBe(true);
    await vi.advanceTimersByTimeAsync(150);

    expect(onBuscar).toHaveBeenCalledWith('impresora');
    expect(cargando.value).toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });

  it('sin debounce: un onBuscar que rechaza tampoco escapa', async () => {
    const onBuscar = vi.fn().mockRejectedValue(new Error('red'));
    const { termino } = useBusqueda({ onBuscar, debounceMs: 0, umbralMinimo: 0 });
    const noRecogida = vi.fn();
    process.on('unhandledRejection', noRecogida);

    termino.value = 'a';
    await nextTick();
    await vi.advanceTimersByTimeAsync(10);
    await Promise.resolve();

    process.off('unhandledRejection', noRecogida);
    expect(onBuscar).toHaveBeenCalledWith('a');
    expect(noRecogida).not.toHaveBeenCalled();
  });

  it('un onBuscar sin error sigue funcionando igual', async () => {
    const onBuscar = vi.fn().mockResolvedValue();
    const { termino } = useBusqueda({ onBuscar, debounceMs: 50 });
    termino.value = 'laptop';
    await nextTick();
    await vi.advanceTimersByTimeAsync(60);
    expect(onBuscar).toHaveBeenCalledTimes(1);
    expect(console.warn.mock.calls.filter(([m]) => String(m).includes('[useBusqueda]'))).toHaveLength(0);
  });
});
