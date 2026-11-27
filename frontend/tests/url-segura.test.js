// core/url-segura.js (Ciclo 22, S2): solo http(s) llega a un href o a
// window.open. La misma regla vive en la base (CHECK cuentas_url_http, 123).
import { describe, it, expect } from 'vitest';
import { esUrlSegura, errorUrlAcceso, MENSAJE_URL_INVALIDA } from '../src/core/url-segura.js';

describe('esUrlSegura', () => {
  it.each([
    'https://portal.ejemplo.pe/login',
    'http://192.168.1.10:8080/admin',
    'HTTPS://EJEMPLO.PE',
  ])('acepta %s', (u) => expect(esUrlSegura(u)).toBe(true));

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'ftp://ejemplo.pe',
    '//ejemplo.pe',
    'ejemplo.pe',
    'https://',
    ' https://ejemplo.pe',
    'https://ejemplo.pe/con espacio',
    'https://ejemplo.pe/\u0000',
    '',
    null,
    undefined,
    42,
  ])('rechaza %j', (u) => expect(esUrlSegura(u)).toBe(false));
});

describe('errorUrlAcceso', () => {
  it('vacío o en blanco es válido (la URL es opcional)', () => {
    expect(errorUrlAcceso('')).toBe('');
    expect(errorUrlAcceso('   ')).toBe('');
    expect(errorUrlAcceso(null)).toBe('');
  });
  it('acepta una URL http(s) aunque venga con espacios alrededor', () => {
    expect(errorUrlAcceso('  https://ejemplo.pe  ')).toBe('');
  });
  it('rechaza esquemas peligrosos con el mensaje en usted', () => {
    expect(errorUrlAcceso('javascript:alert(1)')).toBe(MENSAJE_URL_INVALIDA);
    expect(errorUrlAcceso('ejemplo.pe')).toBe(MENSAJE_URL_INVALIDA);
  });
});
