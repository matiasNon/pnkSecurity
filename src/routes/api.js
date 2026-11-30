'use strict';
// Rutas de la API REST (todas bajo /api). El frontend (otro contenedor/ASG) solo habla con el backend por aqui.
// Toda peticion que modifica estado exige el token CSRF en la cabecera X-CSRF-Token.

const express = require('express');
const { validarCsrf } = require('../middleware/csrf');
const { requiereSesion, requiereAdmin, requiereSuperAdmin, restauranteActivo } = require('../middleware/autenticacion');

function rutasPublicas({ carta, comentario, auth, cuenta }) {
  const router = express.Router();

  router.get('/sesion', auth.sesion);
  router.post('/login', carta.soloJson('login_tipo_contenido_rechazado'), validarCsrf('login_csrf_invalido'), auth.login);
  router.post('/logout', validarCsrf('logout_csrf_invalido'), auth.logout);

  router.get('/restaurantes', carta.listarRestaurantes);
  router.get('/restaurantes/:slug', carta.cargarRestaurante, carta.mostrarCarta);
  router.get('/restaurantes/:slug/carrito', carta.cargarRestaurante, carta.mostrarCarrito);

  const csrfCarrito = validarCsrf('carrito_csrf_invalido');
  router.post('/restaurantes/:slug/carrito/items', carta.cargarRestaurante,
    carta.soloJson('carrito_tipo_contenido_rechazado'), csrfCarrito, carta.agregarItem);
  router.patch('/restaurantes/:slug/carrito/items/:pos', carta.cargarRestaurante,
    carta.soloJson('carrito_tipo_contenido_rechazado'), csrfCarrito, carta.cambiarCantidad);
  router.delete('/restaurantes/:slug/carrito/items/:pos', carta.cargarRestaurante, csrfCarrito, carta.eliminarItem);
  router.delete('/restaurantes/:slug/carrito', carta.cargarRestaurante, csrfCarrito, carta.vaciarCarrito);

  router.post('/restaurantes/:slug/comentarios', carta.cargarRestaurante,
    carta.soloJson('comentario_tipo_contenido_rechazado'), validarCsrf('comentario_csrf_invalido'), comentario);

  // Derechos del titular sobre su propia cuenta (acceso/portabilidad, rectificacion, supresion).
  router.get('/mi-cuenta/datos', requiereSesion, cuenta.exportar);
  router.patch('/mi-cuenta', requiereSesion, carta.soloJson('cuenta_tipo_contenido_rechazado'),
    validarCsrf('cuenta_csrf_invalido'), cuenta.rectificar);
  router.delete('/mi-cuenta', requiereSesion, carta.soloJson('cuenta_tipo_contenido_rechazado'),
    validarCsrf('cuenta_csrf_invalido'), cuenta.suprimir);

  return router;
}

// Panel de administracion. Cadena de proteccion en TODAS: sesion valida -> rol admin -> (subida) -> token CSRF ->
// controlador acotado al restaurante de la sesion.
function rutasAdmin(admin, subidas, modeloRestaurante) {
  const router = express.Router();
  router.use(requiereSesion, requiereAdmin, restauranteActivo(modeloRestaurante));

  // multer va antes del CSRF solo para leer el cuerpo multipart; el token se valida antes de guardar nada
  // (la foto queda en memoria y se escribe en disco recien en el controlador).
  const escritura = [subidas.recibir, validarCsrf('admin_csrf_invalido')];

  router.get('/', admin.panel);
  // Solo super admin: elegir el restaurante que se administra y crear restaurantes nuevos (antes de las rutas /:recurso).
  router.put('/restaurante', requiereSuperAdmin, validarCsrf('admin_csrf_invalido'), admin.cambiarRestaurante);
  router.post('/restaurantes', requiereSuperAdmin, validarCsrf('admin_csrf_invalido'), admin.crearRestaurante);
  router.get('/:recurso', admin.recursoDe, admin.lista);
  router.get('/:recurso/nuevo', admin.recursoDe, admin.nuevo);
  router.get('/:recurso/:id', admin.recursoDe, admin.editar);
  router.post('/:recurso', admin.recursoDe, ...escritura, admin.guardar);
  router.put('/:recurso/:id', admin.recursoDe, ...escritura, admin.guardar);
  router.delete('/:recurso/:id', admin.recursoDe, validarCsrf('admin_csrf_invalido'), admin.eliminar);

  return router;
}

module.exports = { rutasPublicas, rutasAdmin };
