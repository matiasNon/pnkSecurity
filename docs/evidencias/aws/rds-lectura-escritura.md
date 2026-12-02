# Lectura y escritura en RDS con datos ficticios (02/12/2026)

Se usó el sitio publicado, `https://carta.academiafightclub.cl` (Cloudflare → balanceador → backend Node.js → RDS), sin tocar la base directamente. La base `pnk_carta`
está en `carta-digital-bd` (PostgreSQL 17.9, Multi-AZ, sin acceso público, ingreso al 5432 solo desde el grupo de seguridad del backend; ver `rds-multiaz.md`).
Las respuestas llevan `Cache-Control: no-store` y `cf-cache-status: DYNAMIC` (no vienen de caché).

## Lectura

`GET /api/restaurantes/africa-restobar` (consulta de la carta, 200) devuelve el restaurante «Afríca Restobar» y sus platos destacados, leídos de RDS.

`GET /api/estado` (200) confirma la conexión del backend con la base:

```json
{"estado":"ok","nodo":"ffdb15422594","baseDatos":{"ok":true,"latenciaMs":3.6,"tls":true,"minimoPrivilegio":true,"conteos":{"cartas":11,"categorias":18,"productos":12}}}
```

La conexión es por TLS y con un usuario de mínimo privilegio (`pnk_app`).

## Escritura (comentario ficticio de la cuenta de cliente de prueba)

| Momento (UTC) | Operación | Resultado |
|---|---|---|
| 2026-12-02 16:37:28 | `GET /api/restaurantes/africa-restobar` (antes) | `comentarios`: **0** |
| entre 16:37 y 16:41 | `POST /api/restaurantes/africa-restobar/comentarios` hecho en el navegador por la cuenta `alondra@gmail.com` (cliente de prueba; sesión, token CSRF) | comentario publicado |
| 2026-12-02 16:41:47 | `GET /api/restaurantes/africa-restobar` (después) | `comentarios`: **1** → `{"usuario":"Alondra","comentario":"hola"}` |

El dato escrito por la API aparece en una lectura posterior hecha por otra solicitud: quedó **persistido en RDS** (tabla `comentarios`), no en memoria ni en caché.
La inserción usa una consulta parametrizada (`src/models/comentario.js`, `INSERT INTO comentarios (...) VALUES ($1, $2, $3, $4)`).
