#!/usr/bin/env bash
# Demostracion de continuidad (4.a entrega): con ambos destinos sanos, hace solicitudes periodicas a una ruta dinamica sin cache
# que llega a Node.js (por defecto /api/health) a traves del dominio publicado (Cloudflare), RETIRA un destino del balanceador
# de forma controlada, y lo RESTITUYE al final. Registra cada respuesta (hora, estado, latencia, version) y calcula errores y
# duracion de cualquier interrupcion.
#
# Uso:   bash scripts/continuidad.sh https://carta.midominio.cl
# Variables (opcionales):
#   STACK=carta-digital     stack de CloudFormation (de ahi se toma el grupo de destino del backend)
#   TG_ARN=...              grupo de destino a usar (por defecto, la salida GrupoBackendArn del stack)
#   RUTA=/api/health        ruta dinamica sin cache que llega a Node.js
#   ANTES=20 DURANTE=40 DESPUES=20   segundos de cada fase      INTERVALO=1   segundos entre solicitudes
# Requiere credenciales de AWS vigentes (aws sts get-caller-identity). Solo hace deregister/register del destino: no borra nada.
set -uo pipefail

URL="${1:-}"
[[ "$URL" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] || { echo "Uso: bash scripts/continuidad.sh https://carta.midominio.cl"; exit 1; }
STACK="${STACK:-carta-digital}"; RUTA="${RUTA:-/api/health}"
ANTES="${ANTES:-20}"; DURANTE="${DURANTE:-40}"; DESPUES="${DESPUES:-20}"; INTERVALO="${INTERVALO:-1}"
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}" AWS_PAGER=""
SALIDA_DIR="${SALIDA_DIR:-reports/continuidad}"; mkdir -p "$SALIDA_DIR"
REG="$SALIDA_DIR/continuidad-$(date +%Y%m%d-%H%M%S).csv"

aws sts get-caller-identity >/dev/null 2>&1 || { echo "ERROR: sin credenciales de AWS vigentes"; exit 2; }
TG_ARN="${TG_ARN:-$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='GrupoBackendArn'].OutputValue" --output text 2>/dev/null)}"
{ [ -n "$TG_ARN" ] && [ "$TG_ARN" != "None" ]; } || { echo "ERROR: no se encontro el grupo de destino del backend"; exit 2; }

sanos() { aws elbv2 describe-target-health --target-group-arn "$TG_ARN" --query "TargetHealthDescriptions[?TargetHealth.State=='healthy'].Target.Id" --output text | tr '\t' '\n' | sed '/^$/d'; }
mapfile -t DESTINOS < <(sanos)
[ "${#DESTINOS[@]}" -ge 2 ] || { echo "ERROR: se necesitan 2 destinos sanos y hay ${#DESTINOS[@]}"; exit 2; }
RETIRADO="${DESTINOS[0]}"
PUERTO="$(aws elbv2 describe-target-health --target-group-arn "$TG_ARN" --query "TargetHealthDescriptions[?Target.Id=='$RETIRADO'].Target.Port | [0]" --output text)"
echo "Destinos sanos: ${DESTINOS[*]}"
echo "Se retirara de forma controlada: $RETIRADO:$PUERTO   (registro: $REG)"

restituir() {
  aws elbv2 register-targets --target-group-arn "$TG_ARN" --targets "Id=$RETIRADO,Port=$PUERTO" >/dev/null 2>&1 \
    && echo "$(date +%T) destino $RETIRADO restituido" || echo "ATENCION: restituir a mano: aws elbv2 register-targets --target-group-arn $TG_ARN --targets Id=$RETIRADO,Port=$PUERTO"
}
trap 'kill "$SONDA" 2>/dev/null; restituir' EXIT

echo "fase,hora,estado,latencia_s,version" > "$REG"
FASE="antes"
sonda() {
  while true; do
    r="$(curl -sS -m 10 -H 'Cache-Control: no-cache' -o /tmp/continuidad.$$ -w '%{http_code} %{time_total}' "$URL$RUTA?n=$RANDOM" 2>/dev/null || echo "000 10")"
    ver="$(sed -n 's/.*"version":"\([^"]*\)".*/\1/p' /tmp/continuidad.$$ 2>/dev/null | head -1)"
    echo "$(cat /tmp/continuidad.fase 2>/dev/null || echo antes),$(date +%T),${r% *},${r#* },${ver:-}" >> "$REG"
    sleep "$INTERVALO"
  done
}
echo antes > /tmp/continuidad.fase
sonda & SONDA=$!

echo "$(date +%T) fase ANTES ($ANTES s): ambos destinos sanos"; sleep "$ANTES"
echo durante > /tmp/continuidad.fase
echo "$(date +%T) retirando $RETIRADO del balanceador"
aws elbv2 deregister-targets --target-group-arn "$TG_ARN" --targets "Id=$RETIRADO,Port=$PUERTO" >/dev/null || echo "ERROR al retirar el destino"
echo "$(date +%T) fase DURANTE ($DURANTE s): un solo destino atiende"; sleep "$DURANTE"
echo despues > /tmp/continuidad.fase
restituir; trap 'kill "$SONDA" 2>/dev/null' EXIT
echo "$(date +%T) fase DESPUES ($DESPUES s): se espera que el destino vuelva a estar sano"; sleep "$DESPUES"
kill "$SONDA" 2>/dev/null; wait "$SONDA" 2>/dev/null
for _ in $(seq 1 30); do [ "$(sanos | wc -l)" -ge 2 ] && break; sleep 5; done
echo "Destinos sanos al terminar: $(sanos | tr '\n' ' ')"
rm -f /tmp/continuidad.$$ /tmp/continuidad.fase

# ---- Resumen: respuestas por fase, errores y duracion de la mayor interrupcion ----
echo; echo "== RESUMEN ($REG)"
awk -F, -v iv="$INTERVALO" 'NR>1 {
    total[$1]++; if ($3 != 200) err[$1]++
    if ($3 != 200) { racha++; if (racha > max) max = racha } else racha = 0
    lat[$1] += $4; if ($4 > pico[$1]) pico[$1] = $4
  }
  END {
    printf "%-8s %10s %8s %14s %12s\n", "fase", "solicitudes", "errores", "latencia media", "latencia max"
    split("antes durante despues", f, " ")
    for (i = 1; i <= 3; i++) { k = f[i]; if (total[k]) printf "%-8s %10d %8d %13.3fs %11.3fs\n", k, total[k], err[k]+0, lat[k]/total[k], pico[k] }
    printf "Mayor interrupcion consecutiva: %d solicitud(es) fallida(s) = ~%d s\n", max+0, (max+0)*iv
  }' "$REG"
echo "Versiones observadas: $(cut -d, -f5 "$REG" | sed 1d | sort | uniq -c | tr '\n' ' ')"
