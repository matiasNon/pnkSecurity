# Qué falta (actualizado el 30/11/2026, 15:40)

Documento corto para retomar sin releer la conversación. Historial: `docs/TRASPASO_30NOV.md`. Entrega: `docs/INFORME_TECNICO_EVA4.pdf` (generado desde `docs/INFORME_EVA4.md`,
`docs/PRUEBAS_ASVS.md` y `docs/GUIA_REPRODUCIBLE.md` con `python scripts/generar-informe-pdf.py`).

## Estado

- **Jenkins oficial = AWS**: `https://jenkins.academiafightclub.cl` (cuentas `matias` y `savka`; claves: `bash infra/aws/jenkins-acceso.sh clave <usuario>`). Guía: `docs/JENKINS_AWS.md`.
- **Jenkins local** (`pnk-jenkins`, :8081): job desactivado; conserva #18 (bloqueo) y #19 (corrección) para mostrarlos en la defensa.
- **Producción**: `produccion` #5 SUCCESS, aprobado por `matias`; `https://carta.academiafightclub.cl/api/health` → `version: f03b3da`.
- **Correo**: funcionando (Gmail con contraseña de aplicación → `matias.nonque@inacapmail.cl`). Desde el commit `26222db` los correos son HTML con tabla de controles y botones.
- **GitHub Actions**: secrets `JENKINS_USER`/`JENKINS_TOKEN` creados; el workflow quedó verde en `qa` y en `produccion` #5.
- **Informe**: sección 11 (Jenkins en AWS: identidad, credenciales, ejecuciones con enlace, correo, Actions), sección 9 (permisos de `LabRole` y mínimo privilegio propuesto)
  y guía (sección 6 con las dos formas de Jenkins y la tabla de registros de todas las ejecuciones). PDF regenerado (20 páginas).
- **Evidencia nueva**: `docs/evidencias/jenkins-aws/` (etapas y consola de `qa` #1/#2 y `produccion` #3/#5; revisadas, sin claves).

## Pendiente

1. **Capturas de pantalla** (lo único que no puedo hacer yo; mejora la evidencia, no es obligatorio): guardarlas en `docs/evidencias/capturas/` con estos nombres y avisar para
   incluirlas en el PDF:
   - `01-stage-view-18.png` y `02-stage-view-19.png`: Jenkins local (`http://localhost:8081/job/carta-digital/job/produccion/`, el job está desactivado pero se ve).
   - `03-stage-view-aws-produccion-5.png`: `https://jenkins.academiafightclub.cl/job/carta-digital/job/produccion/`.
   - `04-rds-multiaz.png`: consola AWS → RDS → base `carta-digital` → *Configuración* (Multi-AZ: Sí, Acceso público: No).
   - `05-target-groups.png`: consola AWS → EC2 → *Grupos de destino* → backend → *Destinos* (2 healthy en 1a y 1b).
   - `06-github-actions.png`: `https://github.com/matiasNon/pnkSecurity/actions` (ejecuciones en verde).
   - `07-correo.png`: un correo de Jenkins (aprobación pendiente o resultado).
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
