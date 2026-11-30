# Evidencia RDS (generada 2026-11-30 02:58 con la cuenta del laboratorio)

## aws rds describe-db-instances
{
    "Identificador": "carta-digital-bd",
    "Motor": "postgres",
    "Version": "17.9",
    "Estado": "available",
    "MultiAZ": true,
    "ZonaPrimaria": "us-east-1a",
    "ZonaSecundaria": "us-east-1b",
    "PubliclyAccessible": false,
    "Cifrada": true,
    "DiasRespaldo": 7,
    "ProteccionBorrado": false
}

## Security Group de la base (sg-089140c48b62eeaef): reglas de entrada
{
    "Nombre": "carta-digital-datos-SgBd-as57B8EzprCt",
    "Entrada": [
        {
            "IpProtocol": "tcp",
            "FromPort": 5432,
            "ToPort": 5432,
            "UserIdGroupPairs": [
                {
                    "Description": "PostgreSQL desde el backend",
                    "UserId": "370358396578",
                    "GroupId": "sg-0f11046de265dc938"
                }
            ],
            "IpRanges": [],
            "Ipv6Ranges": [],
            "PrefixListIds": []
        }
    ]
}
