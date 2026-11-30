# Qué falta (actualizado el 30/11/2026, tarde-noche)

Documento corto para retomar sin releer la conversación. Historial detallado: `docs/TRASPASO_30NOV.md`. Estado de la entrega: `docs/INFORME_EVA4.md`, `docs/PENDIENTE_EVA4.md`.

## Dónde estamos

- **Jenkins oficial = el de AWS**: `https://jenkins.academiafightclub.cl` (cuentas `matias` y `savka`; claves: `bash infra/aws/jenkins-acceso.sh clave <matias|savka>`). Guía: `docs/JENKINS_AWS.md`.
- **Jenkins local** (`pnk-jenkins`, :8081): job `carta-digital` **desactivado** (evita despliegues en paralelo). Guarda el historial de #18 (bloqueo) y #19 (corrección). Reactivar: botón *Enable* del job.
- **Producción desplegada desde AWS Jenkins**: `produccion` #3 SUCCESS (seis filtros + aprobación humana), versión `83c6df8`, `https://carta.academiafightclub.cl/api/health` → 200, dos backends sanos.
- **Correo funcionando**: `infra/aws/jenkins-correo.sh` se ejecutó con éxito (llegó el correo de prueba a `matias.nonque@inacapmail.cl`). Remitente: cuenta Gmail con contraseña de aplicación (guardada solo dentro de Jenkins). Destinatario en `$SECRETOS/notify_email` (no está en el repo, que es público).
- **GitHub**: `carta-digital-node` y `qa` en `c0ae959` (avisos por correo en el `Jenkinsfile`, workflow `.github/workflows/jenkins.yml`, corrección de la prueba `estado.test.js`). `produccion` sigue en `83c6df8` (sin los avisos todavía).
- **Estado de los builds al cerrar la sesión (30/11 ~19:00)**: `qa` #4 estaba EN CURSO (commit `c0ae959`; debe terminar en verde y mandar correo de resultado; el #3 había fallado por la prueba intermitente ya corregida). `produccion` #4 estaba **esperando aprobación con el commit viejo `83c6df8`** (el mismo que ya está en producción): **no aprobarlo; abortarlo** (botón *Abortar*). Producción real no cambia con eso.
- **Comprobar al retomar**: `https://carta.academiafightclub.cl/api/health` → `"version":"83c6df8"` (o la nueva si se despliega otra), y el correo de `qa` #4 en la bandeja (y en spam).

## Pendiente, en orden

1. **Verificar `qa` en verde con el correo.** `qa` #3 falló por una prueba intermitente (`tests/funcionales/estado.test.js`: el nombre aleatorio del contenedor contenía "db", igual al host de la base). Corregida en el commit `7563864`. Al subirla, `qa` #4 debe pasar y mandar el correo de resultado.
2. **Subir `produccion`** (`git push origin HEAD:refs/heads/produccion`, con OK del usuario): dispara un build con aprobación y despliegue. Deben llegar 3 correos: *Aprobación pendiente*, *APROBADO por <usuario>* y *resultado final*. Aprobar en Jenkins (*Aprobar y desplegar*, cuenta `matias` o `savka`).
3. **Hacer que aparezca en GitHub Actions** (`.github/workflows/jenkins.yml` ya está en el repo; faltan dos *secrets*):
   1. En Jenkins: usuario `matias` (arriba a la derecha) → *Configure* → *API Token* → *Add new token* (nombre `github-actions`) → copiarlo (se ve una sola vez).
   2. En PowerShell, dentro del repo:
      ```powershell
      gh secret set JENKINS_USER --body matias --repo matiasNon/pnkSecurity
      gh secret set JENKINS_TOKEN --repo matiasNon/pnkSecurity     # pega el token cuando lo pida
      ```
   3. Probar: *Actions → Jenkins (qa / produccion) → Run workflow* (rama `qa`), o hacer un push. Debe mostrar el enlace al build y la tabla de etapas.
   - Requiere que el 443 de Jenkins siga abierto a los rangos de Cloudflare (`bash infra/aws/jenkins-acceso.sh cloudflare`); los runners de GitHub entran por Cloudflare.
   - El workflow espera la aprobación humana de `produccion` (hasta 20 min); si nadie aprueba, el workflow termina en rojo.
4. **Capturas de pantalla para el PDF**: Stage View de #18/#19 (Jenkins local) y de `produccion` #3 (AWS); consola de AWS con RDS Multi-AZ y target groups; regenerar el PDF con `python scripts/generar-informe-pdf.py`.
5. **Actualizar documentos**: `INFORME_EVA4.md` (sec. 10/11: ejecución #3 en AWS con Dependency-Check, correos y Actions) y `TRASPASO_30NOV.md` (sec. 3b: Jenkins oficial = AWS).
6. **Pruebas opcionales**: rollback con `v1.0.0` y `--force-failover` de RDS (documentar el resultado).
7. **Rotar claves** (pedido para después): contraseña de aplicación de Gmail que se pegó en el chat (**borrarla en Google y usar una nueva**: `bash`/PowerShell con `jenkins-correo.sh`), administradores de la aplicación en Secrets Manager, archivos temporales con claves; dar a Savka su clave de Jenkins por un canal privado.

## Comando para el correo (si hay que repetirlo)

```powershell
cd C:\Users\matia\Desktop\pnk\carta-digital-node; $env:SMTP_HOST='smtp.gmail.com'; $env:SMTP_PORT='465'; $env:SMTP_USER='<gmail que envia>'; $env:DESTINO='matias.nonque@inacapmail.cl'; & "C:\Program Files\Git\bin\bash.exe" infra/aws/jenkins-correo.sh
```

(Usar el Git Bash, no el `bash` de PowerShell, que es WSL y no tiene el AWS CLI.)

## Antes de terminar la sesión / al final de la evaluación

- **Cerrar el acceso a Jenkins** si no se muestra: `bash infra/aws/jenkins-acceso.sh cerrar` (hoy está abierto a la IP de Matías y a los rangos de Cloudflare; el login es la única barrera).
- **Laboratorio de AWS**: al apagarlo las credenciales vencen; al encenderlo, pegar de nuevo el bloque `[default]` en `~/.aws/credentials`. La instancia de Jenkins se reinicia sola.
- **Al terminar la evaluación (costos)**: `bash infra/aws/jenkins-destruir.sh`, `bash infra/aws/destruir.sh` (aplicación; la base Multi-AZ duplica el costo) y borrar los registros DNS `carta` y `jenkins` en Cloudflare (`docs/REVERTIR_CAMBIOS_16NOV.md`).

## Trampas conocidas (las que más tiempo costaron)

- Cloudflare devuelve **403 a clientes sin User-Agent de navegador**: usar `-A "Mozilla/5.0"` en `curl`/Python contra `jenkins.academiafightclub.cl`.
- Dos builds a la vez en el mismo Jenkins (`qa` y `produccion`) comparten nombres de contenedor: lanzarlos uno después del otro.
- Dependency-Check solo corre si existe `nvd_api_key` en `$SECRETOS` (ya copiada al Jenkins de AWS).
- Dos Jenkins no deben desplegar a la vez sobre el mismo stack `carta-digital`.
- `git push` puede colgarse esperando el login de GitHub: lanzarlo en segundo plano y completar el diálogo.
- Los `\n` dentro de cadenas Groovy del `Jenkinsfile`: al editar con scripts, verificar con el linter (`POST /pipeline-model-converter/validate`).
