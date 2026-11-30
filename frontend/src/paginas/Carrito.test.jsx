// Prueba del carrito con la API simulada: el contenido de la API se muestra como TEXTO (no se interpreta como HTML).
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { reiniciarSesion } from '../api.js';
import Carrito from './Carrito.jsx';

const NOMBRE_HOSTIL = '<img src=x onerror=alert(1)>Lomo';

function simularApi(items) {
  globalThis.fetch = vi.fn(async (ruta, op = {}) => {
    const json = (cuerpo, status = 200) => ({ ok: status < 400, status, json: async () => cuerpo });
    if (ruta === '/api/sesion') return json({ csrf: 't', usuario: null });
    if (ruta.endsWith('/carrito') && (op.method || 'GET') === 'GET') {
      return json({ restaurante: { nombre: 'Afríca Restobar', slug: 'africa-restobar', foto: null }, items });
    }
    return json({});
  });
}

function pintar() {
  return render(
    <MemoryRouter initialEntries={['/restaurantes/africa-restobar/carrito']}>
      <Routes><Route path="/restaurantes/:slug/carrito" element={<Carrito />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => reiniciarSesion());

test('muestra productos, cantidades y el total con formato chileno', async () => {
  simularApi([{ id: 5, posicion: 0, nombre: 'Lomo a lo Pobre', precio: 12500, cantidad: 2 }]);
  pintar();
  expect(await screen.findByRole('cell', { name: 'Lomo a lo Pobre' })).toBeInTheDocument();
  expect(screen.getAllByText('$ 25.000').length).toBeGreaterThan(0);
  expect(screen.getByText('$ 12.500 c/u')).toBeInTheDocument();
  expect(screen.getByText('2 productos')).toBeInTheDocument();
});

test('un nombre con HTML se muestra como texto y no crea elementos', async () => {
  simularApi([{ id: 1, posicion: 0, nombre: NOMBRE_HOSTIL, precio: 100, cantidad: 1 }]);
  const { container } = pintar();
  expect(await screen.findByText(NOMBRE_HOSTIL)).toBeInTheDocument();
  expect(container.querySelector('img[src="x"]')).toBeNull();
});

test('carrito vacio: aviso y total en cero', async () => {
  simularApi([]);
  pintar();
  expect(await screen.findByText(/Tu carrito está vacío/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByText('$ 0').length).toBeGreaterThan(0));
});

test('un slug mal formado muestra la pagina de error sin pedir datos del restaurante', async () => {
  simularApi([]);
  render(
    <MemoryRouter initialEntries={['/restaurantes/1%20OR%201=1/carrito']}>
      <Routes><Route path="/restaurantes/:slug/carrito" element={<Carrito />} /></Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', { name: 'Restaurante no encontrado' })).toBeInTheDocument();
  expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/carrito'), expect.anything());
});
