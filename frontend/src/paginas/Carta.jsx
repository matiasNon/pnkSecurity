// Pagina de la carta (/restaurantes/:slug): datos desde GET /api/restaurantes/:slug y la sesion desde GET /api/sesion.
// Encabezado con carrito, hero con el plato destacado que rota solo, pestanas tipo pildora, productos en tarjetas,
// comentarios. Todo dato de la API se muestra como texto (React escapa); no hay HTML en crudo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { asegurarSesion, pedir } from '../api.js';
import Icono from '../componentes/Iconos.jsx';
import { PaginaError, Pie, Saltos, Titulo } from '../componentes/Piezas.jsx';
import { useSesion } from '../sesion.jsx';
import { moneda, slugValido, urlSegura } from '../util.js';

const FOTO_PRODUCTO = '/imagenes/producto.jpg';
const ROTACION_MS = 6000;
const BANNERS = ['principales', 'entradas', 'pizzas', 'bebidas', 'postres', 'vinos', 'helados', 'dulces'];
const sinMovimiento = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Encabezado: logo, sesion y carrito ----------
function FormLogin() {
  const { entrar } = useSesion();
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState('');
  const pedido = typeof location !== 'undefined' && location.hash === '#ingresar';
  const ancho = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(min-width: 900px)').matches;
  const correo = useRef(null);
  useEffect(() => { if (pedido && correo.current) correo.current.focus(); }, [pedido]);

  async function enviar(e) {
    e.preventDefault();
    const r = await entrar(email, clave);
    if (!r.ok) {
      setClave('');
      setAviso(r.datos.error || 'No se pudo iniciar sesión.');
    }
  }
  return (
    <details className="cm-cuenta" id="ingresar" open={ancho || pedido || undefined}>
      <summary className="cm-btn cm-btn-claro">Iniciar sesión</summary>
      <div className="cm-cuenta-panel">
        <form className="cm-login" aria-label="Iniciar sesión" onSubmit={enviar}>
          <input ref={correo} type="email" className="form-control" name="email" placeholder="Usuario" aria-label="Correo"
            maxLength={255} autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" className="form-control" name="password" placeholder="Contraseña" aria-label="Contraseña"
            maxLength={128} autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
          <button type="submit" className="cm-btn cm-btn-claro">Ingresar</button>
        </form>
        <span className="cm-aviso" role="alert" hidden={!aviso}>{aviso}</span>
      </div>
    </details>
  );
}

function ZonaSesion() {
  const { usuario, salir } = useSesion();
  if (!usuario) return <FormLogin />;
  return (
    <div className="cm-sesion">
      <span className="cm-saludo">{`Bienvenido: ${usuario.nombre}`}</span>
      {usuario.rol === 'admin' && <Link className="cm-btn cm-btn-verde" to="/admin">Administrar carta (CRUD)</Link>}
      <form className="cm-salir" onSubmit={(e) => { e.preventDefault(); salir(); }}>
        <button type="submit" className="cm-btn cm-btn-texto">Cerrar sesión</button>
      </form>
    </div>
  );
}

function Encabezado({ r, contador, pulso }) {
  return (
    <header className="cm-header">
      <div className="cm-contenedor cm-header-fila">
        <Link className="cm-logo" to={`/restaurantes/${r.slug}`} aria-label={`Inicio de ${r.nombre}`}>
          <img src="/img/logo.png" alt="PNK" width="150" height="42" />
        </Link>
        <div className="cm-header-acciones">
          <Link className="cm-btn cm-btn-texto cm-enlace-restaurantes" to="/restaurantes" title="Cambiar de restaurante">
            <i className="ti-exchange-vertical" aria-hidden="true" /> Restaurantes
          </Link>
          <ZonaSesion />
          <Link className="cm-btn cm-btn-carrito" to={`/restaurantes/${r.slug}/carrito`}>
            <Icono tipo="carrito" /><span className="cm-carrito-texto">Productos Seleccionados</span>
            <span key={pulso} className={`cm-contador${pulso ? ' cm-pulso' : ''}`} aria-label="productos en el carrito">{String(contador)}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

// ---------- Piezas comunes ----------
function Estrellas({ n }) {
  return (
    <ul className="rating-star" role="img" aria-label={`Puntuación ${n} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => <li key={i} className={i <= n ? 'llena' : 'vacia'} aria-hidden="true"><i className="ti-star" /></li>)}
    </ul>
  );
}

function Tiempo({ t }) {
  return t ? <span className="cm-tiempo"><Icono tipo="reloj" />{` ${t}`}</span> : null;
}

function BotonSeleccionar({ id, clase, alElegir }) {
  return (
    <a className={`button ${clase}`} href="#" id={String(id)} role="button"
      onClick={(e) => { e.preventDefault(); alElegir(id); }}>Seleccionar</a>
  );
}

// ---------- Hero: banner de fondo que rota + carrusel de destacados (pausa con mouse o foco) ----------
function Hero({ r, lista, alElegir }) {
  const [fondo, setFondo] = useState(0);
  const [actual, setActual] = useState(0);
  const [pausa, setPausa] = useState(false);
  const reducido = sinMovimiento();

  useEffect(() => {
    if (reducido) return undefined;
    const t = setInterval(() => setFondo((f) => (f + 1) % BANNERS.length), ROTACION_MS);
    return () => clearInterval(t);
  }, [reducido]);

  useEffect(() => {
    if (reducido || pausa || lista.length < 2) return undefined;
    const t = setInterval(() => setActual((a) => (a + 1) % lista.length), ROTACION_MS);
    return () => clearInterval(t);
  }, [reducido, pausa, lista.length]);

  const banner = (
    <div className="cm-banner">
      {BANNERS.map((nombre, i) => (
        <img key={nombre} className={`cm-banner-img${i === fondo ? ' activa' : ''}`} src={`/img/hero/${nombre}.webp`} alt=""
          width="1024" height="254" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
      ))}
      <div className="cm-hero-info">
        <h1 className="cm-restaurante">{r.nombre}</h1>
        <p className="cm-direccion"><Icono tipo="ubicacion" />{` ${r.calle} #${r.numero}, ${r.comuna}`}</p>
        <p className="cm-contacto">
          {r.fono && <span><Icono tipo="telefono" />{` ${r.fono}`}</span>}
          {r.email && <span><Icono tipo="correo" />{` ${r.email}`}</span>}
        </p>
      </div>
    </div>
  );

  if (lista.length === 0) {
    return <section className="cm-hero cm-hero-simple"><div className="cm-contenedor">{banner}</div></section>;
  }
  return (
    <section className="cm-hero">
      <div className="cm-contenedor">
        {banner}
        <div className="cm-carrusel" aria-roledescription="carrusel" aria-label="Platos destacados"
          onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)}
          onFocus={() => setPausa(true)} onBlur={() => setPausa(false)}>
          {lista.map((d, i) => (
            <article key={d.id} className={`cm-slide${i === actual ? ' activa' : ''}`} aria-roledescription="diapositiva"
              aria-label={`${i + 1} de ${lista.length}: ${d.nombre}`} hidden={i !== actual}>
              <div className="cm-slide-texto">
                <span className="cm-chip">Menús Destacados</span>
                <h2 className="cm-plato">{d.nombre}</h2>
                <p className="cm-descripcion">{d.descripcion}{d.observaciones ? <br /> : null}{d.observaciones}</p>
                <div className="cm-meta"><Tiempo t={d.tiempo} /><Estrellas n={d.puntuacion} /></div>
                <div className="cm-compra">
                  <span className="cm-precio-grande price-tag">{moneda(d.precio)}</span>
                  <BotonSeleccionar id={d.id} clase="cm-btn cm-btn-verde cm-btn-grande" alElegir={alElegir} />
                </div>
              </div>
              <div className="cm-slide-foto">
                <img src={urlSegura(d.foto, FOTO_PRODUCTO)} alt={d.nombre} width="560" height="400" loading={i === 0 ? 'eager' : 'lazy'} />
              </div>
            </article>
          ))}
          {lista.length > 1 && (
            <div className="cm-miniaturas" role="tablist" aria-label="Elegir plato destacado">
              {lista.map((d, i) => (
                <button key={d.id} type="button" className={`cm-mini${i === actual ? ' activa' : ''}`} role="tab"
                  aria-selected={i === actual} aria-label={d.nombre} onClick={() => setActual(i)}>
                  <img src={urlSegura(d.foto, FOTO_PRODUCTO)} alt="" width="64" height="64" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------- Cartas (pestanas tipo pildora) -> categorias -> tarjetas de producto ----------
function Tarjeta({ it, alElegir }) {
  return (
    <article className="cm-tarjeta">
      <div className="cm-tarjeta-foto">
        <img src={urlSegura(it.foto, FOTO_PRODUCTO)} alt={it.nombre} width="400" height="300" loading="lazy" />
      </div>
      <div className="cm-tarjeta-cuerpo">
        <h4 className="cm-tarjeta-nombre">{it.nombre}</h4>
        {(it.descripcion || it.observaciones) && (
          <p className="cm-tarjeta-desc">{it.descripcion}{it.descripcion && it.observaciones ? ' · ' : ''}{it.observaciones}</p>
        )}
        <div className="cm-meta"><Tiempo t={it.tiempo} /><Estrellas n={it.puntuacion} /></div>
        <div className="cm-tarjeta-pie">
          <span className="cm-precio price-tag">{moneda(it.precio)}</span>
          <BotonSeleccionar id={it.id} clase="cm-btn cm-btn-azul" alElegir={alElegir} />
        </div>
      </div>
    </article>
  );
}

function Cartas({ lista, alElegir }) {
  // Se abre la primera carta que tenga productos (si "Vinos" esta vacia, el visitante no ve una pagina vacia).
  const tieneProductos = (c) => c.categorias.some((k) => k.items.length > 0);
  const [elegida, setElegida] = useState(() => Math.max(0, lista.findIndex(tieneProductos)));

  if (lista.length === 0) {
    return <section className="cm-seccion"><div className="cm-contenedor"><p className="vacio">No hay información para Mostrar</p></div></section>;
  }
  return (
    <section className="cm-seccion" id="carta">
      <div className="cm-contenedor">
        <div className="cm-seccion-cabecera"><h2 className="cm-seccion-titulo">Nuestra carta</h2></div>
        <nav className="cm-nav-cartas" aria-label="Cartas">
          <div className="nav cm-pestanas" id="nav-tab" role="tablist">
            {lista.map((c, i) => (
              <a key={c.id} className={`nav-item nav-link cm-pestana${i === elegida ? ' active' : ''}`} id={`nav-carta-${c.id}-tab`}
                href={`#carta-${c.id}`} role="tab" aria-controls={`carta-${c.id}`} aria-selected={i === elegida}
                onClick={(e) => { e.preventDefault(); setElegida(i); }}>{c.nombre}</a>
            ))}
          </div>
        </nav>
        <div className="tab-content cm-paneles" id="nav-tabContent">
          {lista.map((p, i) => {
            const portada = urlSegura(p.foto, null);
            return (
              <div key={p.id} className={`tab-pane fade${i === elegida ? ' show active' : ''}`} id={`carta-${p.id}`} role="tabpanel"
                aria-labelledby={`nav-carta-${p.id}-tab`}>
                {portada && (
                  <div className="cm-portada">
                    <img src={portada} alt="" width="1180" height="300" loading={i === elegida ? 'eager' : 'lazy'} />
                    <span className="cm-portada-nombre">{p.nombre}</span>
                  </div>
                )}
                {p.categorias.length === 0
                  ? <p className="vacio">No hay información para Mostrar</p>
                  : p.categorias.map((cat) => (
                    <div key={cat.id ?? cat.nombre} className="cm-categoria">
                      <h3 className="cm-categoria-titulo">{cat.nombre}</h3>
                      {cat.items.length > 0
                        ? <div className="cm-grilla">{cat.items.map((it) => <Tarjeta key={it.id} it={it} alElegir={alElegir} />)}</div>
                        : <p className="vacio">Aún no hay productos en esta categoría.</p>}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- Comentarios ----------
function Comentario({ c }) {
  return (
    <div className="card cm-comentario">
      <div className="card-body">
        <span className="cm-avatar" aria-hidden="true">{String(c.usuario || '?').trim().charAt(0).toUpperCase()}</span>
        <div><b>{c.usuario}</b><p className="cm-comentario-texto"><Saltos texto={c.comentario} /></p></div>
      </div>
    </div>
  );
}

function Comentarios({ slug, inicial }) {
  const { usuario } = useSesion();
  const [lista, setLista] = useState(inicial);
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState(null); // { clase, texto }

  async function enviar(e) {
    e.preventDefault();
    const r = await pedir('POST', `/api/restaurantes/${slug}/comentarios`, { comentario: texto });
    if (r.ok) {
      setAviso({ clase: 'alert alert-success', texto: 'Comentario publicado.' });
      setTexto('');
      setLista((l) => [r.datos.comentario, ...l]);
    } else {
      setAviso({
        clase: `alert alert-${r.status === 429 || r.status === 401 ? 'warning' : 'danger'}`,
        texto: r.status === 401 ? 'Su sesión expiró. Inicie sesión e intente comentar nuevamente.'
          : (r.datos.error || 'No se pudo publicar el comentario. Intente nuevamente.'),
      });
    }
  }

  return (
    <section className="cm-seccion cm-seccion-suave">
      <div className="cm-contenedor cm-dos-columnas">
        <div>
          <h2 className="cm-seccion-titulo">Comentarios</h2>
          <div role="alert" className={aviso ? aviso.clase : undefined} hidden={!aviso}>{aviso ? aviso.texto : ''}</div>
          {usuario ? (
            <form className="cm-form-comentario" onSubmit={enviar}>
              <label htmlFor="comentario">{`Comentando como ${usuario.nombre}`}</label>
              <textarea className="form-control" rows={4} id="comentario" name="comentario" maxLength={1000} required
                placeholder="¿Qué te pareció?" value={texto} onChange={(e) => setTexto(e.target.value)} />
              <small className="cm-aviso-privacidad">Tu comentario se publicará junto a tu nombre. <Link to="/privacidad">Ver o cambiar tus datos</Link></small>
              <button type="submit" className="cm-btn cm-btn-verde">Comentar</button>
            </form>
          ) : <p className="vacio">Inicia sesión arriba para dejar tu comentario.</p>}
        </div>
        <div>
          <p className="vacio" hidden={lista.length > 0}>Todavía no hay comentarios. ¡Sé el primero en opinar!</p>
          <div id="comentarios" className="cm-comentarios">
            {lista.map((c, i) => <Comentario key={c.id ?? `${i}-${c.comentario}`} c={c} />)}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Modal "producto agregado" (sin jQuery ni Bootstrap JS) ----------
function Modal({ texto, alCerrar }) {
  useEffect(() => {
    if (!texto) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') alCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [texto, alCerrar]);
  return (
    <div id="myModal" className={`modal fade${texto ? ' show modal-abierto' : ''}`} tabIndex={-1} role="dialog"
      aria-labelledby="exampleModalLabel" aria-hidden={!texto} hidden={!texto} onClick={(e) => { if (e.target === e.currentTarget) alCerrar(); }}>
      <div className="modal-dialog" role="document">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title text-lg-center" id="exampleModalLabel">Selección de Producto</h5>
            <button type="button" className="close" aria-label="Close" onClick={alCerrar}><span aria-hidden="true">&times;</span></button>
          </div>
          <div className="modal-body" id="modal-texto">{texto}</div>
        </div>
      </div>
    </div>
  );
}

export default function Carta() {
  const { slug } = useParams();
  const valido = slugValido(slug);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [contador, setContador] = useState(0);
  const [pulso, setPulso] = useState(0);
  const [modal, setModal] = useState('');

  const actualizarContador = useCallback(async (animar) => {
    const r = await pedir('GET', `/api/restaurantes/${slug}/carrito`);
    if (!r.ok) return;
    setContador(r.datos.items.reduce((s, p) => s + (p.cantidad || 1), 0));
    if (animar && !sinMovimiento()) setPulso((n) => n + 1);
  }, [slug]);

  useEffect(() => {
    if (!valido) return undefined;
    let vivo = true;
    (async () => {
      // Primero la sesion (crea la cookie) y despues los datos: en paralelo nacerian dos sesiones distintas.
      await asegurarSesion();
      const carta = await pedir('GET', `/api/restaurantes/${slug}`);
      if (!vivo) return;
      if (carta.status === 404) setError('Restaurante no encontrado');
      else if (!carta.ok) setError('Ha ocurrido un error. Intente nuevamente más tarde.');
      else { setDatos(carta.datos); actualizarContador(false); }
    })();
    return () => { vivo = false; };
  }, [valido, slug, actualizarContador]);

  const elegir = useCallback(async (id) => {
    const r = await pedir('POST', `/api/restaurantes/${slug}/carrito/items`, { iditems: id });
    setModal(r.ok ? 'El producto seleccionado, ha sido agregado sin problemas!!!' : (r.datos.error || 'No se pudo agregar el producto.'));
    if (r.ok) actualizarContador(true);
  }, [slug, actualizarContador]);

  if (!valido) return <PaginaError titulo="Restaurante no encontrado" />;
  if (error) return <PaginaError titulo={error} />;
  if (!datos) return <p className="vacio" role="status">Cargando…</p>;

  return (
    <>
      <Titulo texto={datos.restaurante.nombre} />
      <Encabezado r={datos.restaurante} contador={contador} pulso={pulso} />
      <Hero r={datos.restaurante} lista={datos.destacados} alElegir={elegir} />
      <Cartas lista={datos.cartas} alElegir={elegir} />
      <Comentarios slug={slug} inicial={datos.comentarios} />
      <Pie />
      <Modal texto={modal} alCerrar={() => setModal('')} />
    </>
  );
}
