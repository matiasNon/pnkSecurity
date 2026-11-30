#!/usr/bin/env bash
# Borra el Jenkins de AWS (stack carta-jenkins): instancia, IP fija, Security Group y las dos claves. Se pierde el historial de builds
# que hubiera en esa instancia (el Jenkins local no se toca). NO toca la aplicacion ni la base de datos.
# Uso: bash infra/aws/jenkins-destruir.sh        (pide escribir el nombre del stack para confirmar; CONFIRMAR=si para omitirlo)
set -euo pipefail
STACK="${STACK_JENKINS:-carta-jenkins}"
case "$STACK" in carta-digital|carta-digital-datos) echo "Ese es el stack de la aplicacion o de los datos, no el de Jenkins"; exit 1;; esac
export AWS_DEFAULT_REGION="${AWS_REGION:-us-east-1}" AWS_PAGER=""
aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1 || { echo "No existe el stack $STACK"; exit 0; }
if [ "${CONFIRMAR:-}" != "si" ]; then read -rp "Se borrara el stack $STACK y el historial de builds de ese Jenkins. Escribe el nombre del stack para confirmar: " R; [ "$R" = "$STACK" ] || { echo "Cancelado"; exit 1; }; fi
aws cloudformation delete-stack --stack-name "$STACK"
aws cloudformation wait stack-delete-complete --stack-name "$STACK"
echo "Stack $STACK borrado."
