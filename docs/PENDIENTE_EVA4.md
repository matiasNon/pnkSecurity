# Pendientes de la Eva 4 (traspaso al 30/11/2026)

Fuente de los requisitos: `Evaluacion_Programacion_Segura_AWS.pdf` (Desktop). Estado real al cortar la sesión.

## 0. Dónde está cada cosa

| Qué | Dónde | Estado |
|---|---|---|
| URLs por nombre (slug), versión en `/api/health`, aprobación manual, `despliegue.sh`, respaldo RDS, documentación | rama `carta-digital-node`, commits `aef0b27`, `2e7a6a8`, `f743376` | **Terminado y probado** (Jest 311/311 y Playwright 13/13 en clon limpio). **Sin push** |
| Migración del frontend a **React** | rama `react-migracion` (commit WIP) | **Incompleta: no compila todavía.** No mezclar con `carta-digital-node` hasta terminarla |

`carta-digital-node` quedó estable (frontend HTML + JS propio, todo funcionando). Si no alcanza el tiempo para React, esa rama es la que se puede defender.

## 1. React (exigido por la rúbrica: «React y Node.js», 20 pts de arquitectura)

Decisión del usuario el 30/11: migrar a React. Stack elegido: **Vite 8 + React 19 + react-router-dom 7**, versiones **exactas** (sin `^`) en `frontend/package.json` y `package-lock.json` (la rúbrica pide dependencias con versión fija). `npm audit`: 0 vulnerabilidades.

### Ya hecho en `frontend/` (rama `react-migracion`)
- `package.json`, `package-lock.json`, `vite.config.js` (proxy `/api` y `/uploads` en desarrollo; Vitest con jsdom), `index.html` (CSS y SRI de Bootstrap/Themify iguales que antes, sin scripts en línea).
- `src/main.jsx`, `App.jsx` (rutas; el panel admin va con `lazy`), `api.js` (cliente con CSRF y reintento), `sesion.jsx` (contexto de sesión), `util.js` (`moneda`, `urlSegura`, `slugValido`), `pruebas/setup.js`.
- `componentes/Iconos.jsx`, `Piezas.jsx` (`Pie`, `PieCorto`, `PaginaError`, `Titulo`, `Saltos`), `TextoPrivacidad.jsx` (política convertida de HTML).
- `paginas/Restaurantes.jsx`, `paginas/Carrito.jsx`.
- Borrados (con `git rm`): las páginas HTML, `public/js/app/*`, y los vendors de JavaScript (jQuery, Bootstrap JS, owl, nice-select, magnific). Se conservan solo `bootstrap.min.css` y `themify-icons`.
- Referencia del comportamiento original: `git show carta-digital-node:frontend/public/js/app/<archivo>.js` (carta, carrito, restaurantes, admin, privacidad, comun).

### Falta escribir
1. `src/paginas/Carta.jsx` — portar `carta.js`: encabezado con login/logout y contador del carrito, hero con banner que rota y carrusel de destacados (pausa con mouse/foco, respeta `prefers-reduced-motion`), pestañas de cartas (**estado en React, no Bootstrap JS**), tarjetas de producto, comentarios, pie. Modal «Producto agregado» con **`id="myModal"`**, botón `.close`, cierra con Escape/clic fuera. Los e2e dependen de: `a.button[id="<id producto>"]`, `#myModal`, `.cm-slide.activa`, `.cm-mini`, `.price-tag`, `getByRole('tab')`, `#comentario`, `placeholder` «Usuario» y «Contraseña», texto «Bienvenido: …».
2. `src/paginas/Privacidad.jsx` — cabecera + título + panel «Mis datos» (`#panel-cuenta`, `.pv-aviso`, `#pv-nombre`, `#pv-clave`, `#pv-confirmar`; ver `privacidad.js`) + `<TextoPrivacidad />` + pie. Debe esperar a que la sesión esté lista (`useSesion().lista`).
3. `src/paginas/admin/Admin.jsx` (con sub-rutas `/admin`, `/admin/:recurso`, `/admin/:recurso/nuevo`, `/admin/:recurso/:id/editar`, solo `cartas|categorias|productos`) — portar `admin.js`: layout con encabezado/selector de restaurante del súper admin/formulario «Crear restaurante», panel de resumen, lista con buscador y eliminación en dos pasos (botón → «¿Confirmar?» a los 4 s se desarma), formulario con campos dinámicos, foto con vista previa, errores por campo, mensajes `?m=creado|actualizado|eliminado`. Los e2e usan `#f-<campo>`, `#f-foto`, «Registro creado.», «Registro eliminado.», «Acceso restringido» (403 de `/api/admin`).
4. CSS: agregar a `public/css/carta-moderna.css` la clase `.modal.modal-abierto { display: block; }` (el modal ya no lo abre jQuery). La CSP del frontend **prohíbe estilos en línea**: no usar atributos `style=` con texto; usar clases.
5. **nginx** (`frontend/nginx/default.conf`): todas las rutas válidas deben servir `/index.html` (`try_files /index.html =404`) en vez de `carta.html`, `carrito.html`, `privacidad.html`, `admin/*.html`; `error_page 404 /index.html` con `location = /index.html { internal; }`; agregar `assets` a la regex de recursos estáticos (`^/(assets|css|vendors|img|imagenes)/`, los de `assets` con caché larga). Mantener las regex estrictas de slug y de admin.
6. **Dockerfile del frontend** en dos etapas: `node:24-alpine` (`npm ci` + `npm run build` → `dist/`) y luego nginx copiando `dist/` a `/usr/share/nginx/html` (conservar los targets `aws` y `local`). Ajustar `frontend/.dockerignore` (excluir `node_modules`, `dist`).
7. `docker-compose.dev.yml`: quitar el volumen `./frontend/public:/usr/share/nginx/html` (ya no sirve); en desarrollo usar `cd frontend && npm run dev`.
8. Pruebas que apuntan a archivos viejos (hay que reescribirlas):
   - `tests/funcionales/cabeceras.test.js`: `PAGINAS` y SRI deben leer `frontend/index.html` (ya no hay carta.html, etc.); quitar los vendors JS.
   - `tests/funcionales/unidades.test.js` («escape de salida en el frontend»): hoy recorre `frontend/public/js/app`; debe recorrer `frontend/src` y prohibir `dangerouslySetInnerHTML`, `innerHTML`, `eval`.
   - `tests/e2e/flujo-completo.spec.js` debería pasar tal cual (ver selectores del punto 1).
   - Agregar pruebas Vitest en `frontend/src/**/*.test.jsx` (util, Carrito con `fetch` simulado).
9. ESLint: `eslint.config.js` y el script `lint` apuntan a `frontend/public/js/app`; cambiar a `frontend/src` con soporte JSX (`eslint-plugin-react` y `react-hooks`) y `sourceType: 'module'`. En el `Jenkinsfile` (línea del SAST) cambiar la ruta y agregar `npm ci && npm audit --omit=dev --audit-level=high` dentro de `frontend/` (y que OSV/Dependency-Check incluyan `frontend/package-lock.json`).
10. `.gitleaks.toml` / Trivy: la imagen del frontend sigue siendo nginx; no cambia el escaneo.
11. Verificar: `docker compose -f docker-compose.yml -f docker-compose.qa.yml build frontend`, levantar QA y correr `run --rm e2e` (13 pruebas) y `run --rm tests` (Jest) en un **clon limpio** (`git -c core.autocrlf=false clone`). Revisar visualmente `/privacidad` (ahora carga también el CSS de Bootstrap, que antes no usaba).
12. Cuando todo pase: fusionar `react-migracion` en `carta-digital-node`, actualizar README, `docs/INFORME_EVA4.md`, `docs/GUIA_REPRODUCIBLE.md` y `docs/JENKINS.md` (hoy dicen «HTML + JavaScript propio»; eso deja de ser cierto) y la memoria del proyecto.

## 2. Otros requisitos de la rúbrica sin cubrir

| Requisito | Qué falta |
|---|---|
| **RDS Multi-AZ** (obligatorio para el despliegue evaluado) | Con el laboratorio activo: `MULTI_AZ=true bash infra/aws/actualizar-datos.sh` y mostrar `aws rds describe-db-instances` con `MultiAZ: true`. Tarda minutos y duplica el costo; la conmutación por error es opcional |
| **Dos commits** (uno bloqueado, otro corregido) con las mismas reglas | Elegir/crear un commit con un control fallido (p. ej. librería con CVE alto o prueba de seguridad rota), correr la pipeline (debe quedar roja y saltarse «Aprobación» y «Despliegue»), luego el commit corregido (verde, aprobado y desplegado). Anotar ambos hashes, enlaces/capturas de las dos ejecuciones y verificar la versión en `https://<dominio>/api/health` |
| **Seis pruebas con ficha** (requisito, componente, precondiciones, datos, pasos, esperado, observado, estado, evidencia; y commit + repetición si hubo defecto) | ASVS **2.2.2** (valor permitido vs fuera de rango y comprobar que no se guardó), **1.2.4** (consulta parametrizada: archivo, línea y prueba con apóstrofo, p. ej. «D'Angelo»), **V8** (dos cuentas del mismo rol + acción de otro rol), **V6/V7** (antes, durante y después de la sesión; vigencia 30 min / 8 h), **16.5.1** (simular fallo de acceso a datos → respuesta controlada sin trazas) y **16.3.1** (extracto anonimizado de log con login exitoso y fallido). Hay pruebas parecidas en `tests/funcionales/`; falta la del apóstrofo y la del fallo de datos simulado, y escribir las fichas |
| **Continuidad** | Con ambos destinos sanos, pedir periódicamente una ruta dinámica sin caché **por el dominio de Cloudflare** (p. ej. `/api/health`), sacar un destino del Target Group, registrar respuestas antes/durante/después, errores y duración, y restituirlo. `scripts/demo-evaluacion.sh` tiene una demo de HA pero no mide por Cloudflare |
| **RDS: protección** | Mostrar Multi-AZ, `PubliclyAccessible: false`, regla del Security Group (5432 solo desde el SG de la aplicación) y una lectura/escritura con datos ficticios |
| **Informe técnico en PDF** | Hay `docs/INFORME_EVA4.md` (sin diagrama, sin PDF). Falta el **diagrama** (Cloudflare, React, Node, balanceador, dos zonas, RDS; no se usa Supabase: decirlo) y exportar a PDF |
| **Guía reproducible** | Falta el **procedimiento para volver a la versión anterior** (p. ej. `bash infra/aws/despliegue.sh produccion <rama o tag anterior>` y comprobar `/api/health`), un ejemplo con valores ficticios y los enlaces a las dos ejecuciones de Jenkins |
| **Credenciales** | Revisar que no haya claves en Git, en el paquete React (`dist/`) ni en los logs del pipeline (`reports/`, consola de Jenkins) |
| **Migraciones de PostgreSQL** | Confirmar que están en el repositorio (`db/`) y mencionarlas en la guía |

## 3. Pendientes operativos

- Crear la cuenta **`savka`** en Jenkins (aprobador).
- **Push**: nada de lo anterior está en GitHub. `carta-digital-node` tiene 3 commits locales más `bccba3a`. Un push a `qa` o `produccion` dispara Jenkins y un despliegue en AWS (usar el laboratorio correcto y avisar a Savka).
- **Limpieza de ramas** (pedida por el usuario el 30/11, **no ejecutada**): hacer primero un inventario con `git branch -a` y `git ls-remote --heads origin`; borrar solo ramas ya fusionadas o obsoletas, **confirmando la lista con el usuario** antes de borrar remotas. `qa` y `produccion` se conservan (las usa Jenkins) y `main`.
- README: todavía describe URLs numéricas, PHP/stack antiguo y «HTML + JS propio».
- Rotar credenciales expuestas (contraseña de Jenkins, claves de los administradores, `/tmp/opcion6.txt`).
- Borrar la carta de prueba «Carta de prueba (persistencia)» de RestoPenka (desde el panel) y, tras la evaluación, el CNAME `carta` de `academiafightclub.cl` (`docs/REVERTIR_CAMBIOS_16NOV.md`).
- Contenedores locales encendidos: `pnk-jenkins` (y los `pcstack-*`, que no son de este proyecto).
- Fechas: entrega lunes 30/11 o lunes 7/12; examen 14/12; del 13 al 18/12 el profesor está en defensas de tesis.

## 4. Orden sugerido

1. Terminar React (puntos 1–11), con e2e y Jest verdes en clon limpio.
2. Multi-AZ y las dos ejecuciones de Jenkins (bloqueo y corrección) con el laboratorio activo.
3. Fichas de las 6 pruebas, continuidad por Cloudflare y evidencias de RDS.
4. Diagrama, informe en PDF y guía con rollback.
5. Limpieza de ramas, README, push.

## 5. Plan completo (lo hecho y lo que falta, en una sola lista)

**Hecho (rama `carta-digital-node`, sin push)**
- [x] URL por nombre (slug) en vez de id; API, nginx, e2e y pruebas actualizados
- [x] `/api/health` informa ambiente y versión (commit)
- [x] Aprobación manual de un integrante (`admin` o `savka`) antes de producción
- [x] `infra/aws/despliegue.sh <ambiente> <versión>` con verificación y códigos 0–4 (probado con simulación, no contra AWS real)
- [x] RDS: respaldos de 7 días, snapshot final, Multi-AZ opcional (`actualizar-datos.sh`; **sin aplicar en AWS**)
- [x] Documentación: `INFORME_EVA4.md`, `GUIA_REPRODUCIBLE.md`, `JENKINS.md` ampliado
- [x] Validación en clon limpio: Jest 311/311, Playwright 13/13, `cfn-lint` sin hallazgos

**En curso (rama `react-migracion`)**
- [ ] Frontend React: hechos infraestructura, API, sesión, Restaurantes y Carrito; faltan Carta, Privacidad, Admin, nginx, Dockerfile, pruebas y lint (sección 1)

**Pendiente**
- [ ] RDS Multi-AZ aplicado y mostrado (sección 2)
- [ ] Dos commits (bloqueo y corrección) con sus ejecuciones de Jenkins y versión verificada
- [ ] Seis pruebas ASVS con ficha (2.2.2, 1.2.4, V8, V6/V7, 16.5.1, 16.3.1)
- [ ] Demostración de continuidad por Cloudflare (retirar y restituir un destino)
- [ ] Diagrama de arquitectura + informe en PDF
- [ ] Guía con rollback, ejemplo con valores ficticios y enlaces a las ejecuciones
- [ ] Revisión de credenciales fuera de Git, del paquete React y de los logs
- [ ] Cuenta `savka` en Jenkins
- [ ] Limpieza de ramas (con confirmación de la lista), README al día
- [ ] Push (`carta-digital-node`; `qa` y `produccion` solo cuando el laboratorio esté listo)
- [ ] Rotar credenciales expuestas; borrar carta de prueba de RestoPenka; borrar CNAME `carta` tras la evaluación
