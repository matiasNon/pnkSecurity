# Demostración de continuidad (30/11/2026)

Se hicieron solicitudes cada segundo a `https://carta.academiafightclub.cl/api/health` (por Cloudflare → ALB) mientras se retiraba un destino del backend del balanceador (`scripts/continuidad.sh`) y luego se restituía. Versión desplegada: `d61e09a`.

```
== RESUMEN (reports/continuidad/continuidad-20261130-025824.csv)
fase     solicitudes  errores latencia media latencia max
antes            13        0         0.280s       0.298s
durante          27        0         0.278s       0.302s
despues          14        0         0.279s       0.301s
Mayor interrupcion consecutiva: 0 solicitud(es) fallida(s) = ~0 s
Versiones observadas:      54 d61e09a 
```

Secuencia: 02:58:29 ambos destinos sanos · 02:58:50 se retira `i-09798701c93b9c504` · 02:59:33 se restituye · al terminar vuelven los 2 destinos sanos.

CSV completo con cada solicitud (hora, estado, latencia, versión): `docs/evidencias/aws/continuidad-20261130-025824.csv`.
