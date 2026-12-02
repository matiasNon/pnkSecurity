# Informe técnico — 4.ª evaluación: integración con Jenkins

Proyecto **pnkSecurity** (carta digital) · Programación Segura (CI3064) · INACAP La Serena · Matías Nonque y Savka Carvajal · noviembre–diciembre 2026

## 1. Resumen

La carta digital (React + Node.js + PostgreSQL) se construye, prueba, analiza y despliega mediante una pipeline de **Jenkins que corre en AWS**
(`https://jenkins.academiafightclub.cl`). Un cambio llega a producción **solo si**:

1. pasan el lint, el SAST y las pruebas automáticas (314 de Jest, las del frontend con Vitest y 13 de extremo a extremo con Playwright);
2. pasan los **seis filtros de seguridad** (OWASP y MITRE): Gitleaks, npm audit + OSV, librerías deprecadas, OWASP Dependency-Check, Trivy y OWASP ZAP; y
3. **un integrante del equipo (`matias` o `savka`) lo aprueba** en Jenkins, quedando registrado quién.

El despliegue lo ejecuta un script versionado en Git (`infra/aws/despliegue.sh <ambiente> <versión>`) que reemplaza las instancias de a una, sin cortar el servicio, y
comprueba que el sitio esté activo y que corra el commit esperado. Si cualquier etapa falla, el build termina en rojo y producción conserva la versión anterior.

### Repositorio y commits de la demostración

- **Repositorio:** `https://github.com/matiasNon/pnkSecurity` (rama de trabajo `carta-digital-node`; ramas de la pipeline `qa` y `produccion`).
- **Commit que debe ser bloqueado:** `1f99a29` (incluye `lodash` 4.17.15, con CVE conocidos) → Jenkins `produccion` #18, **FAILURE**, sin despliegue.
- **Commit corregido:** `be94cf9` (sin `lodash`; nginx 1.30.8) → Jenkins `produccion` #19, **SUCCESS**, aprobado y desplegado; `/api/health` informa `version: be94cf9`.
- Las dos ejecuciones usan las mismas reglas (sección 4.2). Después de la migración al Jenkins de AWS se repitió el ciclo completo (secciones 4.2 y 4.3).

### Cumplimiento de la pauta de evaluación

| Criterio (peso) | Qué se hizo | Evidencia | Sección |
|---|---|---|---|
| **Git + Jenkins (15 %)** | Repositorio con ramas `carta-digital-node`, `qa` y `produccion`; `Jenkinsfile` versionado; job multibranch; cuentas `matias` y `savka`; aprobación manual; script de despliegue con ambiente y versión; avisos por correo y GitHub Actions | `Jenkinsfile`, `jenkins/casc.yaml`, `infra/aws/despliegue.sh`, `.github/workflows/jenkins.yml` | 3 |
| **Análisis y bloqueo (25 %)** | Seis filtros con umbral justificado; bloqueo demostrado con un commit vulnerable y corrección con las mismas reglas; informes archivados | builds #18/#19 y `qa` #1/#2; `docs/evidencias/` | 4 |
| **Programación segura (35 %)** | Seis pruebas ASVS 5.0.0 (2.2.2, 1.2.4, V8, V6/V7, 16.5.1, 16.3.1), cada una con su ficha completa y una prueba automática de regresión que corre en cada build; URL sin id numérico | `docs/PRUEBAS_ASVS.md`, `tests/funcionales/rubrica-asvs.test.js` | 5 |
| **Despliegue y disponibilidad (15 %)** | Cloudflare con HTTPS; balanceador y 2 Auto Scaling Groups en 2 zonas; RDS PostgreSQL Multi-AZ privada y cifrada; reemplazo escalonado sin corte; prueba de continuidad | `infra/aws/*.yaml`, `docs/evidencias/aws/`, capturas | 6 |
| **Trazabilidad (10 %)** | Diagrama de arquitectura; guía reproducible; tabla defecto → commit → ejecución → versión; enlaces y registros de cada ejecución | `docs/GUIA_REPRODUCIBLE.md`, `docs/PRUEBAS_ASVS.md`, `docs/evidencias/` | 7 |

## 2. Arquitectura

Recorrido de un **cambio** (de izquierda a derecha en la parte inferior del diagrama de la portada):

1. `git push` a la rama `qa` o `produccion` de GitHub.
2. **Jenkins** (EC2 en AWS) toma el commit y recorre la pipeline: lint y SAST → QA → seis filtros de seguridad → aviso por correo → **aprobación** de `matias` o `savka`.
3. Jenkins ejecuta `infra/aws/despliegue.sh produccion <commit>`, que actualiza **CloudFormation y Auto Scaling** (reemplazo escalonado) y verifica `/api/health`.
4. **GitHub Actions** sigue el build de Jenkins y muestra el resultado; Jenkins envía el resultado por correo.

Recorrido de una **solicitud** del usuario:

1. Navegador → **Cloudflare** (HTTPS, proxy) → **Application Load Balancer** (HTTPS 443; `/api/*` y `/uploads/*` al backend, el resto al frontend).
2. El balanceador reparte entre las instancias sanas de **dos zonas de disponibilidad**: frontend (nginx con la interfaz React) y backend (Node.js + Express).
3. El backend consulta **RDS PostgreSQL 17 Multi-AZ** (privada; puerto 5432 solo desde el grupo de seguridad del backend), lee los secretos de **Secrets Manager** y guarda las fotos en **EFS**.

Diagrama completo: `docs/diagrama-arquitectura.svg` (portada del PDF). Detalle de cada pieza y de los comandos: `docs/GUIA_REPRODUCIBLE.md`; de la pipeline: `docs/JENKINS.md`;
de Jenkins en AWS: `docs/JENKINS_AWS.md`.

## 3. Git y Jenkins (15 %)

**Repositorio y ramas.** `matiasNon/pnkSecurity`. `carta-digital-node` (desarrollo: lint, SAST, QA y filtros; no despliega), `qa` (igual, valida antes de producción) y `produccion`
(todo lo anterior y, solo si todo pasa, despliegue). Una pipeline por rama (job multibranch `carta-digital`).

**Qué contiene el repositorio:** código React (`frontend/`) y Node.js (`src/`); archivos de dependencias con **versiones exactas** (`package.json` y `package-lock.json` del backend y del frontend,
instalados con `npm ci`, sin rangos `^` ni `~`); pruebas (`tests/`, `frontend/src/**/*.test.*`); `Jenkinsfile`; script ejecutable de despliegue (`infra/aws/despliegue.sh`); y las **migraciones de
PostgreSQL** (`db/migrations/001_esquema.sql` a `004_datos_demo.sql`, aplicadas con `scripts/migrate.js`).

**Pipeline** (`Jenkinsfile`, etapas en orden):

| Etapa de la pauta | Etapa en Jenkins |
|---|---|
| Obtención del commit | Checkout SCM (el commit exacto del push) |
| Instalación de dependencias | Preparar (`npm ci` del backend y del frontend) |
| Análisis de código | Desarrollo: lint + SAST (`eslint-plugin-security`) |
| Pruebas | QA: ambiente efímero → pruebas funcionales (Jest + Supertest) → interfaz React (Vitest) → extremo a extremo (Playwright) |
| Análisis de dependencias y de la imagen | **Filtro de seguridad** en paralelo: Gitleaks · npm audit + OSV · librerías deprecadas · Dependency-Check · Trivy · ZAP |
| Compilación | Compilación de la interfaz con Vite (etapa React) y de las imágenes Docker (ambiente efímero y Trivy) |
| Despliegue | Aviso de aprobación → **Aprobación del despliegue** → **Despliegue a producción** (solo en `produccion`) |

**Resultados conservados como evidencia:** informes de Jest y Playwright (JUnit y HTML), de lint, Gitleaks, npm audit, OSV, Dependency-Check, Trivy y ZAP se archivan como artefactos de cada
build (`reports/`) y la consola completa de cada ejecución se guardó en `docs/evidencias/`.

**Aprobación manual.** Etapa `input` con `submitter matias,savka`; caduca a los 20 minutos; registra quién aprobó (`Aprobado por matias - commit 076409a - build 7`).

**Script de despliegue** — `bash infra/aws/despliegue.sh <produccion|pruebas> <versión> [capas]`:

| Código | Significado |
|---|---|
| 0 | desplegado y verificado |
| 1 | argumentos no válidos |
| 2 | falta un recurso previo (credenciales, stack, stack de datos, salidas) |
| 3 | falló el despliegue (no se pudo apuntar a la versión o el reemplazo no terminó sano) |
| 4 | el servicio no está activo o corre otra versión |

**Recursos de AWS que deben existir antes** (si falta alguno, sale con código 2 y no toca nada): credenciales vigentes (el rol de la instancia de Jenkins), el stack de datos
`carta-digital-datos` (RDS, EFS y secretos), el stack `carta-digital` (balanceador, grupos de destino, 2 Auto Scaling Groups, grupos de seguridad) y sus salidas.

Pasos: valida argumentos → comprueba los recursos previos → apunta el stack a la versión → reemplaza las instancias de a una (`actualizar.sh`) → verifica `GET /api/health`
(`ambiente` y `version` = commit). Se probó primero con un `aws` y un `curl` falsos (todos los caminos, sin tocar AWS) y luego contra AWS real: lo ejecuta la pipeline en cada
build de `produccion` (por ejemplo, #7: `servicio ACTIVO | backend informa ambiente=prod version=076409a | frontend /salud=200`). No emite ningún comando de borrado.

**Avisos y visibilidad.**

- **Correo** (HTML): *despliegue esperando aprobación* (botón y hora límite), *aprobado por …* y el resultado final de cada build (desplegado, bloqueado, rechazado o abortado), con la
  tabla de controles de seguridad y sus hallazgos. El destinatario se guarda dentro de Jenkins, no en el repositorio.
- **GitHub Actions:** `.github/workflows/jenkins.yml` corre en cada push a `qa` o `produccion`, pide a Jenkins que procese el commit, espera el resultado (incluida la aprobación humana) y lo
  publica en la pestaña *Actions* con el enlace al build y la tabla de etapas. Si Jenkins bloquea, el workflow queda en rojo.

### Identidad, permisos y credenciales (Jenkins en AWS)

- **AWS:** la instancia usa el perfil `LabInstanceProfile` (rol `LabRole`) por IMDSv2. Jenkins **no guarda ninguna clave de AWS**; el contenedor del AWS CLI toma las credenciales temporales del rol
  (`aws sts get-caller-identity` → `assumed-role/LabRole/i-…`). Límite: sección 9.
- **Cuentas de Jenkins:** las claves de `matias` y `savka` las genera AWS Secrets Manager al crear el stack; no pasan por Git ni por el user-data.
- **Secretos de la aplicación (Node.js):** la base y la sesión se leen de Secrets Manager en el arranque de cada instancia del backend; no están en Git, ni en el paquete React (la pipeline lo
  verifica con `grep` sobre `frontend/dist`), ni en los registros del pipeline (las consolas archivadas no contienen claves).
- **Correo y GitHub:** la clave del correo remitente queda solo dentro de Jenkins; el token que usa GitHub Actions es un *secret* del repositorio.
- **Acceso a Jenkins:** el 443 está cerrado por defecto y se abre solo a los rangos de Cloudflare y a IP concretas (`infra/aws/jenkins-acceso.sh`); SSH y el 8080 nunca se publican.

## 4. Análisis y bloqueo (25 %)

### 4.1 Filtros y umbrales (qué bloquea y por qué)

| Filtro | Bloquea si… | Justificación |
|---|---|---|
| Lint + SAST (`eslint-plugin-security`) | hay errores | un error de SAST es un patrón inseguro real (inyección, regex catastrófica) |
| Jest + Supertest / Vitest / Playwright | falla **una** prueba o flujo | las pruebas validan las reglas de seguridad y de negocio; una prueba roja es una regla rota |
| Gitleaks | hay **algún** secreto en el repositorio | un secreto filtrado se considera comprometido |
| npm audit + OSV | CVE **alto o crítico (CVSS ≥ 7)** | ≥ 7 es la escala «High» de CVSS; las medias se registran y se corrigen sin frenar la entrega |
| Librerías deprecadas | una dependencia de producción está `deprecated` | sin mantenimiento no habrá parche cuando salga una vulnerabilidad |
| OWASP Dependency-Check | CVSS ≥ 7 (`--failOnCVSS 7`) | cruce independiente con la NVD (catálogos CVE y CWE de MITRE) |
| Trivy (imagen) | CVE **HIGH/CRITICAL con parche disponible** | si ya existe corrección, no aplicarla es una decisión, no un riesgo inevitable |
| OWASP ZAP (baseline, DAST) | una regla marcada `FAIL` en `security/zap-rules.conf` | las advertencias informativas no bloquean; las `FAIL` son las de impacto real |

No existe un plugin oficial «MITRE» para Jenkins: los catálogos CVE y CWE de MITRE se consumen a través de Dependency-Check (NVD), OSV-Scanner y Trivy. En la última ejecución, OSV
informa «4 vulnerabilidades de cualquier severidad» y la etapa pasa porque ninguna llega a CVSS 7.

### 4.2 Bloqueo y corrección con las mismas reglas

| Ejecución | Commit | Resultado | Qué muestra | Evidencia |
|---|---|---|---|---|
| `produccion` #18 (Jenkins local) | `1f99a29` (con `lodash` 4.17.15) | **FAILURE** | npm audit + OSV (3 con CVSS ≥ 7), Dependency-Check y Trivy bloquean; «Aprobación» y «Despliegue» no se ejecutan | `docs/evidencias/jenkins/produccion-18-*` |
| `produccion` #19 (Jenkins local) | `be94cf9` (sin lodash; nginx 1.30.8) | **SUCCESS** | pasan todos los filtros, se aprueba, se despliega sin corte; `/api/health` → `be94cf9` | `docs/evidencias/jenkins/produccion-19-*` |
| [`qa` #1](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/1/) (AWS) | `bdbb121` | **FAILURE** | Trivy detecta CVE críticos y altos de nginx 1.30.6 en la imagen del frontend | `docs/evidencias/jenkins-aws/qa-1-*` |
| [`qa` #2](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/2/) (AWS) | `83c6df8` | **SUCCESS** | con nginx 1.30.8 pasa todo | `docs/evidencias/jenkins-aws/qa-2-*` |

Los builds #16 y #17 fallaron antes de los filtros de seguridad por errores propios (definición del `Jenkinsfile` y un archivo de pruebas sin subir) y no cuentan como bloqueo. El bloqueo de #18
destapó además CVE críticos de nginx en la imagen del frontend (no relacionados con lodash); se corrigieron en el mismo commit de corrección (`frontend/Dockerfile`: se quitan los
`nginx-module-*` sin uso y se sube a nginx 1.30.8).

### 4.3 Resultados de las ejecuciones en AWS

Todas con los seis filtros activos (Dependency-Check requiere la clave de la NVD, guardada en Jenkins).

| Ejecución | Commit | Duración | Resultado | Detalle |
|---|---|---|---|---|
| [`produccion` #3](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/3/) | `83c6df8` | — | SUCCESS | primer despliegue desde AWS; aprobado por `matias` |
| [`produccion` #5](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/5/) | `f03b3da` | — | SUCCESS | ciclo completo con correos y GitHub Actions; `/api/health` → `f03b3da` |
| [`produccion` #6](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/6/) | `076409a` | 17 min | SUCCESS | disparado por un push; aprobación en 2 min; despliegue 10 min |
| [`produccion` #7](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/7/) | `076409a` | 16 min | SUCCESS | relanzado a mano; 314 Jest, Vitest, 13 Playwright; ZAP: 0 FAIL, 4 avisos, 64 aprobadas |

Etapas con sus tiempos y la consola completa de cada build: `docs/evidencias/jenkins-aws/`. Capturas de la vista de etapas: `docs/EVIDENCIAS_CAPTURAS.md` (al final del PDF).

## 5. Programación segura (35 %)

### 5.1 Seis pruebas ASVS 5.0.0

Cada una tiene su ficha completa (requisito, componente, precondiciones, datos, pasos, resultado esperado y observado, estado y evidencia) en `docs/PRUEBAS_ASVS.md`, y corre en la pipeline
(`tests/funcionales/rubrica-asvs.test.js`); si una falla, bloquea el despliegue. Última ejecución en clon limpio de Git con base de datos nueva: **6 de 6 pasan**.

| # | Control ASVS | Qué se verifica | Componente | Resultado observado |
|---|---|---|---|---|
| 1 | 2.2.2 Validación en el servidor | un precio válido se guarda; uno fuera de rango se rechaza aunque el navegador lo permita | `src/utils/formularios.js` | 201 / **400** con `errores.precio`; no se guarda |
| 2 | 1.2.4 Consultas parametrizadas | un comentario con comillas y `DROP TABLE` se guarda como texto y la tabla sigue intacta | `src/models/comentario.js` | 201; texto idéntico; tabla intacta |
| 3 | V8 Autorización | un administrador no ve ni modifica datos de otro restaurante (mismo rol); un cliente no accede al panel | `src/middleware/autenticacion.js`, `src/controllers/admin.js` | 200 / 404 / 404 / 403 |
| 4 | V6 y V7 Autenticación y sesión | sin sesión no hay acceso; al cerrar sesión se invalida en el servidor | `src/middleware/sesion.js`, `src/controllers/auth.js` | 401 / 200 / 401 / 401 |
| 5 | 16.5.1 Manejo de errores | un fallo interno devuelve un mensaje genérico, sin trazas ni datos | `src/middleware/errores.js` | 500 genérico; sin datos del error |
| 6 | 16.3.1 Registro de eventos | los intentos de acceso (éxito y fallo) quedan registrados con fecha, sin claves | `src/services/logSeguridad.js` | dos eventos; sin la clave probada |

Las seis pasaron en su primera ejecución: **no encontraron un defecto en el código de la entrega**, y no se inventa uno. El ciclo «bloqueo → corrección» que exige la pauta se demuestra con
los commits de la pipeline (sección 4.2).

### 5.2 Identificación del restaurante por nombre (slug)

- Antes: `/restaurantes/1`, `/api/restaurantes/1/carta` — ids consecutivos que permiten recorrer todos los restaurantes (IDOR/enumeración).
- Ahora: el slug es el nombre en minúsculas y sin acentos (`Afríca Restobar` → `africa-restobar`). Se valida con `^[a-z0-9]+(-[a-z0-9]+)*$` (máx. 80) **antes** de consultar la base;
  si no coincide con un restaurante existente responde 404 con el mismo mensaje. Los ids numéricos ya no aparecen en las URLs ni en las respuestas públicas.
- No cambia el esquema de la base de datos: el slug se calcula del nombre. Un nombre que produzca un slug repetido se rechaza (409).
- Los ids siguen existiendo internamente y en las rutas autenticadas del panel, donde cada consulta además se restringe al restaurante de la cuenta.
- nginx solo enruta slugs válidos; las URLs antiguas con id dan 404.

### 5.3 Arquitectura React + Node.js

- **Interfaz React** (`frontend/src`): React 19, react-router 7, Vite 8; dependencias con **versión exacta**. nginx sirve solo los archivos compilados (CSP estricta: sin scripts ni estilos en línea).
- **API Node.js** (`src/`): Express; valida (zod) y autoriza (sesión, rol y restaurante de la cuenta) **en el servidor**; la interfaz solo muestra.
- **Supabase: no se usa.** Toda la persistencia (comentarios, cartas, usuarios, sesiones) está en **RDS PostgreSQL**; la aplicación se conecta con el usuario `pnk_app` por TLS, con la
  contraseña leída de Secrets Manager. No hay servicios complementarios de Supabase.
- **Dónde se guardan los datos de la operación demostrada:** la tabla `comentarios` de la base `pnk_carta` en RDS (las fotos subidas van a EFS).
- **Recorrido de una operación** (comentar en una carta): `Carta.jsx` → `POST /api/restaurantes/:slug/comentarios` con cookie de sesión y token CSRF → `src/controllers/comentario.js`
  (sesión, CSRF, largo 1–1000, límite por usuario) → consulta parametrizada en `src/models` → tabla `comentarios` en **RDS PostgreSQL**.
- **Seguridad en React:** todo dato de la API se pinta como texto; `dangerouslySetInnerHTML` está prohibido por ESLint (`react/no-danger`) y por una prueba Jest; el paquete compilado se revisa
  para que no contenga claves.
- **Reglas de negocio con pruebas:** comentario vacío o de más de 1000 caracteres, precio negativo, nombre vacío, bloqueo de login tras 5 intentos, dos cuentas del mismo rol sin acceso cruzado.

## 6. Despliegue y disponibilidad (15 %)

**Infraestructura como código** (`infra/aws/desplegar.sh`, 14 minutos, dos stacks de CloudFormation): `carta-digital-datos` (RDS, EFS, secretos) y `carta-digital`
(balanceador, 2 Auto Scaling Groups, grupos de seguridad). Cada instancia se arma sola al arrancar: instala Docker, clona la versión del repositorio, lee los secretos con el rol de la
instancia y levanta su contenedor. Por eso reemplazar una instancia es seguro.

### Cloudflare

| Dato | Valor |
|---|---|
| Dominio de prueba | `carta.academiafightclub.cl` (zona `academiafightclub.cl`) |
| Registro DNS | `CNAME carta` → `carta-digital-alb-182859025.us-east-1.elb.amazonaws.com` (el número cambia al recrear el stack; está en `infra/aws/salida.env`) |
| Servicio de AWS al que apunta | Application Load Balancer `carta-digital-alb` (listener HTTPS 443; HTTP 80 redirige con 301) |
| Proxy de Cloudflare | **Sí** (nube naranja); el visitante recibe el certificado válido de Cloudflare |
| Cifrado hacia el origen | Modo SSL/TLS **«Full»**: Cloudflare se conecta al balanceador por HTTPS (TLS 1.2/1.3, política `ELBSecurityPolicy-TLS13-1-2-2021-06`); el tráfico va cifrado |
| Validación del certificado del origen | El certificado del balanceador es **autofirmado** (importado a ACM), por lo que Cloudflare en modo «Full» **cifra pero no valida** su cadena; «Full (strict)» daría error 526. Es una limitación conocida (sección 9); con un dominio propio se emitiría un certificado de ACM y se usaría «Full (strict)» |
| Verificación | `curl -I https://carta.academiafightclub.cl/api/health` → `200`, con `server: cloudflare` y `strict-transport-security`; HTTP redirige a HTTPS (*Always Use HTTPS*) |

### Alta disponibilidad

- 2 instancias de frontend y 2 de backend en us-east-1a y us-east-1b; el balanceador solo envía tráfico a destinos sanos (`/salud` y `/api/health`).
- **Reemplazo escalonado** (`actualizar.sh`): espera 2 instancias sanas, termina **una**, el Auto Scaling lanza su reemplazo, espera que esté sana y recién entonces sigue con la otra. Si no
  queda sana a tiempo, el build falla. Ese mismo mecanismo repone una instancia que se caiga sola.
- **Prueba de continuidad** (`docs/evidencias/aws/continuidad.md` y CSV con cada solicitud): una sonda pidió `https://carta.academiafightclub.cl/api/health` cada segundo, por Cloudflare, a una
  ruta **dinámica y sin caché** (`Cache-Control: no-store`) que atiende Node.js. Se retiró un destino del backend del balanceador durante 42 s y se restituyó al terminar.

  | Fase | Solicitudes | Errores | Latencia media |
  |---|---|---|---|
  | antes (2 destinos) | 13 | 0 | 0,28 s |
  | durante (1 destino) | 27 | 0 | 0,28 s |
  | después (2 destinos) | 14 | 0 | 0,28 s |

  **54 solicitudes, 0 errores, 0 s de interrupción**; la versión observada fue la misma en todas.

- **Base de datos:** RDS PostgreSQL 17.9 en un stack aparte (borrar y redesplegar la aplicación no la toca; demostrado el 16/11). **Multi-AZ activo** (primaria us-east-1a, réplica síncrona
  us-east-1b, conmutación automática), **privada** (`PubliclyAccessible: false`), **cifrada**, respaldos de **7 días** e instantánea final si el stack se borra. Su Security Group solo permite
  el puerto 5432 desde el Security Group del backend (sin rangos de IP). Evidencia: `docs/evidencias/aws/rds-multiaz.md` y capturas 7 a 10 del PDF.
  **Lectura y escritura con datos ficticios** (`docs/evidencias/aws/rds-lectura-escritura.md`, 02/12/2026): por el dominio publicado, la carta de «Afríca Restobar» se lee de RDS; la cuenta de cliente de prueba publicó un comentario y la carta pasó de **0 a 1 comentario** en una lectura posterior, es decir, quedó persistido en la base. `GET /api/estado` confirma la conexión por TLS con un usuario de mínimo privilegio.

- **Versión desplegada visible:** `GET /api/health` → `ambiente` y `version` (commit).

## 7. Trazabilidad (10 %)

| Elemento | Dónde |
|---|---|
| Diagrama de arquitectura | `docs/diagrama-arquitectura.svg` (portada del PDF) |
| Guía de despliegue reproducible, con prerrequisitos y recursos previos | `docs/GUIA_REPRODUCIBLE.md` |
| Relación defecto → commit → ejecución → versión | `docs/PRUEBAS_ASVS.md` (sección final) |
| Registro de cada ejecución (etapas y consola completa, revisadas sin claves) | `docs/evidencias/jenkins/` (local) y `docs/evidencias/jenkins-aws/` (AWS) |
| Enlaces a las ejecuciones en Jenkins | secciones 4.2 y 4.3 |
| Capturas de pantalla (Jenkins, GitHub Actions, RDS, balanceador) | `docs/EVIDENCIAS_CAPTURAS.md`, al final del PDF |
| Operación de Jenkins (crear, abrir/cerrar acceso, claves, borrar) | `docs/JENKINS_AWS.md` |

Trazabilidad del ciclo de la evaluación: un defecto (dependencia vulnerable) entra en el commit `1f99a29`; la ejecución `produccion` #18 lo bloquea; el commit `be94cf9` lo corrige; la ejecución
`produccion` #19 lo aprueba un integrante y lo despliega; `/api/health` confirma `be94cf9` en producción.

## 8. Verificación realizada

| Verificación | Resultado |
|---|---|
| Pipeline en Jenkins (build `produccion` #7) | Jest 314 de 314; Vitest 2 archivos; Playwright 13 de 13; seis filtros en verde; ZAP 0 FAIL y 64 aprobadas |
| Seis pruebas ASVS en clon limpio de Git con base nueva | 6 de 6 |
| Validación del `Jenkinsfile` con el linter de Jenkins | «successfully validated» |
| Plantillas de CloudFormation | `cfn-lint` sin hallazgos |
| nginx real con las rutas por slug | slug válido 200; mayúsculas, `-malo`, `1 OR 1=1` y números 404; barra final 301 |
| `despliegue.sh` | simulado (todos los códigos de salida) y ejecutado contra AWS real en cada build de `produccion` |
| Despliegue en producción | `https://carta.academiafightclub.cl/api/health` → `{"estado":"ok","servicio":"backend","ambiente":"prod","version":"076409a"}` |

### Hallazgos de la validación

- La primera corrida e2e en un clon limpio falló: una prueba seguía esperando `/restaurantes/1/carrito`. Se corrigió a `/restaurantes/africa-restobar/carrito`. Es justo el tipo de regresión que la
  pipeline debe frenar.
- `qa` #3 falló por una prueba inestable de `/api/estado` (el nombre aleatorio del contenedor podía contener «db»); se corrigió la prueba en el commit `7563864` y los builds siguientes pasan.
- `produccion` #2 se ejecutó sin Dependency-Check por falta de la clave de la NVD; se copió la clave y desde #3 corren los seis filtros.

## 9. Limitaciones y riesgos (con honestidad)

- **Permisos de Jenkins en AWS:** usa `LabRole`, el único rol que permite AWS Academy, y es más amplio de lo necesario (no se pueden crear roles IAM en el laboratorio). `despliegue.sh` solo llama a
  `sts:GetCallerIdentity`, `cloudformation:DescribeStacks` y `cloudformation:UpdateStack` sobre el stack `carta-digital`. En una cuenta real se usaría un rol propio con esas tres acciones más
  `iam:PassRole` hacia un **rol de servicio de CloudFormation**, de modo que Jenkins no tendría permisos directos sobre EC2 ni sobre la base.
- **Certificado del origen:** el balanceador usa un certificado autofirmado importado a ACM; Cloudflare («Full») cifra el tramo hasta AWS pero no valida ese certificado. Con un dominio propio y un certificado de ACM se activaría «Full (strict)».
- Jenkins corre como root con `docker.sock` montado (aceptable en laboratorio; en un entorno real, agentes aislados).
- Jenkins queda alcanzable por internet a través de Cloudflare mientras el acceso esté abierto; su login es la barrera. Se cierra con `infra/aws/jenkins-acceso.sh cerrar` (con el acceso cerrado,
  GitHub Actions no llega a Jenkins y queda en rojo).
- **No se probó** la conmutación por error de RDS (`--force-failover`) ni la vuelta a una versión anterior en este ambiente (la guía documenta el procedimiento); la pauta los marca como opcionales.
- Las ejecuciones #18 y #19 se hicieron en un Jenkins local, ya retirado; su evidencia queda como texto y capturas. Desde el 30/11 todo corre en el Jenkins de AWS, con enlaces abiertos.
- **Cierre de la evaluación (credenciales):** las cuentas de demostración de la aplicación, las claves de Jenkins, la contraseña de aplicación del correo y los secrets de GitHub se rotan o se eliminan al terminar; la clave de la cuenta `savka` de Jenkins se entrega por un canal privado.
- Al terminar la evaluación hay que destruir la aplicación, la base y Jenkins (`destruir.sh`, `jenkins-destruir.sh`) para no consumir crédito, y quitar los registros `carta` y `jenkins` de Cloudflare.
