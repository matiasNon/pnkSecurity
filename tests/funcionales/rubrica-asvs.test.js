'use strict';
// Pruebas de seguridad de la 4.a entrega (rubrica): una por control, con la evidencia que se cita en docs/PRUEBAS_ASVS.md.
//   ASVS 2.2.2  validacion en el servidor       ASVS 1.2.4  consultas parametrizadas        ASVS V8  autorizacion
//   ASVS V6/V7  autenticacion y sesion          ASVS 16.5.1 manejo de errores               ASVS 16.3.1  registro de eventos
// Otras pruebas del proyecto cubren los mismos controles con mas casos (se indican en cada bloque).

const { Writable } = require('node:stream');
const request = require('supertest');
const { cargarConfig } = require('../../src/config/env');
const { crearApp } = require('../../src/app');
const { iniciarLog } = require('../../src/services/logSeguridad');
const { crearEntorno, entornoPrueba, iniciarSesion, limpiarIntentos, tokenDe } = require('../ayuda');

let env;
beforeAll(() => { env = crearEntorno(); });
afterAll(async () => {
  await env.pool.query("DELETE FROM items WHERE nombre LIKE 'QA Rubrica%'");
  await env.pool.query("DELETE FROM comentarios WHERE comentario LIKE '%QA Rubrica%'");
  await limpiarIntentos(env.pool);
  await env.pool.end();
});
beforeEach(async () => { await limpiarIntentos(env.pool); });

const producto = (s, campos) => {
  let r = s.agente.post('/api/admin/productos').set('X-CSRF-Token', s.csrf);
  for (const [k, v] of Object.entries(campos)) r = r.field(k, String(v));
  return r;
};

describe('ASVS 2.2.2 - validacion en el servidor (valor permitido y fuera de rango)', () => {
  test('precio 4500 se guarda; precio 10000001 se rechaza (400) y NO queda en la base de datos', async () => {
    const s = await iniciarSesion(env.app, 'admin@gmail.com', 'admin01');
    const base = { categoria_id: 3, visible: 'on' };

    const bueno = await producto(s, { ...base, nombre: 'QA Rubrica valido', precio: 4500 });
    expect(bueno.status).toBe(201);
    const malo = await producto(s, { ...base, nombre: 'QA Rubrica fuera de rango', precio: 10000001 });
    expect(malo.status).toBe(400);
    expect(malo.body.codigo).toBe('validacion');
    expect(malo.body.errores.precio).toBeDefined();

    const filas = await env.pool.query("SELECT nombre, precio FROM items WHERE nombre LIKE 'QA Rubrica%' ORDER BY nombre");
    expect(filas.rows).toEqual([{ nombre: 'QA Rubrica valido', precio: 4500 }]); // el dato rechazado no se guardo
  });
});

describe('ASVS 1.2.4 - consultas parametrizadas (valor legitimo con apostrofo)', () => {
  // La consulta esta en src/models/comentario.js (crear): INSERT ... VALUES ($1, $2, $3, $4)
  test('un comentario con apostrofos y comillas se guarda y se devuelve tal cual; la tabla sigue intacta', async () => {
    const texto = 'QA Rubrica: D\'Angelo dijo "l\'etoile d\'or"; DROP TABLE comentarios;--';
    const { agente, csrf } = await iniciarSesion(env.app, 'alondra@gmail.com', 'alondra01');
    const r = await agente.post('/api/restaurantes/africa-restobar/comentarios').set('X-CSRF-Token', csrf).send({ comentario: texto });
    expect(r.status).toBe(201);
    expect(r.body.comentario.comentario).toBe(texto);
    const bd = await env.pool.query('SELECT comentario FROM comentarios WHERE comentario = $1', [texto]);
    expect(bd.rows).toHaveLength(1);
    const carta = await agente.get('/api/restaurantes/africa-restobar');
    expect(carta.body.comentarios.map((c) => c.comentario)).toContain(texto);
    expect((await env.pool.query('SELECT count(*)::int AS n FROM comentarios')).rows[0].n).toBeGreaterThan(0);
  });
});

describe('ASVS V8 - autorizacion (dos cuentas del mismo rol y una accion de otro rol)', () => {
  // Mas casos en admin.test.js (cuentas admin de restaurantes distintos) y superadmin.test.js.
  test('admin de La Bahia no lee ni modifica el registro de Africa Restobar; un cliente no entra al panel', async () => {
    const uno = await iniciarSesion(env.app, 'admin@gmail.com', 'admin01');
    const dos = await iniciarSesion(env.app, 'admin.bahia@gmail.com', 'bahia01');
    const propio = (await uno.agente.get('/api/admin/productos')).body.filas[0];

    expect((await uno.agente.get(`/api/admin/productos/${propio.id}`)).status).toBe(200); // registro propio
    expect((await dos.agente.get(`/api/admin/productos/${propio.id}`)).status).toBe(404); // registro de la otra cuenta
    expect((await dos.agente.delete(`/api/admin/productos/${propio.id}`).set('X-CSRF-Token', dos.csrf)).status).toBe(404);
    const cliente = await iniciarSesion(env.app, 'alondra@gmail.com', 'alondra01'); // accion reservada a otro rol
    expect((await cliente.agente.get('/api/admin/productos')).status).toBe(403);
  });
});

describe('ASVS V6 y V7 - autenticacion y sesion (antes, durante y despues)', () => {
  test('operacion protegida: 401 sin sesion, 200 con sesion, 401 tras cerrar sesion (la cookie vieja deja de valer)', async () => {
    expect((await request(env.app).get('/api/admin')).status).toBe(401); // antes
    const { agente, csrf, res } = await iniciarSesion(env.app, 'admin@gmail.com', 'admin01');
    expect(res.status).toBe(200);
    expect((await agente.get('/api/admin')).status).toBe(200); // durante
    const cookie = res.request.header.Cookie || (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    const salida = await agente.post('/api/logout').set('X-CSRF-Token', csrf);
    expect(salida.status).toBeLessThan(300);
    expect((await agente.get('/api/admin')).status).toBe(401); // despues
    if (cookie) expect((await request(env.app).get('/api/admin').set('Cookie', cookie)).status).toBe(401); // cookie anterior
  });
});

describe('ASVS 16.5.1 - manejo de errores (fallo simulado de acceso a datos)', () => {
  // El manejador esta en src/middleware/errores.js (manejadorErrores): respuesta generica; el detalle solo va al log.
  test('si la base de datos falla, la API responde 500 generico sin trazas, direcciones ni credenciales', async () => {
    const SECRETO = 'password authentication failed for user "pnk_app" (10.0.5.7:5432) secreto-db-123';
    const falla = async () => { throw new Error(SECRETO); };
    const poolRoto = { query: falla, connect: falla, end: async () => {} };
    const app = crearApp({ cfg: cargarConfig(entornoPrueba()), pool: poolRoto });

    const r = await request(app).get('/api/restaurantes/africa-restobar');
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: 'Ha ocurrido un error. Intente nuevamente más tarde.', codigo: 'error' });
    expect(r.text).not.toMatch(/pnk_app|10\.0\.5\.7|secreto-db|password|ECONN|\.js:|node_modules|stack/i);
  });
});

describe('ASVS 16.3.1 - registro de eventos (inicio de sesion exitoso y fallido)', () => {
  test('el registro distingue fecha, evento y resultado, y nunca incluye la contrasena', async () => {
    const lineas = [];
    iniciarLog('info', new Writable({ write(chunk, _e, cb) { lineas.push(chunk.toString()); cb(); } }));
    try {
      const agente = request.agent(env.app);
      const csrf = await tokenDe(agente);
      await agente.post('/api/login').set('X-CSRF-Token', csrf).send({ email: 'alondra@gmail.com', password: 'clave-equivocada-QA' });
      const ok = await iniciarSesion(env.app, 'alondra@gmail.com', 'alondra01');
      expect(ok.res.status).toBe(200);
    } finally {
      iniciarLog('silent');
    }
    const eventos = lineas.map((l) => JSON.parse(l));
    const fallido = eventos.find((e) => e.evento === 'login_fallido');
    const exitoso = eventos.find((e) => e.evento === 'login_ok');
    expect(fallido).toMatchObject({ categoria: 'AUTH', usuario: 'alondra@gmail.com' });
    expect(exitoso).toMatchObject({ categoria: 'AUTH' });
    for (const e of [fallido, exitoso]) expect(new Date(e.time).toString()).not.toBe('Invalid Date');
    expect(lineas.join('')).not.toMatch(/clave-equivocada-QA|alondra01/);
    console.log('EXTRACTO DE REGISTRO (anonimizado):\n' + [fallido, exitoso].map((e) => JSON.stringify({ ...e, ip: 'x.x.x.x' })).join('\n'));
  });
});
