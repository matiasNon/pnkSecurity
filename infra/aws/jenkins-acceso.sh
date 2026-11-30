#!/usr/bin/env bash
# Acceso al Jenkins de AWS (stack carta-jenkins). El puerto 443 esta cerrado por defecto: aqui se abre a UNA direccion y se vuelve a cerrar.
#   bash infra/aws/jenkins-acceso.sh abrir [CIDR]     abre el 443 solo a ese CIDR (por defecto, tu IP publica actual /32)
#   bash infra/aws/jenkins-acceso.sh cloudflare       abre el 443 SOLO a los rangos oficiales de Cloudflare (para usar un nombre con proxy, p. ej. jenkins.<dominio>)
#   bash infra/aws/jenkins-acceso.sh cerrar           quita TODAS las reglas de entrada
#   bash infra/aws/jenkins-acceso.sh estado           muestra quien tiene acceso y la direccion
#   bash infra/aws/jenkins-acceso.sh clave <matias|savka>   imprime la clave de esa cuenta (Secrets Manager)
# No acepta 0.0.0.0/0 salvo CONFIRMAR_ABIERTO=si (Jenkins expuesto a todo internet no se recomienda).
set -euo pipefail
# En Windows (Git Bash / cmd) el AWS CLI instalado por MSI no siempre esta en el PATH de bash.
command -v aws >/dev/null 2>&1 || PATH="$PATH:/c/Program Files/Amazon/AWSCLIV2"
STACK="${STACK_JENKINS:-carta-jenkins}"
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}" AWS_PAGER=""
salida() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
SG=$(salida SgJenkins); URL=$(salida UrlJenkins)
[ -n "$SG" ] && [ "$SG" != "None" ] || { echo "No existe el stack $STACK (bash infra/aws/jenkins-crear.sh)"; exit 2; }

reglas() { aws ec2 describe-security-groups --group-ids "$SG" --query "SecurityGroups[0].IpPermissions[?FromPort==\`443\`].IpRanges[].CidrIp" --output text | tr '\t' '\n' | sed '/^$/d'; }

case "${1:-estado}" in
  abrir)
    CIDR="${2:-$(curl -fs https://checkip.amazonaws.com | tr -d '[:space:]')/32}"
    [[ "$CIDR" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/[0-9]{1,2}$ ]] || { echo "CIDR no valido: $CIDR (ejemplo 203.0.113.7/32)"; exit 1; }
    if [ "$CIDR" = "0.0.0.0/0" ] && [ "${CONFIRMAR_ABIERTO:-}" != "si" ]; then echo "0.0.0.0/0 expone Jenkins a todo internet; si de verdad lo quieres: CONFIRMAR_ABIERTO=si"; exit 1; fi
    if reglas | grep -qx "$CIDR"; then echo "Ya estaba abierto para $CIDR"; else
      aws ec2 authorize-security-group-ingress --group-id "$SG" --protocol tcp --port 443 --cidr "$CIDR" >/dev/null
      echo "Abierto el 443 solo para $CIDR"
    fi
    echo "Direccion: $URL" ;;
  cloudflare)
    # Rangos IPv4 que publica Cloudflare (https://www.cloudflare.com/ips-v4). Cada linea se valida como CIDR antes de usarla.
    LISTA=$(curl -fs https://www.cloudflare.com/ips-v4) || { echo "No se pudo leer la lista de rangos de Cloudflare"; exit 1; }
    N=0
    for c in $LISTA; do
      [[ "$c" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/[0-9]{1,2}$ ]] || { echo "Linea no valida en la lista, se omite: $c"; continue; }
      if ! reglas | grep -qx "$c"; then aws ec2 authorize-security-group-ingress --group-id "$SG" --protocol tcp --port 443 --cidr "$c" >/dev/null; N=$((N+1)); fi
    done
    echo "443 abierto a los rangos de Cloudflare ($N reglas nuevas). Quien entra por internet pasa por Cloudflare; el acceso directo a la IP queda solo para las IP que hayas abierto con 'abrir'." ;;
  cerrar)
    for c in $(reglas); do aws ec2 revoke-security-group-ingress --group-id "$SG" --protocol tcp --port 443 --cidr "$c" >/dev/null; echo "Cerrado para $c"; done
    echo "El 443 queda sin reglas de entrada." ;;
  clave)
    U="${2:-}"; case "$U" in matias) K=SecretoMatiasArn;; savka) K=SecretoSavkaArn;; *) echo "Uso: clave <matias|savka>"; exit 1;; esac
    aws secretsmanager get-secret-value --secret-id "$(salida $K)" --query SecretString --output text | python -c "import sys,json;print(json.load(sys.stdin)['password'])" ;;
  estado)
    echo "Direccion: $URL"; echo "Acceso al 443 permitido a:"; r=$(reglas); echo "${r:-  (nadie: cerrado)}" ;;
  *) echo "Uso: bash infra/aws/jenkins-acceso.sh abrir [CIDR] | cloudflare | cerrar | estado | clave <matias|savka>"; exit 1;;
esac
