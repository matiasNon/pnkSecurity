# Pruebas de seguridad de la aplicación (OWASP ASVS 5.0.0) — fichas

Seis pruebas pedidas por la rúbrica de la 4.ª entrega. Todas son automáticas, corren en la pipeline de Jenkins (etapa «QA: pruebas funcionales») y
bloquean el despliegue si fallan. Archivo: `tests/funcionales/rubrica-asvs.test.js` (una prueba por control; otras pruebas del proyecto cubren más casos).

Cómo repetirlas: `docker compose -f docker-compose.yml -f docker-compose.qa.yml run --rm tests npx jest tests/funcionales/rubrica-asvs.test.js`
Resultado de la última ejecución (clon limpio de Git, base de datos nueva): **6 de 6 pasan**.

Datos de prueba: cuentas de la semilla `admin@gmail.com` (administrador de Afríca Restobar), `admin.bahia@gmail.com` (administrador de La Bahía, mismo rol)
y `alondra@gmail.com` (cliente). Son datos ficticios del laboratorio.

> **Defectos corregidos:** las seis pruebas pasaron en su primera ejecución, es decir **no encontraron un defecto en el código de la entrega**.
> No se inventa un defecto: el ciclo «bloqueo → corrección» exigido por la rúbrica se demuestra con los dos commits de la pipeline (sección final).

---

## 1. ASVS 2.2.2 — Validación en el servidor

| Campo | Contenido |
|---|---|
| Requisito | 2.2.2: la validación se aplica en un servicio de confianza (el servidor), no solo en el navegador |
| Componente | API Node.js: `POST /api/admin/productos` (`src/utils/formularios.js`, esquema `enteroEntre(0, 10000000)`) |
| Precondiciones | Sesión de administrador de Afríca Restobar con token CSRF; categoría 3 existente |
| Datos de prueba | Producto «QA Rubrica valido» con precio **4500** (permitido) y «QA Rubrica fuera de rango» con precio **10000001** (fuera de 0–10.000.000) |
| Pasos | 1) Enviar ambos formularios. 2) Consultar la tabla `items` por el prefijo «QA Rubrica» |
| Resultado esperado | El valor permitido responde **201** y se guarda; el fuera de rango responde **400** con `errores.precio` y **no se guarda** |
| Resultado observado | 201 para 4500; 400 `{codigo:"validacion", errores:{precio:"Debe estar entre 0 y 10000000"}}` para 10000001; la tabla solo contiene `{nombre:'QA Rubrica valido', precio:4500}` |
| Estado | **Aprobada** |
| Evidencia | Prueba «ASVS 2.2.2 …» en `tests/funcionales/rubrica-asvs.test.js`; casos adicionales (precio negativo, decimales, puntuación 6, nombre vacío) en `tests/funcionales/admin.test.js` |

## 2. ASVS 1.2.4 — Consultas seguras (parametrización)

| Campo | Contenido |
|---|---|
| Requisito | 1.2.4: consultas parametrizadas, sin concatenar datos del usuario en el SQL |
| Componente | `src/models/comentario.js`, método `crear`, líneas 17–20: `INSERT INTO comentarios (...) VALUES ($1, $2, $3, $4)` con los valores en un arreglo aparte |
| Precondiciones | Sesión de cliente (`alondra@gmail.com`) con token CSRF |
| Datos de prueba | Comentario legítimo con apóstrofos y comillas: `QA Rubrica: D'Angelo dijo "l'etoile d'or"; DROP TABLE comentarios;--` |
| Pasos | 1) Publicar el comentario. 2) Leerlo con una consulta por igualdad. 3) Pedir la carta pública. 4) Contar filas de `comentarios` |
| Resultado esperado | El texto se guarda y se devuelve **idéntico** (el apóstrofo no rompe la consulta ni se interpreta como SQL); la tabla sigue existiendo |
| Resultado observado | 201; la fila existe con el texto exacto; aparece en la carta; la tabla conserva sus filas |
| Estado | **Aprobada** |
| Evidencia | Prueba «ASVS 1.2.4 …»; pruebas de inyección SQL adicionales en `tests/pentest/pentest_owasp.py` y en `tests/funcionales/auth.test.js` |

## 3. ASVS V8 — Autorización (capítulo: se aplican el control de acceso por función/rol y por datos propios)

| Campo | Contenido |
|---|---|
| Requisito | Requisito del capítulo V8 aplicado al diseño: cada operación valida el rol (acceso a funciones) y que el registro pertenezca a la cuenta (acceso a datos), siempre en el servidor |
| Componente | `src/middleware/autenticacion.js` (rol) y `src/controllers/admin.js` (consultas restringidas al `restaurante_id` de la sesión) |
| Precondiciones | Dos cuentas **del mismo rol** `admin` (Afríca Restobar y La Bahía) y una cuenta de rol `cliente` |
| Datos de prueba | Un producto de Afríca Restobar (primer registro de `/api/admin/productos`) |
| Pasos | 1) Admin de Afríca lee su producto. 2) Admin de La Bahía intenta leerlo y borrarlo. 3) El cliente intenta abrir el panel |
| Resultado esperado | Registro propio **200**; registro de la otra cuenta **404** (sin revelar que existe); acción reservada a otro rol **403** |
| Resultado observado | 200 / 404 / 404 / 403 |
| Estado | **Aprobada** |
| Evidencia | Prueba «ASVS V8 …»; más casos (IDOR en cartas, categorías y productos, súper admin) en `tests/funcionales/admin.test.js` y `superadmin.test.js` |

## 4. ASVS V6 y V7 — Autenticación y sesión

| Campo | Contenido |
|---|---|
| Requisito | Capítulos V6 (autenticación) y V7 (sesión) aplicados: operación protegida solo con sesión; la sesión se invalida en el servidor al cerrar; vigencia limitada |
| Componente | `src/middleware/sesion.js`, `src/controllers/auth.js` (login y logout); sesión en PostgreSQL |
| Precondiciones | Cuenta `admin@gmail.com` |
| Datos de prueba | Operación protegida `GET /api/admin` |
| Pasos | 1) Pedirla sin sesión. 2) Iniciar sesión y pedirla. 3) Cerrar sesión y pedirla de nuevo. 4) Reutilizar la cookie anterior en otro cliente |
| Resultado esperado | **401** antes, **200** durante, **401** después, y la cookie vieja **no** revive la sesión |
| Resultado observado | 401 / 200 / 401 / 401 |
| Estado | **Aprobada** |
| Política de vigencia (para contrastar) | Cookie `PNKSESSID` Secure, HttpOnly y SameSite=Strict; expira a los **30 min sin uso** y a las **8 horas** como máximo (`docs` y política de privacidad); no se usan tokens JWT: la sesión vive en el servidor y se destruye al cerrar. Bloqueo tras 5 intentos fallidos |
| Evidencia | Prueba «ASVS V6 y V7 …»; expiración, fijación de sesión y bloqueo en `tests/funcionales/auth.test.js` |

## 5. ASVS 16.5.1 — Manejo de errores

| Campo | Contenido |
|---|---|
| Requisito | 16.5.1: ante un error inesperado se devuelve un mensaje genérico; no se exponen trazas, rutas ni credenciales |
| Componente | `src/middleware/errores.js`, función `manejadorErrores` (líneas 10–20); el detalle va solo al registro (`logError`) |
| Precondiciones | Aplicación creada con un pool de base de datos que **falla** (simula una caída de PostgreSQL) |
| Datos de prueba | Error simulado: `password authentication failed for user "pnk_app" (10.0.5.7:5432) secreto-db-123` |
| Pasos | 1) `GET /api/restaurantes/africa-restobar` con la base «caída». 2) Revisar estado, cuerpo y texto de la respuesta |
| Resultado esperado | **500** con `{error:"Ha ocurrido un error. Intente nuevamente más tarde.", codigo:"error"}` y **sin** usuario de BD, IP, clave, rutas de archivos ni pila |
| Resultado observado | 500 con exactamente ese cuerpo; el texto no contiene ninguno de los datos del error simulado |
| Estado | **Aprobada** |
| Evidencia | Prueba «ASVS 16.5.1 …» |

## 6. ASVS 16.3.1 — Registro de eventos

| Campo | Contenido |
|---|---|
| Requisito | 16.3.1: se registran los eventos de autenticación (éxito y fallo) con fecha, evento y resultado, sin secretos |
| Componente | `src/services/logSeguridad.js` (`logSeguridad`, JSON por stdout con pino) y `src/controllers/auth.js` |
| Precondiciones | Registro capturado en memoria durante la prueba |
| Datos de prueba | Un login con clave incorrecta y otro correcto de `alondra@gmail.com` |
| Pasos | 1) Intentar login fallido. 2) Login exitoso. 3) Analizar las líneas del registro |
| Resultado esperado | Dos eventos (`login_fallido`, `login_ok`) con fecha ISO, categoría, usuario; **ninguna** línea contiene las contraseñas |
| Resultado observado | Dos eventos con fecha; el texto completo del registro no contiene `clave-equivocada-QA` ni `alondra01` |
| Estado | **Aprobada** |
| Evidencia | Extracto anonimizado (la IP se enmascara) |

```json
{"level":30,"time":"2026-11-30T05:01:00.386Z","app":"pnk-carta","categoria":"AUTH","evento":"login_fallido","ip":"x.x.x.x","usuario":"alondra@gmail.com","intentos":1,"msg":"AUTH login_fallido"}
{"level":30,"time":"2026-11-30T05:01:00.755Z","app":"pnk-carta","categoria":"AUTH","evento":"login_ok","ip":"x.x.x.x","usuario":"alondra@gmail.com","uid":2,"rol":"cliente","msg":"AUTH login_ok"}
```

---

## Relación defecto → commit → ejecución → versión (trazabilidad)

Dos ejecuciones de Jenkins sobre la rama `produccion` con las mismas reglas (30/11/2026): en la primera la pipeline **bloquea** un commit que incumple
un control; en la segunda el commit corregido pasa, un integrante lo aprueba, se despliega y la versión se verifica en `/api/health`.

| Ejecución | Commit | Control que decide | Resultado | Versión publicada |
|---|---|---|---|---|
| 1 (bloqueo) | `1f99a29` (incluye `lodash` 4.17.15, agregado en `37bf509`) | ASVS V15 (componentes de terceros): npm audit + OSV con CVSS ≥ 7, OWASP Dependency-Check y Trivy (CVE de lodash en el backend y de nginx 1.30.6 en el frontend) | Jenkins `produccion` **#18: FAILURE**. «Aprobación» y «Despliegue» no se ejecutaron | La anterior siguió activa (no se cambió ninguna instancia) |
| 2 (corrección) | `be94cf9` (quita lodash y actualiza nginx a 1.30.8) | Los mismos controles | Jenkins `produccion` **#19: SUCCESS**, aprobado por la cuenta `admin` (hoy `matias`), despliegue escalonado sin corte | `https://carta.academiafightclub.cl/api/health` → `version: "be94cf9"` (5 de 5 solicitudes) |

Evidencias: [`produccion-18-bloqueo.md`](evidencias/jenkins/produccion-18-bloqueo.md) y [`produccion-19-correccion.md`](evidencias/jenkins/produccion-19-correccion.md)
(etapas y extracto de la consola), [`rds-multiaz.md`](evidencias/aws/rds-multiaz.md) y [`continuidad.md`](evidencias/aws/continuidad.md).

**Ejecuciones previas que no cuentan como bloqueo (se registran por honestidad):** el #16 (`37bf509`) falló por un error de definición del `Jenkinsfile`
(la directiva `input` no puede usar una variable de `environment`) y el #17 (`1497ebe`) por un archivo de pruebas del frontend que no se había subido
a GitHub (`frontend/src/pruebas/setup.js`, oculto por una regla local de `.git/info/exclude`). Ninguno llegó a los filtros de seguridad.

**Hallazgo adicional del bloqueo:** Trivy detectó CVE críticos en nginx 1.30.6 de la imagen del frontend, no relacionados con lodash. Se corrigió en
`frontend/Dockerfile` (se quitan los `nginx-module-*` sin uso, que impedían actualizar, y se sube a nginx 1.30.8 antes de copiar la interfaz).
