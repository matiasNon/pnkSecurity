// Utilidades de presentacion. Los datos de la API se muestran SIEMPRE como texto (React escapa); no se usa
// dangerouslySetInnerHTML en ninguna parte (ASVS v5 V1.2 / V3).

// 12500 -> "$ 12.500"
export function moneda(numero) {
  const n = Math.trunc(Number(numero)) || 0;
  return '$ ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Solo URLs relativas del propio sitio (las entrega la API ya validadas; se vuelve a comprobar aqui).
export function urlSegura(url, porDefecto) {
  return typeof url === 'string' && /^\/(imagenes|uploads)\/cod[0-9]{1,10}\/[A-Za-z0-9._-]{1,100}$/.test(url) ? url : porDefecto;
}

// El restaurante se identifica por su nombre (slug, p. ej. "africa-restobar"), no por un numero recorrible.
// El backend lo vuelve a validar con la misma expresion regular.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function slugValido(texto) {
  return typeof texto === 'string' && texto.length <= 80 && SLUG.test(texto);
}
