# Jenkins en AWS (pipeline oficial desde el 30/11/2026)

El Jenkins **local** (`docker-compose.jenkins.yml`, `http://localhost:8081`) es el principal y tiene el historial de los builds #18 (bloqueado) y #19 (corregido).
Este documento describe el Jenkins **en AWS**, que se levanta con tres scripts cuando se quiere que otra persona (por ejemplo el profesor) lo vea en vivo.
Usa **el mismo contenedor y la misma configuración** (`jenkins/Dockerfile`, `jenkins/casc.yaml`) y las **mismas cuentas: `matias` y `savka`**.

## Diseño

| Aspecto | Decisión |
|---|---|
| Servidor | 1 EC2 `t3.large` (8 GB), Ubuntu 24.04, disco cifrado de 50 GB, IP fija (Elastic IP) en la VPC por defecto |
| Credenciales de AWS | **Ninguna guardada**: la instancia usa el rol del laboratorio (`LabInstanceProfile`). El archivo `aws_credentials` del volumen de Jenkins solo contiene `[default]` y el AWS CLI usa las credenciales de la instancia (IMDSv2, salto 2 para que lo alcancen los contenedores) |
| Claves de las cuentas | Las genera AWS Secrets Manager (`carta-jenkins`); no están en el repositorio ni en el user-data |
| Acceso | HTTPS en el 443 (nginx con certificado autofirmado delante de Jenkins). **El puerto está cerrado por defecto**; se abre a una IP concreta y se vuelve a cerrar. SSH no se abre nunca. El 8080 de Jenkins nunca se publica en el Security Group |
| Pipeline | Igual que el local: job multibranch `carta-digital` sobre GitHub, ramas `qa` y `produccion`; solo `produccion` despliega y exige aprobación de `matias` o `savka` |

## Uso

```bash
bash infra/aws/jenkins-crear.sh                    # crea el stack carta-jenkins (8–12 min); el acceso queda cerrado
bash infra/aws/jenkins-acceso.sh abrir             # abre el 443 solo a tu IP pública actual (/32)
bash infra/aws/jenkins-acceso.sh abrir 203.0.113.7/32   # o a la IP de quien lo va a mirar
bash infra/aws/jenkins-acceso.sh clave matias      # imprime la clave de la cuenta (Secrets Manager)
bash infra/aws/jenkins-acceso.sh cloudflare        # abre el 443 solo a los rangos oficiales de Cloudflare (para usar un nombre con proxy)
bash infra/aws/jenkins-acceso.sh estado            # dirección y quién tiene acceso
bash infra/aws/jenkins-acceso.sh cerrar            # vuelve a cerrar el acceso
bash infra/aws/jenkins-destruir.sh                 # borra el stack (instancia, IP, claves e historial de ese Jenkins)
```

La dirección es `https://<IP fija>/` (la imprime `jenkins-crear.sh` y `jenkins-acceso.sh estado`). El navegador advierte del certificado autofirmado: es esperado.

## Nombre con certificado válido (Cloudflare)

1. En Cloudflare, DNS del dominio: registro **A** `jenkins` → IP fija del stack (`https://<IP>/`), con el **proxy activado** (nube naranja). El modo SSL de la zona debe ser *Full* (no *Full strict*), porque detrás hay un certificado autofirmado.
2. `bash infra/aws/jenkins-acceso.sh cloudflare` abre el 443 a los rangos de Cloudflare. Quien visita ve el certificado válido de Cloudflare y el tráfico hasta la instancia sigue cifrado.
3. Con esto Jenkins queda alcanzable desde internet y su login es la única barrera: usar claves de Secrets Manager, no abrir más de lo necesario y volver a `cerrar` al terminar.

## Avisos por correo y GitHub Actions

- **Correo:** `bash infra/aws/jenkins-correo.sh` (una vez). Pide servidor SMTP, remitente, la clave de aplicación (sin mostrarla) y el destinatario; manda un correo de prueba
  y solo si llega activa los avisos. El pipeline envía: *despliegue esperando aprobación* (con botón y hora límite), *aprobado por …* y el *resultado final* de cada build con la
  tabla de controles de seguridad (`scripts/resumen-correo.sh`). Los enlaces usan la dirección guardada en `pnk-secretos/public_url`.
- **GitHub Actions:** `.github/workflows/jenkins.yml` corre en cada push a `qa` o `produccion`, pide a Jenkins que procese el commit y refleja el resultado en la pestaña *Actions*.
  Requiere los secrets `JENKINS_USER` y `JENKINS_TOKEN` (token de API de Jenkins) y que el 443 esté abierto a Cloudflare.

## Qué hay que saber

- **Dos Jenkins, un solo ambiente.** Los dos despliegan sobre el mismo stack `carta-digital`; hay que usar **uno a la vez** para desplegar.
- **No hereda el historial del local.** Esta instancia empieza vacía; al crearse indexa el repositorio y construye `qa` y `produccion`. El primer build es lento porque descarga las bases de datos de vulnerabilidades (Trivy, Dependency-Check) y las imágenes de Docker.
- **Aprobadores.** `matias` o `savka` (etapa *Aprobacion del despliegue* del `Jenkinsfile`); queda registrado quién aprobó.
- **Laboratorio de AWS Academy.** Al terminar la sesión la instancia se detiene; al volver a encender el laboratorio se inicia sola (Docker con `restart: unless-stopped`) y conserva su disco y su IP. El acceso abierto a una IP se mantiene hasta que se cierre.
- **Costo.** Unos centavos por hora mientras esté encendida (más la IP fija y el disco). Borrar con `jenkins-destruir.sh` al terminar la evaluación.
- **Riesgos conocidos (iguales al local):** Jenkins corre como root con el socket de Docker montado (aceptable en el laboratorio; en un entorno real, agentes aislados). El certificado es autofirmado; con un dominio se podría poner detrás de Cloudflare.
