#!/usr/bin/env bash
# Resume los informes del pipeline (reports/) como filas HTML de una tabla para los correos de Jenkins.
# Salida: reports/correo-resumen.html  (solo filas <tr>; el Jenkinsfile arma el resto del correo).
# Nunca falla: si un informe no existe, la fila dice "no ejecutado".
set -u
R=reports; S=$R/seguridad; OUT=$R/correo-resumen.html
mkdir -p "$R"
fila() {  # $1 control, $2 estado (ok|bloquea|aviso|na), $3 detalle
  case "$2" in
    ok)      e='<span style="color:#1a7f37;font-weight:bold">&#10004; OK</span>' ;;
    bloquea) e='<span style="color:#cf222e;font-weight:bold">&#10008; BLOQUEA</span>' ;;
    aviso)   e='<span style="color:#9a6700;font-weight:bold">&#9888; Revisar</span>' ;;
    *)       e='<span style="color:#6e7781">&#8212; no ejecutado</span>' ;;
  esac
  printf '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee">%s</td><td style="padding:6px 10px;border-bottom:1px solid #eee;white-space:nowrap">%s</td><td style="padding:6px 10px;border-bottom:1px solid #eee;color:#57606a">%s</td></tr>\n' "$1" "$e" "$3"
}
junit() {  # $1 archivo -> "pruebas fallas"
  [ -f "$1" ] || { echo ""; return; }
  t=$(grep -o 'tests="[0-9]*"' "$1" | head -1 | grep -o '[0-9]*'); f=$(grep -o 'failures="[0-9]*"' "$1" | head -1 | grep -o '[0-9]*')
  e=$(grep -o 'errors="[0-9]*"' "$1" | head -1 | grep -o '[0-9]*'); echo "${t:-0} $(( ${f:-0} + ${e:-0} ))"
}

{
  # Pruebas
  set -- $(junit $R/qa/junit.xml)
  if [ $# -eq 2 ]; then [ "$2" = 0 ] && fila "Pruebas de la API (Jest + Supertest)" ok "$1 pruebas, 0 fallas" || fila "Pruebas de la API (Jest + Supertest)" bloquea "$1 pruebas, $2 fallas"; else fila "Pruebas de la API (Jest + Supertest)" na ""; fi
  set -- $(junit $R/qa/e2e/e2e-junit.xml)
  if [ $# -eq 2 ]; then [ "$2" = 0 ] && fila "Extremo a extremo (Playwright)" ok "$1 pruebas, 0 fallas" || fila "Extremo a extremo (Playwright)" bloquea "$1 pruebas, $2 fallas"; else fila "Extremo a extremo (Playwright)" na ""; fi

  # SAST
  if [ -f $S/eslint-sast.json ]; then n=$(jq '[.[].errorCount] | add // 0' $S/eslint-sast.json 2>/dev/null || echo 0)
    [ "${n:-0}" = 0 ] && fila "Lint + SAST (ESLint security)" ok "0 errores" || fila "Lint + SAST (ESLint security)" bloquea "$n errores"; else fila "Lint + SAST (ESLint security)" na ""; fi

  # Secretos
  if [ -f $S/gitleaks.json ]; then n=$(jq 'length' $S/gitleaks.json 2>/dev/null || echo 0)
    [ "${n:-0}" = 0 ] && fila "Secretos en el codigo (Gitleaks)" ok "0 secretos" || fila "Secretos en el codigo (Gitleaks)" bloquea "$n posibles secretos"; else fila "Secretos en el codigo (Gitleaks)" na ""; fi

  # Dependencias npm (alta y critica bloquean)
  for par in "npm-audit.json:backend" "npm-audit-frontend.json:frontend"; do
    f=$S/${par%%:*}; c=${par##*:}
    if [ -f "$f" ]; then h=$(jq '.metadata.vulnerabilities.high // 0' "$f" 2>/dev/null || echo 0); k=$(jq '.metadata.vulnerabilities.critical // 0' "$f" 2>/dev/null || echo 0)
      [ $((h + k)) = 0 ] && fila "Dependencias $c (npm audit)" ok "0 altas, 0 criticas" || fila "Dependencias $c (npm audit)" bloquea "$h altas, $k criticas"; else fila "Dependencias $c (npm audit)" na ""; fi
  done
  if [ -f $S/osv-scanner.json ]; then n=$(jq '[.results[]?.packages[]?.vulnerabilities[]?] | length' $S/osv-scanner.json 2>/dev/null || echo 0)
    [ "${n:-0}" = 0 ] && fila "Base OSV (OSV-Scanner)" ok "0 vulnerabilidades conocidas" || fila "Base OSV (OSV-Scanner)" aviso "$n vulnerabilidades de cualquier severidad (bloquea solo CVSS &ge; 7)"; else fila "Base OSV (OSV-Scanner)" na ""; fi

  # OWASP Dependency-Check (CVSS >= 7 bloquea)
  f=$S/dependency-check/dependency-check-report.xml
  if [ -f "$f" ]; then n=$(grep -o '<baseScore>[0-9.]*' "$f" | grep -o '[0-9.]*$' | awk '$1>=7' | wc -l | tr -d ' ')
    [ "$n" = 0 ] && fila "OWASP Dependency-Check (NVD)" ok "0 hallazgos con CVSS &ge; 7" || fila "OWASP Dependency-Check (NVD)" bloquea "$n hallazgos con CVSS &ge; 7"; else fila "OWASP Dependency-Check (NVD)" na ""; fi

  # Trivy (imagenes; HIGH/CRITICAL con correccion disponible)
  for img in backend frontend; do f=$S/trivy-carta-$img.json
    if [ -f "$f" ]; then n=$(jq '[.Results[]?.Vulnerabilities[]?] | length' "$f" 2>/dev/null || echo 0)
      ids=$(jq -r '[.Results[]?.Vulnerabilities[]?.VulnerabilityID] | unique | .[0:4] | join(", ")' "$f" 2>/dev/null)
      [ "${n:-0}" = 0 ] && fila "Imagen $img (Trivy)" ok "0 CVE altas o criticas" || fila "Imagen $img (Trivy)" bloquea "$n CVE altas o criticas: $ids"; else fila "Imagen $img (Trivy)" na ""; fi
  done

  # ZAP (DAST)
  if [ -f $S/zap.json ]; then a=$(jq '[.site[]?.alerts[]? | select(.riskcode=="3")] | length' $S/zap.json 2>/dev/null || echo 0); m=$(jq '[.site[]?.alerts[]? | select(.riskcode=="2")] | length' $S/zap.json 2>/dev/null || echo 0)
    [ "${a:-0}" = 0 ] && fila "Ataque dinamico (OWASP ZAP)" ok "0 alertas altas, $m medias" || fila "Ataque dinamico (OWASP ZAP)" bloquea "$a alertas altas, $m medias"; else fila "Ataque dinamico (OWASP ZAP)" na ""; fi
} > "$OUT" 2>/dev/null
exit 0
