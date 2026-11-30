# Pendientes de la Eva 4 (actualizado el 30/11/2026)

Fuente de los requisitos: `Evaluacion_Programacion_Segura_AWS.pdf` (Desktop). Todo lo de abajo está en la rama `carta-digital-node`, **sin push**.

## 1. Hecho y probado

| Requisito de la rúbrica | Estado | Dónde / evidencia |
|---|---|---|
| **React y Node.js** | Hecho | `frontend/src` (React 19, Vite, react-router; versiones exactas). Vitest 33 pruebas, Jest 307+6, Playwright **13/13** sobre la interfaz compilada (clon limpio) |
| Recorrido de una operación hasta la BD | Hecho | `docs/INFORME_EVA4.md` §5.1 (comentar: `Carta.jsx` → API → `comentario.js` → RDS) |
| Validación y autorización en la API | Hecho | zod + sesión/CSRF/rol/restaurante; fichas en `docs/PRUEBAS_ASVS.md` |
| Repositorio: dependencias fijadas, pruebas, Jenkinsfile, script de despliegue | Hecho | `package-lock.json` y `frontend/package-lock.json`, `Jenkinsfile`, `infra/aws/despliegue.sh` |
| Migraciones de PostgreSQL | Hecho | `db/migrations/` (001–004), se aplican al arrancar el backend |
| Pipeline: pruebas, análisis de código y dependencias, compilación, despliegue; umbrales justificados; evidencia | Hecho | `docs/JENKINS.md`; etapa nueva «QA: interfaz React (Vitest + compilación + sin secretos en el paquete)» |
| Script de despliegue (ambiente + versión, verificación, código de error, recursos previos) | Hecho (simulado) | `infra/aws/despliegue.sh`; **no probado contra AWS real** |
| Credenciales: identidad de Jenkins en AWS, permisos, entrega de secretos | Hecho | `docs/JENKINS.md` |
| Informe técnico en PDF con diagrama | Hecho | `docs/INFORME_TECNICO_EVA4.pdf`, `docs/diagrama-arquitectura.svg` (se regenera con `python scripts/generar-informe-pdf.py`) |
| Guía reproducible (prerrequisitos, script, parámetros, ejemplo ficticio, versión, rollback) | Hecho | `docs/GUIA_REPRODUCIBLE.md` §8–§9 |
| Seis pruebas ASVS con ficha | Hecho | `tests/funcionales/rubrica-asvs.test.js` (6/6) y `docs/PRUEBAS_ASVS.md`; sin defecto que corregir |
| Aprobación manual de un integrante | Hecho | etapa `input` (admin o savka); cuenta `savka` creada en el Jenkins local y en `jenkins/casc.yaml` |
| Script de continuidad (retirar y restituir un destino por el dominio) | Hecho (simulado) | `scripts/continuidad.sh`; **no ejecutado contra AWS real** |
| RDS: respaldos 7 días, snapshot final, Multi-AZ opcional | Plantilla lista | `infra/aws/carta-digital-datos.yaml`, `infra/aws/actualizar-datos.sh`; **no aplicado en AWS** |

## 2. Falta (necesita el laboratorio de AWS activo o decisiones del equipo)

1. **Activar RDS Multi-AZ** (obligatorio para el despliegue evaluado):
   `MULTI_AZ=true bash infra/aws/actualizar-datos.sh` y guardar la salida de `aws rds describe-db-instances` (`MultiAZ: true`, `PubliclyAccessible: false`) y la regla del
   Security Group (5432 solo desde el SG de la aplicación). Hacer una lectura/escritura con datos ficticios. La conmutación por error es opcional (`aws rds reboot-db-instance --force-failover`).
2. **Dos ejecuciones de Jenkins con las mismas reglas** y sus dos commits:
   - *Commit A (bloqueo):* un cambio que incumpla un control (p. ej. `npm i lodash@4.17.15` o una prueba de seguridad rota) en la rama `produccion`.
     La pipeline debe quedar roja y omitir «Aprobación» y «Despliegue».
   - *Commit B (corrección):* el arreglo; la pipeline pasa, un integrante aprueba, se despliega. Verificar `https://<dominio>/api/health` → `version` = commit B.
   - Anotar ambos hashes, enlaces/capturas de las dos ejecuciones y completar la tabla final de `docs/PRUEBAS_ASVS.md`. Etiquetar la versión buena (`git tag v1.0.0`) para el rollback.
3. **Primera ejecución real de `despliegue.sh`** y de la etapa de aprobación (hoy solo validadas por simulación y por el linter de Jenkins).
4. **Demostración de continuidad:** `bash scripts/continuidad.sh https://<dominio-cloudflare>` con ambos destinos sanos; guardar el CSV de `reports/continuidad/` y el resumen.
5. **Revisión de credenciales** en los registros de la pipeline reales (consola y `reports/`) tras la primera ejecución en AWS.
6. **Regenerar el PDF** al terminar (`python scripts/generar-informe-pdf.py`) para incluir los hashes y resultados reales.

## 3. Pendientes operativos

- **Push**: nada está en GitHub. `carta-digital-node` tiene todos estos commits (más `bccba3a`). Un push a `qa` o `produccion` dispara Jenkins y un despliegue en AWS: usar el laboratorio correcto y avisar a Savka.
- **Cuenta `savka`**: la clave está en `~/.pnk_jenkins_savka` (equipo del desarrollador); entregársela a Savka por un canal privado. Al recrear Jenkins se necesita `JENKINS_SAVKA_PASSWORD`.
- **Limpieza de ramas** (confirmar antes de borrar en GitHub): locales `entrega-completa-local`, `respaldo-pre-consolidacion` y `respaldo-mejoras-anterior` tienen commits que no están en otra rama
  (6, 6 y 2); `origin/front-back-separados` no tiene commits propios, pero el manual de Savka y un comentario de `desplegar.sh` la mencionan. `qa` y `produccion` se conservan (las usa Jenkins).
- Rotar credenciales expuestas (contraseña de Jenkins, claves de los administradores, `/tmp/opcion6.txt`).
- Borrar la carta de prueba «Carta de prueba (persistencia)» de RestoPenka (desde el panel) y, tras la evaluación, el CNAME `carta` de `academiafightclub.cl` (`docs/REVERTIR_CAMBIOS_16NOV.md`).
- Contenedores locales encendidos: `pnk-jenkins` (y los `pcstack-*`, que no son de este proyecto).
- Fechas: entrega lunes 30/11 o lunes 7/12; examen 14/12; del 13 al 18/12 el profesor está en defensas de tesis.

## 4. Notas

- La rama `react-migracion` ya se fusionó en `carta-digital-node` y se borró.
- Se probó en un clon limpio de Git (`git -c core.autocrlf=false clone`), no en el árbol de trabajo de Windows (los saltos de línea CRLF rompen las pruebas de integridad SRI locales).
- Las pruebas visuales de la interfaz React las cubre Playwright (13 flujos con capturas en `docs/evidencias/qa`, que se regeneran al correr los e2e); no se revisó a ojo cada pantalla.
