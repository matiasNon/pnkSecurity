# Guía reproducible: desplegar la carta digital desde cero

Pensada para que **cualquier persona, sin conocer el proyecto**, pueda crear el ambiente en AWS, correr la pipeline de Jenkins y comprobar que funciona.
Todos los pasos usan comandos del repositorio. No hay nada oculto: las claves se generan en AWS y no están en el código.

## 1. Qué es y cómo se compone

| Pieza | Tecnología | Dónde vive |
|---|---|---|
| Frontend | **React 19** (Vite, react-router) compilado a archivos estáticos y servido por nginx (contenedor aparte) | `frontend/` (`src/`), 2 instancias en un Auto Scaling Group |
| Backend (API) | Node.js 24 + Express (contenedor aparte) | `src/`, 2 instancias en otro Auto Scaling Group |
| Base de datos | PostgreSQL 17 en **Amazon RDS** (privada, fuera de las instancias) | stack `carta-digital-datos` |
| Fotos | EFS compartido | stack `carta-digital-datos` |
| Claves | AWS Secrets Manager (BD, sesión, admins) | stack `carta-digital-datos` |
| Balanceador | Application Load Balancer (`/api` y `/uploads` → backend; el resto → frontend) | stack `carta-digital` |
| Dominio y HTTPS | Cloudflare (CNAME al balanceador, modo Full) | paso manual, sección 5 |
| CI/CD | Jenkins en Docker (pipeline multibranch) | `Jenkinsfile`, `jenkins/`, `docker-compose.jenkins.yml` |

La base de datos está en un stack **aparte** de la aplicación: borrar y volver a desplegar la aplicación **no pierde los datos**.

## 2. Prerrequisitos

| Qué | Para qué | Cómo comprobarlo |
|---|---|---|
| Cuenta de AWS (laboratorio de AWS Academy) en `us-east-1` | alojar el ambiente | iniciar el laboratorio y abrir la consola |
| Credenciales del laboratorio (*AWS Details → AWS CLI → Show*) | que Jenkins y los scripts operen en AWS | `aws sts get-caller-identity` |
| AWS CloudShell (o un equipo con AWS CLI v2, `bash`, `curl`, `git`, `openssl`, `python3`) | correr los scripts de infraestructura | `aws --version` |
| Docker Desktop (o Docker Engine) | correr Jenkins y las pruebas | `docker info` |
| Cuenta de Cloudflare con un dominio | HTTPS y DNS | sección 5 |
| Repositorio `https://github.com/matiasNon/pnkSecurity` (ramas `qa` y `produccion`) | código que se despliega | `git ls-remote origin` |

**Recursos de AWS que deben existir antes de ejecutar el script de despliegue versionado (`despliegue.sh`):** el stack de datos `carta-digital-datos`
(RDS, EFS, secretos) y el stack `carta-digital` (balanceador, 2 Auto Scaling Groups). Los crea `desplegar.sh` una sola vez (sección 3). Si falta alguno,
`despliegue.sh` termina con **código 2** y dice cuál.

## 3. Crear el ambiente en AWS (un solo comando)

En **AWS CloudShell** (región `us-east-1`):

```bash
git clone --branch produccion https://github.com/matiasNon/pnkSecurity.git
cd pnkSecurity
bash infra/aws/desplegar.sh
```

- La **primera vez** crea la base de datos (≈ 8 min) y la aplicación (≈ 7 min). Si el stack de datos ya existe, lo reutiliza con sus datos y tarda ≈ 9 min.
- Al final imprime la **URL**, el **balanceador** (destino del CNAME), la **base de datos** y los usuarios `admin@gmail.com` y `admin.bahia@gmail.com`
  con sus claves (también quedan en Secrets Manager, secretos `SecretoAdmin…`). Anótalas: no se muestran otra vez.
- Verifica solo que respondan `/restaurantes/africa-restobar`, `/api/health` y `/api/restaurantes/africa-restobar`, y que HTTP redirija a HTTPS (301).

## 4. Borrar y volver a desplegar (prueba de recuperación)

```bash
bash infra/aws/destruir.sh      # pide escribir BORRAR; borra SOLO la aplicación (balanceador, instancias, Auto Scaling)
bash infra/aws/desplegar.sh     # la recrea; reutiliza la base de datos
```

`destruir.sh` **nunca** toca la base de datos, el EFS ni las claves, y se niega a borrar un stack de la versión antigua (que traía la BD adentro).
El balanceador nuevo tiene otro nombre DNS: hay que actualizar el CNAME de Cloudflare (sección 5). Los datos siguen ahí.

## 5. Cloudflare (paso manual)

1. Cloudflare → el dominio → **DNS → Records**: registro `CNAME`, nombre `carta`, destino = DNS del balanceador (línea «Balanceador» al final de `desplegar.sh`, o `ALB_DNS` en `infra/aws/salida.env`), **Proxied** (nube naranja).
2. **SSL/TLS → Overview → Full** (el balanceador usa un certificado autofirmado: con «Full (strict)» daría error 526).
3. **SSL/TLS → Edge Certificates → Always Use HTTPS: ON**.
4. Comprobar: `https://carta.<dominio>/restaurantes`. Todo el tráfico entra por Cloudflare; no se usa la IP.

Detalle y capturas: `docs/CLOUDFLARE.md`.

## 6. Levantar Jenkins y desplegar por pipeline

La pipeline corre en el **Jenkins en AWS** (6a). El Jenkins local (6b) se usó hasta el 30/11 y quedó retirado; se deja la receta solo como respaldo.

### 6a. Jenkins en AWS (el que se usa)

```bash
bash infra/aws/jenkins-crear.sh                 # stack carta-jenkins: EC2 con Jenkins, sin claves de AWS (usa el rol de la instancia); 8-12 min
bash infra/aws/jenkins-acceso.sh abrir          # abre el 443 solo a tu IP (o: cloudflare, si se usa un nombre con proxy)
bash infra/aws/jenkins-acceso.sh clave matias   # clave de la cuenta (Secrets Manager)
bash infra/aws/jenkins-correo.sh                # opcional, una vez: avisos por correo (pide la clave SMTP sin mostrarla)
```

Para que GitHub Actions muestre el resultado: crear un token de API en Jenkins (*usuario → Security → API Token*) y guardarlo en el repositorio
(`gh secret set JENKINS_USER --body matias` y `gh secret set JENKINS_TOKEN`). Detalle en `docs/JENKINS_AWS.md`.

### 6b. Jenkins local (Docker, retirado; solo respaldo)

```bash
docker compose -p pnk-jenkins -f docker-compose.jenkins.yml up -d --build    # http://localhost:8081, usuarios matias y savka
bash scripts/jenkins-aws.sh        # guarda las credenciales de AWS (portapapeles), comprueba el stack y lanza la rama produccion
```

Copiar antes al portapapeles el bloque `[default]` de AWS Academy → AWS Details → AWS CLI (el Jenkins local no tiene rol de instancia).

### Qué hace la pipeline (igual en los dos)

1. Un `git push` a `qa` o `produccion` dispara el build (y el workflow de GitHub Actions, que lo sigue).
2. Lint y SAST → pruebas funcionales y e2e → filtro de seguridad (Gitleaks, npm audit + OSV, librerías deprecadas, Dependency-Check, Trivy, ZAP).
3. Si todo pasa y la rama es `produccion`, **se detiene y espera la aprobación de un integrante** (correo de aviso + Jenkins → build → *Aprobar y desplegar*).
4. Aprobado, ejecuta `infra/aws/despliegue.sh produccion produccion`: reemplaza las instancias de a una y verifica que el servicio esté activo y corra el commit del build.
5. Resultado: *Stage View* (etapas), informes en *Artefactos* del build (`reports/`), correo con el resultado y la ejecución en GitHub *Actions*.

### Registros de las ejecuciones

| Ejecución | Jenkins | Resultado | Registro |
|---|---|---|---|
| `produccion` #18 (commit `1f99a29`) | local | FAILURE: bloqueo por dependencias vulnerables | `docs/evidencias/jenkins/produccion-18-bloqueo.md`, `produccion-18-consola.txt` |
| `produccion` #19 (commit `be94cf9`) | local | SUCCESS: corrección desplegada | `docs/evidencias/jenkins/produccion-19-correccion.md`, `produccion-19-consola.txt` |
| `qa` #1 (commit `bdbb121`) | AWS | FAILURE: bloqueo por Trivy (nginx) | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/1/), `docs/evidencias/jenkins-aws/qa-1-*.txt` |
| `qa` #2 (commit `83c6df8`) | AWS | SUCCESS: corrección | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/qa/2/), `docs/evidencias/jenkins-aws/qa-2-*.txt` |
| `produccion` #3 (commit `83c6df8`) | AWS | SUCCESS: desplegado | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/3/), `docs/evidencias/jenkins-aws/produccion-3-*.txt` |
| `produccion` #5 (commit `f03b3da`) | AWS | SUCCESS: desplegado | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/5/), `docs/evidencias/jenkins-aws/produccion-5-*.txt` |
| `produccion` #6 (commit `076409a`) | AWS | SUCCESS: desplegado, aprobado por `matias` | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/6/), `docs/evidencias/jenkins-aws/produccion-6-*.txt` |
| `produccion` #7 (commit `076409a`) | AWS | SUCCESS: desplegado, aprobado por `matias` | [enlace](https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/7/), `docs/evidencias/jenkins-aws/produccion-7-*.txt` |

Los enlaces del Jenkins en AWS solo abren mientras su acceso esté abierto (`jenkins-acceso.sh`); los registros en texto quedan siempre en el repositorio.

Las cuentas de Jenkins y cómo se guardan las credenciales: `docs/JENKINS.md` y `docs/JENKINS_AWS.md`.

## 7. Verificar que funciona (demostraciones)

| Qué demostrar | Cómo |
|---|---|
| Qué versión llegó al ambiente | `curl -s https://carta.<dominio>/api/health` → `"version":"<commit>"` y `"ambiente":"prod"`; debe coincidir con `git rev-parse --short origin/produccion` |
| La URL usa el nombre, no un número | `https://carta.<dominio>/restaurantes/africa-restobar` abre; `/restaurantes/1` da «Restaurante no encontrado» |
| El balanceador reparte la carga | consola → EC2 → Target Groups → `carta-digital-tg-front` y `-tg-back`: 2 destinos `healthy` cada uno |
| La app sigue sin una instancia | sacar un destino del Target Group (o terminar una instancia): el sitio sigue respondiendo con la otra; el Auto Scaling la reemplaza solo |
| Un cambio inseguro se bloquea | subir un commit con una librería vulnerable (por ejemplo `lodash@4.17.15`): la pipeline termina en rojo y **no** llega a «Aprobación» ni a «Despliegue» |
| Los datos sobreviven | crear una carta en el panel, correr la sección 4 y comprobar que sigue ahí |
| Dos cuentas del mismo rol no se ven entre sí | `admin@gmail.com` (súper admin) elige restaurante; `admin.bahia@gmail.com` solo ve La Bahía (404 en los demás): `tests/funcionales/admin.test.js` |

## 8. Ejemplo de ejecución del script (valores ficticios) y comprobación de la versión

```bash
# Desplegar la rama 'produccion' en el ambiente de producción, exigiendo que quede corriendo el commit 3f9c2ab:
COMMIT_ESPERADO=3f9c2ab bash infra/aws/despliegue.sh produccion produccion

# Salida esperada (resumida):
# == Despliegue: ambiente=produccion version=produccion stack=carta-digital capas=[backend frontend] region=us-east-1
#    OK: credenciales, stack carta-digital (UPDATE_COMPLETE), stack carta-digital-datos, Auto Scaling y balanceador carta-digital-alb-123456789.us-east-1.elb.amazonaws.com
# == El ambiente ya apunta a 'produccion'
# == Reemplazando instancias (sin cortar el servicio)
#    servicio ACTIVO | backend informa ambiente=prod version=3f9c2ab | frontend /salud=200
# DESPLIEGUE OK: ambiente=produccion version=produccion commit=3f9c2ab https://carta-digital-alb-123456789.us-east-1.elb.amazonaws.com
echo $?     # 0

# Comprobar la versión publicada desde el dominio de prueba (debe coincidir con el commit del build de Jenkins):
curl -s https://carta.ejemplo.cl/api/health
# {"estado":"ok","servicio":"backend","ambiente":"prod","version":"3f9c2ab"}
```

| Parámetro | Valor | Significado |
|---|---|---|
| 1.º argumento | `produccion` o `pruebas` | elige el stack de CloudFormation (`carta-digital` o `carta-digital-pruebas`) |
| 2.º argumento | rama o etiqueta de Git | versión que se despliega |
| 3.º argumento (opcional) | `backend`, `frontend` | capas a actualizar (por defecto ambas) |
| `COMMIT_ESPERADO` (variable) | commit corto | si `/api/health` informa otro commit, termina con código 4 |
| `AWS_REGION` (variable) | `us-east-1` | región |

## 9. Volver a la versión anterior (rollback)

Cada versión que llega a producción se marca con una **etiqueta** de Git (las instancias clonan una rama o etiqueta, no un commit suelto).

```bash
# Al publicar una versión buena (una vez, desde el repositorio):
git tag v1.0.0 3f9c2ab && git push origin v1.0.0

# Si la versión nueva falla, volver a la etiqueta anterior (con las credenciales del laboratorio activas):
COMMIT_ESPERADO=$(git rev-parse --short v1.0.0) bash infra/aws/despliegue.sh produccion v1.0.0
curl -s https://carta.ejemplo.cl/api/health      # "version" debe ser la de v1.0.0
```

- El script apunta el stack a `v1.0.0`, reemplaza las instancias de a una (sin cortar el servicio) y verifica la versión; si algo falla, devuelve un código distinto de 0.
- **La base de datos no se toca**: está en su propio stack y volver de versión no borra datos. Las migraciones (`db/migrations/`, se aplican al arrancar el backend con `AUTO_MIGRATE`) **no se revierten solas**: si una versión nueva agregó una migración, la versión anterior corre contra el esquema ya migrado.
- Después de resolver el problema, el siguiente despliegue desde Jenkins (`despliegue.sh produccion produccion`) vuelve a apuntar el ambiente a la rama `produccion`.

## 10. Códigos de salida de `infra/aws/despliegue.sh`

| Código | Significado | Qué hacer |
|---|---|---|
| 0 | desplegado y verificado | nada |
| 1 | argumentos no válidos (ambiente, versión o capa) | usar `despliegue.sh <produccion\|pruebas> <version>` |
| 2 | falta algo previo (credenciales, stack, stack de datos, salidas) | renovar credenciales o correr `desplegar.sh` |
| 3 | falló el despliegue (no se pudo apuntar a la versión o las instancias no quedaron sanas) | revisar CloudFormation y Auto Scaling |
| 4 | el servicio no está activo o corre otra versión | ver `/api/health` y los logs de las instancias |

## 11. Problemas frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| La carta carga pero dice «No pudimos cargar los restaurantes» | el backend no responde (502 en `/api/health`) | revisar que el laboratorio correcto esté iniciado y que las instancias del backend estén `healthy` |
| Error 530 en el dominio | el CNAME apunta a un balanceador que ya no existe | actualizar el CNAME al balanceador nuevo |
| `despliegue.sh` termina con código 2 «no hay credenciales» | las credenciales del laboratorio caducaron | iniciar el laboratorio y repetir `scripts/jenkins-aws.sh` |
| El build espera mucho tiempo | está en «Aprobación del despliegue» | aprobar en Jenkins (o se aborta a los 20 min) |
