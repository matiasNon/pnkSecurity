#!/usr/bin/env bash
# Crea el Jenkins de la carta digital en AWS (stack carta-jenkins): una EC2 con el MISMO contenedor y configuracion que el Jenkins local
# (cuentas matias y savka, job multibranch sobre GitHub), que despliega con el rol del laboratorio y se ve por HTTPS.
# El puerto 443 queda CERRADO: se abre a una IP concreta con infra/aws/jenkins-acceso.sh.
# Uso (con credenciales de AWS vigentes, region us-east-1):   bash infra/aws/jenkins-crear.sh
# Variables opcionales: RAMA=carta-digital-node  TIPO=t3.large  REPO=<url>  STACK_APP=carta-digital  STACK_JENKINS=carta-jenkins
set -euo pipefail
STACK="${STACK_JENKINS:-carta-jenkins}"
RAMA="${RAMA:-carta-digital-node}"
TIPO="${TIPO:-t3.large}"
REPO="${REPO:-https://github.com/matiasNon/pnkSecurity.git}"
STACK_APP="${STACK_APP:-carta-digital}"
REGION="${AWS_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="$REGION" AWS_PAGER=""
AQUI="$(cd "$(dirname "$0")" && pwd)"
paso() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
INICIO=$(date +%s)

paso "1/4 Credenciales de AWS"
aws sts get-caller-identity --query Arn --output text >/dev/null 2>&1 || { echo "Sin credenciales vigentes (aws sts get-caller-identity falla)"; exit 2; }
echo "cuenta $(aws sts get-caller-identity --query Account --output text)"

paso "2/4 Red: VPC por defecto y una subred publica"
VPC=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
[ "$VPC" != "None" ] || { echo "No hay VPC por defecto en $REGION"; exit 1; }
# us-east-1a y 1b soportan t3; se usa la primera disponible.
SUBRED=$(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC" Name=default-for-az,Values=true Name=availability-zone,Values="${REGION}a" \
  --query 'Subnets[0].SubnetId' --output text)
[ "$SUBRED" != "None" ] || { echo "No hay subred por defecto en ${REGION}a"; exit 1; }
echo "VPC $VPC  subred $SUBRED"

paso "3/4 Stack $STACK (instancia $TIPO, rama de configuracion: $RAMA)"
aws cloudformation deploy --stack-name "$STACK" --template-file "$AQUI/jenkins.yaml" --no-fail-on-empty-changeset \
  --parameter-overrides VpcId="$VPC" SubredId="$SUBRED" RepoUrl="$REPO" Rama="$RAMA" TipoInstancia="$TIPO" NombreStackApp="$STACK_APP"

salida() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
IP=$(salida IpPublica); URL=$(salida UrlJenkins); ID=$(salida IdInstancia)

paso "4/4 Esperando a que Jenkins termine de arrancar (la instancia instala Docker y construye la imagen: 8-12 min)"
aws ec2 wait instance-status-ok --instance-ids "$ID"
echo "La instancia esta lista; Jenkins termina su arranque en unos minutos mas."

cat <<EOF

============================================================
 Jenkins en AWS creado en $(( ($(date +%s) - INICIO) / 60 )) min
 Direccion:   $URL        (HTTPS con certificado autofirmado: el navegador pide aceptarlo)
 Estado:      el puerto 443 esta CERRADO. Para abrirlo solo a tu IP:
                bash infra/aws/jenkins-acceso.sh abrir          (o: abrir <CIDR>, por ejemplo la IP del profesor /32)
              y para cerrarlo:  bash infra/aws/jenkins-acceso.sh cerrar
 Cuentas:     matias y savka (las mismas que el Jenkins local). Las claves las genero AWS:
                bash infra/aws/jenkins-acceso.sh clave matias      |      bash infra/aws/jenkins-acceso.sh clave savka
 Registro de arranque (en la instancia): /var/log/jenkins-arranque.log
 Borrar todo:  bash infra/aws/jenkins-destruir.sh
============================================================
EOF
