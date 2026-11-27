// Exportación a CSV compatible con Excel: BOM UTF-8 para que Excel
// respete acentos/ñ al abrirlo con doble clic. Usado por el botón
// "Exportar" de los módulos con tabla.
//
// Inyección de fórmulas: una celda de texto que empieza con = + - @ (o con
// tabulación / retorno de carro) la ejecuta Excel como fórmula al abrir el
// archivo. Se neutraliza con un apóstrofo delante (Excel lo oculta y la deja
// como texto). Los números —y los textos que son solo un número con signo,
// como un teléfono «+51987654321» o «-5»— no pueden ser una fórmula: pasan tal cual.
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;
const SOLO_NUMERO = /^[+-]?\d[\d.,]*$/;

export function neutralizarCelda(valor) {
  const texto = (valor ?? '').toString();
  if (INICIO_DE_FORMULA.test(texto) && !SOLO_NUMERO.test(texto)) return `'${texto}`;
  return texto;
}

export function exportarCSV(nombreArchivo, columnas, filas) {
  const esc = (v) => `"${neutralizarCelda(v).replace(/"/g, '""')}"`;
  const csv = [columnas.map(esc).join(','), ...filas.map((f) => f.map(esc).join(','))].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombreArchivo}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
