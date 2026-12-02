// Guarda contra la podredumbre de los smoke de integración (Ciclo 23, C4).
//
// Los smoke de `tests/integration/` solo corren con secrets (en CI), así que un
// método retirado del API puede quedar citado ahí semanas sin que nadie lo vea:
// `embeds.smoke` llamó a `insforgeApi.listPendientes` (retirado el 2026-10-03)
// y CI falló todos los días sin que lo advirtiera ninguna prueba local.
//
// Esta prueba corre SIEMPRE (no necesita secrets): todo `insforgeApi.<método>`
// que cite un smoke debe existir hoy en el barrel. No ejecuta ninguna consulta.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { insforgeApi } from '../src/api/insforge.js';

const DIR = new URL('./integration/', import.meta.url);
const archivos = readdirSync(DIR).filter((f) => f.endsWith('.test.js'));

describe('smoke de integración — solo citan métodos vigentes del API', () => {
  it('hay smoke que revisar', () => {
    expect(archivos.length).toBeGreaterThan(0);
  });

  it.each(archivos)('%s: cada insforgeApi.<método> existe', (archivo) => {
    const fuente = readFileSync(new URL(archivo, DIR), 'utf8');
    const citados = [...new Set([...fuente.matchAll(/insforgeApi\.(\w+)/g)].map((m) => m[1]))];
    const inexistentes = citados.filter((nombre) => typeof insforgeApi[nombre] !== 'function');
    expect(inexistentes).toEqual([]);
  });
});
