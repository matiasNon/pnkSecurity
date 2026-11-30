# Estado y pendientes de la Eva 4 (actualizado el 30/11/2026, 03:50)

**Traspaso completo de la sesión: [`docs/TRASPASO_30NOV.md`](TRASPASO_30NOV.md).** Requisitos: `Evaluacion_Programacion_Segura_AWS.pdf` (Desktop). Plazo: entrega lunes 30/11 o lunes 7/12; examen 14/12; del 13 al 18/12 el profesor está en defensas de tesis.

## 1. Qué se está haciendo ahora

Se **migró el ambiente a la cuenta AWS Academy de Matías** (la de Savka se quedó sin crédito) y se hacen las dos ejecuciones de Jenkins de la rúbrica.

- **Cuenta:** AWS Academy `voclabs`, región `us-east-1`. Stacks: `carta-digital-datos` (RDS, EFS, secretos) y `carta-digital` (ALB + 2 ASG). El stack apunta a la rama `produccion`.
- **Dirección:** `https://carta.academiafightclub.cl` (Cloudflare, CNAME `carta` → `carta-digital-alb-182859025.us-east-1.elb.amazonaws.com`, proxy naranja, SSL «Full»).
- **Jenkins:** local en Docker (`http://localhost:8081`, usuario `admin`, clave en `~/.pnk_jenkins_pass`; cuenta `savka`, clave en `~/.pnk_jenkins_savka`). Lee `matiasNon/pnkSecurity` de GitHub. Las credenciales de AWS de Jenkins son las de esta cuenta (caducan con la sesión del laboratorio, unas 4 h).
- **Las dos ejecuciones (rama `produccion`, mismas reglas):**

| Build | Commit | Resultado | Motivo |
|---|---|---|---|
| #16 | `37bf509` (A: agrega lodash 4.17.15) | FALLO de definición | Error mío en el `Jenkinsfile` (`submitter` con variable); no es un bloqueo de seguridad |
| #17 | `1497ebe` (arreglo del Jenkinsfile) | FALLO en Vitest | `frontend/src/pruebas/setup.js` nunca se subió: lo ocultaba la regla local `pruebas/` de `.git/info/exclude` |
| **#18** | `1f99a29` (agrega setup.js; lodash sigue) | **BLOQUEADO por seguridad** | npm audit + OSV (3 con CVSS ≥ 7), OWASP Dependency-Check (código 15) y Trivy (lodash HIGH y nginx CRITICAL). No pidió aprobación ni desplegó. Evidencia: `docs/evidencias/jenkins/produccion-18-bloqueo.md` |
| **#19** | `be94cf9` (B: quita lodash y actualiza nginx a 1.30.8) | **SUCCESS**: todos los filtros en verde, **aprobado por `admin`**, desplegado sin corte | `/api/health` por Cloudflare → `version: be94cf9` (5/5). 4 instancias sanas en us-east-1a y 1b. Evidencia: `docs/evidencias/jenkins/produccion-19-correccion.md` |

Hallazgo adicional que apareció en el #18: la imagen del frontend traía nginx 1.30.6 con CVE críticos. Se corrigió en `frontend/Dockerfile` (quitar `nginx-module-*` sin uso y `apk add --upgrade nginx`, antes de copiar la interfaz porque la actualización reemplaza `index.html`). Verificado: rutas 200, usuario 101, Trivy sin hallazgos.

## 2. Hecho y verificado

| Requisito | Estado | Evidencia |
|---|---|---|
| React + Node.js, recorrido hasta la BD | Hecho | `frontend/src`, `docs/INFORME_EVA4.md` §5.1; Vitest 33, Jest 313, Playwright 13 (clon limpio) |
| RDS PostgreSQL **Multi-AZ**, privada, cifrada, 5432 solo desde el SG del backend | Hecho en AWS | `docs/evidencias/aws/rds-multiaz.md` (primaria 1a, réplica 1b, `PubliclyAccessible: false`, respaldo 7 días) |
| ≥ 2 instancias en 2 AZ con ruta de salud | Hecho en AWS | 2 frontend + 2 backend sanos; `/salud` y `/api/health` |
| Cloudflare como DNS/HTTPS | Hecho | `carta.academiafightclub.cl` responde 200 con la versión desplegada |
| Continuidad al retirar un destino (por el dominio) | Hecho en AWS | `docs/evidencias/aws/continuidad.md`: 54 solicitudes, 0 errores, 0 s de interrupción (CSV incluido) |
| Repositorio, pipeline, umbrales, aprobación manual | Hecho | `Jenkinsfile`, `docs/JENKINS.md`; builds #18 (bloqueo) y #19 (paso) |
| Script de despliegue versionado (ambiente + versión, verificación, código de error) | Hecho y probado en AWS | `infra/aws/despliegue.sh` en el build #19: reemplazo escalonado y `servicio ACTIVO … version=be94cf9` |
| Seis pruebas ASVS con ficha | Hecho | `tests/funcionales/rubrica-asvs.test.js` (6/6), `docs/PRUEBAS_ASVS.md` |
| Informe técnico PDF con diagrama + guía reproducible | Hecho (falta regenerar con resultados finales) | `docs/INFORME_TECNICO_EVA4.pdf`, `docs/diagrama-arquitectura.svg`, `docs/GUIA_REPRODUCIBLE.md` |
| Credenciales fuera de Git/paquete React | Hecho (revisión de logs reales pendiente, ver 3.6) | grep de secretos sobre `dist`, Gitleaks en verde en el #19 |

## 3. Falta (en este orden)

1. ~~Terminar el build #19 y comprobar la versión por Cloudflare~~ — **hecho** (`be94cf9`).
2. ~~Completar la tabla de `docs/PRUEBAS_ASVS.md`~~ — **hecho** (hashes, builds, aprobación y las ejecuciones previas que no cuentan).
3. ~~Etiquetar la versión buena~~ — **hecho** localmente (`git tag v1.0.0 be94cf9`); falta subir la etiqueta. Opcional: ensayar el rollback de la guía (§9).
4. **Subir a GitHub** `carta-digital-node` (commits y etiqueta `v1.0.0`) y decidir si se pone `qa` al día.
5. **Actualizar el informe técnico y la guía** con lo aprendido (cuenta usada, `apk upgrade` de nginx, errores de Git Bash en Windows con `openssl`/`aws` y rutas `/tmp`) y **regenerar el PDF** (`python scripts/generar-informe-pdf.py`).
6. **Revisar que no haya credenciales en los registros reales** (consola de los builds #18 y #19 y `reports/`).
7. **Opcional:** conmutación por error de RDS (`aws rds reboot-db-instance --db-instance-identifier carta-digital-bd --force-failover`) y capturas de la consola de AWS.

## 4. Pendientes operativos y de seguridad

- **Rotar credenciales expuestas** (todas aparecieron en el chat o en logs): clave de Jenkins `admin`, claves de los administradores de la app (en la salida de `desplegar.sh` y en Secrets Manager), credenciales AWS del laboratorio (caducan solas) y `/tmp/opcion6.txt`.
- **Costos:** Multi-AZ y las instancias consumen crédito mientras estén encendidas. Al terminar la evaluación: `bash infra/aws/destruir.sh` (borra la aplicación, no la base) y, si ya no se necesita, el stack `carta-digital-datos` a mano. Borrar después el CNAME `carta` (`docs/REVERTIR_CAMBIOS_16NOV.md`).
- **Sesión del laboratorio:** las credenciales de esta cuenta caducan (~4 h desde que se copiaron). Para un redespliegue o una nueva corrida hay que copiar otras y volver a guardarlas en `~/.aws/credentials` y en Jenkins (`scripts/jenkins-aws.sh`).
- **Cuentas de Jenkins `matias` y `savka`** (la antigua `admin` se eliminó): entregar a Savka su clave por un canal privado.
- **Limpieza de ramas** (confirmar antes de borrar en GitHub): locales `entrega-completa-local`, `respaldo-pre-consolidacion` y `respaldo-mejoras-anterior` tienen commits que no están en otra rama; `origin/front-back-separados` no tiene commits propios pero la mencionan el manual de Savka y `desplegar.sh`. `qa` y `produccion` se conservan. `qa` sigue en un commit viejo (`bdbb121`) y puede ponerse al día cuando se decida.
- La carta «Carta de prueba (persistencia)» estaba en la base del stack de Savka; la base nueva está vacía, así que ya no aplica.
- Archivos sueltos en el repo principal (fotos, .docx, `runbook.sh`) son de Matías.

## 5. Lecciones de hoy (para el informe)

- Una prueba de seguridad puede fallar por la razón equivocada: se verificó en cada build **qué** etapa falló y por qué (#16 y #17 no valen como bloqueo).
- El filtro de imágenes (Trivy) encontró un problema real y no relacionado (nginx); el pipeline hizo su trabajo y se corrigió en B.
- `.git/info/exclude` es local: un archivo ignorado ahí no llega a GitHub ni a Jenkins aunque funcione en el equipo. La validación en clon limpio debe incluir **todas** las pruebas (Vitest incluido).
- El linter de Jenkins no detecta errores de evaluación (`submitter` con variable); solo una ejecución real los muestra.
