#!/usr/bin/env bash
# Despliegue versionado de la carta digital en AWS (lo invoca Jenkins desde el Jenkinsfile; tambien se puede usar a mano).
#
# Uso:    bash infra/aws/despliegue.sh <ambiente> <version> [capas]
#   ambiente  produccion | pruebas      (elige el stack de CloudFormation: carta-digital | carta-digital-pruebas)
#   version   rama o etiqueta (tag) de Git que se despliega, p. ej. "produccion" o "v1.2.0"
#   capas     backend frontend (por defecto ambas; primero backend)
# Variables opcionales:
#   COMMIT_ESPERADO  commit corto que debe quedar corriendo (Jenkins pasa el del build); si /api/health informa otro, falla.
#   STACK            fuerza el nombre del stack (ignora el ambiente)         AWS_REGION  (por defecto us-east-1)
#
# Que hace: (1) valida los argumentos y que existan los recursos previos, (2) apunta el ambiente a la version pedida,
# (3) reemplaza las instancias de a una sin cortar el servicio (actualizar.sh), (4) comprueba que el servicio este ACTIVO y
# que corra la version esperada (GET /api/health informa ambiente y commit).
#
# Codigos de salida:
#   0  desplegado y verificado (servicio activo y version correcta)
#   1  uso invalido (ambiente o version no validos)
#   2  falta algo que debe existir antes (credenciales de AWS, stack, Auto Scaling, balanceador, base de datos)
#   3  fallo el despliegue (no se pudo apuntar a la version o el reemplazo de instancias no termino sano)
#   4  el servicio NO esta activo, o corre otra version distinta de la esperada
#
# Recursos de AWS que deben existir ANTES (los crea infra/aws/desplegar.sh una sola vez):
#   - credenciales vigentes de la cuenta que creo el ambiente (AWS_SHARED_CREDENTIALS_FILE o variables AWS_*)
#   - stack <STACK>-datos  (RDS PostgreSQL, EFS y secretos; persiste aunque se borre la aplicacion)
#   - stack <STACK>        (balanceador, 2 Auto Scaling Groups, Security Groups) con salidas AsgFrontendNombre, AsgBackendNombre,
#                          GrupoFrontendArn, GrupoBackendArn y DnsBalanceador
set -uo pipefail

AMBIENTE="${1:-}"
VERSION="${2:-}"
shift 2 2>/dev/null || true
CAPAS="${*:-backend frontend}"
REGION="${AWS_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="$REGION" AWS_PAGER=""
AQUI="$(cd "$(dirname "$0")" && pwd)"

fallo() { local codigo=$1; shift; echo "ERROR ($codigo): $*" >&2; exit "$codigo"; }

# ---- 1. Argumentos -------------------------------------------------------------------------------------------------------
case "$AMBIENTE" in
  produccion) STACK="${STACK:-carta-digital}" ;;
  pruebas)    STACK="${STACK:-carta-digital-pruebas}" ;;
  *) fallo 1 "ambiente '$AMBIENTE' no valido. Uso: despliegue.sh <produccion|pruebas> <version> [capas]" ;;
esac
[[ "$VERSION" =~ ^[A-Za-z0-9._/-]{1,60}$ ]] || fallo 1 "version '$VERSION' no valida (rama o etiqueta de Git: letras, numeros, . _ - /)"
for c in $CAPAS; do
  [ "$c" = backend ] || [ "$c" = frontend ] || fallo 1 "capa '$c' no valida (backend o frontend)"
done
export STACK

echo "== Despliegue: ambiente=$AMBIENTE version=$VERSION stack=$STACK capas=[$CAPAS] region=$REGION"

# ---- 2. Recursos previos ---------------------------------------------------------------------------------------------------
aws sts get-caller-identity --query Account --output text >/dev/null 2>&1 \
  || fallo 2 "no hay credenciales de AWS vigentes (las del laboratorio caducan con la sesion)"

salida() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null; }

ESTADO="$(aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)"
case "$ESTADO" in
  CREATE_COMPLETE|UPDATE_COMPLETE|UPDATE_ROLLBACK_COMPLETE) ;;
  "") fallo 2 "no existe el stack '$STACK' (ejecuta primero infra/aws/desplegar.sh en la cuenta correcta)" ;;
  *)  fallo 2 "el stack '$STACK' esta en estado $ESTADO; espera a que termine o revisalo en CloudFormation" ;;
esac
aws cloudformation describe-stacks --stack-name "${STACK}-datos" >/dev/null 2>&1 \
  || fallo 2 "no existe el stack de datos '${STACK}-datos' (base de datos RDS, EFS y secretos)"
FALTAN=""
for s in AsgFrontendNombre AsgBackendNombre GrupoFrontendArn GrupoBackendArn DnsBalanceador; do
  v="$(salida "$s")"; { [ -z "$v" ] || [ "$v" = "None" ]; } && FALTAN="$FALTAN $s"
done
[ -z "$FALTAN" ] || fallo 2 "al stack '$STACK' le faltan las salidas:$FALTAN"
DNS="$(salida DnsBalanceador)"
echo "   OK: credenciales, stack $STACK ($ESTADO), stack ${STACK}-datos, Auto Scaling y balanceador $DNS"

# ---- 3. Apuntar el ambiente a la version -----------------------------------------------------------------------------------
ACTUAL="$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Parameters[?ParameterKey=='Rama'].ParameterValue" --output text)"
if [ "$ACTUAL" != "$VERSION" ]; then
  echo "== El ambiente apuntaba a '$ACTUAL'; se cambia a '$VERSION'"
  PARAMS=()
  for k in $(aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].Parameters[].ParameterKey' --output text); do
    if [ "$k" = "Rama" ]; then PARAMS+=("ParameterKey=Rama,ParameterValue=$VERSION"); else PARAMS+=("ParameterKey=$k,UsePreviousValue=true"); fi
  done
  SALIDA_CF="$(aws cloudformation update-stack --stack-name "$STACK" --use-previous-template --parameters "${PARAMS[@]}" 2>&1)"; RC=$?
  if [ $RC -ne 0 ] && ! grep -q "No updates are to be performed" <<<"$SALIDA_CF"; then
    fallo 3 "no se pudo apuntar el stack a '$VERSION': $SALIDA_CF"
  fi
  [ $RC -eq 0 ] && { aws cloudformation wait stack-update-complete --stack-name "$STACK" || fallo 3 "la actualizacion del stack a '$VERSION' no termino bien"; }
else
  echo "== El ambiente ya apunta a '$VERSION'"
fi

# ---- 4. Reemplazo escalonado de instancias (cada una clona la version al arrancar) -----------------------------------------
echo "== Reemplazando instancias (sin cortar el servicio)"
bash "$AQUI/actualizar.sh" $CAPAS || fallo 3 "el reemplazo de instancias no termino con todas sanas"

# ---- 5. Verificacion: servicio ACTIVO y version correcta -----------------------------------------------------------------
echo "== Verificando el servicio en https://$DNS"
ACTIVO=0; INFORMADA=""; AMB_INF=""
for _ in $(seq 1 24); do
  H="$(curl -sk -m 10 "https://$DNS/api/health" || true)"
  if grep -q '"estado":"ok"' <<<"$H"; then
    ACTIVO=1
    INFORMADA="$(sed -n 's/.*"version":"\([^"]*\)".*/\1/p' <<<"$H")"
    AMB_INF="$(sed -n 's/.*"ambiente":"\([^"]*\)".*/\1/p' <<<"$H")"
    break
  fi
  sleep 5
done
[ $ACTIVO -eq 1 ] || fallo 4 "el servicio NO esta activo: https://$DNS/api/health no respondio estado ok"
F="$(curl -sk -m 10 -o /dev/null -w '%{http_code}' "https://$DNS/salud" || true)"
[ "$F" = "200" ] || fallo 4 "el frontend no esta activo: https://$DNS/salud respondio $F"
echo "   servicio ACTIVO | backend informa ambiente=${AMB_INF:-?} version=${INFORMADA:-?} | frontend /salud=200"
if [ -n "${COMMIT_ESPERADO:-}" ] && [ "$INFORMADA" != "$COMMIT_ESPERADO" ]; then
  fallo 4 "corre la version '${INFORMADA:-desconocida}' y se esperaba '$COMMIT_ESPERADO'"
fi

echo "DESPLIEGUE OK: ambiente=$AMBIENTE version=$VERSION commit=${INFORMADA:-?} https://$DNS"
exit 0
