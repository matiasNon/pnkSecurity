// Pagina /privacidad: texto de la politica y panel "Mis datos" con los derechos del titular sobre su cuenta.
// GET /api/mi-cuenta/datos (acceso/portabilidad), PATCH /api/mi-cuenta (rectificacion), DELETE /api/mi-cuenta (supresion).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pedir } from '../api.js';
import { Titulo } from '../componentes/Piezas.jsx';
import TextoPrivacidad from '../componentes/TextoPrivacidad.jsx';
import { useSesion } from '../sesion.jsx';

function SinSesion() {
  return (
    <>
      <p>Para ver, corregir, descargar o eliminar tus datos, primero inicia sesión.</p>
      <Link className="cm-btn cm-btn-verde" to="/restaurantes">Elegir restaurante e iniciar sesión</Link>
    </>
  );
}

function ConSesion() {
  const { usuario: u, setUsuario } = useSesion();
  const [nombre, setNombre] = useState(u.nombre);
  const [clave, setClave] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [aviso, setAviso] = useState({ texto: '', error: false });
  const [eliminada, setEliminada] = useState(false);

  async function guardarNombre(e) {
    e.preventDefault();
    const r = await pedir('PATCH', '/api/mi-cuenta', { nombre });
    if (r.ok) { setUsuario(r.datos.usuario); setAviso({ texto: 'Nombre actualizado.', error: false }); }
    else setAviso({ texto: r.datos.error || 'No se pudo actualizar.', error: true });
  }

  async function eliminar(e) {
    e.preventDefault();
    const r = await pedir('DELETE', '/api/mi-cuenta', { password: clave, confirmar });
    setClave('');
    if (r.ok) { setUsuario(null); setEliminada(true); }
    else setAviso({ texto: r.datos.error || 'No se pudo eliminar la cuenta.', error: true });
  }

  if (eliminada) {
    return (
      <>
        <p className="pv-aviso" role="status">Tu cuenta fue eliminada. Gracias por usar la Carta Digital.</p>
        <Link className="cm-btn cm-btn-verde" to="/restaurantes">Volver a los restaurantes</Link>
      </>
    );
  }
  return (
    <>
      <p>Sesión iniciada como <b>{u.nombre}</b>.</p>
      <p className={`pv-aviso${aviso.error ? ' pv-error' : ''}`} role="status">{aviso.texto}</p>
      <div className="pv-acciones">
        <div className="pv-accion">
          <h3>Acceso y portabilidad</h3>
          <p className="pv-nota">Todos los datos de tu cuenta y tus comentarios, en un archivo legible por máquina.</p>
          <a className="cm-btn cm-btn-verde" href="/api/mi-cuenta/datos?descargar=1" download="mis-datos-carta-digital.json">Descargar mis datos (JSON)</a>
        </div>
        <div className="pv-accion">
          <h3>Rectificación</h3>
          <form className="pv-form" onSubmit={guardarNombre}>
            <label htmlFor="pv-nombre">Nombre (se muestra en tus comentarios)</label>
            <input id="pv-nombre" className="pv-input" type="text" maxLength={100} required autoComplete="name"
              value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <button type="submit" className="cm-btn cm-btn-claro pv-btn">Guardar nombre</button>
          </form>
        </div>
        <div className="pv-accion">
          <h3>Supresión</h3>
          {u.rol === 'admin' ? (
            <p className="pv-nota">Las cuentas de administrador no se eliminan desde aquí: solicítalo al responsable del servicio.</p>
          ) : (
            <form className="pv-form pv-peligro" onSubmit={eliminar}>
              <p className="pv-nota">Se borra tu cuenta y tus comentarios quedan como «Usuario eliminado». No se puede deshacer.</p>
              <label htmlFor="pv-clave">Tu contraseña</label>
              <input id="pv-clave" className="pv-input" type="password" required maxLength={128} autoComplete="current-password"
                value={clave} onChange={(e) => setClave(e.target.value)} />
              <label htmlFor="pv-confirmar">Escribe ELIMINAR para confirmar</label>
              <input id="pv-confirmar" className="pv-input" type="text" required maxLength={8} autoComplete="off" placeholder="ELIMINAR"
                value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
              <button type="submit" className="cm-btn pv-btn pv-btn-peligro">Eliminar mi cuenta</button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}

export default function Privacidad() {
  const { usuario, lista } = useSesion();
  return (
    <>
      <Titulo texto="Privacidad y tus datos · Carta Digital PNK" />
      <header className="cm-header">
        <div className="cm-contenedor cm-header-fila">
          <Link className="cm-logo" to="/restaurantes" aria-label="Volver a los restaurantes"><img src="/img/logo.png" alt="PNK" width="150" height="42" /></Link>
          <Link className="cm-btn cm-btn-claro" to="/restaurantes">Volver a los restaurantes</Link>
        </div>
      </header>
      <section className="pv-titulo">
        <div className="cm-contenedor">
          <span className="cm-chip">Privacidad</span>
          <h1>Política de privacidad y tus datos</h1>
          <p>Cómo la Carta Digital PNK trata tus datos personales y cómo ejercer tus derechos. Última actualización: 11-11-2026.</p>
        </div>
      </section>
      <main className="cm-contenedor pv-main">
        <section className="pv-panel" id="mis-datos" aria-labelledby="t-mis-datos">
          <h2 id="t-mis-datos">Mis datos</h2>
          <div id="panel-cuenta" aria-live="polite">
            {!lista ? <p>Cargando…</p> : usuario ? <ConSesion /> : <SinSesion />}
          </div>
        </section>
        <TextoPrivacidad />
      </main>
      <footer className="cm-pie">
        <div className="cm-contenedor">
          <img src="/img/logo.png" alt="PNK" width="120" height="34" className="cm-pie-logo" />
          <p>Sitio desarrollado para el Laboratorio de Programación Segura I<br /><b>Área Tecnologías de Información y Ciberseguridad - Inacap Sede La Serena</b></p>
        </div>
      </footer>
    </>
  );
}
