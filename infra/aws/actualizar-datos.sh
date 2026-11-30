#!/usr/bin/env bash
# Aplica cambios de la plantilla de DATOS (infra/aws/carta-digital-datos.yaml) al stack <STACK>-datos que YA existe:
# dias de respaldo de la RDS y Multi-AZ (alta disponibilidad). No recrea la base de datos: son modificaciones en el lugar
# (activar Multi-AZ tarda unos minutos y la BD sigue disponible). desplegar.sh no toca un stack de datos existente.
# Uso:  DIAS_RESPALDO=7 MULTI_AZ=false bash infra/aws/actualizar-datos.sh     (MULTI_AZ=true para alta disponibilidad)
set -euo pipefail
STACK="${STACK:-carta-digital}"; DATOS="${STACK}-datos"
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}" AWS_PAGER=""
AQUI="$(cd "$(dirname "$0")" && pwd)"
case "${STACK}" in *-datos) echo "STACK debe ser el nombre de la aplicacion, no el de datos"; exit 1;; esac
aws cloudformation describe-stacks --stack-name "$DATOS" >/dev/null 2>&1 || { echo "No existe el stack $DATOS (lo crea desplegar.sh)"; exit 2; }
echo "== Actualizando $DATOS: respaldos=${DIAS_RESPALDO:-7} dias, Multi-AZ=${MULTI_AZ:-false}"
aws cloudformation deploy --stack-name "$DATOS" --template-file "$AQUI/carta-digital-datos.yaml" --no-fail-on-empty-changeset \
  --parameter-overrides DiasRespaldo="${DIAS_RESPALDO:-7}" RdsMultiAz="${MULTI_AZ:-false}"
aws rds describe-db-instances --db-instance-identifier "${STACK}-bd" \
  --query 'DBInstances[0].{estado:DBInstanceStatus,multiAZ:MultiAZ,respaldoDias:BackupRetentionPeriod}' --output table
