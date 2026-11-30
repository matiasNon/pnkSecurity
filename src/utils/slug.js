'use strict';
// Identificador publico de un restaurante en la URL: su nombre en minusculas y sin acentos ("Afríca Restobar" ->
// "africa-restobar"). Reemplaza al id numerico (/restaurantes/1), que se puede recorrer cambiando el numero
// (enumeracion de recursos, OWASP A01 / ASVS V4). El id numerico sigue existiendo solo dentro de la base de datos.
//
// Se valida con una expresion regular estricta ANTES de consultar la base: lo que no la cumple responde 404 sin
// llegar a ninguna consulta (entradas como "1 OR 1=1", "../" o "%00" nunca pasan).

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SLUG_MAX = 80;

// Convierte un nombre a slug: quita acentos, pasa a minusculas, cambia todo lo que no sea letra/numero por "-".
function slugDe(nombre) {
  return String(nombre || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
}

// true si el texto recibido en la URL tiene forma de slug (no si existe).
function esSlugValido(texto) {
  return typeof texto === 'string' && texto.length <= SLUG_MAX && SLUG_RE.test(texto);
}

module.exports = { slugDe, esSlugValido, SLUG_RE, SLUG_MAX };
