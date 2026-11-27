// core/toast.js: un aviso de éxito dura 2,4 s; los de error y advertencia duran
// más (no alcanzaban a leerse) y siempre se pueden cerrar a mano.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { showToast, toasts } from '../src/core/toast.js';

beforeEach(() => { vi.useFakeTimers(); toasts.length = 0; });
afterEach(() => vi.useRealTimers());

describe('showToast', () => {
  it('éxito: desaparece a los 2,4 s', () => {
    showToast('Guardado');
    vi.advanceTimersByTime(2399);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(2);
    expect(toasts).toHaveLength(0);
  });

  it('error: sigue visible pasados 2,4 s y 5 s, y se va a los 8 s', () => {
    showToast('No se pudo guardar', 'error');
    vi.advanceTimersByTime(5000);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(3001);
    expect(toasts).toHaveLength(0);
  });

  it('advertencia: dura más que el éxito pero menos que el error', () => {
    showToast('Cuidado', 'warning');
    vi.advanceTimersByTime(4900);
    expect(toasts).toHaveLength(1);
    vi.advanceTimersByTime(200);
    expect(toasts).toHaveLength(0);
  });
});
