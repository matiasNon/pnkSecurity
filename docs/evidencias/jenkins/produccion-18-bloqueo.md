# Ejecución bloqueada: Jenkins produccion #18 (commit 1f99a29, con lodash 4.17.15)

URL: http://localhost:8081/job/carta-digital/job/produccion/18/  · resultado: FAILURE · 30/11/2026

## Etapas
- SUCCESS        Declarative: Checkout SCM
- SUCCESS        Preparar
- SUCCESS        Desarrollo: lint + SAST
- SUCCESS        QA: ambiente efimero
- SUCCESS        QA: pruebas funcionales (Jest + Supertest)
- SUCCESS        QA: interfaz React (Vitest + compilacion)
- SUCCESS        QA: extremo a extremo (Playwright)
- SUCCESS        Filtro de seguridad
- SUCCESS        Secretos (Gitleaks)
- FAILED         Dependencias (npm audit + OSV)
- SUCCESS        Librerias deprecadas
- FAILED         OWASP Dependency-Check
- FAILED         Imagen (Trivy: CVE / CWE)
- SUCCESS        DAST (OWASP ZAP baseline)
- NOT_EXECUTED   Aprobacion del despliegue
- NOT_EXECUTED   Despliegue a produccion
- SUCCESS        Declarative: Post Actions

## Extracto de la consola (motivo del bloqueo)
```
+ echo OSV: vulnerabilidades con CVSS >= 7: 3
Command Injection in lodash - https://github.com/advisories/GHSA-35jh-r3h4-6jhm
DESPLIEGUE RECHAZADO: revise las etapas en rojo (pruebas, dependencias, secretos, imagen o ZAP).
Lodash has Prototype Pollution Vulnerability in `_.unset`, `_.omit`, and `_.pullAt` functions - https://github.com/advisories/GHSA-xxjr-mmjv-4gpg
OSV: vulnerabilidades con CVSS >= 7: 3
Prototype Pollution in lodash - https://github.com/advisories/GHSA-p6mc-m468-83gw
Regular Expression Denial of Service (ReDoS) in lodash - https://github.com/advisories/GHSA-29mw-wpgm-hmr9
Total: 4 (HIGH: 4, CRITICAL: 0)
Total: 6 (HIGH: 2, CRITICAL: 4)
Will install lodash@4.18.1, which is outside the stated dependency range
lodash  <=4.17.23
lodash vulnerable to Code Injection via `_.template` imports key names - https://github.com/advisories/GHSA-r5fr-rjxr-66jc
node_modules/lodash
| OSV URL                             | CVSS | ECOSYSTEM | PACKAGE         | VERSION | FIXED VERSION | SOURCE            |
| https://osv.dev/GHSA-29mw-wpgm-hmr9 | 5.3  | npm       | lodash          | 4.17.15 | 4.17.21       | package-lock.json |
| https://osv.dev/GHSA-35jh-r3h4-6jhm | 7.2  | npm       | lodash          | 4.17.15 | 4.17.21       | package-lock.json |
| https://osv.dev/GHSA-3g3m-2fjr-6pw4 | 6.3  | npm       | glob (dev)      | 10.5.0  | 14.0.2        | package-lock.json |
| https://osv.dev/GHSA-3g3m-2fjr-6pw4 | 6.3  | npm       | glob (dev)      | 13.0.6  | 14.0.2        | package-lock.json |
| https://osv.dev/GHSA-g3hv-75wg-m249 | 6.9  | npm       | minimatch (dev) | 10.2.6  | 11.0.1        | package-lock.json |
| https://osv.dev/GHSA-g3hv-75wg-m249 | 6.9  | npm       | minimatch (dev) | 9.0.9   | 11.0.1        | package-lock.json |
| https://osv.dev/GHSA-p6mc-m468-83gw | 7.4  | npm       | lodash          | 4.17.15 | 4.17.19       | package-lock.json |
| https://osv.dev/GHSA-r5fr-rjxr-66jc | 8.1  | npm       | lodash          | 4.17.15 | 4.18.0        | package-lock.json |
| https://osv.dev/GHSA-xxjr-mmjv-4gpg | 6.9  | npm       | lodash          | 4.17.15 | 4.17.23       | package-lock.json |
│                       │ CVE-2021-23337 │          │        │                   │ 4.17.21       │ nodejs-lodash: command injection via template                │
│                       │ CVE-2026-4800  │          │        │                   │ 4.18.0        │ lodash: lodash: Arbitrary code execution via untrusted input │
│         │ CVE-2026-118899 │ HIGH     │        │                   │               │ nginx: nginx: Denial of Service via crafted TLS connection │
│         │ CVE-2026-121810 │          │        │                   │               │ nginx: NGINX use-after-free in worker process when using   │
│         │ CVE-2026-123007 │          │        │                   │               │ nginx: NGINX flow control window overflow in HTTP/2        │
│         │ CVE-2026-123633 │          │        │                   │               │ nginx: NGINX use-after-free in worker process when using   │
│         │ CVE-2026-123634 │          │        │                   │               │ nginx: NGINX use-after-free condition in the resolver      │
│ app/node_modules/lodash/package.json                                  │ node-pkg │        4        │    -    │
│ lodash (package.json) │ CVE-2020-8203  │ HIGH     │ fixed  │ 4.17.15           │ 4.17.19       │ nodejs-lodash: prototype pollution in zipObjectDeep function │
│ nginx   │ CVE-2026-113425 │ CRITICAL │ fixed  │ 1.30.6-r1         │ 1.30.7-r0     │ nginx: NGINX use-after-free in worker process in the mail  │
```
