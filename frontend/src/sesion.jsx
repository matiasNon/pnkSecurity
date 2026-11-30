// Estado de la sesion para toda la interfaz: quien inicio sesion (nombre y rol). El servidor es la fuente de verdad;
// aqui solo se refleja para mostrar u ocultar controles. La autorizacion real ocurre en la API.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { asegurarSesion, estado, pedir, refrescarSesion } from './api.js';

const Contexto = createContext(null);

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [lista, setLista] = useState(false);

  useEffect(() => {
    let vivo = true;
    asegurarSesion().then((e) => {
      if (vivo) { setUsuario(e.usuario); setLista(true); }
    });
    return () => { vivo = false; };
  }, []);

  const entrar = useCallback(async (email, password) => {
    const r = await pedir('POST', '/api/login', { email, password });
    if (r.ok) {
      estado.usuario = r.datos.usuario;
      estado.csrf = r.datos.csrf;
      setUsuario(r.datos.usuario);
    }
    return r;
  }, []);

  const salir = useCallback(async () => {
    await pedir('POST', '/api/logout');
    const e = await refrescarSesion(); // la sesion anterior se destruyo: nuevo token CSRF
    setUsuario(e.usuario);
  }, []);

  const valor = useMemo(() => ({ usuario, lista, entrar, salir, setUsuario }), [usuario, lista, entrar, salir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion() {
  return useContext(Contexto);
}
