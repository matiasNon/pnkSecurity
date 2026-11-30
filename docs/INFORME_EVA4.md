# Informe técnico — 4.ª evaluación: integración con Jenkins

Proyecto **pnkSecurity** (carta digital) · INACAP La Serena · Matías Nonque y Savka Carvajal · noviembre 2026

## 1. Resumen

La carta digital se construye, prueba, analiza y despliega mediante una pipeline de Jenkins. Un cambio llega a producción **solo si**
(1) pasan el lint, el SAST y las pruebas automáticas, (2) pasan todos los filtros de seguridad (OWASP / MITRE) y (3) **un integrante del equipo lo aprueba**.
El despliegue lo ejecuta un script versionado en Git que recibe el ambiente y la versión, comprueba que el servicio quede activo y que corra el commit esperado.
Si cualquier etapa falla, el build termina en rojo y producción conserva la versión anterior.

## 2. Arquitectura

```
GitHub (ramas carta-digital-node, qa, produccion)
        │
        ▼
Jenkins (Docker) ── Jenkinsfile ──►  Desarrollo → QA → Filtro de seguridad → Aprobación → Despliegue
                                                                                              │ despliegue.sh <ambiente> <version>
                                                                                              ▼
Cloudflare (CNAME, HTTPS) → ALB → 2 ASG (frontend nginx / backend Node) → RDS PostgreSQL 17 (stack de datos aparte) + EFS + Secrets Manager
```

Detalle de cada pieza y de los comandos: `docs/GUIA_REPRODUCIBLE.md`. Detalle de la pipeline: `docs/JENKINS.md`.

## 3. Cumplimiento de lo pedido

| Requisito de la evaluación | Qué se hizo | Dónde |
|---|---|---|
| Pipeline Desarrollo → QA → seguridad → producción | Job multibranch; una pipeline por rama; producción solo desde `produccion` | `Jenkinsfile`, `jenkins/casc.yaml` |
| Filtros OWASP y MITRE | Dependency-Check (NVD/CVE/CWE), OSV, npm audit, Trivy, ZAP, Gitleaks, deprecadas | `docs/JENKINS.md`, `security/` |
| Si una etapa falla, no se despliega | Cada filtro termina el build en rojo; «Aprobación» y «Despliegue» quedan *skipped* | build `qa` #8 y #10, `produccion` rechazos (lodash) |
| Despliegue automático a producción | Tras la aprobación, `despliegue.sh produccion produccion` | `infra/aws/despliegue.sh` |
| **Aprobación manual de un integrante** | Etapa `input` con `submitter matias,savka`; registra quién aprobó; caduca a los 20 min | `Jenkinsfile`, `reports/aprobacion.txt` |
| **Script con ambiente + versión, que comprueba el servicio** | `despliegue.sh <ambiente> <version>` con códigos de salida 0–4 y verificación de `/api/health` | sección 4 |
| **Versión desplegada visible** | `GET /api/health` → `ambiente` y `version` (commit) | `src/app.js`, `docker-compose.aws.yml` |
| **URL sin ID numérico** | `/restaurantes/africa-restobar`; el número da 404; slug validado con regex | sección 5 |
| Reglas de negocio con pruebas | comentario vacío / > 1000, precio negativo, nombre vacío, bloqueo de login, dos cuentas del mismo rol | `docs/JENKINS.md`, `tests/` |
| Alta disponibilidad | 2 ASG en 2 zonas, ALB con health checks, reemplazo escalonado de instancias, RDS **Multi-AZ** privada y cifrada, con respaldos de 7 días | sección 6 y 10 |
| Identidad de Jenkins, permisos y entrega de credenciales | Jenkins en AWS: **rol de la instancia** (`LabInstanceProfile` → `LabRole`), sin claves de AWS guardadas; secretos de la aplicación a Node.js vía Secrets Manager; ninguna clave en Git, en el paquete React ni en los registros (ver sección 11) | `docs/JENKINS_AWS.md`, `docs/JENKINS.md` |
| Documentación reproducible | guía paso a paso con prerrequisitos y recursos previos | `docs/GUIA_REPRODUCIBLE.md` |

## 4. Script de despliegue

`bash infra/aws/despliegue.sh <produccion|pruebas> <version> [capas]`

| Código | Significado |
|---|---|
| 0 | desplegado y verificado |
| 1 | argumentos no válidos |
| 2 | falta un recurso previo (credenciales, stack, stack de datos, salidas) |
| 3 | falló el despliegue |
| 4 | el servicio no está activo o corre otra versión |

**Prueba del script.** Se simuló con un `aws` y un `curl` falsos para recorrer todos los caminos sin tocar AWS: argumentos inválidos (1), sin credenciales (2), sin stack (2),
servicio sano y versión correcta (0), versión distinta de la esperada (4), cambio de versión (una sola llamada a `update-stack`). No emite ningún comando de borrado.
**Probado contra AWS real el 30/11/2026:** lo ejecutó la pipeline en el build #19 de `produccion` (reemplazo escalonado de las 4 instancias y comprobación final
`servicio ACTIVO | backend informa ambiente=prod version=be94cf9 | frontend /salud=200`). Ver sección 10.

## 5. Identificación del restaurante por nombre (slug)

- Antes: `/restaurantes/1`, `/api/restaurantes/1/carta` — ids consecutivos que permiten recorrer todos los restaurantes (IDOR/enumeración).
- Ahora: el slug es el nombre en minúsculas y sin acentos (`Afríca Restobar` → `africa-restobar`). Se valida con `^[a-z0-9]+(-[a-z0-9]+)*$` (máx. 80) **antes** de consultar la base;
  si no coincide con un restaurante existente responde 404 con el mismo mensaje. Los ids numéricos ya no aparecen en las URLs ni en las respuestas públicas.
- No cambia el esquema de la base de datos (que es persistente): el slug se calcula del nombre. Crear un restaurante cuyo nombre produzca un slug repetido se rechaza (409).
- Los ids siguen existiendo internamente y en las rutas autenticadas del panel, donde cada consulta además se restringe al restaurante de la cuenta (pruebas: dos cuentas del mismo rol no ven datos ajenos).
- nginx solo enruta slugs válidos; las URLs antiguas con id dan 404.

## 5.1 Arquitectura React + Node.js

- **Interfaz React** (`frontend/src`): React 19, react-router 7, compilada con Vite 8; dependencias con **versión exacta** en `frontend/package.json` y `package-lock.json`. nginx sirve solo los archivos compilados (CSP estricta: sin scripts ni estilos en línea).
- **API Node.js** (`src/`): Express; valida (zod) y autoriza (sesión, rol y restaurante de la cuenta) **en el servidor**; la interfaz solo muestra.
- **Recorrido de una operación** (comentar en una carta): `Carta.jsx` (`Comentarios`) → `POST /api/restaurantes/:slug/comentarios` con cookie de sesión y token CSRF → `src/controllers/comentario.js` (sesión, CSRF, largo 1–1000, límite por usuario) → consulta parametrizada en `src/models` → tabla `comentarios` en **RDS PostgreSQL** (datos de la operación).
- **Seguridad en React:** todo dato de la API se pinta como texto (React escapa); `dangerouslySetInnerHTML` está prohibido por ESLint (`react/no-danger`) y por una prueba Jest; el paquete compilado se revisa en la pipeline para que no contenga claves.
- **Pruebas del frontend:** Vitest + Testing Library (`frontend/src/**/*.test.*`) en la etapa «QA: interfaz React» de Jenkins, más los 13 e2e de Playwright sobre la interfaz compilada.

## 6. Disponibilidad y respaldo

- **Aplicación:** 2 instancias de frontend y 2 de backend en dos zonas; el balanceador solo envía tráfico a destinos sanos. Si una instancia falla o se retira del grupo, el servicio sigue y el Auto Scaling la repone.
- **Actualizaciones:** `actualizar.sh` reemplaza las instancias de a una y espera que la nueva esté sana antes de seguir.
- **Base de datos:** RDS en un stack aparte; borrar y volver a desplegar la aplicación no la toca (demostrado el 16/11: misma RDS, datos intactos). Se agregaron:
  respaldos automáticos de **7 días** (antes 1), **instantánea final** si el stack de datos se borra (`DeletionPolicy: Snapshot`) y **Multi-AZ activo**
  (`MULTI_AZ=true bash infra/aws/actualizar-datos.sh`): primaria en us-east-1a y réplica síncrona en us-east-1b, con conmutación automática. Es obligatoria para el despliegue
  evaluado; duplica el costo de la base, por eso al terminar la evaluación se destruye la aplicación (`destruir.sh`). Evidencia en la sección 10.
- **Límite conocido:** el laboratorio de AWS Academy tiene una sola cuenta y credenciales temporales; no se puede probar un permiso IAM dedicado para Jenkins.

## 7. Verificación realizada

| Verificación | Resultado |
|---|---|
| Jest + Supertest (311 pruebas) en el repositorio de trabajo | 305 pasan; las 6 que fallan son de integridad de scripts (SRI) y dependen de los saltos de línea de Windows |
| Clon limpio de Git (sin saltos de línea de Windows) con BD nueva, ambiente QA igual al de Jenkins | **Jest: 311 de 311 pasan** (incluye las pruebas de integridad SRI). **Playwright: 13 de 13 pasan** |
| Validación del `Jenkinsfile` con el linter de Jenkins | «successfully validated» |
| Plantillas de CloudFormation | `cfn-lint` sin hallazgos |
| nginx real con las nuevas rutas | slug válido 200; mayúsculas, `-malo`, `1 OR 1=1` y números 404; barra final 301 |
| `despliegue.sh` | simulado (sección 4) y **ejecutado contra AWS real** por la pipeline (build #19, sección 10) |

## 8. Hallazgo de la validación

La primera corrida e2e en el clon limpio falló: una prueba seguía esperando la URL `/restaurantes/1/carrito`. Se corrigió a `/restaurantes/africa-restobar/carrito`
y la segunda corrida pasó completa (13/13). Es justo el tipo de regresión que la pipeline debe frenar antes de producción. Además, el `/api/health` del ambiente QA informa
`"ambiente":"qa"`; la versión sale como `desconocida` porque en QA local no se define `APP_VERSION` (en AWS la fija cada instancia con el commit).

## 9. Pendientes y riesgos honestos

- Rotar las credenciales que quedaron expuestas durante el desarrollo (contraseña de Jenkins, claves de los administradores de la aplicación, credenciales temporales de AWS).
- Entregar a Savka la clave de su cuenta de Jenkins (`savka`) por un canal privado.
- Jenkins corre como root con `docker.sock` montado (aceptable en laboratorio; en un entorno real, agentes aislados).
- La demostración de continuidad se hizo con la sonda de `scripts/continuidad.sh` (1 solicitud por segundo, 54 solicitudes); no se probó la conmutación por error de RDS (`--force-failover`).
- Las ejecuciones #18 y #19 se hicieron en el Jenkins local (`localhost:8081`, que un tercero no puede abrir): su evidencia se adjunta como texto (etapas y consola completa)
  en `docs/evidencias/jenkins/`. Desde el 30/11 la pipeline corre en el **Jenkins en AWS**, cuyas ejecuciones sí tienen enlace público (sección 11).
- **Permisos de Jenkins en AWS:** usa `LabRole`, el único rol que permite AWS Academy, y es más amplio de lo necesario (no se pueden crear roles IAM en el laboratorio).
  `despliegue.sh` solo llama a `sts:GetCallerIdentity`, `cloudformation:DescribeStacks` y `cloudformation:UpdateStack` sobre el stack `carta-digital`. En una cuenta real
  se usaría un rol propio con esas tres acciones más `iam:PassRole` hacia un **rol de servicio de CloudFormation** que tenga los permisos sobre la plantilla de lanzamiento
  y los grupos de Auto Scaling; así Jenkins no tendría permisos directos sobre EC2 ni sobre la base.
- Jenkins en AWS queda alcanzable por internet a través de Cloudflare mientras el acceso esté abierto; su login es la barrera. Se cierra con `infra/aws/jenkins-acceso.sh cerrar`.
- Al terminar la evaluación hay que destruir la aplicación y la base para no consumir crédito, y quitar el CNAME `carta` de Cloudflare.

## 10. Resultados en AWS (30/11/2026)

El ambiente se recreó desde cero en la cuenta AWS Academy de Matías (la de Savka se quedó sin crédito) con `infra/aws/desplegar.sh`: **14 minutos**, dos stacks de CloudFormation
(`carta-digital-datos` y `carta-digital`). Se accede por Cloudflare: `https://carta.academiafightclub.cl` (CNAME al balanceador, proxy activo, SSL «Full»).

**Base de datos (RDS PostgreSQL 17.9)** — `docs/evidencias/aws/rds-multiaz.md`:
`MultiAZ: true` (primaria us-east-1a, réplica us-east-1b), `PubliclyAccessible: false`, cifrada, respaldos de 7 días. El Security Group de la base solo permite el puerto 5432
desde el Security Group del backend (sin rangos de IP).

**Alta disponibilidad** — 2 instancias de frontend y 2 de backend en us-east-1a y us-east-1b, todas `healthy`. Demostración de continuidad por el dominio
(`docs/evidencias/aws/continuidad.md`): se retiró un destino del balanceador durante 42 s con una sonda activa; **54 solicitudes, 0 errores, 0 s de interrupción**, versión constante.

**Dos ejecuciones de la pipeline sobre `produccion` con las mismas reglas** (trazabilidad completa en `docs/PRUEBAS_ASVS.md`):

| Ejecución | Commit | Resultado | Evidencia |
|---|---|---|---|
| #18 — bloqueo | `1f99a29` (con `lodash` 4.17.15) | FAILURE: npm audit + OSV (3 con CVSS ≥ 7), OWASP Dependency-Check y Trivy; «Aprobación» y «Despliegue» no se ejecutaron | `docs/evidencias/jenkins/produccion-18-bloqueo.md` y `produccion-18-consola.txt` |
| #19 — corrección | `be94cf9` (sin lodash; nginx 1.30.8) | SUCCESS: todos los filtros, aprobación de la cuenta `admin` (después renombrada a `matias`), despliegue escalonado sin corte; `/api/health` → `version: be94cf9` | `docs/evidencias/jenkins/produccion-19-correccion.md` y `produccion-19-consola.txt` |

Los builds #16 y #17 fallaron antes de llegar a los filtros de seguridad por errores propios (definición del `Jenkinsfile` y un archivo de pruebas sin subir) y no cuentan como el bloqueo.
El bloqueo destapó además CVE críticos de nginx en la imagen del frontend (no relacionados con lodash), que se corrigieron en el mismo commit de corrección.

## 11. Jenkins en AWS (pipeline oficial desde el 30/11/2026)

La pipeline se trasladó a un **Jenkins en AWS**, con el mismo `Jenkinsfile`, los mismos plugins y la misma configuración (Configuration as Code) que el local, y las mismas
cuentas aprobadoras (`matias` y `savka`). Se crea con `infra/aws/jenkins-crear.sh` (stack `carta-jenkins`, una EC2 `t3.large` con disco cifrado). El Jenkins local quedó con
el job desactivado y luego se retiró (contenedor detenido); el historial de #18 y #19 queda como evidencia en `docs/evidencias/jenkins/` y en las capturas.

**Dirección:** `https://jenkins.academiafightclub.cl` (registro A en Cloudflare con proxy hacia la IP fija; Cloudflare presenta un certificado válido y el tramo hasta la
instancia también va cifrado). El Security Group solo abre el 443 a los rangos oficiales de Cloudflare y a IP concretas (`infra/aws/jenkins-acceso.sh`); SSH y el puerto 8080
de Jenkins no se publican nunca.

**Identidad y credenciales**
- **AWS:** la instancia usa el perfil `LabInstanceProfile` (rol `LabRole`) por IMDSv2. Jenkins **no guarda ninguna clave de AWS**: el contenedor del AWS CLI del despliegue toma
  las credenciales temporales del rol. Comprobado: `aws sts get-caller-identity` → `assumed-role/LabRole/i-…`. Límite: ver sección 9.
- **Cuentas de Jenkins:** las claves de `matias` y `savka` las genera AWS Secrets Manager al crear el stack; no pasan por Git ni por el user-data.
- **Secretos de la aplicación (Node.js):** la base y la sesión se leen de Secrets Manager en el arranque de cada instancia del backend (rol de la instancia); no están en Git,
  ni en el paquete React (la pipeline lo verifica con `grep` sobre `frontend/dist`), ni en los registros del pipeline (revisados: las consolas archivadas no contienen claves).
- **Correo y GitHub:** la clave del correo remitente queda solo dentro de Jenkins (configurada una vez con `infra/aws/jenkins-correo.sh`); el token que usa GitHub Actions para
  consultar Jenkins está guardado como *secret* del repositorio.

**Ejecuciones en el Jenkins de AWS** (evidencia: `docs/evidencias/jenkins-aws/`, etapas y consola completa de cada una)

| Ejecución | Commit | Resultado | Qué muestra |
|---|---|---|---|
| [`qa` #1](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/1/) | `bdbb121` | FAILURE | **Bloqueo**: Trivy detectó CVE críticos y altos de nginx 1.30.6 en la imagen del frontend (rama `qa` desactualizada). |
| [`qa` #2](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/2/) | `83c6df8` | SUCCESS | **Corrección**: con la imagen actualizada (nginx 1.30.8) pasan todas las pruebas y filtros. |
| [`produccion` #3](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/3/) | `83c6df8` | SUCCESS | Primer despliegue desde AWS: seis filtros (incluido Dependency-Check), **aprobado por `matias`**, despliegue escalonado con el rol de la instancia. |
| [`produccion` #5](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/5/) | `f03b3da` | SUCCESS | Ciclo completo con avisos por correo y GitHub Actions; aprobado por `matias`; `/api/health` → `version: f03b3da`. |

**Avisos y visibilidad**
- **Correo:** el pipeline avisa cuando un despliegue espera aprobación (con botón para aprobar o rechazar y hora límite), cuando alguien lo aprueba (y quién) y el resultado final de
  cada build (desplegado, bloqueado o rechazado), con una tabla de los controles de seguridad y sus hallazgos. El destinatario se guarda dentro de Jenkins, no en el repositorio.
- **GitHub Actions:** `.github/workflows/jenkins.yml` se ejecuta en cada push a `qa` o `produccion`, pide a Jenkins que procese el commit, espera el resultado (incluida la
  aprobación humana) y lo muestra en la pestaña *Actions* con el enlace al build y la tabla de etapas. Si Jenkins bloquea, el workflow queda en rojo.

Detalle de operación (crear, abrir/cerrar el acceso, claves, borrar) en `docs/JENKINS_AWS.md`.
