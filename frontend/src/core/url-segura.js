// URLs de acceso (`cuentas.url`) escritas por el staff y mostradas como
// enlace. Ciclo 22 (S2): un `javascript:` o `data:` guardado se ejecutaría en
// el origen de la app al hacer clic (incluida la página pública de entrega).
// Solo se aceptan `http:` y `https:`. La misma regla vive en la base (CHECK
// `cuentas_url_http`, migración 123): se mueven juntas.

export const MENSAJE_URL_INVALIDA = 'La URL debe empezar con http:// o https://';

// Texto limpio (sin espacios ni caracteres de control) que la base aceptaría.
export function esUrlSegura(valor) {
  if (typeof valor !== 'string') return false;
  const v = valor.trim();
  if (!v || v !== valor || /\s/.test(v)) return false;
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return false; // control (NUL, tab, CR/LF…)
  }
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
  } catch {
    return false;
  }
}

// Campo de formulario: vacío es válido (la URL es opcional); con texto debe
// ser segura. Devuelve el mensaje de error o '' si está bien.
export function errorUrlAcceso(valor) {
  const v = (valor ?? '').toString().trim();
  if (!v) return '';
  return esUrlSegura(v) ? '' : MENSAJE_URL_INVALIDA;
}
