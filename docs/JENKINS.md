# Pipeline CI/CD con Jenkins (4.ª entrega)

Flujo exigido: **Desarrollo → QA (pruebas con IA) → filtro de seguridad (OWASP / MITRE) → despliegue automático a producción**.
Si una etapa falla, la pipeline **rechaza el despliegue** (producción sigue con la versión anterior) y deja el detalle en el informe.

```
Preparar ─► Desarrollo (eslint + SAST) ─► QA ambiente efímero ─► Jest/Supertest (186) ─► Playwright e2e (10)
        ─► Filtro de seguridad (en paralelo) ─► Aprobación de un integrante ─► Despliegue a producción (solo si TODO es verde)
              ├─ Gitleaks            secretos en el repositorio
              ├─ npm audit + OSV     librerías con CVE alto/crítico o deprecadas (CVSS ≥ 7 bloquea)
              ├─ Librerías deprecadas  rechaza si una dependencia de producción está deprecated en npm
              ├─ OWASP Dependency-Check   cruce con la NVD (CVE/CWE de MITRE); requiere NVD API key
              ├─ Trivy               CVE y CWE de la imagen Docker (HIGH/CRITICAL con parche)
              └─ OWASP ZAP baseline  DAST contra el ambiente QA (reglas FAIL en security/zap-rules.conf)
```

## Ramas y ambientes

| Rama | Ambiente | Jenkins |
|---|---|---|
| `carta-digital-node` | Desarrollo (cambio de stack) | lint + SAST, QA con IA y filtro de seguridad; **no despliega** |
| `qa` | QA | igual que desarrollo; valida la versión antes de pasar a producción |
| `produccion` | Producción | todo lo anterior y, **solo si todo pasa**, despliegue automático |

Flujo: se programa en `carta-digital-node` → se promueve a `qa` → se promueve a `produccion`. El job de Jenkins es *multibranch*
(`jenkins/casc.yaml`): cada rama corre su propia pipeline. En AWS, `infra/aws-user-data.sh` clona la rama `produccion`.

## Plugins y herramientas

| Requisito | Qué se usa | Dónde |
|---|---|---|
| **OWASP** | OWASP Dependency-Check (plugin `dependency-check-jenkins-plugin`) y OWASP ZAP (DAST) | `Jenkinsfile`, `security/zap-rules.conf` |
| **MITRE** | Catálogos CVE y CWE de MITRE, consumidos por Dependency-Check (NVD), OSV-Scanner y Trivy. No existe un plugin oficial «MITRE» para Jenkins | informes en `reports/seguridad/` |
| SAST | `eslint-plugin-security` | `eslint.config.js` |
| Secretos | Gitleaks | `.gitleaks.toml` |
| Informes | `junit`, `htmlpublisher`, `warnings-ng`, `pipeline-stage-view` | `jenkins/plugins.txt` |
| Otros plugins | los que indique el profesor se agregan en `jenkins/plugins.txt` y se reconstruye la imagen | |

## Cómo se levanta

```bash
docker compose -p pnk-jenkins -f docker-compose.jenkins.yml up -d --build   # http://localhost:8081
```

- Jenkins se configura solo (Configuration as Code, `jenkins/casc.yaml`): usuarios `matias` y `savka`, contraseñas por variable, job `carta-digital` ya creado.
- Los secretos de producción (`.env.prod`, `carta.crt`, `carta.key`) viven **fuera del repositorio**, en `/var/jenkins_home/pnk-secretos`.
- Despliegue en AWS: guardar la IP de la EC2 en `/var/jenkins_home/pnk-secretos/ec2_host` y autorizar la llave pública `id_deploy.pub` de Jenkins en `~/.ssh/authorized_keys` de la EC2; sin `ec2_host` despliega en el Docker local.
- Para activar OWASP Dependency-Check: guardar una NVD API key gratuita en `/var/jenkins_home/pnk-secretos/nvd_api_key`; sin ella la etapa se omite.
- Notificación por correo: definir `NOTIFY_EMAIL` y un SMTP; sin eso el rechazo se informa en la consola, el Stage View y `resumen-pipeline.md`.

## Aprobación entre dos personas (control de cambios)

La etapa **«Aprobación del despliegue»** (`Jenkinsfile`) se detiene después del filtro de seguridad y espera a que **un integrante del equipo**
pulse *«Aprobar y desplegar»* en Jenkins (`/job/carta-digital/job/produccion/<n>/input/`). Solo corre en la rama `produccion` y solo si todo lo
anterior pasó.

- **Quién puede aprobar:** las cuentas de Jenkins de la variable `APROBADORES` del `Jenkinsfile` (`matias` y `savka`). Ambas cuentas se crean solas desde
  `jenkins/casc.yaml` con las variables `JENKINS_ADMIN_PASSWORD` y `JENKINS_SAVKA_PASSWORD` (Jenkins no tiene registro abierto). `scripts/jenkins-aws.sh` y
  `scripts/menu-evaluacion.sh` leen la clave de `~/.pnk_jenkins_savka` (la generan si no existe); esa clave se entrega a Savka por un canal privado.
- **Registro:** Jenkins guarda quién aprobó (`APROBO`); queda en la consola y en `reports/aprobacion.txt` (artefacto del build) con el commit y el número de build.
- **Si nadie aprueba en 20 minutos o se rechaza**, el build se aborta y **no se despliega nada**: producción sigue con la versión anterior.
- Para ensayos, `APROBAR=1 bash scripts/jenkins-aws.sh` aprueba con la cuenta del script; sin esa variable el script solo avisa y espera.
- Mientras espera la aprobación el build ocupa el único ejecutor (`numExecutors: 1`), así que otros builds quedan en cola.

## Script de despliegue versionado: `infra/aws/despliegue.sh <ambiente> <version>`

Jenkins no ejecuta comandos sueltos: invoca este script, que está en Git. Recibe el **ambiente** (`produccion` | `pruebas`) y la **versión** (rama o
etiqueta de Git), despliega y **comprueba si el servicio está activo**.

| Paso | Qué hace |
|---|---|
| 1 | Valida los argumentos (código **1** si el ambiente, la versión o la capa no son válidos) |
| 2 | Comprueba los **recursos que deben existir antes** (código **2** si falta alguno): credenciales vigentes de AWS, stack `<stack>`, stack `<stack>-datos` (RDS, EFS, secretos), las salidas del stack (Auto Scaling, grupos de destino, balanceador) |
| 3 | Si el ambiente apuntaba a otra versión, actualiza el parámetro `Rama` del stack (código **3** si falla) |
| 4 | Reemplaza las instancias de a una, sin cortar el servicio (`actualizar.sh`); código **3** si no quedan todas sanas |
| 5 | Verifica que el servicio esté **activo** y que **corra la versión esperada**: `GET /api/health` informa `ambiente` y `version` (el commit). Jenkins pasa `COMMIT_ESPERADO`; si el servicio no responde o corre otro commit, código **4** |

Así se demuestra **qué versión llegó al ambiente**: `curl -s https://<dominio>/api/health` → `{"estado":"ok","servicio":"backend","ambiente":"prod","version":"<commit>"}`.
La versión la fija cada instancia al arrancar (`git rev-parse --short HEAD`) y `docker-compose.aws.yml` la pasa al contenedor (`APP_VERSION`).

## Umbrales que bloquean la publicación y por qué

| Filtro | Bloquea si… | Justificación |
|---|---|---|
| Lint + SAST (`eslint-plugin-security`) | hay errores (las advertencias no bloquean) | un error de SAST es un patrón inseguro real (inyección, regex catastrófica) |
| Jest + Supertest | falla **una** prueba | las pruebas validan las reglas de seguridad y de negocio; una prueba roja es una regla rota |
| Playwright e2e | falla **un** flujo | el flujo del usuario (carta, carrito, login, panel) debe funcionar de punta a punta |
| Gitleaks | hay **algún** secreto en el repositorio | un secreto filtrado se considera comprometido: no hay umbral aceptable |
| npm audit + OSV | CVE **alto o crítico (CVSS ≥ 7)** | ≥ 7 es la escala «High» de CVSS; las medias se registran y se corrigen sin frenar la entrega |
| Librerías deprecadas | una dependencia de producción está `deprecated` | sin mantenimiento no habrá parche cuando salga una vulnerabilidad |
| OWASP Dependency-Check | CVSS ≥ 7 (`--failOnCVSS 7`) | cruce independiente con la NVD (CVE/CWE de MITRE) |
| Trivy | CVE **HIGH/CRITICAL con parche disponible** | si ya existe corrección, no aplicarla es una decisión, no un riesgo inevitable |
| OWASP ZAP (baseline) | una regla marcada `FAIL` en `security/zap-rules.conf` | las advertencias informativas no bloquean; las reglas `FAIL` son las de impacto real |

Los resultados se conservan como **evidencia**: cada build archiva `reports/**` (informes de cada herramienta, capturas del e2e, `resumen-pipeline.md`).

## Reglas de seguridad y de negocio que valida el pipeline (SBS / ASVS)

El equipo definió estas reglas; cada una tiene pruebas automáticas que, si fallan, **bloquean** el despliegue:

| Regla | Prueba |
|---|---|
| El restaurante se identifica por su **nombre** en la URL, no por un id numérico recorrible (`/restaurantes/africa-restobar`); el número da 404 y el slug se valida con regex estricta | `tests/funcionales/carta.test.js` («El restaurante se identifica por su nombre…») |
| Un comentario no puede ir vacío ni pasar de 1000 caracteres | `tests/funcionales/comentarios.test.js` |
| Login: tras 5 intentos fallidos la cuenta se bloquea, aunque la clave sea correcta; sin revelar si el usuario existe | `tests/funcionales/auth.test.js` |
| Una carta no puede tener nombre vacío ni orden negativo; un producto no puede tener precio negativo, con decimales ni fuera de rango | `tests/funcionales/admin.test.js` |
| **Dos cuentas del mismo rol** (`admin` de Afríca Restobar y `admin.bahia` de La Bahía): una no puede leer ni modificar datos de la otra (404) | `tests/funcionales/admin.test.js`, `seed-admin2.test.js`, `superadmin.test.js` |
| Pruebas de API y de parametrización (SQL injection, XSS, CSRF, cabeceras) | `tests/funcionales/*.test.js`, `tests/pentest/pentest_owasp.py` |

## Identidad de Jenkins en AWS, permisos y entrega de credenciales

- **Qué identidad usa:** Jenkins no tiene un usuario IAM propio. Usa las **credenciales temporales del laboratorio de AWS Academy** (*Learner Lab → AWS Details →
  AWS CLI*: `aws_access_key_id`, `aws_secret_access_key`, `aws_session_token`) de la cuenta que creó el ambiente. Caducan cuando termina la sesión del laboratorio.
  AWS Academy no permite crear usuarios ni roles IAM nuevos, por eso no se puede dar a Jenkins una identidad dedicada.
- **Cómo se entregan:** se guardan en el archivo `/var/jenkins_home/pnk-secretos/aws_credentials` del **volumen de Jenkins** (fuera del repositorio, nunca en el
  `Jenkinsfile`). `scripts/jenkins-aws.sh` las toma del portapapeles al empezar una sesión y las escribe ahí con permisos 600, sin imprimirlas, y limpia el portapapeles. El nombre del stack va en `pnk-secretos/aws_stack`.
- **Cómo se usan:** el despliegue corre en un contenedor desechable (`amazon/aws-cli`) con `AWS_SHARED_CREDENTIALS_FILE` apuntando a ese archivo; no se exportan en el entorno de Jenkins.
- **Permisos que necesita el despliegue** (mínimo, para una cuenta real con un rol propio de Jenkins): `sts:GetCallerIdentity`; `cloudformation:DescribeStacks`,
  `DescribeStackResource(s)` y `UpdateStack` (solo si cambia de versión); `autoscaling:DescribeAutoScalingGroups` y `TerminateInstanceInAutoScalingGroup`;
  `elasticloadbalancing:DescribeTargetHealth`. **No** necesita borrar nada ni tocar la base de datos: crear o borrar el ambiente es `desplegar.sh` / `destruir.sh`, manuales.
- **Riesgos y mitigación:** las credenciales son de corta vida (horas); el contenedor se destruye al terminar; los Security Groups solo aceptan tráfico del balanceador (sin SSH).
  Si se sospecha una filtración, basta terminar la sesión del laboratorio (invalida el token) y borrar `pnk-secretos/aws_credentials`.

## Evidencia (builds reales)

| Build | Resultado | Qué demuestra |
|---|---|---|
| #1 | falló | el checkout local estaba bloqueado por Jenkins → se habilitó en la configuración |
| #2 | **rechazado** | OSV/npm audit marcaron `uuid` y Trivy 6 CVE HIGH en el `npm` incluido en la imagen → se aplicó `override` de `uuid` y se quitó npm de la imagen runtime |
| #3 | aprobado | despliegue automático a producción (HTTPS 200, HTTP→301) |
| #4 | aprobado | ZAP escanea de verdad: 0 FAIL, 5 WARN informativos, 63 PASS; informe `zap.html` archivado; producción actualizada |
| `produccion` #3 | aprobado | despliegue automático **en AWS por SSH**: Jenkins actualiza la EC2 (commit `97ed566`) y confirma `/health` por HTTPS |
| #5 | **rechazado** | commit de prueba con `lodash@4.17.15`: npm audit, OSV y Trivy lo detectan (CVE-2020-8203, CVE-2021-23337…), «Despliegue a producción» queda *skipped* |
| `produccion` #13 a #15 (16/11) | aprobados | despliegue en AWS con alta disponibilidad (reemplazo escalonado de instancias en 2 Auto Scaling Groups) |
| `qa` #8 y #10 | **rechazados** | **OWASP Dependency-Check** frena el build por un CVE alto: el despliegue no ocurre |

Capturas en `docs/evidencias/jenkins/` (historial con Stage View, build aprobado, build rechazado, informe ZAP, informe QA, consola del rechazo).

## Riesgos conocidos (honestos)

- La llave SSH de despliegue (`id_deploy`) vive solo en el volumen de Jenkins; en la EC2 solo está la pública. Si se compromete Jenkins, se compromete esa llave: rotarla quitando su línea de `~/.ssh/authorized_keys`.
- Jenkins corre como root con `docker.sock` montado: quien controle un job controla el host. Aceptable en el laboratorio; en un entorno real usar agentes aislados y un registro de imágenes.
- Certificado TLS autofirmado (sin dominio): el navegador avisa; Cloudflare se configura más adelante, cuando haya dominio (guía lista en `docs/CLOUDFLARE.md`).
- Las advertencias de ZAP (COEP, cache, comentarios) son informativas y no bloquean; las reglas `FAIL` sí.
- `npm audit --omit=dev` informa 4 vulnerabilidades *moderate*; la política bloquea solo alto/crítico (CVSS ≥ 7), las medias quedan registradas en `reports/resumen-pipeline.md`.
