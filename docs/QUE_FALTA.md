# Qué falta (actualizado el 30/11/2026, tarde)

Documento corto para retomar sin releer la conversación. El detalle histórico está en `docs/TRASPASO_30NOV.md`; el estado de la entrega, en `docs/INFORME_EVA4.md` y `docs/PENDIENTE_EVA4.md`.

## Dónde estamos

- **Jenkins oficial ahora = el de AWS**: `https://jenkins.academiafightclub.cl` (cuentas `matias` y `savka`; claves con `bash infra/aws/jenkins-acceso.sh clave <matias|savka>`). Guía: `docs/JENKINS_AWS.md`.
- **Jenkins local** (`docker ps` → `pnk-jenkins`, puerto 8081): job `carta-digital` **desactivado** (para que no despliegue en paralelo). Conserva el historial de #18 (bloqueo) y #19 (corrección). Reactivar: botón *Enable* del job.
- **Producción desplegada desde AWS Jenkins**: `produccion` #3 SUCCESS, versión `83c6df8`, `https://carta.academiafightclub.cl/api/health` → 200 y los dos backends sanos. Pasaron los seis filtros (Gitleaks, npm audit + OSV, deprecadas, Dependency-Check, Trivy, ZAP) y la aprobación humana.
- GitHub: `carta-digital-node`, `qa` y `produccion` están en `83c6df8`.
- **Commits locales aún sin subir**: workflow de GitHub Actions (`.github/workflows/jenkins.yml`), avisos por correo en el `Jenkinsfile`, `infra/aws/jenkins-correo.sh` y este documento.

## Pendiente, en orden

1. **Correo de avisos** (pedido: `matias.nonque@inacapmail.cl`, cuando se apruebe, rechace o termine cualquier build).
   - Ya está el código en el `Jenkinsfile` (aviso de aprobación pendiente, aprobado por quién, resultado final de cada build) y el script de configuración.
   - SES está bloqueado en el laboratorio; hace falta un SMTP externo. Lo más simple: una cuenta Gmail con **contraseña de aplicación** (requiere verificación en 2 pasos).
   - Correr **una vez**: `bash infra/aws/jenkins-correo.sh` (pide la clave sin mostrarla y manda un correo de prueba; si falla, no activa nada).
   - Para que los builds de `qa`/`produccion` lo usen, el `Jenkinsfile` nuevo debe estar en esas ramas (ver punto 2).
2. **Subir los commits locales** y promover `Jenkinsfile` + workflow a `qa` y `produccion` (cada push a `produccion` dispara un build con aprobación y despliegue; pedir confirmación antes).
3. **Workflow de GitHub Actions** (`.github/workflows/jenkins.yml`): necesita dos *secrets* en GitHub, `JENKINS_USER` y `JENKINS_TOKEN` (token de API de Jenkins: *matias → Configure → API Token*, no la clave de login). Cuando estén, cada push a `qa`/`produccion` aparece en la pestaña *Actions* con el resultado de Jenkins.
4. **Capturas de pantalla para el PDF** (Stage View de #18/#19 en el Jenkins local, y de #3 en AWS; consola de AWS con RDS Multi-AZ y target groups) y regenerar `docs/INFORME_TECNICO_EVA4.pdf` con `python scripts/generar-informe-pdf.py`.
5. **Pruebas opcionales**: rollback con `v1.0.0` y `--force-failover` de RDS (documentar el resultado).
6. **Rotar claves expuestas** (pedido por el usuario para después): administradores de la aplicación en Secrets Manager y los archivos temporales con claves; dar a Savka su clave de Jenkins por un canal privado; las credenciales de AWS se renuevan solas al reiniciar el laboratorio.
7. **Actualizar documentos**: `INFORME_EVA4.md` (sec. 10/11: ejecución #3 en AWS con Dependency-Check, correo y Actions) y `TRASPASO_30NOV.md` (sec. 3b, Jenkins oficial = AWS).

## Antes de terminar la sesión / al final de la evaluación

- **Cerrar el acceso a Jenkins** si no se está mostrando: `bash infra/aws/jenkins-acceso.sh cerrar` (hoy está abierto a la IP de Matías y a los rangos de Cloudflare; el login es la única barrera).
- **Laboratorio de AWS**: al apagarlo las credenciales vencen. Al encenderlo, pegar de nuevo el bloque `[default]` en `~/.aws/credentials`. La instancia de Jenkins se reinicia sola.
- **Al terminar la evaluación (costos)**: `bash infra/aws/jenkins-destruir.sh`, `bash infra/aws/destruir.sh` (aplicación; la base Multi-AZ duplica el costo) y borrar los registros DNS `carta` y `jenkins` en Cloudflare (`docs/REVERTIR_CAMBIOS_16NOV.md`).

## Trampas conocidas (las que más tiempo costaron)

- Cloudflare devuelve **403 a clientes sin User-Agent de navegador**: usar `-A "Mozilla/5.0"` en `curl`/Python contra `jenkins.academiafightclub.cl`.
- En Windows el AWS CLI no siempre está en el PATH de `bash`: `jenkins-acceso.sh` ya lo resuelve.
- Dependency-Check solo corre si existe `nvd_api_key` en la carpeta de secretos de Jenkins (ya copiada al de AWS).
- Dos Jenkins no pueden desplegar a la vez sobre el mismo stack `carta-digital`.
- `git push` puede colgarse esperando el login de GitHub: lanzarlo en segundo plano y completar el diálogo.
