#!/usr/bin/env bash
# Configura el correo del Jenkins de AWS (una sola vez): servidor SMTP + destinatario de los avisos del pipeline
# (aprobacion pendiente, aprobado/rechazado y resultado de cada build). Envia un correo de PRUEBA antes de activar los avisos.
#   bash infra/aws/jenkins-correo.sh
# Pide por teclado (la clave NO se muestra, no queda en el historial ni en el repositorio):
#   - servidor SMTP (por defecto smtp.gmail.com), puerto (465, SSL), usuario y CLAVE DE APLICACION del correo que ENVIA
#     (Gmail: Cuenta de Google > Seguridad > Verificacion en 2 pasos > Contrasenas de aplicaciones)
#   - correo que RECIBE los avisos
# El destinatario queda en el volumen de Jenkins ($SECRETOS/notify_email), no en el repositorio (es publico).
set -euo pipefail
command -v aws >/dev/null 2>&1 || PATH="$PATH:/c/Program Files/Amazon/AWSCLIV2"
STACK="${STACK_JENKINS:-carta-jenkins}"
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}" AWS_PAGER=""
AQUI="$(cd "$(dirname "$0")" && pwd)"
J="${JENKINS_AWS_URL:-https://jenkins.academiafightclub.cl}"

# Los datos que no son secretos pueden venir en variables (SMTP_HOST, SMTP_PORT, SMTP_USER, DESTINO); la clave siempre se pide por teclado.
SMTP_HOST="${SMTP_HOST:-}"; [ -n "$SMTP_HOST" ] || { read -rp "Servidor SMTP [smtp.gmail.com]: " SMTP_HOST; SMTP_HOST="${SMTP_HOST:-smtp.gmail.com}"; }
SMTP_PORT="${SMTP_PORT:-}"; [ -n "$SMTP_PORT" ] || { read -rp "Puerto (465 = SSL) [465]: " SMTP_PORT; SMTP_PORT="${SMTP_PORT:-465}"; }
SMTP_USER="${SMTP_USER:-}"; [ -n "$SMTP_USER" ] || read -rp "Usuario/correo que ENVIA: " SMTP_USER
read -rsp "Clave de aplicacion de $SMTP_USER (no se muestra): " SMTP_PASS; echo
DESTINO="${DESTINO:-}"; [ -n "$DESTINO" ] || read -rp "Correo que RECIBE los avisos: " DESTINO
[[ "$DESTINO" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || { echo "Correo de destino no valido"; exit 1; }
[ -n "$SMTP_USER" ] && [ -n "$SMTP_PASS" ] || { echo "Falta usuario o clave"; exit 1; }

PM="$(bash "$AQUI/jenkins-acceso.sh" clave matias | tr -d '\r\n')"
export J PM SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS DESTINO
python - <<'PYEOF'
import os, base64, json, urllib.request, urllib.parse, http.cookiejar, sys
J=os.environ['J']; b=lambda k: base64.b64encode(os.environ[k].encode()).decode()
H={'Authorization':'Basic '+base64.b64encode(('matias:'+os.environ['PM']).encode()).decode(),
   'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36'}
op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def rq(path,data=None,extra={}):
    return op.open(urllib.request.Request(J+path,data=data,headers={**H,**extra}),timeout=120).read().decode()
crumb=json.loads(rq('/crumbIssuer/api/json'))['crumb']
groovy='''
import jenkins.model.*
import hudson.tasks.Mailer
def d = { String s -> new String(s.decodeBase64(), "UTF-8") }
def host=d("%s"); def port=d("%s"); def user=d("%s"); def pass=d("%s"); def dest=d("%s")
def m = Jenkins.instance.getDescriptorByType(Mailer.DescriptorImpl)
m.setSmtpHost(host); m.setSmtpPort(port); m.setUseSsl(port == "465"); m.setCharset("UTF-8"); m.setSmtpAuth(user, pass); m.save()
def loc = JenkinsLocationConfiguration.get(); loc.setAdminAddress("PNK Jenkins <" + user + ">"); loc.save()
try {
  def msg = new jakarta.mail.internet.MimeMessage(m.createSession())
  msg.setFrom(new jakarta.mail.internet.InternetAddress(user))
  msg.setRecipients(jakarta.mail.Message.RecipientType.TO, dest)
  msg.setSubject("[PNK] Prueba de correo de Jenkins", "UTF-8")
  msg.setText("Si lees esto, Jenkins (AWS) ya puede avisarte de las aprobaciones, rechazos y resultados del pipeline.", "UTF-8")
  jakarta.mail.Transport.send(msg)
} catch (Throwable e) { println "FALLO_ENVIO: " + e.getClass().simpleName + ": " + e.message; return }
def f = new File("/var/jenkins_home/pnk-secretos/notify_email"); f.text = dest
"chmod 600 ${f.path}".execute().waitFor()
println "OK_ENVIADO"
''' % tuple(b(k) for k in ('SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','DESTINO'))
out=rq('/scriptText',urllib.parse.urlencode({'script':groovy}).encode(),{'Jenkins-Crumb':crumb}).strip()
print(out)
sys.exit(0 if 'OK_ENVIADO' in out else 1)
PYEOF
RC=$?
if [ $RC -eq 0 ]; then echo "Listo: revisa la bandeja de $DESTINO (y spam). Desde ahora cada build avisa por correo."; else echo "No se activaron los avisos (no se pudo enviar el correo de prueba). Revisa servidor, puerto y clave de aplicacion."; fi
exit $RC
