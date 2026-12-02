#!/usr/bin/env python3
"""Genera docs/INFORME_TECNICO_EVA4.pdf: diagrama + informe + guia reproducible + fichas de pruebas ASVS.

Uso (en el equipo del desarrollador, requiere Python con el paquete "markdown" y Microsoft Edge o Chrome instalado):
    python scripts/generar-informe-pdf.py
El PDF se produce imprimiendo un HTML con el navegador en modo headless; no se sube nada a ningun servicio.
"""
import base64
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

import markdown

RAIZ = pathlib.Path(__file__).resolve().parent.parent
DOCS = RAIZ / "docs"
SALIDA = DOCS / "INFORME_TECNICO_EVA4.pdf"
NAVEGADORES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "google-chrome", "chromium", "microsoft-edge",
]
PARTES = [
    ("INFORME_EVA4.md", None),
    ("PRUEBAS_ASVS.md", None),
    ("GUIA_REPRODUCIBLE.md", None),
    ("EVIDENCIAS_CAPTURAS.md", "Evidencias: capturas de pantalla"),
]
CSS = """
@page { size: A4; margin: 16mm 14mm; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; color: #0f172a; line-height: 1.45; }
h1 { font-size: 20pt; border-bottom: 3px solid #2563eb; padding-bottom: 4px; page-break-before: always; }
h1:first-of-type, .portada h1 { page-break-before: avoid; }
h2 { font-size: 14pt; color: #1e3a8a; margin-top: 18px; } h3 { font-size: 11.5pt; }
h1, h2, h3, h4 { page-break-after: avoid; break-after: avoid; }
table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 9pt; page-break-inside: avoid; break-inside: avoid; }
th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: top; } th { background: #e2e8f0; }
tr { page-break-inside: avoid; }
code { font-family: Consolas, monospace; font-size: 8.8pt; background: #f1f5f9; padding: 0 2px; }
pre { background: #f1f5f9; padding: 8px; font-size: 8.3pt; white-space: pre-wrap; word-break: break-word; border-radius: 4px; page-break-inside: avoid; }
pre code { background: none; }
.portada { text-align: center; padding-top: 30px; } .portada svg { width: 100%; height: auto; margin-top: 14px; }
.pie { color: #64748b; font-size: 9pt; }
img { max-width: 100%; border: 1px solid #cbd5e1; margin: 4px 0 2px; page-break-inside: avoid; }
"""


def md(nombre):
    texto = (DOCS / nombre).read_text(encoding="utf-8")
    html = markdown.markdown(texto, extensions=["tables", "fenced_code"])
    # Las imagenes se incrustan (data URI): el HTML se imprime desde una carpeta temporal.
    def incrustar(m):
        ruta = (DOCS / m.group(1)).resolve()
        if not ruta.is_file():
            return m.group(0)
        tipo = "image/png" if ruta.suffix.lower() == ".png" else "image/jpeg"
        return 'src="data:%s;base64,%s"' % (tipo, base64.b64encode(ruta.read_bytes()).decode())
    return re.sub(r'src="(?!data:|https?:)([^"]+)"', incrustar, html)


def main():
    svg = (DOCS / "diagrama-arquitectura.svg").read_text(encoding="utf-8")
    cuerpo = [
        '<div class="portada"><h1>Informe técnico — 4.ª evaluación</h1>'
        "<p>Programación Segura (CI3064) · Carta digital PNK · INACAP La Serena</p>"
        "<h2>Diagrama de arquitectura</h2>" + svg + "</div>"
    ]
    for archivo, titulo in PARTES:
        if titulo:
            cuerpo.append(f"<h1>{titulo}</h1>")
        cuerpo.append(md(archivo))
    html = f'<!doctype html><html lang="es"><meta charset="utf-8"><title>Informe técnico Eva 4</title><style>{CSS}</style><body>{"".join(cuerpo)}</body></html>'

    navegador = next((n for n in NAVEGADORES if pathlib.Path(n).exists() or shutil.which(n)), None)
    if not navegador:
        sys.exit("No se encontro Edge ni Chrome para imprimir el PDF")
    with tempfile.TemporaryDirectory() as tmp:
        origen = pathlib.Path(tmp) / "informe.html"
        origen.write_text(html, encoding="utf-8")
        subprocess.run(
            [navegador, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
             f"--print-to-pdf={SALIDA}", origen.as_uri()],
            check=True, timeout=180,
        )
    print(f"PDF generado: {SALIDA} ({SALIDA.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
