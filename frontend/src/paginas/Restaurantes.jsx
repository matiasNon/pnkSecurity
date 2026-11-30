// Pagina de seleccion de restaurante (/restaurantes): lista todos los restaurantes con su foto, direccion y numero de cartas,
// con buscador por nombre. Solo lectura (GET /api/restaurantes). Cada tarjeta lleva a la carta publica (/restaurantes/:slug).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { asegurarSesion, pedir } from '../api.js';
import { PaginaError, PieCorto, Titulo } from '../componentes/Piezas.jsx';
import { useSesion } from '../sesion.jsx';
import { urlSegura } from '../util.js';

const LOGO_VACIO = '/img/logo_empresa_comodin.png';

function direccion(r) {
  return [`${r.calle || ''} ${r.numero || ''}`.trim(), r.comuna].filter(Boolean).join(', ');
}

function Tarjeta({ r }) {
  const [foto, setFoto] = useState(urlSegura(r.foto, LOGO_VACIO));
  const hay = r.cartas > 0;
  return (
    <article className={`rs-tarjeta${hay ? '' : ' rs-sin-cartas'}`}>
      <Link className="rs-foto" to={`/restaurantes/${r.slug}`} tabIndex={-1} aria-hidden="true">
        {/* Si la foto no existe en el servidor (restaurantes sin imagen propia) se usa el logo generico. */}
        <img src={foto} alt={`Foto de ${r.nombre}`} loading="lazy" width="400" height="240"
          onError={() => setFoto(LOGO_VACIO)} />
      </Link>
      <div className="rs-cuerpo">
        <span className={`rs-etiqueta${hay ? '' : ' vacia'}`}>{hay ? `${r.cartas} ${r.cartas === 1 ? 'carta' : 'cartas'}` : 'Sin cartas aún'}</span>
        <h2 className="rs-nombre">{r.nombre}</h2>
        <p className="rs-direccion"><i className="ti-location-pin" aria-hidden="true" /> {direccion(r) || 'Dirección no informada'}</p>
        <Link className="cm-btn cm-btn-verde rs-ver" to={`/restaurantes/${r.slug}`} aria-label={`Ver la carta de ${r.nombre}`}>Ver carta</Link>
      </div>
    </article>
  );
}

export default function Restaurantes() {
  const { usuario } = useSesion();
  const [restaurantes, setRestaurantes] = useState(null);
  const [fallo, setFallo] = useState(false);
  const [filtro, setFiltro] = useState('');

  useEffect(() => {
    let vivo = true;
    (async () => {
      await asegurarSesion();
      const r = await pedir('GET', '/api/restaurantes');
      if (!vivo) return;
      if (!r.ok || !Array.isArray(r.datos.restaurantes)) setFallo(true);
      else setRestaurantes(r.datos.restaurantes);
    })();
    return () => { vivo = false; };
  }, []);

  if (fallo) return <PaginaError titulo="No pudimos cargar los restaurantes" />;
  if (!restaurantes) return <p className="vacio" role="status">Cargando…</p>;

  const q = filtro.trim().toLowerCase();
  const visibles = restaurantes.filter((r) => r.nombre.toLowerCase().includes(q));
  return (
    <>
      <Titulo texto="Elige tu restaurante · Carta digital" />
      <header className="cm-header">
        <div className="cm-contenedor cm-header-fila">
          <Link className="cm-logo" to="/restaurantes" aria-label="Inicio: lista de restaurantes">
            <img src="/img/logo.png" alt="PNK" width="150" height="42" />
          </Link>
          <div className="cm-header-acciones">
            {usuario && <span className="cm-saludo">{`Hola, ${usuario.nombre}`}</span>}
            {usuario && usuario.rol === 'admin' && <Link className="cm-btn cm-btn-verde" to="/admin">Administrar mi carta</Link>}
          </div>
        </div>
      </header>
      <main className="rs-main">
        <section className="rs-hero">
          <div className="cm-contenedor">
            <span className="rs-chip">Carta digital</span>
            <h1>Elige tu restaurante</h1>
            <p>Mira la carta de cada local, arma tu pedido y cuéntanos qué te pareció.</p>
            <div className="rs-buscar">
              <input type="search" className="rs-buscador" id="buscar" placeholder="Buscar restaurante…" autoComplete="off"
                aria-label="Buscar restaurante por nombre" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
            </div>
          </div>
        </section>
        <section className="cm-contenedor rs-lista" aria-label="Restaurantes">
          <p className="rs-conteo">{`${restaurantes.length} ${restaurantes.length === 1 ? 'restaurante' : 'restaurantes'}`}</p>
          <div className="rs-grilla">
            {visibles.length === 0
              ? <p className="rs-vacio">No hay restaurantes que coincidan con tu búsqueda.</p>
              : visibles.map((r) => <Tarjeta key={r.slug} r={r} />)}
          </div>
        </section>
      </main>
      <PieCorto />
    </>
  );
}
