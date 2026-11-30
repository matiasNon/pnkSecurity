# Traspaso de la sesión del 30/11/2026 (para retomar el 1/12)

Documento único con **todo lo que se hizo, por qué, cómo está hoy y cómo seguir**. Complementa `docs/PENDIENTE_EVA4.md` (lista corta de pendientes) y
`docs/INFORME_EVA4.md` (informe técnico). Proyecto pnkSecurity — INACAP La Serena — Programación Segura (CI3064), 4.ª entrega. Equipo: Matías Nonque y Savka Carvajal.
Repositorio: `github.com/matiasNon/pnkSecurity`, rama de trabajo `carta-digital-node`, worktree `C:\Users\matia\Desktop\pnk\carta-digital-node`.

## 1. Resumen en 30 segundos

- La app es **React 19 (Vite) + Node.js/Express + PostgreSQL 17 en AWS** (ALB, 2 ASG en 2 zonas, RDS **Multi-AZ**, EFS, Secrets Manager) detrás de **Cloudflare**, con **Jenkins** local que prueba, filtra por seguridad, pide aprobación y despliega.
- Hoy se recreó **todo el ambiente en la cuenta AWS Academy de Matías** (la de Savka se quedó sin crédito), se activó Multi-AZ y se hicieron las **dos ejecuciones de Jenkins** de la rúbrica: **#18 bloqueada** (`1f99a29`) y **#19 aprobada y desplegada** (`be94cf9`).
- Verificado desde fuera: `https://carta.academiafightclub.cl/api/health` → `version: be94cf9`. Informe PDF con diagrama y evidencias generado y subido a GitHub (rama `carta-digital-node`, commit `614bb31`, etiqueta `v1.0.0`).
- **Mañana:** el laboratorio se apaga. Hay que renovar credenciales, comprobar que el ambiente sigue sano, y terminar los pendientes de la sección 7.

## 2. Línea de tiempo de las decisiones importantes

1. **React.** Antes se decidió *no* migrar (otros equipos tampoco). Se revocó el 30/11: la rúbrica oficial (`C:\Users\matia\Desktop\Evaluacion_Programacion_Segura_AWS.pdf`) exige «React + Node.js». Se migró el frontend completo (`frontend/`), se borraron las páginas HTML antiguas y se fusionó la rama `react-migracion` en `carta-digital-node`.
2. **URL sin ID numérico:** `/restaurantes/africa-restobar` (slug validado con regex; los números dan 404). `/api/health` informa `ambiente` y `version` (commit).
3. **Aprobación humana** en Jenkins (etapa `input`, cuentas `admin` y `savka`) antes del despliegue a `produccion`.
4. **Despliegue versionado:** `infra/aws/despliegue.sh <produccion|pruebas> <version>` con códigos de salida 0–4 y verificación del servicio y de la versión.
5. **Cuenta de AWS:** se usa la de Matías (AWS Academy, rol `voclabs`, región `us-east-1`, cuenta `370358396578`). El stack de Savka sigue existiendo en la cuenta de ella, pero **ya no se usa**; el CNAME de Cloudflare se cambió al balanceador nuevo.
6. **Multi-AZ de RDS: obligatorio** (la rúbrica lo exige), activado con `MULTI_AZ=true bash infra/aws/actualizar-datos.sh`.
7. **Rama del stack:** el stack apunta a `Rama=produccion` (para que Jenkins despliegue lo que sale de `produccion`).

## 3. Estado actual de AWS (hasta que se apague el laboratorio)

| Recurso | Detalle |
|---|---|
| Stacks CloudFormation | `carta-digital-datos` (RDS, EFS, secretos; persistente) y `carta-digital` (ALB + 2 ASG) — ambos `CREATE_COMPLETE` |
| Balanceador | `carta-digital-alb-182859025.us-east-1.elb.amazonaws.com` (certificado autofirmado en ACM; con Cloudflare en modo «Full» el visitante ve el de Cloudflare) |
| Dominio | `https://carta.academiafightclub.cl` → CNAME `carta` al balanceador, proxy naranja |
| RDS | `carta-digital-bd`, PostgreSQL 17.9, Multi-AZ (1a primaria, 1b réplica), privada, cifrada, respaldos 7 días; SG: 5432 solo desde el SG del backend |
| Instancias | 2 frontend + 2 backend, `t3.micro`, en us-east-1a y us-east-1b, todas `healthy` |
| Versión | `be94cf9` (rama `produccion`) |
| Recursos ajenos | En la cuenta existe `florasense-db` (RDS) y otro stack del propio laboratorio: **no son de este proyecto, no tocar** |

**Observado al cerrar la sesión (30/11, ~04:00):** el token de AWS dio `ExpiredToken` y `https://carta.academiafightclub.cl/api/health` y el ALB directo respondieron **502**
(el balanceador sigue arriba pero sin destinos sanos). Es el comportamiento esperado al terminar el laboratorio, no un fallo del despliegue; el último estado sano verificado fue `version: be94cf9`
con 4 destinos `healthy`.

**Qué pasa al apagar el laboratorio (el resto, a verificar mañana):** las credenciales temporales caducan y, según el comportamiento de AWS Academy, las instancias EC2 pueden quedar detenidas
y la RDS puede detenerse. El Auto Scaling repone las instancias; el balanceador y el DNS no cambian. Ver el procedimiento de retomada en la sección 6.

## 3b. Jenkins en AWS (creado el 30/11, además del local)

- Stack `carta-jenkins`: EC2 `t3.large`, IP fija `35.172.245.51`, `https://35.172.245.51/` (certificado autofirmado). Cuentas **`matias` y `savka`** (claves en Secrets Manager: `bash infra/aws/jenkins-acceso.sh clave matias`).
- Despliega con el **rol del laboratorio** (sin claves guardadas; probado). Documentación: `docs/JENKINS_AWS.md`; scripts `infra/aws/jenkins-crear.sh`, `jenkins-acceso.sh`, `jenkins-destruir.sh`.
- **El puerto 443 está abierto SOLO a la IP del PC de Matías (/32)**. Cerrar con `bash infra/aws/jenkins-acceso.sh cerrar`; para mostrárselo al profesor: `abrir <su-IP>/32`.
- Al crearse, indexó el repositorio y **empezó a construir `qa` y `produccion` por su cuenta** (sin historial heredado). El build de `produccion` quedará esperando aprobación y se aborta a los 20 min si nadie aprueba; con el `Jenkinsfile` actual de `produccion` (`admin,savka`) solo `savka` puede aprobar. Usar **un solo Jenkins a la vez** para desplegar.
- Costo: unos centavos por hora. Borrar con `bash infra/aws/jenkins-destruir.sh` al terminar la evaluación.

## 4. Las ejecuciones de Jenkins (rama `produccion`)

| Build | Commit | Resultado | Motivo |
|---|---|---|---|
| #16 | `37bf509` (A: agrega `lodash` 4.17.15) | FALLO de definición | Error mío en el `Jenkinsfile`: `submitter "${APROBADORES}"` no puede usar una variable de `environment` |
| #17 | `1497ebe` | FALLO en Vitest | `frontend/src/pruebas/setup.js` nunca se subió: la regla local `pruebas/` de `.git/info/exclude` lo ocultaba |
| **#18** | `1f99a29` | **BLOQUEADO** | npm audit + OSV (3 con CVSS ≥ 7), OWASP Dependency-Check (código 15) y Trivy (lodash HIGH + nginx 1.30.6 CRITICAL). «Aprobación» y «Despliegue» no se ejecutaron |
| **#19** | `be94cf9` (B) | **SUCCESS** | Todos los filtros en verde, aprobado por `admin`, reemplazo escalonado de 4 instancias sin corte, `servicio ACTIVO … version=be94cf9` |

Solo **#18 y #19** son el par «bloqueo / corrección» de la rúbrica; #16 y #17 fallaron antes de los filtros y se documentan con honestidad.
Hallazgo extra: la imagen del frontend traía nginx vulnerable. Arreglo en `frontend/Dockerfile`: quitar los `nginx-module-*` sin uso (impedían actualizar), `apk add --upgrade nginx` (→ 1.30.8) y ejecutar el `apk` **antes** de copiar la interfaz (la actualización reemplaza `index.html`).

Evidencia (en el repo): `docs/evidencias/jenkins/produccion-18-bloqueo.md`, `produccion-18-consola.txt`, `produccion-19-correccion.md`, `produccion-19-consola.txt`; trazabilidad en `docs/PRUEBAS_ASVS.md`.

## 5. Evidencia ya generada

| Qué | Dónde |
|---|---|
| RDS Multi-AZ, privada, cifrada; regla del puerto 5432 | `docs/evidencias/aws/rds-multiaz.md` |
| Continuidad por Cloudflare (54 solicitudes, 0 errores, retirando un destino 42 s) | `docs/evidencias/aws/continuidad.md` + CSV |
| Informe técnico PDF (diagrama + informe + fichas ASVS + guía) | `docs/INFORME_TECNICO_EVA4.pdf` (se regenera con `python scripts/generar-informe-pdf.py`) |
| Diagrama de arquitectura | `docs/diagrama-arquitectura.svg` |
| Guía reproducible (prerrequisitos, ejemplo ficticio, versión, rollback) | `docs/GUIA_REPRODUCIBLE.md` |
| Seis pruebas ASVS con ficha | `tests/funcionales/rubrica-asvs.test.js` y `docs/PRUEBAS_ASVS.md` |
| Pruebas | Vitest 33, Jest 313, Playwright 13 (clon limpio) |

## 6. Cómo retomar mañana (checklist)

1. **Encender el laboratorio** en AWS Academy y copiar el bloque `[default]` de *AWS Details → AWS CLI → Show*.
2. Guardarlo en `C:\Users\matia\.aws\credentials` (o pedírselo a Claude) y comprobar: `aws sts get-caller-identity` (en Git Bash: `export PATH="$PATH:/c/Program Files/Amazon/AWSCLIV2"`).
3. **Estado del ambiente:**
   - `aws cloudformation describe-stacks --query "Stacks[?starts_with(StackName,'carta')].[StackName,StackStatus]" --output text`
   - `aws rds describe-db-instances --db-instance-identifier carta-digital-bd --query "DBInstances[0].[DBInstanceStatus,MultiAZ]"` — si está `stopped`, `aws rds start-db-instance --db-instance-identifier carta-digital-bd`.
   - Salud de destinos: `aws elbv2 describe-target-health --target-group-arn <arn>` (los ARN salen de `carta-digital-tg-front` y `carta-digital-tg-back`).
   - `curl -s https://carta.academiafightclub.cl/api/health` → debe decir `version: be94cf9`.
4. **Si algo no volvió:** `RAMA=produccion bash infra/aws/desplegar.sh` (recrea/actualiza el stack de la aplicación y reutiliza la base de datos). Tarda ~14 min desde cero.
5. **Jenkins** (`docker ps` → `pnk-jenkins`; si no, `bash scripts/jenkins-aws.sh`): `http://localhost:8081`, cuentas **`matias`** (clave en `C:\Users\matia\.pnk_jenkins_pass`) y **`savka`** (clave en `C:\Users\matia\.pnk_jenkins_savka`). La cuenta `admin` se eliminó el 30/11 (se renombró a `matias` y su clave se rotó); el build #19 se aprobó cuando aún se llamaba `admin`.
   Las credenciales de AWS de Jenkins viven en el volumen (`/var/jenkins_home/pnk-secretos/aws_credentials`): hay que renovarlas con las nuevas antes de cualquier despliegue (`scripts/jenkins-aws.sh` lo hace desde el portapapeles).
6. Las claves de los administradores de la app están en **Secrets Manager** (también salieron en la salida de `desplegar.sh`); no se repiten en este documento.

## 7. Qué falta

**Bloqueantes de la entrega**
- [ ] Revisar el informe final con ojos de profesor: abrir `docs/INFORME_TECNICO_EVA4.pdf`, comprobar que se lea el diagrama, las tablas y las fichas.
- [ ] Decidir si se agregan **capturas de pantalla** de Jenkins (etapas de #18 y #19) y de la consola de AWS (RDS Multi-AZ, grupos de destino). La evidencia actual es texto.
- [ ] Rotar credenciales expuestas (ver abajo) **antes** de entregar.

**Recomendados**
- [ ] Probar el rollback de la guía (`docs/GUIA_REPRODUCIBLE.md` §9) con `v1.0.0`.
- [ ] Probar la conmutación por error de RDS (`aws rds reboot-db-instance --db-instance-identifier carta-digital-bd --force-failover`) — opcional en la rúbrica.
- [ ] Poner `qa` al día (sigue en `bdbb121`) o dejarla como está; decidir y avisar a Savka.
- [ ] Revisar con Savka el contenido y la entrega (fechas: lunes 30/11 o lunes 7/12; examen 14/12; el profesor está en defensas de tesis del 13 al 18/12).

**Seguridad y limpieza (necesitan tu OK; Claude no borra nada remoto sin confirmación)**
- [ ] **Rotar:** ~~clave de Jenkins `admin`~~ (hecho el 30/11: ahora es la cuenta `matias` con clave nueva), claves de los administradores de la app (Secrets Manager), credenciales AWS pegadas en el chat (caducan solas) y `/tmp/opcion6.txt`.
- [ ] Entregar a Savka su clave de Jenkins por un canal privado.
- [x] **Limpieza de ramas (hecha el 30/11):** las ramas locales `entrega-completa-local`, `respaldo-pre-consolidacion` y `respaldo-mejoras-anterior` se archivaron como etiquetas locales `archivo/<nombre>` (los commits siguen alcanzables) y se borraron; `qa` y `produccion` locales se pusieron al día con GitHub. **Se dejó** `origin/front-back-separados` (sin commits propios; el manual de Savka y `desplegar.sh` la mencionan): borrarla cuando Savka confirme. `qa` en GitHub sigue en `bdbb121`. Las etiquetas `archivo/*` no se subieron a GitHub.
- [ ] **Al terminar la evaluación:** `bash infra/aws/destruir.sh` (borra la aplicación, no la base) y, si ya no se necesita, el stack `carta-digital-datos` a mano (hay instantánea final); quitar el CNAME `carta` de `academiafightclub.cl` (`docs/REVERTIR_CAMBIOS_16NOV.md`). Multi-AZ duplica el costo de la base mientras exista.
- [ ] Archivos sueltos del repo principal (fotos, .docx, `runbook.sh`) son tuyos para borrar o ignorar.

## 8. Trampas que ya encontramos (para no repetirlas)

| Problema | Solución |
|---|---|
| `git push` se queda colgado sin mensaje | Es el `git credential-manager` esperando un login de GitHub en pantalla. Completar la ventana; empujar en segundo plano (`nohup git push ... &`) |
| `curl` con corchetes en la URL (`tree=builds[...]`) devuelve vacío | Usar `curl -g` |
| `openssl`/`aws` fallan con `/tmp/...` en Git Bash | `desplegar.sh` ya usa `cygpath -m` y `MSYS2_ARG_CONV_EXCL`; no usar `MSYS_NO_PATHCONV=1` con `openssl` |
| `openssl rand` añade `\r` en Windows | Quitarlo con `tr -d '\r\n'` (ya corregido en los scripts de Jenkins) |
| Un archivo existe en el equipo pero no llega a GitHub/Jenkins | Mirar `git status --ignored` y `.git/info/exclude` (ahí está `pruebas/`); añadir con `git add -f` |
| Vitest/Jest pasan «en mi equipo» pero fallan en Jenkins | Validar siempre en **clon limpio** (`git -c core.autocrlf=false clone` con ruta `C:/...`) y correr **todas** las pruebas (Vitest incluido); los CRLF de Windows rompen las pruebas SRI en el worktree |
| El linter de Jenkins dice «validated» y el build igual falla | El linter no evalúa variables en `input`; solo una ejecución real lo muestra |
| El monitor de «último build» termina de inmediato | Puede estar leyendo un build viejo: filtrar por número de build |
| `apk upgrade` no actualiza nginx | Los `nginx-module-*` lo bloquean; hay que desinstalarlos primero (ya en el Dockerfile) |
| La actualización del paquete nginx borra `index.html` | Ejecutar el `apk` antes de `COPY` de la interfaz (ya en el Dockerfile) |
| Contraseñas de Academy en el chat | Caducan con la sesión del laboratorio, pero no repetirlas ni subirlas a ningún lado |

## 9. Mapa del repositorio (lo esencial)

```
frontend/          React 19 + Vite + react-router; nginx/ (default.conf, cabeceras.inc); Dockerfile (targets aws y local)
src/               API Node/Express (models, controllers, middleware, services)
db/migrations/     esquema, datos y seguridad (se aplican al arrancar el backend)
infra/aws/         desplegar.sh, despliegue.sh (versionado), actualizar.sh, actualizar-datos.sh, destruir.sh, plantillas CloudFormation
scripts/           jenkins-aws.sh, menu-evaluacion.sh, continuidad.sh, generar-informe-pdf.py, demos
tests/             funcionales (Jest/Supertest, incluye rubrica-asvs.test.js), e2e (Playwright)
Jenkinsfile        pipeline: lint+SAST → QA (Jest, Vitest+build, Playwright) → filtros (Gitleaks, npm audit+OSV, deprecadas, Dependency-Check, Trivy, ZAP) → aprobación → despliegue
jenkins/casc.yaml  Jenkins as Code (cuentas admin y savka, job multibranch con ramas qa|produccion)
docs/              INFORME_EVA4.md, GUIA_REPRODUCIBLE.md, PRUEBAS_ASVS.md, PENDIENTE_EVA4.md, JENKINS.md, evidencias/, este traspaso
```

## 10. Commits clave de la sesión (rama `carta-digital-node`)

`842b1ea`/`6fa88d0` migración a React, Vitest y etapa de Jenkins · `6155633` pruebas ASVS de la rúbrica · `8aab4e5` informe PDF y diagrama · `f8f72f8` script de continuidad ·
`5a7dde2`/`9b94889` cuenta `savka` en Jenkins · `02c5454` `desplegar.sh` compatible con Git Bash · `9031b74` evidencia de RDS y continuidad · `37bf509` commit A (lodash) ·
`1497ebe` arreglo del Jenkinsfile · `1f99a29` `setup.js` · `be94cf9` **commit B (corrección, `v1.0.0`)** · `4359789` trazabilidad y evidencias · `614bb31` informe al día.
