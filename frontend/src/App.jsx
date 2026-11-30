// Rutas de la interfaz. nginx entrega esta misma aplicacion solo para las rutas conocidas (con slug valido);
// cualquier otra ruta responde 404 y muestra la pagina de error.
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PaginaError } from './componentes/Piezas.jsx';
import Restaurantes from './paginas/Restaurantes.jsx';
import Carta from './paginas/Carta.jsx';
import Carrito from './paginas/Carrito.jsx';
import Privacidad from './paginas/Privacidad.jsx';

// El panel de administracion se descarga solo cuando alguien lo abre (los clientes no cargan ese codigo).
const Admin = lazy(() => import('./paginas/admin/Admin.jsx'));

export default function App() {
  return (
    <Suspense fallback={<p className="vacio" role="status">Cargando…</p>}>
      <Routes>
        <Route path="/" element={<Navigate to="/restaurantes" replace />} />
        <Route path="/restaurantes" element={<Restaurantes />} />
        <Route path="/restaurantes/:slug" element={<Carta />} />
        <Route path="/restaurantes/:slug/carrito" element={<Carrito />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="/admin/*" element={<Admin />} />
        <Route path="*" element={<PaginaError titulo="Página no encontrada" />} />
      </Routes>
    </Suspense>
  );
}
