// Piezas repetidas en varias paginas: pie de pagina, texto con saltos de linea y pagina de error.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';

// Texto con saltos de linea -> texto + <br> (equivale a nl2br(e($texto)) sin HTML en crudo).
export function Saltos({ texto }) {
  const partes = String(texto ?? '').split(/\r\n|\r|\n/);
  return partes.map((p, i) => (i === 0 ? p : [<br key={`b${i}`} />, p]));
}

export function Pie() {
  return (
    <footer className="cm-pie">
      <div className="cm-contenedor">
        <img src="/img/logo.png" alt="PNK" width="120" height="34" className="cm-pie-logo" />
        <p>
          Copyright 2020, Todos los Derechos reservados PNK.<br />
          Sitio desarrollado para la Explotación de Vulnerabilidades Web, Laboratorio de Programación Segura I<br />
          <b>Área Tecnologías de Información y Ciberseguridad - Inacap Sede La Serena</b>
        </p>
        <p className="cm-pie-legal"><Link to="/privacidad">Política de privacidad y tus datos</Link></p>
      </div>
    </footer>
  );
}

export function PieCorto() {
  return (
    <footer className="cm-pie">
      <div className="cm-contenedor">
        <p>Copyright 2020, Todos los Derechos reservados PNK. <b>Inacap Sede La Serena</b></p>
      </div>
    </footer>
  );
}

export function Titulo({ texto }) {
  useEffect(() => { document.title = texto; }, [texto]);
  return null;
}

export function PaginaError({ titulo }) {
  return (
    <main className="cm-error">
      <Titulo texto={titulo} />
      <div className="cm-error-caja">
        <img className="cm-pie-logo" src="/img/logo.png" width="150" height="42" alt="PNK" />
        <h1>{titulo}</h1>
        <p>Revisa la dirección o vuelve a la carta.</p>
        <Link className="cm-btn cm-btn-verde" to="/">Volver al inicio</Link>
      </div>
    </main>
  );
}
