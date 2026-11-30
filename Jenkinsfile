// Pipeline CI/CD de la carta digital PNK (4.a entrega).
// Ramas: carta-digital-node (desarrollo) y qa corren todos los filtros; SOLO la rama produccion despliega.
//   Desarrollo (lint + SAST) -> QA (pruebas funcionales con IA + e2e) -> FILTRO DE SEGURIDAD (OWASP / MITRE)
//   -> despliegue automatico a produccion SOLO si todo lo anterior pasa.
// Si hay errores, vulnerabilidades altas o librerias deprecadas, el despliegue se rechaza y se notifican los problemas.
// Avisos por correo (HTML). El destinatario NO esta en el repositorio (es publico): vive en $SECRETOS/notify_email y el servidor
// SMTP se configura una sola vez con infra/aws/jenkins-correo.sh. La direccion publica de Jenkins (para los enlaces) se lee de
// $SECRETOS/public_url. Si falta la configuracion, el aviso se omite y el build NO falla.
def esc(def s) { return (s == null ? '' : s.toString()).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;') }

def urlBuild() {
  def base = fileExists('/var/jenkins_home/pnk-secretos/public_url') ? readFile('/var/jenkins_home/pnk-secretos/public_url').trim() : ''
  def u = env.BUILD_URL ?: ''
  if (base && env.JENKINS_URL && u.startsWith(env.JENKINS_URL)) {
    u = (base.endsWith('/') ? base : base + '/') + u.substring(env.JENKINS_URL.length())
  }
  return u
}

def duracion() {
  try {
    long s = (System.currentTimeMillis() - currentBuild.startTimeInMillis) / 1000
    return "${(long) (s / 60)} min ${s % 60} s"
  } catch (Exception e) {
    return currentBuild.durationString.replace(' and counting', '')
  }
}

// tipo: 'ok' | 'fallo' | 'aviso' | 'info'
def notificar(String asunto, String tipo, String titulo, String mensaje, List botones = []) {
  try {
    def archivo = '/var/jenkins_home/pnk-secretos/notify_email'
    if (!fileExists(archivo)) { echo 'Correo no configurado (falta notify_email): aviso omitido'; return }
    def para = readFile(archivo).trim()
    if (!para) { return }
    def color = [ok: '#1a7f37', fallo: '#cf222e', aviso: '#9a6700', info: '#0969da'][tipo] ?: '#0969da'
    def url = urlBuild()
    def repo = 'https://github.com/matiasNon/pnkSecurity'
    def commit = '?', autor = '?', msj = '?', sha = env.GIT_COMMIT ?: ''
    try {
      def info = sh(returnStdout: true, script: 'git log -1 --format="%h%x1f%an%x1f%s" 2>/dev/null || true').trim()
      def p = info.split('\u001f')
      if (p.size() == 3) { commit = p[0]; autor = p[1]; msj = p[2] }
    } catch (Exception e) { }
    def filas = ''
    try {
      sh 'bash scripts/resumen-correo.sh || true'
      if (fileExists('reports/correo-resumen.html')) { filas = readFile('reports/correo-resumen.html') }
    } catch (Exception e) { }
    def td = 'padding:6px 10px;border-bottom:1px solid #eee'
    def dato = { k, v -> "<tr><td style=\"${td};color:#57606a;width:150px\">${k}</td><td style=\"${td}\">${v}</td></tr>" }
    def datos = dato('Rama', esc(env.BRANCH_NAME)) +
      dato('Commit', sha ? "<a href=\"${repo}/commit/${sha}\" style=\"color:#0969da\">${esc(commit)}</a> &mdash; ${esc(msj)}" : esc(commit)) +
      dato('Autor', esc(autor)) +
      dato('Build', "<a href=\"${url}\" style=\"color:#0969da\">#${env.BUILD_NUMBER}</a>") +
      dato('Duracion', esc(duracion())) +
      (env.APROBO ? dato('Aprobado por', "<b>${esc(env.APROBO)}</b>") : '')
    def links = ''
    botones.each { b -> links += "<a href=\"${b[1]}\" style=\"display:inline-block;margin:4px 6px 4px 0;padding:8px 14px;border-radius:6px;text-decoration:none;font-weight:bold;${b.size() > 2 && b[2] ? "background:${color};color:#fff" : 'background:#f6f8fa;color:#24292f;border:1px solid #d0d7de'}\">${b[0]}</a>" }
    links += "<a href=\"${url}\" style=\"display:inline-block;margin:4px 6px 4px 0;padding:8px 14px;border-radius:6px;text-decoration:none;background:#f6f8fa;color:#24292f;border:1px solid #d0d7de\">Ver build</a>"
    links += "<a href=\"${url}console\" style=\"display:inline-block;margin:4px 6px 4px 0;padding:8px 14px;border-radius:6px;text-decoration:none;background:#f6f8fa;color:#24292f;border:1px solid #d0d7de\">Consola</a>"
    def bloque = filas ? '''<h3 style="font-size:15px;margin:18px 0 6px">Controles de seguridad y pruebas</h3>
<table style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f6f8fa"><th style="text-align:left;padding:6px 10px">Control</th><th style="text-align:left;padding:6px 10px">Resultado</th><th style="text-align:left;padding:6px 10px">Detalle</th></tr>FILAS</table>
<p style="font-size:12px;color:#57606a;margin:8px 0 0">Umbral de bloqueo: CVSS &ge; 7 (alta o critica), cualquier secreto, cualquier prueba fallida, alertas altas de ZAP.</p>'''.replace('FILAS', filas) : ''
    def html = """<div style="font-family:Segoe UI,Arial,sans-serif;max-width:680px;margin:auto;color:#24292f">
<div style="background:${color};color:#fff;padding:16px 20px;border-radius:8px 8px 0 0">
<div style="font-size:12px;opacity:.85">Carta digital PNK &middot; Jenkins (AWS)</div>
<div style="font-size:20px;font-weight:bold;margin-top:4px">${esc(titulo)}</div></div>
<div style="border:1px solid #d0d7de;border-top:0;border-radius:0 0 8px 8px;padding:16px 20px">
<p style="margin:0 0 12px">${mensaje}</p>
<div style="margin:0 0 14px">${links}</div>
<table style="border-collapse:collapse;width:100%;font-size:14px">${datos}</table>
${bloque}
<p style="font-size:12px;color:#6e7781;margin:16px 0 0">Mensaje automatico del pipeline CI/CD (Jenkinsfile). Programacion Segura CI3064 &middot; INACAP La Serena.</p>
</div></div>"""
    mail to: para, subject: "[PNK] ${asunto}", body: html, mimeType: 'text/html', charset: 'UTF-8'
  } catch (Exception e) {
    echo "No se pudo enviar el correo (${e.message}); el build continua"
  }
}

pipeline {
  agent any
  options {
    timestamps()
    ansiColor('xterm')
    timeout(time: 60, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
  }
  environment {
    CI_PROJECT = 'pnk-ci'
    CI = 'docker compose -p pnk-ci -f docker-compose.yml -f docker-compose.qa.yml -f docker-compose.ci.yml'
    PROD = 'docker compose -p pnk-prod -f docker-compose.yml -f docker-compose.prod.yml'
    JENKINS_CONTAINER = 'pnk-jenkins'
    SECRETOS = '/var/jenkins_home/pnk-secretos'   // .env.prod, carta.crt y carta.key: fuera del repositorio
    // Cuentas de Jenkins que pueden aprobar el despliegue (los dos integrantes del equipo): al menos UNA persona debe
    // aprobar el cambio antes de que llegue a produccion (control de dos personas). La aprobacion queda registrada.
    APROBADORES = 'matias,savka'   // informativo: el input de la etapa de aprobacion usa el mismo valor como literal
  }

  stages {
    stage('Preparar') {
      steps {
        sh 'rm -rf reports && mkdir -p reports/seguridad reports/qa'
        sh 'node -v && npm -v && docker version --format "Docker {{.Server.Version}}"'
        sh 'npm ci --no-audit --no-fund'
        // Interfaz React: dependencias con versiones fijas (frontend/package-lock.json).
        sh 'cd frontend && npm ci --no-audit --no-fund'
      }
    }

    // ---------- 1. DESARROLLO ----------
    stage('Desarrollo: lint + SAST') {
      steps {
        // eslint con eslint-plugin-security (CWE de inyeccion, regex inseguras, eval...). Los errores bloquean la pipeline.
        sh 'npx eslint src scripts tests frontend/src frontend/vite.config.js -f json -o reports/seguridad/eslint-sast.json || true'
        sh 'npm run lint'
      }
    }

    // ---------- 2. QA (pruebas funcionales generadas con IA) ----------
    stage('QA: ambiente efimero') {
      steps {
        sh '$CI down -v --remove-orphans || true'
        sh '$CI build backend frontend tests e2e'
        sh '$CI up -d db backend frontend'
        sh '''
          for i in $(seq 1 40); do
            [ "$(docker inspect -f '{{.State.Health.Status}}' ${CI_PROJECT}-backend-1 2>/dev/null)" = "healthy" ] \
              && [ "$(docker inspect -f '{{.State.Health.Status}}' ${CI_PROJECT}-frontend-1 2>/dev/null)" = "healthy" ] && exit 0
            sleep 3
          done
          echo "La aplicacion QA no llego a estado healthy"; $CI logs backend frontend | tail -40; exit 1
        '''
      }
    }
    stage('QA: pruebas funcionales (Jest + Supertest)') {
      steps {
        sh '''
          docker rm -f ci-tests >/dev/null 2>&1 || true
          set +e
          $CI run --name ci-tests tests
          rc=$?
          docker cp ci-tests:/app/reports/. reports/qa/ || true
          docker rm -f ci-tests >/dev/null 2>&1
          exit $rc
        '''
      }
      post { always { junit allowEmptyResults: true, testResults: 'reports/qa/junit.xml' } }
    }
    stage('QA: interfaz React (Vitest + compilacion)') {
      steps {
        // Pruebas de componentes y compilacion de la interfaz con las versiones fijas del lockfile.
        sh '''
          cd frontend
          npm test
          npm run build
          # El paquete compilado no debe contener claves ni secretos (las claves privilegiadas quedan fuera del paquete React).
          if grep -rEq "AKIA[0-9A-Z]{16}|aws_secret_access_key|BEGIN (RSA |EC )?PRIVATE KEY|SESSION_SECRET|DB_PASSWORD" dist; then
            echo "El paquete React contiene un posible secreto"; exit 1
          fi
          echo "Paquete React sin secretos"
        '''
      }
    }
    stage('QA: extremo a extremo (Playwright)') {
      steps {
        sh '''
          docker rm -f ci-e2e >/dev/null 2>&1 || true
          set +e
          $CI run --name ci-e2e -e EVIDENCIA_DIR=/tmp/evidencia e2e
          rc=$?
          mkdir -p reports/qa/e2e reports/qa/evidencia
          docker cp ci-e2e:/app/reports/. reports/qa/e2e/ || true
          docker cp ci-e2e:/tmp/evidencia/. reports/qa/evidencia/ || true
          docker rm -f ci-e2e >/dev/null 2>&1
          exit $rc
        '''
      }
      post { always { junit allowEmptyResults: true, testResults: 'reports/qa/e2e/e2e-junit.xml' } }
    }

    // ---------- 3. FILTRO DE SEGURIDAD (OWASP / MITRE) ----------
    stage('Filtro de seguridad') {
      parallel {
        stage('Secretos (Gitleaks)') {
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              sh '''
                docker run --rm --volumes-from $JENKINS_CONTAINER -w "$WORKSPACE" ghcr.io/gitleaks/gitleaks:latest \
                  detect --source . --config .gitleaks.toml --redact --exit-code 1 \
                  --report-format json --report-path reports/seguridad/gitleaks.json
              '''
            }
          }
        }
        stage('Dependencias (npm audit + OSV)') {
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              // Librerias con CVE alto/critico o deprecadas: rechaza el despliegue.
              sh '''
                set +e
                npm audit --omit=dev --audit-level=high --json > reports/seguridad/npm-audit.json
                npm audit --omit=dev --audit-level=high
                rc1=$?
                # Interfaz React (paquete React/Vite): mismo umbral.
                (cd frontend && npm audit --omit=dev --audit-level=high --json > ../reports/seguridad/npm-audit-frontend.json; npm audit --omit=dev --audit-level=high)
                rc1=$((rc1 + $?))
                docker run --rm --volumes-from $JENKINS_CONTAINER -w "$WORKSPACE" ghcr.io/google/osv-scanner:latest \
                  scan source --lockfile package-lock.json --lockfile frontend/package-lock.json --format json --output reports/seguridad/osv-scanner.json
                docker run --rm --volumes-from $JENKINS_CONTAINER -w "$WORKSPACE" ghcr.io/google/osv-scanner:latest \
                  scan source --lockfile package-lock.json --lockfile frontend/package-lock.json
                # Politica: bloquea CVSS >= 7 (alto/critico); las severidades medias/bajas se informan pero no bloquean.
                ALTAS=$(jq '[.results[].packages[].groups[] | select((.max_severity | tonumber? // 0) >= 7)] | length' reports/seguridad/osv-scanner.json)
                echo "OSV: vulnerabilidades con CVSS >= 7: $ALTAS"
                [ "$ALTAS" = "0" ]
                rc2=$?
                [ $rc1 -eq 0 ] && [ $rc2 -eq 0 ]
              '''
            }
          }
        }
        stage('Librerias deprecadas') {
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              // Rechaza el despliegue si una dependencia de produccion esta marcada como deprecated en npm.
              sh 'node scripts/revisar-deprecadas.js'
            }
          }
        }
        stage('OWASP Dependency-Check') {
          when { expression { fileExists("${env.SECRETOS}/nvd_api_key") } }
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              // Cruza las dependencias con la base NVD (CVE y CWE que administra MITRE). Falla con CVSS >= 7.
              sh '''
                set +x   # evita que la clave NVD se imprima en el log de la consola
                mkdir -p reports/seguridad/dependency-check
                DC="docker run --rm -u root --volumes-from $JENKINS_CONTAINER -w $WORKSPACE -v odc_data:/usr/share/dependency-check/data owasp/dependency-check:latest --scan package-lock.json --scan frontend/package-lock.json --format ALL --out reports/seguridad/dependency-check --failOnCVSS 7 --project carta-digital-pnk"
                $DC --nvdApiKey "$(cat $SECRETOS/nvd_api_key)" > reports/seguridad/dependency-check/consola.log 2>&1
                rc=$?
                cat reports/seguridad/dependency-check/consola.log
                # Si la API de NVD esta caida (503) no se puede actualizar: se reintenta con la copia local ya descargada.
                # La compuerta (CVSS >= 7) se aplica igual; solo cambia que los datos pueden tener unas horas de antiguedad.
                if [ $rc -ne 0 ] && grep -q "Error updating the NVD Data" reports/seguridad/dependency-check/consola.log; then
                  echo "NVD no disponible: se analiza con la base local (--noupdate)"
                  $DC --noupdate
                  rc=$?
                fi
                exit $rc
              '''
            }
            dependencyCheckPublisher pattern: 'reports/seguridad/dependency-check/dependency-check-report.xml', failedTotalHigh: 0, failedTotalCritical: 0
          }
        }
        stage('Imagen (Trivy: CVE / CWE)') {
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              // CVE y CWE son catalogos de MITRE: Trivy reporta cada hallazgo con su identificador.
              sh '''
                set +e
                # Se escanean las DOS imagenes: backend (Node) y frontend (nginx).
                rc=0
                for img in carta-backend:latest carta-frontend:local; do
                  nombre=$(echo "$img" | cut -d: -f1)
                  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy_cache:/root/.cache/ \
                    docker.io/aquasec/trivy:latest image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 0 \
                    --format json "$img" > reports/seguridad/trivy-$nombre.json
                  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy_cache:/root/.cache/ \
                    docker.io/aquasec/trivy:latest image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 "$img" || rc=1
                done
                exit $rc
              '''
            }
          }
        }
        stage('DAST (OWASP ZAP baseline)') {
          steps {
            catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
              // Escaneo al ambiente QA: cabeceras, cookies, XSS reflejado, SQLi...
              sh '''
                docker rm -f ci-zap >/dev/null 2>&1 || true
                docker volume rm -f zap_wrk >/dev/null 2>&1 || true
                set +e
                docker create --name ci-zap --network ${CI_PROJECT}_interna -u root -v zap_wrk:/zap/wrk ghcr.io/zaproxy/zaproxy:stable                   zap-baseline.py -t http://carta:8080/restaurantes/africa-restobar -c zap-rules.conf -r zap.html -J zap.json -j >/dev/null
                docker cp security/zap-rules.conf ci-zap:/zap/wrk/zap-rules.conf
                docker start -a ci-zap
                rc=$?
                docker cp ci-zap:/zap/wrk/zap.html reports/seguridad/zap.html
                docker cp ci-zap:/zap/wrk/zap.json reports/seguridad/zap.json
                docker rm -f ci-zap >/dev/null 2>&1
                docker volume rm -f zap_wrk >/dev/null 2>&1
                # 0 = limpio, 2 = solo advertencias (pasa); 1 = regla FAIL de security/zap-rules.conf; otro = ZAP no pudo escanear (tambien falla)
                [ -s reports/seguridad/zap.json ] || { echo "ZAP no genero informe: el escaneo no se ejecuto"; exit 1; }
                [ $rc -eq 0 ] || [ $rc -eq 2 ]
              '''
            }
          }
        }
      }
    }

    // Aviso por correo: todo paso y el despliegue espera aprobacion (expira en 20 min).
    stage('Aviso de aprobacion') {
      when { expression { currentBuild.currentResult == 'SUCCESS' && env.BRANCH_NAME == 'produccion' } }
      steps {
        script {
          def limite = sh(returnStdout: true, script: 'TZ=America/Santiago date -d "+20 min" "+%H:%M" 2>/dev/null || true').trim()
          notificar("Aprobacion pendiente: produccion #${env.BUILD_NUMBER}", 'aviso', 'Despliegue esperando tu aprobacion',
            "Todas las pruebas y los filtros de seguridad pasaron. El despliegue a produccion espera que <b>matias</b> o <b>savka</b> lo apruebe o lo rechace" +
            (limite ? " antes de las <b>${limite}</b> (hora de Chile)" : '') + '; si nadie responde en 20 minutos se cancela solo y no se despliega nada.',
            [['Aprobar o rechazar', "${urlBuild()}input/", true]])
        }
      }
    }

    // ---------- 4a. APROBACION HUMANA (solo en produccion y solo si todo paso) ----------
    // El pipeline se detiene aqui hasta que un integrante aprueba en Jenkins ("Aprobar y desplegar"). Si nadie aprueba en
    // 20 minutos o alguien rechaza, el build se aborta y NO se despliega nada.
    stage('Aprobacion del despliegue') {
      when {
        beforeInput true
        expression { currentBuild.currentResult == 'SUCCESS' && env.BRANCH_NAME == 'produccion' }
      }
      options { timeout(time: 20, unit: 'MINUTES') }
      input {
        message 'Todos los filtros de seguridad y las pruebas pasaron. ¿Aprobar el despliegue a produccion?'
        ok 'Aprobar y desplegar'
        // Literal: la directiva input se evalua antes del bloque environment, asi que no puede usar APROBADORES.
        submitter 'matias,savka'
        submitterParameter 'APROBO'
      }
      steps {
        // APROBO la fija Jenkins con la cuenta que pulso "Aprobar y desplegar"; el registro queda como evidencia del build.
        sh 'mkdir -p reports && echo "Aprobado por $APROBO - commit $(git rev-parse --short HEAD) - build $BUILD_NUMBER" | tee reports/aprobacion.txt'
        script {
          notificar("APROBADO por ${env.APROBO}: produccion #${env.BUILD_NUMBER}", 'info', "Aprobado por ${env.APROBO}",
            "El despliegue fue aprobado por <b>${esc(env.APROBO)}</b>. Comienza la actualizacion de produccion: las instancias se reemplazan de a una (sin corte) y al final se verifica la version publicada.")
        }
      }
    }

    // ---------- 4b. DESPLIEGUE A PRODUCCION (solo si todo paso y un integrante lo aprobo) ----------
    stage('Despliegue a produccion') {
      when {
        expression { currentBuild.currentResult == 'SUCCESS' && env.BRANCH_NAME == 'produccion' }
      }
      steps {
        // Con $SECRETOS/ec2_host (IP o nombre de la EC2) se despliega en AWS por SSH con una llave exclusiva de Jenkins
        // (id_deploy, fuera del repositorio); sin ese archivo se despliega en el Docker local (laboratorio).
        sh '''
          # Alta disponibilidad (infra/aws): con $SECRETOS/aws_stack (nombre del stack) y $SECRETOS/aws_credentials
          # (credenciales del Learner Lab; caducan con la sesion y se pegan de nuevo en cada sesion) se invoca el script versionado
          # infra/aws/despliegue.sh <ambiente> <version>: reemplaza las instancias de los dos ASG de a una (actualizar.sh), y despues
          # comprueba que el servicio este ACTIVO y que /api/health informe el commit de este build (si no, falla con codigo 4).
          # (AWS Academy bloquea "instance refresh" con una SCP; el reemplazo escalonado logra lo mismo sin cortar el servicio.)
          # Sin SSH: los Security Groups solo aceptan trafico del balanceador.
          if [ -f $SECRETOS/aws_stack ] && [ -f $SECRETOS/aws_credentials ]; then
            STACK=$(tr -d '[:space:]' < $SECRETOS/aws_stack)
            # --volumes-from: el daemon de Docker no ve las rutas del contenedor de Jenkins, asi que el espacio de trabajo y los
            # secretos se comparten con el volumen de Jenkins (con -v apareceria una carpeta vacia).
            docker run --rm --volumes-from $JENKINS_CONTAINER --entrypoint bash -e STACK="$STACK" -e AWS_REGION=us-east-1               -e AWS_SHARED_CREDENTIALS_FILE=$SECRETOS/aws_credentials               -e COMMIT_ESPERADO="$(git rev-parse --short HEAD)"               amazon/aws-cli:2.31.0 "$WORKSPACE/infra/aws/despliegue.sh" produccion produccion               && { echo "Produccion (AWS alta disponibilidad) actualizada"; exit 0; }
            echo "Fallo la actualizacion en AWS"; exit 1
          fi
          if [ -f $SECRETOS/ec2_host ]; then
            HOST=$(tr -d '[:space:]' < $SECRETOS/ec2_host)
            SSH="ssh -i $SECRETOS/id_deploy -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=$SECRETOS/known_hosts -o ConnectTimeout=15 ubuntu@$HOST"
            echo "Desplegando en AWS ($HOST)"
            $SSH "cd /opt/carta-digital && sudo git fetch -q origin produccion && sudo git reset -q --hard origin/produccion && sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build"
            for i in $(seq 1 30); do
              curl -sk -m 10 https://$HOST/health | grep -q '"ok"' && { echo "Produccion (AWS) OK"; exit 0; }
              sleep 5
            done
            echo "AWS no respondio /health"; $SSH "sudo docker compose -f /opt/carta-digital/docker-compose.yml -f /opt/carta-digital/docker-compose.prod.yml logs --tail 30" || true; exit 1
          fi
          test -f $SECRETOS/.env.prod && test -f $SECRETOS/carta.crt && test -f $SECRETOS/carta.key || { echo "Faltan secretos en $SECRETOS"; exit 1; }
          cp $SECRETOS/.env.prod .env.prod
          bash infra/cargar-certificado.sh $SECRETOS/carta.crt $SECRETOS/carta.key
          $PROD up -d --build
          for i in $(seq 1 30); do
            docker run --rm --network pnk-prod_interna curlimages/curl:latest -sk https://nginx/health | grep -q '"ok"' && { echo "Produccion OK"; exit 0; }
            sleep 3
          done
          echo "El despliegue no respondio /health"; $PROD logs --tail 30; exit 1
        '''
      }
      post { always { sh 'rm -f .env.prod' } }
    }
  }

  post {
    always {
      sh '$CI down -v --remove-orphans || true'
      sh '''
        {
          echo "# Resumen del pipeline #${BUILD_NUMBER}"
          echo
          echo "## Hallazgos"
          [ -f reports/seguridad/npm-audit.json ] && jq -r '"- npm audit: " + (.metadata.vulnerabilities|tostring)' reports/seguridad/npm-audit.json 2>/dev/null
          [ -f reports/seguridad/gitleaks.json ] && echo "- gitleaks: $(jq length reports/seguridad/gitleaks.json 2>/dev/null) secretos"
          [ -f reports/seguridad/zap.json ] && jq -r '.site[0].alerts[] | "- ZAP [" + .riskdesc + "] " + .name' reports/seguridad/zap.json 2>/dev/null
        } > reports/resumen-pipeline.md || true
      '''
      archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true, fingerprint: true
      publishHTML target: [reportName: 'Informe QA (Jest)', reportDir: 'reports/qa', reportFiles: 'informe-qa.html', keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true]
      publishHTML target: [reportName: 'OWASP ZAP', reportDir: 'reports/seguridad', reportFiles: 'zap.html', keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true]
    }
    success { echo 'Pipeline OK: la version paso todos los filtros y quedo desplegada en produccion.' }
    failure {
      echo 'DESPLIEGUE RECHAZADO: revise las etapas en rojo (pruebas, dependencias, secretos, imagen o ZAP).'
    }
    aborted { echo 'Build abortado: el despliegue fue rechazado, expiro la aprobacion o alguien lo cancelo. No se desplego nada.' }
    cleanup {
      // Un correo por build con el resultado final, sea cual sea (SUCCESS, FAILURE, ABORTED, UNSTABLE).
      script {
        def res = currentBuild.currentResult
        def prod = env.BRANCH_NAME == 'produccion'
        def corto = (env.GIT_COMMIT ?: '').take(7)
        def sitio = 'https://carta.academiafightclub.cl'
        def t = [SUCCESS: ['ok', prod ? 'Desplegado en produccion' : 'Pipeline aprobado',
                           prod ? "Todas las pruebas y los filtros pasaron, se aprobo y la version <b>${corto}</b> quedo publicada en <a href='${sitio}'>${sitio}</a> (verificada en /api/health)."
                                : 'Todas las pruebas y los filtros de seguridad pasaron. Esta rama no despliega; para publicar, el cambio se pasa a produccion.'],
                 FAILURE: ['fallo', 'Pipeline bloqueado', 'Al menos una prueba o un filtro de seguridad no paso (ver BLOQUEA en la tabla y las etapas en rojo). <b>No se desplego nada</b>; produccion sigue con la version anterior.'],
                 ABORTED: ['aviso', 'Despliegue no realizado', 'El build se detuvo: el despliegue fue <b>rechazado</b>, expiro el plazo de aprobacion o alguien lo cancelo. <b>No se desplego nada</b>; produccion sigue con la version anterior.'],
                 UNSTABLE: ['aviso', 'Pipeline inestable', 'Hubo pruebas con fallas; revise el informe de pruebas.']][res] ?: ['info', res, res]
        def botones = []
        if (prod && res == 'SUCCESS') { botones << ['Abrir el sitio', sitio, true] }
        botones << ['Informe ZAP', "${urlBuild()}OWASP_20ZAP/"]
        botones << ['Informe de pruebas', "${urlBuild()}testReport/"]
        notificar("${env.BRANCH_NAME} #${env.BUILD_NUMBER}: ${res}", t[0], t[1], t[2], botones)
      }
    }
  }
}
