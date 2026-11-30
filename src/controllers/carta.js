'use strict';
// API de la carta publica y el carrito (equivale a index.php, mostrar_carrito.php y carrito.php).
// Solo entrega datos (JSON): el frontend arma la pagina y escapa todo lo que muestra (textContent, nunca innerHTML).

const { rutaFoto, entero } = require('../utils/validar');
const { slugDe, esSlugValido } = require('../utils/slug');
const { logSeguridad } = require('../services/logSeguridad');

// Maximo de UNIDADES en el carrito (suma de cantidades): limita el tamano de la sesion (ASVS v5 V2.4 anti-automatizacion).
const CARRITO_MAX_ITEMS = 50;

// El carrito vive en la sesion y es POR RESTAURANTE (la version PHP mezclaba restaurantes distintos).
// Cada linea: { posicion, id, nombre, precio, cantidad }. Las sesiones anteriores al CRUD no tenian cantidad (= 1).
function leerCarrito(req, rid) {
  const todos = req.session.carritos;
  const lineas = todos && Array.isArray(todos[rid]) ? todos[rid] : [];
  return lineas.map((p) => ({ ...p, cantidad: Number.isInteger(p.cantidad) && p.cantidad > 0 ? p.cantidad : 1 }));
}

const unidades = (carrito) => carrito.reduce((s, p) => s + p.cantidad, 0);

function guardarCarrito(req, rid, carrito) {
  req.session.carritos = { ...(req.session.carritos || {}), [rid]: carrito };
}

module.exports = (modelos) => {
  // Valida :slug (nombre del restaurante en la URL, regex estricta) y carga el restaurante. Un slug invalido o inexistente
  // responde 404 sin revelar nada mas; el id numerico de la base de datos nunca se acepta en la URL.
  async function cargarRestaurante(req, res, next) {
    try {
      const slug = req.params.slug;
      const restaurante = esSlugValido(slug) ? await modelos.restaurante.porSlug(slug) : null;
      if (!restaurante) {
        return res.status(404).json({ error: 'Restaurante no encontrado', codigo: 'no_encontrado' });
      }
      const rid = restaurante.id;
      req.rid = rid;
      req.restaurante = restaurante;
      return next();
    } catch (e) {
      return next(e);
    }
  }

  // Solo los campos publicos, con la URL de la foto ya validada (o null).
  const restaurantePublico = (r) => ({
    slug: slugDe(r.nombre),
    nombre: r.nombre,
    calle: r.calle,
    numero: r.numero,
    comuna: r.comuna,
    fono: r.fono || null,
    email: r.email || null,
    foto: rutaFoto(r.id, r.foto),
  });

  // GET /api/restaurantes: listado publico para elegir restaurante (solo lectura, sin datos de contacto).
  async function listarRestaurantes(req, res, next) {
    try {
      const filas = await modelos.restaurante.listar();
      res.json({
        restaurantes: filas.map((r) => ({
          slug: slugDe(r.nombre),
          nombre: r.nombre,
          calle: r.calle,
          numero: r.numero,
          comuna: r.comuna,
          cartas: r.cartas,
          foto: rutaFoto(r.id, r.foto),
        })),
      });
    } catch (e) {
      next(e);
    }
  }

  const producto = (rid, p) => ({
    id: p.id,
    nombre: p.nombre,
    descripcion: p.descripcion || '',
    observaciones: p.observaciones || '',
    tiempo: p.tiempo || '',
    puntuacion: Math.max(0, Math.min(5, Number(p.puntuacion) || 0)),
    precio: Number(p.precio) || 0,
    foto: rutaFoto(rid, p.foto),
  });

  async function mostrarCarta(req, res, next) {
    try {
      const rid = req.rid;
      const [destacados, cartas, comentarios] = await Promise.all([
        modelos.carta.destacados(rid),
        modelos.carta.arbolPublico(rid),
        modelos.comentario.ultimos(rid),
      ]);
      res.json({
        restaurante: restaurantePublico(req.restaurante),
        destacados: destacados.map((d) => producto(rid, d)),
        cartas: cartas.map((c) => ({
          id: c.id,
          nombre: c.nombre,
          foto: rutaFoto(rid, c.foto),
          categorias: c.categorias.map((k) => ({
            id: k.id,
            nombre: k.nombre,
            items: k.items.map((i) => producto(rid, i)),
          })),
        })),
        comentarios: comentarios.map((c) => ({ usuario: c.usuario, comentario: c.comentario })),
      });
    } catch (e) {
      next(e);
    }
  }

  function mostrarCarrito(req, res) {
    res.json({
      restaurante: restaurantePublico(req.restaurante),
      items: leerCarrito(req, req.rid),
    });
  }

  async function agregarItem(req, res, next) {
    try {
      const rid = req.rid;
      const itemId = entero(req.body && req.body.iditems);
      if (itemId === null) return res.status(400).json({ error: 'Solicitud inválida', codigo: 'invalida' });
      const carrito = leerCarrito(req, rid);
      if (unidades(carrito) >= CARRITO_MAX_ITEMS) {
        return res.status(409).json({ error: 'El carrito alcanzó el máximo de productos', codigo: 'lleno' });
      }
      const item = await modelos.carta.itemParaCarrito(itemId, rid);
      if (!item) return res.status(404).json({ error: 'Producto no encontrado', codigo: 'no_encontrado' });
      // Si el producto ya esta en el carrito se suma una unidad a su linea (nombre y precio siempre desde la BD).
      const existente = carrito.find((p) => p.id === item.id);
      let nuevo;
      if (existente) {
        nuevo = carrito.map((p) => (p === existente
          ? { ...p, nombre: String(item.nombre), precio: Number(item.precio) || 0, cantidad: p.cantidad + 1 }
          : p));
      } else {
        const posicion = carrito.reduce((m, p) => Math.max(m, p.posicion), 0) + 1;
        nuevo = [...carrito, { posicion, id: item.id, nombre: String(item.nombre), precio: Number(item.precio) || 0, cantidad: 1 }];
      }
      guardarCarrito(req, rid, nuevo);
      return res.status(201).json({ ok: true, total: unidades(nuevo) });
    } catch (e) {
      return next(e);
    }
  }

  function eliminarItem(req, res) {
    const pos = entero(req.params.pos);
    if (pos === null) return res.status(400).json({ error: 'Solicitud inválida', codigo: 'invalida' });
    guardarCarrito(req, req.rid, leerCarrito(req, req.rid).filter((p) => p.posicion !== pos));
    return res.json({ ok: true });
  }

  // UPDATE del carrito: fija la cantidad de una linea (1..50, sin pasar el maximo de unidades del carrito).
  // Para quitar la linea se usa DELETE; cantidad 0 o negativa se rechaza (400).
  function cambiarCantidad(req, res) {
    const pos = entero(req.params.pos);
    const cantidad = entero(req.body && req.body.cantidad);
    if (pos === null || cantidad === null || cantidad > CARRITO_MAX_ITEMS) {
      return res.status(400).json({ error: 'Solicitud inválida', codigo: 'invalida' });
    }
    const carrito = leerCarrito(req, req.rid);
    const linea = carrito.find((p) => p.posicion === pos);
    if (!linea) return res.status(404).json({ error: 'Producto no encontrado', codigo: 'no_encontrado' });
    if (unidades(carrito) - linea.cantidad + cantidad > CARRITO_MAX_ITEMS) {
      return res.status(409).json({ error: 'El carrito alcanzó el máximo de productos', codigo: 'lleno' });
    }
    const nuevo = carrito.map((p) => (p === linea ? { ...p, cantidad } : p));
    guardarCarrito(req, req.rid, nuevo);
    return res.json({ ok: true, total: unidades(nuevo) });
  }

  function vaciarCarrito(req, res) {
    guardarCarrito(req, req.rid, []);
    return res.json({ ok: true });
  }

  // Las escrituras de la API solo aceptan JSON (415 si no): un formulario HTML de otro sitio no puede enviarlo.
  function soloJson(evento) {
    return (req, res, next) => {
      if (!req.is('application/json')) {
        logSeguridad('SEC', evento, {}, req);
        return res.status(415).json({ error: 'Tipo de contenido no soportado', codigo: 'tipo' });
      }
      return next();
    };
  }

  return {
    cargarRestaurante,
    listarRestaurantes,
    mostrarCarta,
    mostrarCarrito,
    agregarItem,
    eliminarItem,
    cambiarCantidad,
    vaciarCarrito,
    soloJson,
    CARRITO_MAX_ITEMS,
  };
};
