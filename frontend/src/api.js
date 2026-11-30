// Cliente de la API del backend (Node.js + Express). Todas las llamadas salen del mismo origen (/api/...), con la cookie
// de sesion y el token CSRF en las escrituras. La autorizacion la decide SIEMPRE el backend; aqui solo se pide y se muestra.
export const estado = { csrf: null, usuario: null };

// Devuelve { ok, status, datos }. Si el token CSRF vencio (403 codigo "csrf") pide uno nuevo y reintenta una vez.
export async function pedir(metodo, ruta, cuerpo, reintento) {
  const opciones = { method: metodo, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (metodo !== 'GET') opciones.headers['X-CSRF-Token'] = estado.csrf || '';
  if (cuerpo instanceof FormData) {
    opciones.body = cuerpo; // multipart (el navegador pone el boundary)
  } else if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  let res;
  try {
    res = await fetch(ruta, opciones);
  } catch {
    return { ok: false, status: 0, datos: { error: 'No se pudo conectar con el servidor.' } };
  }
  let datos = {};
  try {
    datos = await res.json();
  } catch {
    datos = {};
  }
  if (res.status === 403 && datos.codigo === 'csrf' && !reintento && metodo !== 'GET') {
    await refrescarSesion();
    return pedir(metodo, ruta, cuerpo, true);
  }
  return { ok: res.ok, status: res.status, datos };
}

let sesionPendiente = null;

// Pide la sesion al servidor (crea la cookie y entrega el token CSRF). Siempre se espera ANTES de pedir los datos:
// en paralelo, sin cookie, nacerian dos sesiones distintas y el token CSRF quedaria de la que no se guardo.
export function refrescarSesion() {
  sesionPendiente = (async () => {
    const r = await pedir('GET', '/api/sesion');
    if (r.ok) {
      estado.csrf = r.datos.csrf;
      estado.usuario = r.datos.usuario;
    }
    return estado;
  })();
  return sesionPendiente;
}

// La primera llamada la pide; las demas comparten la misma peticion.
export function asegurarSesion() {
  return sesionPendiente || refrescarSesion();
}

// Solo para pruebas: olvida la sesion cacheada.
export function reiniciarSesion() {
  sesionPendiente = null;
  estado.csrf = null;
  estado.usuario = null;
}
