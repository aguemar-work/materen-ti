// core/exportar.js: el CSV neutraliza las celdas que Excel ejecutaría como
// fórmula (= + - @ tabulación retorno de carro) con un apóstrofo delante.
// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { neutralizarCelda, exportarCSV } from '../src/core/exportar.js';

afterEach(() => vi.restoreAllMocks());

describe('neutralizarCelda', () => {
  it.each([
    ['=1+1', "'=1+1"],
    ['=HYPERLINK("http://x","clic")', `'=HYPERLINK("http://x","clic")`],
    ['+cmd|calc', "'+cmd|calc"],
    ['-2+3', "'-2+3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\t=1', "'\t=1"],
    ['\r=1', "'\r=1"],
  ])('antepone apóstrofo a %j', (entrada, esperado) => {
    expect(neutralizarCelda(entrada)).toBe(esperado);
  });

  it('deja intacto el texto normal, los vacíos y los números', () => {
    expect(neutralizarCelda('Laptop Dell')).toBe('Laptop Dell');
    expect(neutralizarCelda('a=b')).toBe('a=b');
    expect(neutralizarCelda(null)).toBe('');
    expect(neutralizarCelda(undefined)).toBe('');
    expect(neutralizarCelda(0)).toBe('0');
    expect(neutralizarCelda(-5)).toBe('-5');
    // Un número con signo en texto (teléfono, importe) no es una fórmula.
    expect(neutralizarCelda('+51987654321')).toBe('+51987654321');
    expect(neutralizarCelda('-1.250,50')).toBe('-1.250,50');
  });
});

describe('exportarCSV', () => {
  it('escribe las celdas neutralizadas y escapa las comillas', async () => {
    let blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blob = b; return 'blob:x'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    exportarCSV('equipos', ['Código', '=cabecera'], [['LAP-1', '=2+2'], ['dijo "hola"', '@x']]);

    const texto = await blob.text();
    expect(texto).toContain('"Código","\'=cabecera"');
    expect(texto).toContain('"LAP-1","\'=2+2"');
    expect(texto).toContain('"dijo ""hola""","\'@x"');
  });
});
