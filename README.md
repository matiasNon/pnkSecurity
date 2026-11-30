# Carta digital PNK — React + Node.js + PostgreSQL en AWS (3.ª y 4.ª entrega)

Reescritura de la carta digital de pnkSecurity (PHP + MySQL): ver la carta, comentar y agregar al carrito; y un panel para administrar
cartas, categorías y productos. Proyecto de **Programación Segura** — INACAP La Serena. Equipo: Matías Nonque y Savka Carvajal.

## Arquitectura
| Capa | Tecnología | Dónde |
|---|---|---|
| Interfaz | **React 19** + react-router, compilada con Vite; nginx sirve los archivos compilados | `frontend/` |
| API | **Node.js 24 + Express**; valida (zod) y autoriza en el servidor (sesión, CSRF, rol, restaurante de la cuenta) | `src/` |
| Datos | **PostgreSQL 17** (RDS en AWS, privada y cifrada); migraciones en `db/migrations/` | `db/` |
| AWS | ALB + 2 Auto Scaling Groups (frontend y backend) en 2 zonas, RDS, EFS, Secrets Manager (CloudFormation) | `infra/aws/` |
| DNS/HTTPS | Cloudflare (CNAME al balanceador, modo Full) | [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md) |
| CI/CD | Jenkins: pruebas, filtros OWASP/MITRE, **aprobación de un integrante**, despliegue versionado | `Jenkinsfile`, [docs/JENKINS.md](docs/JENKINS.md) |

Diagrama: [docs/diagrama-arquitectura.svg](docs/diagrama-arquitectura.svg). El restaurante se identifica en la URL por su **nombre**
(`/restaurantes/africa-restobar`), no por un id numérico recorrible.

## Documentación de la 4.ª entrega
- [Informe técnico (PDF)](docs/INFORME_TECNICO_EVA4.pdf) — se genera con `python scripts/generar-informe-pdf.py` a partir de:
  [INFORME_EVA4.md](docs/INFORME_EVA4.md), [PRUEBAS_ASVS.md](docs/PRUEBAS_ASVS.md) (seis pruebas con ficha) y
  [GUIA_REPRODUCIBLE.md](docs/GUIA_REPRODUCIBLE.md) (despliegue paso a paso, ejemplo, versión y rollback).
- [Pendientes y plan](docs/PENDIENTE_EVA4.md) · [Guion de la evaluación](docs/GUION_EVALUACION.md)
- Código seguro: ISO/IEC 27001:2022, ISO/IEC 27034 y OWASP ASVS v5 → [matriz de controles](docs/MATRIZ_ASVS_ISO.md).

## Estructura
```
frontend/src/     interfaz React (páginas, componentes, api.js, sesión)     frontend/nginx/  configuración de nginx y CSP
src/models/       consultas SQL parametrizadas                               src/controllers/ lógica de cada ruta
src/middleware/   CSP, sesión, CSRF, auth, subidas, errores                  src/services/    scrypt, throttle en BD, log de seguridad
db/migrations/    esquema, datos y seguridad                                 infra/aws/       CloudFormation y scripts de despliegue
tests/            Jest + Supertest (funcionales), Playwright (e2e), pentest  scripts/         menú y demos de evaluación, Jenkins, continuidad
```

## Ambientes locales
| Ambiente | Comando | Características |
|---|---|---|
| **Desarrollo** | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` → http://localhost:3000 | API con recarga y PostgreSQL en `127.0.0.1:5433`; para editar la interfaz en vivo: `cd frontend && npm ci && npm run dev` |
| **QA** | `docker compose -f docker-compose.yml -f docker-compose.qa.yml run --rm tests` y `... run --rm e2e` | BD efímera; Jest + Supertest y Playwright sobre la interfaz compilada |
| **Producción local** | copiar `.env.prod.example` a `.env.prod`, `bash infra/generar-certificado.sh <IP>`, `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build` | nginx TLS 1.2/1.3, app y BD sin puertos publicados |

Pruebas del frontend: `cd frontend && npm test` (Vitest). Lint/SAST: `npm run lint`.
Cuentas de demostración (solo dev/QA): `admin@gmail.com` / `admin01` (administra el restaurante 1), `alondra@gmail.com` / `alondra01` (cliente),
`admin.bahia@gmail.com` / `bahia01` (administra el restaurante 2). En AWS las claves las genera Secrets Manager.

## API (JSON, bajo `/api`)
`GET /api/restaurantes` · `GET /api/restaurantes/:slug` · `GET|POST|PATCH|DELETE /api/restaurantes/:slug/carrito...` ·
`POST /api/restaurantes/:slug/comentarios` · `POST /api/login` · `POST /api/logout` · `/api/admin/{cartas,categorias,productos}` ·
`GET /api/health` (informa `ambiente` y `version`, el commit desplegado). Las rutas de la interfaz: `/restaurantes`, `/restaurantes/:slug`,
`/restaurantes/:slug/carrito`, `/privacidad`, `/admin/...`.

## Despliegue en AWS
Paso a paso, con prerrequisitos, ejemplo y rollback: **[docs/GUIA_REPRODUCIBLE.md](docs/GUIA_REPRODUCIBLE.md)**.
Resumen: `bash infra/aws/desplegar.sh` crea la base de datos (stack `carta-digital-datos`, persistente) y la aplicación (stack `carta-digital`);
`bash infra/aws/destruir.sh` borra solo la aplicación (la BD nunca); `bash infra/aws/despliegue.sh <produccion|pruebas> <version>` es el
script versionado que invoca Jenkins (verifica servicio y versión, códigos de salida 0–4); `scripts/continuidad.sh` mide la continuidad al
retirar un destino del balanceador.

## Pipeline Jenkins
Dos Jenkins con la misma configuración y las mismas cuentas (`matias` y `savka`): el **local** (principal) y uno **en AWS** que se levanta bajo demanda para mostrarlo en vivo
(`infra/aws/jenkins-crear.sh`, acceso por HTTPS cerrado por defecto; ver [docs/JENKINS_AWS.md](docs/JENKINS_AWS.md)).
Ramas: `carta-digital-node` (desarrollo), `qa` y `produccion`; solo `produccion` despliega.
Lint + SAST → Vitest y compilación de la interfaz → Jest/Supertest + Playwright → filtro de seguridad (Gitleaks, npm audit + OSV,
librerías deprecadas, OWASP Dependency-Check, Trivy, OWASP ZAP) → **aprobación de un integrante** (`matias` o `savka`) → despliegue.
Si una etapa falla, el despliegue se omite y producción conserva la versión anterior.

```bash
JENKINS_ADMIN_PASSWORD=... JENKINS_SAVKA_PASSWORD=... docker compose -p pnk-jenkins -f docker-compose.jenkins.yml up -d --build   # http://localhost:8081
```
