# Qué falta (actualizado el 2/12/2026)

Documento corto para retomar sin releer la conversación. Historial: `docs/TRASPASO_30NOV.md`. Entrega: `docs/INFORME_TECNICO_EVA4.pdf` (generado desde `docs/INFORME_EVA4.md`,
`docs/PRUEBAS_ASVS.md` y `docs/GUIA_REPRODUCIBLE.md` con `python scripts/generar-informe-pdf.py`).

## Estado

- **Jenkins oficial = AWS**: `https://jenkins.academiafightclub.cl` (cuentas `matias` y `savka`; claves: `bash infra/aws/jenkins-acceso.sh clave <usuario>`). Guía: `docs/JENKINS_AWS.md`.
- **Jenkins local: retirado** (30/11). Contenedor `pnk-jenkins` detenido y sin reinicio automático; su volumen `pnk-jenkins_jenkins_home` queda como respaldo del historial de #18/#19 (evidencia ya en `docs/evidencias/jenkins/` y en el PDF). Borrarlo al terminar la evaluación: `docker rm pnk-jenkins && docker volume rm pnk-jenkins_jenkins_home`.
- **Producción**: `produccion` #6 y #7 SUCCESS (commit `076409a`), aprobados por `matias`; `https://carta.academiafightclub.cl/api/health` → `version: 076409a`.
- **Correo**: funcionando (Gmail con contraseña de aplicación → `matias.nonque@inacapmail.cl`). Desde el commit `26222db` los correos son HTML con tabla de controles y botones.
- **GitHub Actions**: secrets `JENKINS_USER`/`JENKINS_TOKEN` creados; el workflow quedó verde en `qa` y en `produccion` #5.
- **Informe** (2/12): `docs/INFORME_EVA4.md` reescrito según los cinco criterios de la pauta (Git+Jenkins, análisis y bloqueo, programación segura, despliegue, trazabilidad), con #6 y #7; PDF regenerado con capturas.
- **Evidencia nueva**: `docs/evidencias/jenkins-aws/` (etapas y consola de `qa` #1/#2 y `produccion` #3/#5; revisadas, sin claves).

## Pendiente

1. ~~Capturas de pantalla~~ **hecho**: 9 capturas en `docs/evidencias/capturas/` (Stage View #18/#19 local, `produccion` #5 y `qa` en AWS, GitHub Actions, RDS Multi-AZ / sin acceso público / regla solo desde el backend, grupo de destino con 2 destinos sanos en 2 zonas), incluidas en el PDF (sección *Evidencias: capturas de pantalla*, `docs/EVIDENCIAS_CAPTURAS.md`). Falta solo, si se quiere, una captura de un correo de Jenkins.
1b. ~~Lectura y escritura en RDS con datos ficticios~~ **hecho** (02/12): `docs/evidencias/aws/rds-lectura-escritura.md`; en el informe, sección 6.
2. **Probar los correos HTML de `produccion`** (aviso de aprobación con botón y hora límite): se verán en el próximo push a `produccion`.
3. **Pruebas opcionales**: rollback con `v1.0.0` (`docs/GUIA_REPRODUCIBLE.md` sec. 9) y `--force-failover` de RDS (documentar el tiempo).
4. **Rotar claves** (dejado para después): la contraseña de aplicación de Gmail que se pegó en el chat (borrarla en Google, crear otra y volver a correr
   `jenkins-correo.sh`), administradores de la aplicación en Secrets Manager, archivos temporales con claves; dar a Savka su clave de Jenkins por un canal privado.
5. **Repasar la defensa en pareja**: las seis fichas ASVS (35 % de la nota) y la tabla defecto → commit → ejecución → versión.

## Comando para reconfigurar el correo

```powershell
cd C:\Users\matia\Desktop\pnk\carta-digital-node; $env:SMTP_HOST='smtp.gmail.com'; $env:SMTP_PORT='465'; $env:SMTP_USER='<gmail que envia>'; $env:DESTINO='matias.nonque@inacapmail.cl'; & "C:\Program Files\Git\bin\bash.exe" infra/aws/jenkins-correo.sh
```

(Usar Git Bash, no el `bash` de PowerShell, que es WSL y no tiene el AWS CLI.)

## Al terminar el día / la evaluación

- **Cerrar el acceso a Jenkins** si no se está mostrando: `bash infra/aws/jenkins-acceso.sh cerrar` (para el día de la evaluación: `cloudflare` y, si hace falta, `abrir <IP>/32`).
  Ojo: con el acceso cerrado, GitHub Actions no llega a Jenkins y el workflow queda en rojo.
- **Laboratorio de AWS**: al apagarlo vencen las credenciales; al encenderlo, pegar el bloque `[default]` en `~/.aws/credentials`. La instancia de Jenkins se reinicia sola.
- **Al terminar la evaluación (costos)**: `bash infra/aws/jenkins-destruir.sh`, `bash infra/aws/destruir.sh` y borrar los registros `carta` y `jenkins` en Cloudflare
  (`docs/REVERTIR_CAMBIOS_16NOV.md`). Borrar también los secrets de GitHub y la contraseña de aplicación de Gmail.

## Trampas conocidas

- Cloudflare devuelve 403 a clientes sin User-Agent de navegador: usar `-A "Mozilla/5.0"` contra `jenkins.academiafightclub.cl`.
- Dos builds a la vez en el mismo Jenkins comparten nombres de contenedor: lanzarlos uno después del otro.
- Dependency-Check solo corre si existe `nvd_api_key` en `pnk-secretos` (ya copiada al Jenkins de AWS).
- `git push` puede colgarse esperando el login de GitHub: lanzarlo en segundo plano y completar el diálogo.
- Al editar el `Jenkinsfile` con scripts, la terminal puede convertir `\\` en `\`: escribir el script en un archivo y validar con `POST /pipeline-model-converter/validate`.
