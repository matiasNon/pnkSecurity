# Ejecución corregida: Jenkins produccion #19 (commit be94cf9) — SUCCESS

URL: http://localhost:8081/job/carta-digital/job/produccion/19/ · 30/11/2026 · mismas reglas que el #18 (bloqueado)

## Etapas
Estado final: SUCCESS

- SUCCESS  Declarative: Checkout SCM
- SUCCESS  Preparar
- SUCCESS  Desarrollo: lint + SAST
- SUCCESS  QA: ambiente efimero
- SUCCESS  QA: pruebas funcionales (Jest + Supertest)
- SUCCESS  QA: interfaz React (Vitest + compilacion)
- SUCCESS  QA: extremo a extremo (Playwright)
- SUCCESS  Filtro de seguridad
- SUCCESS  Secretos (Gitleaks)
- SUCCESS  Dependencias (npm audit + OSV)
- SUCCESS  Librerias deprecadas
- SUCCESS  OWASP Dependency-Check
- SUCCESS  Imagen (Trivy: CVE / CWE)
- SUCCESS  DAST (OWASP ZAP baseline)
- SUCCESS  Aprobacion del despliegue
- SUCCESS  Despliegue a produccion
- SUCCESS  Declarative: Post Actions

## Aprobación y despliegue (consola)
```
Approved by admin
+ echo Aprobado por admin - commit be94cf9 - build 19
Aprobado por admin - commit be94cf9 - build 19
== Reemplazando instancias (sin cortar el servicio)
Reemplazando i-09798701c93b9c504 ...
Reemplazando i-0a85bd5184c36702e ...
Reemplazando i-02dc8813879214873 ...
Reemplazando i-08882a424e0383b35 ...
servicio ACTIVO | backend informa ambiente=prod version=be94cf9 | frontend /salud=200
+ echo Produccion (AWS alta disponibilidad) actualizada
Produccion (AWS alta disponibilidad) actualizada
```

## Verificación externa (por Cloudflare, 03:45)
```
{"estado":"ok","servicio":"backend","ambiente":"prod","version":"be94cf9"}
{"estado":"ok","servicio":"backend","ambiente":"prod","version":"be94cf9"}
{"estado":"ok","servicio":"backend","ambiente":"prod","version":"be94cf9"}
```

Destinos del balanceador (todos healthy) y zona:
```
i-0fcfb2067ad860820	us-east-1b
i-04a19ac60edab89d9	us-east-1b
i-0fb4096b7ab9eb75a	us-east-1a
i-0a6b966f7a4da4539	us-east-1a
```
