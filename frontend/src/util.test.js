import { moneda, slugValido, urlSegura } from './util.js';

describe('moneda()', () => {
  test.each([[0, '$ 0'], [999, '$ 999'], [1000, '$ 1.000'], [12500, '$ 12.500'], [1234567, '$ 1.234.567'], ['3500', '$ 3.500'], [null, '$ 0']])(
    '%p -> %s', (n, s) => { expect(moneda(n)).toBe(s); },
  );
});

describe('slugValido() (el restaurante se identifica por su nombre, no por un numero recorrible)', () => {
  test.each(['africa-restobar', 'la-pica-de-armando', 'restopenka', 'a1-b2'])('acepta %s', (s) => { expect(slugValido(s)).toBe(true); });
  test.each(['', 'Africa', '-malo', 'malo-', 'a--b', '1 OR 1=1', '../etc', 'a/b', 'x'.repeat(81), null, undefined])(
    'rechaza %p', (s) => { expect(slugValido(s)).toBe(false); },
  );
});

describe('urlSegura()', () => {
  test('acepta solo imagenes del propio sitio', () => {
    expect(urlSegura('/uploads/cod1/foto.jpg', 'x')).toBe('/uploads/cod1/foto.jpg');
    expect(urlSegura('/imagenes/cod2/item1.jpg', 'x')).toBe('/imagenes/cod2/item1.jpg');
  });
  test.each(['https://malo.example/x.jpg', 'javascript:alert(1)', '/uploads/../etc/passwd', '//malo.example/a.png', 5, null])(
    'cambia %p por la imagen por defecto', (u) => { expect(urlSegura(u, 'por-defecto')).toBe('por-defecto'); },
  );
});
