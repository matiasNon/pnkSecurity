Capturas tomadas el 30/11/2026 desde el navegador (Jenkins local, Jenkins en AWS, GitHub y consola de AWS). Los archivos están en `docs/evidencias/capturas/`;
los registros completos en texto, en `docs/evidencias/jenkins/` y `docs/evidencias/jenkins-aws/`.

## 1. Bloqueo y corrección con las mismas reglas (Jenkins local, rama `produccion`)

![Stage View de produccion en el Jenkins local: #19 en verde, #18 en rojo](evidencias/capturas/01-stage-view-local-18-19.png)

De abajo hacia arriba: **#16** y **#17** fallaron por errores propios (definición del `Jenkinsfile` y un archivo de pruebas sin subir). **#18** (commit `1f99a29`,
con `lodash` 4.17.15) queda **bloqueado** en *Dependencias (npm audit + OSV)*, *OWASP Dependency-Check* e *Imagen (Trivy)*; *Aprobación* y *Despliegue* no se ejecutan.
**#19** (commit `be94cf9`, corregido) pasa todas las etapas, se aprueba y se despliega.

## 2. Pipeline en el Jenkins de AWS

![Stage View de produccion #5 en el Jenkins de AWS](evidencias/capturas/03-stage-view-aws-produccion-5.png)

`produccion` #5 (commit `f03b3da`): todas las pruebas y los seis filtros en verde, *Aviso de aprobación* (correo), *Aprobación del despliegue* (cuenta `matias`)
y *Despliegue a producción* (reemplazo escalonado, 10 min).

![Stage View de qa en el Jenkins de AWS](evidencias/capturas/04-stage-view-aws-qa.png)

Rama `qa` (no despliega: *Aprobación* y *Despliegue* quedan vacías). El build en rojo es `qa` #3: falló una prueba de Jest (falso positivo de la prueba de `/api/estado`,
corregido en el commit `7563864`) y el resto de las etapas se omitió. Los builds siguientes (#4 y #5) pasan completos.

## 3. GitHub Actions refleja el resultado de Jenkins

![Ejecuciones del workflow en GitHub Actions](evidencias/capturas/05-github-actions.png)

![Resumen de la ejecución de produccion en GitHub Actions](evidencias/capturas/06-github-actions-produccion-5.png)

Cada push a `qa` o `produccion` ejecuta `.github/workflows/jenkins.yml`, que lanza el build, espera el resultado (incluida la aprobación humana) y publica la tabla de etapas.

## 4. RDS PostgreSQL: Multi-AZ, sin acceso público, ingreso solo desde el backend

![Configuración de RDS: Multi-AZ Sí, zona secundaria us-east-1b, cifrado habilitado](evidencias/capturas/07-rds-multiaz.png)

![Conectividad de RDS: sin puerta de enlace a internet](evidencias/capturas/08-rds-sin-acceso-publico.png)

![Regla de entrada de la base: solo desde el Security Group del backend](evidencias/capturas/09-rds-regla-solo-backend.png)

La base `carta-digital-bd` (PostgreSQL 17.9) está **disponible**, con **Multi-AZ: Sí** (primaria us-east-1a, secundaria us-east-1b) y **almacenamiento cifrado**.
La conectividad muestra **puerta de enlace a internet: desactivada** (sin acceso público). La única regla de entrada permite el puerto 5432 desde el Security Group
`carta-digital-SgBackend` (`sg-0f11046de265dc938`, verificado con `aws ec2 describe-security-groups`); no hay rangos de IP.

## 5. Balanceador: dos destinos sanos en dos zonas

![Grupo de destino del backend: 2 destinos Healthy en us-east-1a y us-east-1b](evidencias/capturas/10-target-group-backend.png)

El grupo de destino `carta-digital-tg-back` (HTTP 3000, balanceador `carta-digital-alb`) tiene **2 destinos en buen estado**, uno en **us-east-1a** y otro en **us-east-1b**.
