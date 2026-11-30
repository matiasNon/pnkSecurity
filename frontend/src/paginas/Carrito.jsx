// Pagina del carrito (/restaurantes/:slug/carrito): CRUD completo contra la API. Leer = GET, cambiar cantidad = PATCH
// (botones - / +), eliminar = DELETE (agregar = POST, desde la carta).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { asegurarSesion, pedir } from '../api.js';
import Icono from '../componentes/Iconos.jsx';
import { PaginaError, Pie, Titulo } from '../componentes/Piezas.jsx';
import { moneda, slugValido, urlSegura } from '../util.js';

function Fila({ p, slug, alCambiar, alEliminar }) {
  return (
    <tr>
      <th scope="row" className="car-codigo"><span className="car-chip">{`#${p.id}`}</span></th>
      <td className="car-nombre">{p.nombre}</td>
      <td className="car-cant">
        <div className="car-stepper" role="group" aria-label={`Cantidad de ${p.nombre}`}>
          <button type="button" className="car-paso menos" aria-label={`Quitar uno de ${p.nombre}`}
            disabled={p.cantidad <= 1} onClick={() => alCambiar(p, -1)}>−</button>
          <output className="car-num" aria-live="polite">{String(p.cantidad)}</output>
          <button type="button" className="car-paso mas" aria-label={`Agregar uno más de ${p.nombre}`}
            onClick={() => alCambiar(p, 1)}>+</button>
        </div>
      </td>
      <td className="car-precio">
        {moneda(p.precio * p.cantidad)}
        {p.cantidad > 1 && <small className="car-unitario">{`${moneda(p.precio)} c/u`}</small>}
      </td>
      <td className="car-accion">
        <a className="elim car-eliminar" id={String(p.posicion)} href="#" role="button" aria-label={`Eliminar ${p.nombre}`}
          onClick={(e) => { e.preventDefault(); alEliminar(p); }}>
          <Icono tipo="basura" />
        </a>
      </td>
      {slug ? null : null}
    </tr>
  );
}

export default function Carrito() {
  const { slug } = useParams();
  const valido = slugValido(slug);
  const [datos, setDatos] = useState(null); // { restaurante, items }
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    const r = await pedir('GET', `/api/restaurantes/${slug}/carrito`);
    if (r.status === 404) setError('Restaurante no encontrado');
    else if (!r.ok) setError('Ha ocurrido un error. Intente nuevamente más tarde.');
    else setDatos(r.datos);
    return r;
  }, [slug]);

  useEffect(() => {
    if (!valido) return undefined;
    let vivo = true;
    (async () => {
      await asegurarSesion(); // antes que los datos: asi hay una sola sesion
      if (vivo) await cargar();
    })();
    return () => { vivo = false; };
  }, [valido, cargar]);

  if (!valido || error) return <PaginaError titulo={error || 'Restaurante no encontrado'} />;
  if (!datos) return <p className="vacio" role="status">Cargando…</p>;

  const { restaurante: rest, items } = datos;
  const unidades = items.reduce((s, p) => s + p.cantidad, 0);
  const total = moneda(items.reduce((s, p) => s + p.precio * p.cantidad, 0));

  async function cambiar(p, delta) {
    const r = await pedir('PATCH', `/api/restaurantes/${slug}/carrito/items/${p.posicion}`, { cantidad: p.cantidad + delta });
    await cargar();
    setAviso(r.status === 409 ? 'El carrito alcanzó el máximo de 50 productos.' : '');
  }
  async function eliminar(p) {
    await pedir('DELETE', `/api/restaurantes/${slug}/carrito/items/${p.posicion}`);
    setAviso('');
    await cargar();
  }
  async function vaciar(e) {
    e.preventDefault();
    await pedir('DELETE', `/api/restaurantes/${slug}/carrito`);
    setAviso('');
    await cargar();
  }

  return (
    <>
      <Titulo texto={`Tu pedido · ${rest.nombre}`} />
      <header className="cm-header">
        <div className="cm-contenedor cm-header-fila">
          <Link className="cm-logo" to={`/restaurantes/${slug}`} aria-label={`Inicio de ${rest.nombre}`}>
            <img src="/img/logo.png" alt="PNK" width="150" height="42" />
          </Link>
          <div className="cm-header-acciones">
            <Link className="cm-btn cm-btn-claro volver" to={`/restaurantes/${slug}`}>
              <i className="ti-arrow-left" aria-hidden="true" /> Volver a la Carta
            </Link>
          </div>
        </div>
      </header>

      <section className="car-titulo">
        <div className="cm-contenedor car-titulo-fila">
          <img className="car-foto-rest" src={urlSegura(rest.foto, '/img/logo_empresa_comodin.png')} alt="" width="72" height="72" />
          <div>
            <span className="cm-chip">Tu pedido</span>
            <h1 className="car-h1">Productos Agregados para Solicitar</h1>
            <p className="car-sub">{rest.nombre}</p>
          </div>
        </div>
      </section>

      <main className="cm-seccion car-main">
        <div className="cm-contenedor car-grilla">
          <div className="car-tarjeta">
            <div className="table-responsive">
              <table className="table car-tabla">
                <thead>
                  <tr>
                    <th scope="col">Código</th><th scope="col">Producto</th><th scope="col" className="car-cant">Cantidad</th>
                    <th scope="col">Precio</th><th scope="col" className="car-accion">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && (
                    <tr className="car-fila-vacia">
                      <td colSpan={5}>
                        <div className="car-vacio">
                          <i className="ti-shopping-cart car-vacio-icono" aria-hidden="true" />
                          <p className="vacio">Tu carrito está vacío. Vuelve a la carta y elige tus productos.</p>
                          <Link className="cm-btn cm-btn-verde" to={`/restaurantes/${slug}`}>Ver la carta</Link>
                        </div>
                      </td>
                    </tr>
                  )}
                  {items.map((p) => <Fila key={p.posicion} p={p} alCambiar={cambiar} alEliminar={eliminar} />)}
                </tbody>
                <tfoot>
                  <tr className="fila-total">
                    <td /><th scope="row">Total</th><td /><td className="price-tag car-total">{total}</td><td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <aside className="car-resumen" aria-label="Resumen del pedido">
            <h2 className="car-resumen-titulo">Resumen</h2>
            <div className="car-resumen-linea"><span>Cantidad</span><span className="car-cantidad">{unidades === 1 ? '1 producto' : `${unidades} productos`}</span></div>
            <div className="car-resumen-linea car-resumen-linea-total"><span>Total</span><span className="car-resumen-total">{total}</span></div>
            <p className={`car-listo${items.length === 0 ? ' car-oculto' : ''}`}>
              <i className="ti-bell" aria-hidden="true" /> ¿Listo con tu pedido? Llama al garzón para solicitarlo.
            </p>
            <p className="car-aviso" role="status">{aviso}</p>
            <div className="car-resumen-acciones">
              <Link className="cm-btn cm-btn-verde" to={`/restaurantes/${slug}`}>Seguir eligiendo</Link>
              <a className="limpiar cm-btn car-btn-limpiar" href="#" onClick={vaciar}>Eliminar Todo</a>
            </div>
          </aside>
        </div>
      </main>
      <Pie />
    </>
  );
}
