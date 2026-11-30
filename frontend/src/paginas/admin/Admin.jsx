// Panel de administracion (CRUD). Rutas (react-router, bajo /admin/*):
//   /admin                         -> resumen           (GET /api/admin)
//   /admin/:recurso                -> lista             (GET /api/admin/:recurso, DELETE /api/admin/:recurso/:id)
//   /admin/:recurso/nuevo          -> formulario de alta (GET .../nuevo, POST /api/admin/:recurso)
//   /admin/:recurso/:id/editar     -> formulario de edicion (GET .../:id, PUT /api/admin/:recurso/:id)
// La autorizacion la decide SIEMPRE el backend (sesion + rol admin + restaurante de la sesion); aqui solo se muestra.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { asegurarSesion, pedir } from '../../api.js';
import { PaginaError, PieCorto, Titulo } from '../../componentes/Piezas.jsx';
import { useSesion } from '../../sesion.jsx';
import { moneda, urlSegura } from '../../util.js';

const MENSAJES = { creado: 'Registro creado.', actualizado: 'Cambios guardados.', eliminado: 'Registro eliminado.' };
const SECCIONES = [
  { recurso: 'cartas', nombre: 'Cartas', icono: 'ti-book' },
  { recurso: 'categorias', nombre: 'Categorías', icono: 'ti-view-list-alt' },
  { recurso: 'productos', nombre: 'Productos', icono: 'ti-package' },
];
const RECURSOS = SECCIONES.map((s) => s.recurso);
const FOTO_VACIA = '/imagenes/producto.jpg';
const MAX_FOTO = 2 * 1024 * 1024;

const PanelContexto = createContext(null);

// Traduce el estado HTTP de la API a un mensaje de pagina de error.
function tituloDeError(status) {
  if (status === 403) return 'Acceso restringido';
  if (status === 404) return 'Registro no encontrado';
  return 'Ha ocurrido un error. Intente nuevamente más tarde.';
}

// ---------- Super admin: elegir restaurante y crear restaurantes ----------
function SelectorRestaurante() {
  const { datos } = useContext(PanelContexto);
  const [bloqueado, setBloqueado] = useState(false);
  const [fallo, setFallo] = useState(false);
  const { restaurante, restaurantes } = datos;
  if (fallo) return <PaginaError titulo="No se pudo cambiar de restaurante" />;
  async function cambiar(e) {
    setBloqueado(true);
    const r = await pedir('PUT', '/api/admin/restaurante', { id: Number(e.target.value) });
    if (!r.ok) { setBloqueado(false); setFallo(true); return; }
    window.location.assign('/admin'); // recarga el panel con el restaurante elegido
  }
  return (
    <label className="adm-selector-caja">
      <span className="adm-selector-etiqueta">Administrando:</span>
      <select className="adm-selector" id="restaurante-activo" aria-label="Restaurante que administras" disabled={bloqueado}
        defaultValue={String(restaurante.id)} onChange={cambiar}>
        {restaurantes.map((r) => <option key={r.id} value={String(r.id)}>{r.nombre}</option>)}
      </select>
    </label>
  );
}

const CAMPOS_RESTAURANTE = [
  ['nombre', 'Nombre del restaurante', 'text', 200], ['rut', 'RUT (12345678-9)', 'text', 10], ['fono', 'Teléfono', 'tel', 45],
  ['email', 'Correo (opcional)', 'email', 100], ['calle', 'Calle', 'text', 100], ['numero', 'Número', 'text', 15], ['comuna', 'Comuna', 'text', 100],
];

function FormularioRestaurante() {
  const [errores, setErrores] = useState({});
  async function enviar(e) {
    e.preventDefault();
    setErrores({});
    const cuerpo = Object.fromEntries(new FormData(e.currentTarget).entries());
    const r = await pedir('POST', '/api/admin/restaurantes', cuerpo);
    if (r.ok) { window.location.assign('/admin'); return; }
    const errs = (r.datos && r.datos.errores) || { general: 'No se pudo crear el restaurante' };
    const conocidos = {};
    for (const [campo, msg] of Object.entries(errs)) {
      conocidos[CAMPOS_RESTAURANTE.some(([n]) => n === campo) ? campo : 'general'] = msg;
    }
    setErrores(conocidos);
  }
  return (
    <details className="adm-tarjeta adm-nuevo-rest">
      <summary>+ Crear restaurante nuevo</summary>
      <form className="adm-form-nuevo-rest" onSubmit={enviar}>
        <div className="adm-rest-grilla">
          {CAMPOS_RESTAURANTE.map(([n, etiqueta, tipo, max]) => (
            <div key={n} className="adm-campo">
              <label htmlFor={`rest-${n}`}>{etiqueta}</label>
              <input id={`rest-${n}`} name={n} type={tipo} maxLength={max} className="form-control" required={n !== 'email'} />
              <small className="adm-error" role="alert" hidden={!errores[n]}>{errores[n]}</small>
            </div>
          ))}
        </div>
        <p className="adm-error" role="alert" hidden={!errores.general}>{errores.general}</p>
        <button type="submit" className="cm-btn cm-btn-verde">Crear restaurante</button>
      </form>
    </details>
  );
}

// ---------- Estructura comun: encabezado + navegacion + pie ----------
function Estructura({ activo, children }) {
  const { datos } = useContext(PanelContexto);
  const { salir } = useSesion();
  const navegar = useNavigate();
  const { usuario, restaurante } = datos;
  return (
    <>
      <header className="cm-header">
        <div className="cm-contenedor cm-header-fila">
          <div className="adm-marca">
            <Link className="cm-logo" to="/admin" aria-label="Inicio del panel"><img src="/img/logo.png" alt="PNK" width="150" height="42" /></Link>
            <div className="adm-marca-texto">
              <span className="adm-marca-titulo">Panel de administración</span>
              <span className="adm-marca-sub">{restaurante.nombre}</span>
            </div>
          </div>
          <div className="cm-header-acciones">
            <Link className="cm-btn cm-btn-texto" to="/restaurantes" title="Ver todos los restaurantes">
              <i className="ti-exchange-vertical" aria-hidden="true" /> Restaurantes
            </Link>
            {usuario.superadmin && <SelectorRestaurante />}
            <span className="cm-saludo">{usuario.superadmin ? 'Súper admin' : `Administrador: ${usuario.nombre}`}</span>
            <Link className="cm-btn cm-btn-claro" to={`/restaurantes/${restaurante.slug}`}>Ver la carta</Link>
            <form className="cm-salir" onSubmit={async (e) => { e.preventDefault(); await salir(); navegar(`/restaurantes/${restaurante.slug}`); }}>
              <button type="submit" className="cm-btn cm-btn-texto">Cerrar sesión</button>
            </form>
          </div>
        </div>
        <nav className="adm-nav" aria-label="Secciones del panel">
          <div className="cm-contenedor adm-nav-fila">
            <Link className={`adm-tab${activo === 'resumen' ? ' activa' : ''}`} to="/admin" aria-current={activo === 'resumen' ? 'page' : undefined}>
              <i className="ti-dashboard" aria-hidden="true" /> Resumen
            </Link>
            {SECCIONES.map((s) => (
              <Link key={s.recurso} className={`adm-tab${activo === s.recurso ? ' activa' : ''}`} to={`/admin/${s.recurso}`}
                aria-current={activo === s.recurso ? 'page' : undefined}>
                <i className={s.icono} aria-hidden="true" /> {s.nombre}
              </Link>
            ))}
          </div>
        </nav>
      </header>
      <main className="adm-main"><div className="cm-contenedor">{children}</div></main>
      <PieCorto />
    </>
  );
}

// ---------- Resumen ----------
function Kpi({ s, n }) {
  return (
    <article className={`adm-kpi adm-kpi-${s.recurso}`}>
      <div className="adm-kpi-icono" aria-hidden="true"><i className={s.icono} /></div>
      <div className="adm-kpi-cuerpo"><span className="adm-kpi-numero">{n}</span><h3 className="adm-kpi-nombre">{s.nombre}</h3></div>
      <div className="adm-kpi-acciones">
        <Link className="cm-btn cm-btn-claro" to={`/admin/${s.recurso}`}>{`Administrar ${s.nombre.toLowerCase()}`}</Link>
        <Link className="cm-btn cm-btn-verde" to={`/admin/${s.recurso}/nuevo`} aria-label={`Crear en ${s.nombre}`}>+ Nuevo</Link>
      </div>
    </article>
  );
}

function Resumen() {
  const { datos } = useContext(PanelContexto);
  const { restaurante, totales, usuario } = datos;
  return (
    <Estructura activo="resumen">
      <Titulo texto="Panel de administración" />
      <section className="adm-bienvenida">
        <div className="adm-bienvenida-texto">
          <span className="adm-chip">{`Restaurante #${restaurante.id}`}</span>
          <h1>Panel de administración</h1>
          <p>
            {`Hola, ${usuario.nombre}. `}
            {usuario.superadmin ? 'Como súper admin puedes gestionar todos los restaurantes; ahora administras la carta de ' : 'Desde aquí administras la carta de '}
            <b>{restaurante.nombre}</b>.
          </p>
        </div>
        <div className="adm-bienvenida-acciones">
          <Link className="cm-btn cm-btn-verde" to={`/restaurantes/${restaurante.slug}`}>Ver mi carta pública</Link>
          <Link className="cm-btn cm-btn-claro" to="/restaurantes">Ver otros restaurantes</Link>
        </div>
      </section>
      {usuario.superadmin && <FormularioRestaurante />}
      <section className="adm-kpis">
        <Kpi s={SECCIONES[0]} n={totales.cartas} />
        <Kpi s={SECCIONES[1]} n={totales.categorias} />
        <Kpi s={SECCIONES[2]} n={totales.productos} />
      </section>
      <section className="adm-consejos">
        <h2>Consejos</h2>
        <ul>
          <li>Sube una foto de portada a cada carta: se muestra como banner en la pestaña de la carta pública.</li>
          <li>Marca un producto como "destacado" para que aparezca en la portada de la carta.</li>
          <li>Ocultar (desmarcar "Visible") es reversible; eliminar lo quita de la carta.</li>
        </ul>
      </section>
    </Estructura>
  );
}

// ---------- Lista ----------
function Celda({ col, v }) {
  if (col.tipo === 'bool') return <span className={`adm-estado ${v ? 'si' : 'no'}`}>{v ? 'Sí' : 'No'}</span>;
  if (col.tipo === 'moneda') return <span className="adm-moneda">{moneda(v)}</span>;
  return v ?? '';
}

// Eliminar en dos pasos: el primer clic pide confirmacion en el mismo boton (sin ventanas emergentes).
function BotonEliminar({ nombre, alConfirmar }) {
  const [armado, setArmado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!armado) return undefined;
    const t = setTimeout(() => setArmado(false), 4000);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <button type="button" className={`cm-btn adm-btn-peligro${armado ? ' armado' : ''}`} disabled={ocupado}
      aria-label={armado ? `Confirmar eliminación de ${nombre}` : `Eliminar ${nombre}`}
      onClick={async () => {
        if (!armado) { setArmado(true); return; }
        setOcupado(true);
        await alConfirmar();
        setOcupado(false);
        setArmado(false);
      }}>
      {armado ? '¿Confirmar?' : 'Eliminar'}
    </button>
  );
}

function Lista({ recurso }) {
  const { recargarPanel } = useContext(PanelContexto);
  const [params] = useSearchParams();
  const [d, setD] = useState(null);
  const [errorHttp, setErrorHttp] = useState(0);
  const [q, setQ] = useState('');
  const [aviso, setAviso] = useState(() => {
    const m = params.get('m') || '';
    return Object.hasOwn(MENSAJES, m) ? { clase: 'alert alert-success adm-aviso', texto: MENSAJES[m] } : null;
  });

  const cargar = useCallback(async () => {
    const r = await pedir('GET', `/api/admin/${recurso}`);
    if (!r.ok) setErrorHttp(r.status || 500); else setD(r.datos);
  }, [recurso]);
  useEffect(() => { setD(null); cargar(); }, [cargar]);

  if (errorHttp) return <PaginaError titulo={tituloDeError(errorHttp)} />;
  if (!d) return <p className="vacio" role="status">Cargando…</p>;

  const conFoto = d.multipart;
  const columnas = d.columnas.length + (conFoto ? 2 : 1);
  const texto = (f) => d.columnas.map((c) => String(f[c.campo] ?? '')).join(' ').toLowerCase();
  const filtro = q.trim().toLowerCase();
  const visibles = d.filas.filter((f) => !filtro || texto(f).includes(filtro));

  async function eliminar(f) {
    const res = await pedir('DELETE', `/api/admin/${recurso}/${f.id}`);
    if (res.ok) {
      setAviso({ clase: 'alert alert-success adm-aviso', texto: MENSAJES.eliminado });
      await Promise.all([cargar(), recargarPanel()]); // los totales cambiaron
    } else {
      setAviso({ clase: 'alert alert-danger adm-aviso', texto: res.datos.error || 'No se pudo eliminar.' });
    }
  }

  return (
    <Estructura activo={recurso}>
      <Titulo texto={`${d.plural} · Panel`} />
      <div className="adm-titulo-fila">
        <div>
          <h1 className="adm-titulo">{d.plural}</h1>
          <p className="adm-subtitulo">{`${d.filas.length} ${d.filas.length === 1 ? 'registro' : 'registros'}`}</p>
        </div>
        <Link className="cm-btn cm-btn-verde cm-btn-grande" to={`/admin/${recurso}/nuevo`}>{`+ ${d.nuevo} ${d.singular.toLowerCase()}`}</Link>
      </div>
      <div className={aviso ? aviso.clase : 'alert alert-success adm-aviso'} role="status" hidden={!aviso}>{aviso ? aviso.texto : ''}</div>
      <div className="adm-tarjeta">
        <div className="adm-herramientas">
          <input type="search" className="adm-buscar" placeholder={`Buscar en ${d.plural.toLowerCase()}…`} aria-label={`Buscar en ${d.plural}`}
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="table-responsive">
          <table className="adm-tabla">
            <thead>
              <tr>
                {conFoto && <th scope="col">Foto</th>}
                {d.columnas.map((c) => <th key={c.campo} scope="col">{c.titulo}</th>)}
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {d.filas.length === 0 && (
                <tr><td colSpan={columnas} className="vacio">Todavía no hay registros. <Link to={`/admin/${recurso}/nuevo`}>Crea el primero</Link>.</td></tr>
              )}
              {d.filas.length > 0 && visibles.length === 0 && (
                <tr><td colSpan={columnas} className="vacio">Ningún registro coincide con la búsqueda.</td></tr>
              )}
              {visibles.map((f) => (
                <tr key={f.id}>
                  {conFoto && (
                    <td className="adm-celda-foto" data-label="Foto">
                      <img className="adm-mini" src={urlSegura(f.fotoUrl, FOTO_VACIA)} alt="" width="56" height="56" loading="lazy" />
                    </td>
                  )}
                  {d.columnas.map((col) => <td key={col.campo} data-label={col.titulo}><Celda col={col} v={f[col.campo]} /></td>)}
                  <td className="adm-acciones" data-label="Acciones">
                    <Link className="cm-btn adm-btn-editar" to={`/admin/${recurso}/${f.id}/editar`} aria-label={`Editar ${f.nombre}`}>Editar</Link>
                    <BotonEliminar nombre={f.nombre} alConfirmar={() => eliminar(f)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Estructura>
  );
}

// ---------- Formulario ----------
function Campo({ c, valor, error }) {
  const id = `f-${c.nombre}`;
  const msg = <small className="adm-error" role="alert" hidden={!error}>{error}</small>;
  if (c.tipo === 'checkbox') {
    // Interruptor: es la casilla real (accesible y clicable), solo con otro aspecto.
    return (
      <div className="adm-switch">
        <input type="checkbox" className="adm-switch-input" role="switch" id={id} name={c.nombre} defaultChecked={Boolean(valor)} />
        <label htmlFor={id}>{c.etiqueta}</label>{msg}
      </div>
    );
  }
  let control;
  if (c.tipo === 'select') {
    control = (
      <select className="form-control" id={id} name={c.nombre} required={c.requerido} defaultValue={valor == null ? '' : String(valor)}>
        <option value="">Seleccione...</option>
        {c.opciones.map((o) => <option key={o.valor} value={String(o.valor)}>{o.texto}</option>)}
      </select>
    );
  } else {
    control = (
      <input type={c.tipo} className="form-control" id={id} name={c.nombre} defaultValue={valor ?? ''} required={c.requerido}
        maxLength={c.tipo === 'text' ? c.max : undefined} min={c.tipo === 'number' ? c.min : undefined} max={c.tipo === 'number' ? c.max : undefined} />
    );
  }
  return (
    <div className="adm-campo">
      <label htmlFor={id}>{c.etiqueta}{c.requerido && <span className="adm-requerido" aria-hidden="true"> *</span>}</label>
      {control}{msg}
    </div>
  );
}

// Zona de foto: muestra la actual y una vista previa local antes de guardar (FileReader -> data: URL, permitido por la CSP
// img-src 'self' data:). La validacion real (tipo por contenido, tamano) la hace el backend al guardar.
function ZonaFoto({ c, fotoActual, error, alError }) {
  const id = `f-${c.nombre}`;
  const [vista, setVista] = useState(urlSegura(fotoActual, FOTO_VACIA));
  const [estado, setEstado] = useState(fotoActual ? 'Foto actual' : 'Sin foto (se mostrará una imagen por defecto)');
  const entrada = useRef(null);
  function cambio(e) {
    const archivo = e.target.files && e.target.files[0];
    alError('');
    if (!archivo) return;
    if (archivo.size > MAX_FOTO) {
      alError('La foto supera el máximo de 2 MB.');
      e.target.value = '';
      return;
    }
    const lector = new FileReader();
    lector.addEventListener('load', () => {
      if (typeof lector.result === 'string' && lector.result.startsWith('data:image/')) setVista(lector.result);
    });
    lector.readAsDataURL(archivo);
    setEstado(`Nueva foto: ${archivo.name} (se guarda al presionar Guardar)`);
  }
  return (
    <div className="adm-foto">
      <span className="adm-foto-titulo">{c.etiqueta}</span>
      <img className="adm-foto-vista" src={vista} alt="Vista previa de la foto" width="480" height="360" />
      <p className="adm-foto-estado">{estado}</p>
      <label className="cm-btn cm-btn-claro adm-foto-boton" htmlFor={id}><i className="ti-upload" aria-hidden="true" /> Elegir imagen</label>
      <input ref={entrada} type="file" className="adm-foto-input" id={id} name={c.nombre} accept="image/jpeg,image/png,image/gif,image/webp" onChange={cambio} />
      <small className="adm-error" role="alert" hidden={!error}>{error}</small>
    </div>
  );
}

function Formulario({ recurso }) {
  const { id } = useParams();
  const { recargarPanel } = useContext(PanelContexto);
  const navegar = useNavigate();
  const [d, setD] = useState(null);
  const [errorHttp, setErrorHttp] = useState(0);
  const [errores, setErrores] = useState({});
  const [general, setGeneral] = useState('');
  const [guardando, setGuardando] = useState(false);
  const arriba = useRef(null);

  useEffect(() => {
    let vivo = true;
    setD(null);
    (async () => {
      const r = await pedir('GET', id ? `/api/admin/${recurso}/${id}` : `/api/admin/${recurso}/nuevo`);
      if (!vivo) return;
      if (!r.ok) setErrorHttp(r.status || 500); else setD(r.datos);
    })();
    return () => { vivo = false; };
  }, [recurso, id]);

  if (errorHttp) return <PaginaError titulo={tituloDeError(errorHttp)} />;
  if (!d) return <p className="vacio" role="status">Cargando…</p>;

  const titulo = id ? `Editar ${d.singular.toLowerCase()}` : `${d.nuevo} ${d.singular.toLowerCase()}`;
  const campoFoto = d.campos.find((c) => c.tipo === 'file');

  async function enviar(e) {
    e.preventDefault();
    setErrores({});
    setGeneral('');
    setGuardando(true);
    // FormData envia los campos y la foto (multipart); una casilla sin marcar no viaja (el backend la toma como false).
    const res = await pedir(id ? 'PUT' : 'POST', id ? `/api/admin/${recurso}/${id}` : `/api/admin/${recurso}`, new FormData(e.currentTarget));
    if (res.ok) {
      await recargarPanel();
      navegar(`/admin/${recurso}?m=${id ? 'actualizado' : 'creado'}`);
      return;
    }
    setGuardando(false);
    if (res.status === 401 || res.status === 403) { setErrorHttp(res.status); return; }
    const errs = res.datos.errores || {};
    setErrores(errs);
    setGeneral(errs.general || res.datos.error || 'No se pudo guardar.');
    if (arriba.current) arriba.current.scrollIntoView({ block: 'center' });
  }

  return (
    <Estructura activo={recurso}>
      <Titulo texto={`${titulo} · Panel`} />
      <div className="adm-titulo-fila">
        <div>
          <Link className="adm-volver" to={`/admin/${recurso}`}>{`← ${d.plural}`}</Link>
          <h1 className="adm-titulo">{titulo}</h1>
        </div>
      </div>
      <div ref={arriba} className="alert alert-danger" role="alert" hidden={!general}>{general}</div>
      <form className="adm-form" onSubmit={enviar}>
        <div className="adm-form-grilla">
          <div className="adm-tarjeta adm-form-campos">
            {d.campos.filter((c) => c.tipo !== 'file').map((c) => <Campo key={c.nombre} c={c} valor={d.valores[c.nombre]} error={errores[c.nombre]} />)}
          </div>
          {campoFoto && (
            <div className="adm-tarjeta adm-form-lateral">
              <ZonaFoto c={campoFoto} fotoActual={urlSegura(d.fotoActual, null)} error={errores[campoFoto.nombre]}
                alError={(m) => setErrores((x) => ({ ...x, [campoFoto.nombre]: m }))} />
            </div>
          )}
        </div>
        <div className="adm-form-acciones">
          <button type="submit" className="cm-btn cm-btn-verde cm-btn-grande" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <Link className="cm-btn cm-btn-claro" to={`/admin/${recurso}`}>Cancelar</Link>
        </div>
      </form>
    </Estructura>
  );
}

function ListaRuta() {
  const { recurso } = useParams();
  return RECURSOS.includes(recurso) ? <Lista key={recurso} recurso={recurso} /> : <PaginaError titulo="Página no encontrada" />;
}
function NuevoRuta() {
  const { recurso } = useParams();
  return RECURSOS.includes(recurso) ? <Formulario key={`n-${recurso}`} recurso={recurso} /> : <PaginaError titulo="Página no encontrada" />;
}
function EditarRuta() {
  const { recurso, id } = useParams();
  return RECURSOS.includes(recurso) && /^[0-9]{1,10}$/.test(id)
    ? <Formulario key={`e-${recurso}-${id}`} recurso={recurso} />
    : <PaginaError titulo="Página no encontrada" />;
}

// ---------- Raiz del panel: carga el encabezado (usuario, restaurante, totales) una vez ----------
export default function Admin() {
  const [datos, setDatos] = useState(null);
  const [errorHttp, setErrorHttp] = useState(0);

  const recargarPanel = useCallback(async () => {
    const r = await pedir('GET', '/api/admin');
    if (r.ok) { setDatos(r.datos); setErrorHttp(0); } else setErrorHttp(r.status || 500);
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      await asegurarSesion();
      if (vivo) await recargarPanel();
    })();
    return () => { vivo = false; };
  }, [recargarPanel]);

  const valor = useMemo(() => ({ datos, recargarPanel }), [datos, recargarPanel]);

  if (errorHttp === 401) return <Navigate to="/restaurantes" replace />;
  if (errorHttp) return <PaginaError titulo={tituloDeError(errorHttp)} />;
  if (!datos) return <p className="vacio" role="status">Cargando…</p>;

  return (
    <PanelContexto.Provider value={valor}>
      <Routes>
        <Route index element={<Resumen />} />
        <Route path=":recurso" element={<ListaRuta />} />
        <Route path=":recurso/nuevo" element={<NuevoRuta />} />
        <Route path=":recurso/:id/editar" element={<EditarRuta />} />
        <Route path="*" element={<PaginaError titulo="Página no encontrada" />} />
      </Routes>
    </PanelContexto.Provider>
  );
}
