#!/usr/bin/env bash
# Pone en servicio un build recién hecho sin borrar los archivos de las versiones anteriores.
#   bash scripts/publicar-build.sh dist-nuevo dist
# Quien tenía la página abierta antes del despliegue sigue pidiendo los assets de SU versión (llevan hash en el nombre).
# Si se borran, falla con «Failed to fetch dynamically imported module» al enviar el correo o armar un PDF.
# Se conservan 30 días. La versión que estaba publicada queda en <destino>-previo.
set -euo pipefail
nuevo=$1; destino=$2
[ -f "$nuevo/index.html" ] && [ -d "$nuevo/assets" ] || { echo "Build incompleto en $nuevo: no se publica"; exit 1; }
if [ -d "$destino/assets" ]; then
  cp -au "$destino/assets/." "$nuevo/assets/"          # -u: lo recién compilado nunca se pisa
  find "$nuevo/assets" -type f -mtime +30 -delete
fi
rm -rf "$destino-previo"
[ ! -d "$destino" ] || mv "$destino" "$destino-previo"
mv "$nuevo" "$destino"
echo "Publicado $destino: $(ls "$destino/assets" | wc -l) archivos (incluye los de versiones anteriores)"
