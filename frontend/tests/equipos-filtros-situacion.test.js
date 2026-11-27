// api/domains/equipos.js: «Con personas» y «En ubicaciones» filtran por columnas
// de la asignación activa. Sin `!inner` PostgREST solo recorta el embebido y
// devuelve igual todos los equipos operativos: el select debe pedir la
// asignación con `!inner` únicamente en esas dos vistas.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const consultas = [];
function consulta(tabla) {
  const q = { tabla, pasos: [] };
  const b = new Proxy({}, {
    get(_, nombre) {
      if (nombre === 'then') {
        return (resolver, rechazar) => { consultas.push(q); return Promise.resolve({ data: [], count: 0, error: null }).then(resolver, rechazar); };
      }
      return (...args) => { q.pasos.push([nombre, ...args]); return b; };
    },
  });
  return b;
}
vi.mock('../src/api/client.js', () => ({ getClient: () => ({ database: { from: consulta, rpc: vi.fn() }, functions: { invoke: vi.fn() } }) }));

const { equiposApi } = await import('../src/api/domains/equipos.js');

const selectDe = (q) => q.pasos.find((p) => p[0] === 'select')[1];

beforeEach(() => { consultas.length = 0; });

describe('listEquiposPage por situación', () => {
  it.each(['asignado', 'en_ubicacion'])('«%s» une la asignación con !inner', async (situacion) => {
    await equiposApi.listEquiposPage({ situacion });
    const sel = selectDe(consultas[0]);
    expect(sel).toContain('asignaciones_equipo!inner(');
    expect(sel).not.toMatch(/asignaciones_equipo\(/);
  });

  it.each(['', 'disponible', 'en_reparacion', 'fuera'])('«%s» conserva el embebido normal (el equipo sin asignación debe listarse)', async (situacion) => {
    await equiposApi.listEquiposPage({ situacion });
    const sel = selectDe(consultas[0]);
    expect(sel).toContain('asignaciones_equipo(');
    expect(sel).not.toContain('!inner');
  });

  it('el conteo por vista usa la misma consulta (la cifra de cada pestaña cuadra con la lista)', async () => {
    await equiposApi.conteosEquiposPorSituacion({});
    const conInner = consultas.filter((q) => selectDe(q).includes('!inner'));
    expect(conInner).toHaveLength(2);
  });
});
