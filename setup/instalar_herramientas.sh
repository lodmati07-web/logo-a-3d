#!/usr/bin/env bash
# Instala las 10 herramientas externas de video/3D que usa logo-a-3d (lista en setup/repos.txt).
#
# Uso (desde la raíz del repo; en Windows, desde Git Bash):
#   bash setup/instalar_herramientas.sh                 # todo lo que funciona sin Blender ni GPU
#   bash setup/instalar_herramientas.sh --probar        # además, prueba rápida de cada una
#   bash setup/instalar_herramientas.sh --con-gpu       # además, Wan 2.2 y LTX-Video (tarjeta NVIDIA)
#   bash setup/instalar_herramientas.sh --fijado        # usa los commits probados de repos.txt, no la última versión
#   bash setup/instalar_herramientas.sh --solo earshot,pixelfx
#
# Los repos se clonan (no se copian) en herramientas/externas/<nombre>, que está en .gitignore.
# Se puede correr las veces que haga falta: si un repo ya está clonado, lo actualiza.
# Variables: DESTINO=<carpeta> cambia dónde se clonan.
set -uo pipefail

RAIZ=$(cd "$(dirname "$0")/.." && pwd)
LISTA="$RAIZ/setup/repos.txt"
DESTINO=${DESTINO:-$RAIZ/herramientas/externas}
PROBAR=0; GPU=0; FIJADO=0; SOLO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --probar) PROBAR=1 ;;
    --con-gpu) GPU=1 ;;
    --fijado) FIJADO=1 ;;
    --solo) SOLO=",$2,"; shift ;;
    -h|--help) sed -n 2,14p "$0"; exit 0 ;;
    *) echo "opción desconocida: $1"; exit 2 ;;
  esac
  shift
done

OK=(); FALLA=(); AVISOS=()
ok()    { OK+=("$1"); echo "  ✓ $1"; }
falla() { FALLA+=("$1"); echo "  ✗ $1"; }
aviso() { AVISOS+=("$1"); echo "  ! $1"; }
tiene() { command -v "$1" >/dev/null 2>&1; }
elegido() { [ -z "$SOLO" ] || [[ "$SOLO" == *",$1,"* ]]; }
export PATH="$HOME/.local/bin:$HOME/.local/ffmpeg-nuevo/bin:$PATH"

echo "== 1. Requisitos"
tiene git || { echo "✗ falta git"; exit 1; }
if tiene node; then
  NODE_V=$(node -p 'process.versions.node')
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a==22&&b>=19)?0:1)' \
    && echo "  node $NODE_V" || aviso "node $NODE_V: HyperFrames pide 22.19 o más nuevo"
else echo "✗ falta Node.js 22.19+ (https://nodejs.org)"; exit 1; fi
if ! tiene uv; then
  echo "  instalando uv (gestor de Python)…"
  curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null 2>&1 || { echo "✗ no se pudo instalar uv: https://docs.astral.sh/uv/"; exit 1; }
fi
echo "  $(uv --version)"
tiene ffmpeg || { echo "✗ falta ffmpeg (Linux: apt install ffmpeg · Windows: winget install Gyan.FFmpeg)"; exit 1; }
FFV=$(ffmpeg -version 2>/dev/null | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9][0-9]*\)\..*/\1/p')
echo "  ffmpeg ${FFV:-?}"
if [ -n "$FFV" ] && [ "$FFV" -lt 7 ]; then
  # Lemo-Opuscar pide ffmpeg 7+. imageio-ffmpeg (PyPI) trae uno nuevo, sin tocar el del sistema.
  echo "  ffmpeg < 7: agrego uno nuevo en ~/.local/ffmpeg-nuevo/bin (solo lo usa quien ponga esa carpeta primero en PATH)"
  uv venv -q "$HOME/.local/ffmpeg-nuevo/venv" && uv pip install -q -p "$HOME/.local/ffmpeg-nuevo/venv" imageio-ffmpeg \
    && FF=$("$HOME/.local/ffmpeg-nuevo/venv/bin/python" -c 'import imageio_ffmpeg as i;print(i.get_ffmpeg_exe())') \
    && mkdir -p "$HOME/.local/ffmpeg-nuevo/bin" && ln -sf "$FF" "$HOME/.local/ffmpeg-nuevo/bin/ffmpeg" \
    && ln -sf "$(command -v ffprobe)" "$HOME/.local/ffmpeg-nuevo/bin/ffprobe" \
    && echo "  ffmpeg nuevo: $("$HOME/.local/ffmpeg-nuevo/bin/ffmpeg" -version | head -1 | cut -d' ' -f1-3)" \
    || aviso "no pude conseguir ffmpeg 7+: Lemo-Opuscar va a avisar al renderizar"
fi
# Chrome sin ventana para Remotion/Playwright: si ya hay uno (p. ej. el de Playwright), se usa ese.
CHROME=${CHROME:-$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-*/chrome-headless-shell 2>/dev/null | head -1)}

echo "== 2. Clonar repos en $DESTINO"
mkdir -p "$DESTINO"
while read -r NOMBRE URL COMMIT NECESITA; do
  case "$NOMBRE" in ''|\#*) continue ;; esac
  elegido "$NOMBRE" || continue
  [ "$NECESITA" = gpu ] && [ $GPU = 0 ] && { echo "  - $NOMBRE: se saltea (necesita GPU; usar --con-gpu)"; continue; }
  D="$DESTINO/$NOMBRE"
  if [ -d "$D/.git" ]; then
    git -C "$D" fetch -q --depth 1 origin "$([ $FIJADO = 1 ] && echo "$COMMIT" || echo HEAD)" \
      && git -C "$D" reset -q --hard FETCH_HEAD && echo "  ↻ $NOMBRE" || aviso "$NOMBRE: no se pudo actualizar (uso la copia local)"
  else
    git clone -q --depth 1 "$URL.git" "$D" 2>/dev/null || { falla "$NOMBRE: no se pudo clonar $URL"; continue; }
    if [ $FIJADO = 1 ]; then git -C "$D" fetch -q --depth 1 origin "$COMMIT" && git -C "$D" checkout -q FETCH_HEAD; fi
    echo "  ↓ $NOMBRE ($(git -C "$D" rev-parse --short HEAD))"
  fi
done < "$LISTA"

echo "== 3. Instalar"
E="$DESTINO"
if elegido earshot && [ -d "$E/earshot" ]; then
  uv tool install -q --force "$E/earshot[mcp]" && ok "earshot: comando 'earshot' + servidor MCP 'earshot mcp'" || falla "earshot"
fi
if elegido rea-video && [ -d "$E/rea-video" ]; then
  uv tool install -q --force "$E/rea-video" && ok "rea-video: comando 'rea-video'" || falla "rea-video"
fi
if elegido mcp-for-blender && [ -d "$E/mcp-for-blender" ]; then
  uv tool install -q --force "$E/mcp-for-blender" && ok "mcp-for-blender: servidor MCP instalado (falta Blender + addon.py)" || falla "mcp-for-blender"
  tiene blender || aviso "Blender no está instalado: el MCP arranca pero no puede modelar. Ver README, sección Blender."
fi
if elegido pixelfx && [ -d "$E/pixelfx" ]; then
  (cd "$E/pixelfx" && npm ci --silent --no-audit --no-fund) && ok "pixelfx: node tools/render.mjs <efecto> --mp4" || falla "pixelfx"
fi
if elegido huashu-motion && [ -d "$E/huashu-motion" ]; then
  (cd "$E/huashu-motion" && npm install --silent --no-audit --no-fund && npm link --silent >/dev/null 2>&1) \
    && ok "huashu-motion: comando 'om' (o node $E/huashu-motion/cli/om.js)" || falla "huashu-motion"
fi
if elegido lemo-opuscar && [ -d "$E/lemo-opuscar" ]; then
  LEMO_OPUSCAR_HOME="$E/lemo-opuscar" sh "$E/lemo-opuscar/plugin/skills/lemo-opuscar/scripts/setup.sh" deps \
    && ok "lemo-opuscar: paquetes base (voz y música: setup.sh deps voice music)" || falla "lemo-opuscar"
fi
if elegido hyperframes; then
  npm install -g --silent --no-audit --no-fund hyperframes && ok "hyperframes: comando 'hyperframes' $(hyperframes --version 2>/dev/null)" || falla "hyperframes"
fi
if elegido react-three-rapier; then
  # Es una librería: se instala dentro de cada proyecto three.js/React que la use.
  ok "react-three-rapier: en el proyecto que la use → npm i @react-three/rapier @react-three/fiber three"
fi
if elegido claude-animated-shorts && [ -d "$E/claude-animated-shorts" ]; then
  mkdir -p "$HOME/.claude/skills"
  ln -sfn "$E/claude-animated-shorts" "$HOME/.claude/skills/cartoon-3d-short" 2>/dev/null \
    || cp -r "$E/claude-animated-shorts" "$HOME/.claude/skills/cartoon-3d-short"
  ok "claude-animated-shorts: skill 'cartoon-3d-short' en ~/.claude/skills (Remotion se instala en cada proyecto)"
fi
if [ $GPU = 1 ]; then
  if tiene nvidia-smi; then
    for R in Wan2.2 LTX-Video; do
      elegido "$R" && [ -d "$E/$R" ] || continue
      uv venv -q "$E/$R/.venv" -p 3.10 && (cd "$E/$R" && if [ -f requirements.txt ]; then uv pip install -q -p .venv -r requirements.txt; else uv pip install -q -p .venv -e ".[inference]"; fi) \
        && ok "$R: entorno en $E/$R/.venv (los pesos del modelo se bajan aparte, ver su README)" || falla "$R"
    done
  else aviso "--con-gpu pero no hay nvidia-smi: Wan 2.2 y LTX-Video quedan solo clonados"; fi
fi

if [ $PROBAR = 1 ]; then
  echo "== 4. Pruebas rápidas (en $RAIZ/.trabajo/pruebas)"
  P="$RAIZ/.trabajo/pruebas"; mkdir -p "$P"
  prueba() { local n=$1; shift; if ( "$@" ) >"$P/$n.log" 2>&1; then ok "prueba $n"; else falla "prueba $n (ver $P/$n.log)"; fi; }
  elegido earshot && prueba earshot earshot make "a soft whoosh for a logo reveal" -o "$P/whoosh.wav"
  elegido rea-video && prueba rea-video rea-video --help
  elegido mcp-for-blender && prueba mcp-for-blender bash -c 'timeout 8 mcp-for-blender </dev/null 2>&1 | grep -q "server starting"'
  elegido pixelfx && prueba pixelfx node "$E/pixelfx/tools/render.mjs" explosions/firework-burst --mp4 --scale 4 --out "$P/pixelfx"
  elegido huashu-motion && prueba huashu-motion bash -c "cd '$P' && rm -rf hm && node '$E/huashu-motion/cli/om.js' new hm --template blank && node '$E/huashu-motion/cli/om.js' render hm --silent --workers 2"
  elegido lemo-opuscar && prueba lemo-opuscar bash -c "cd '$E/lemo-opuscar' && sh styles/ascii-crt/demo/tools/fonts.sh && node core/render/still.mjs styles/ascii-crt/demo 10 --out '$P/lemo'"
  elegido hyperframes && prueba hyperframes bash -c "cd '$P' && rm -rf hf && hyperframes init hf --non-interactive --skip-skills && cd hf && hyperframes render"
  elegido react-three-rapier && prueba react-three-rapier bash -c "cd '$P' && mkdir -p rapier && cd rapier && npm init -y >/dev/null && npm i --silent @react-three/rapier @react-three/fiber three react react-dom && node -e \"import('@dimforge/rapier3d-compat').then(async m=>{const R=m.default;await R.init();const w=new R.World({x:0,y:-9.81,z:0});const b=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,5,0));w.createCollider(R.ColliderDesc.ball(.5),b);for(let i=0;i<60;i++)w.step();console.log(b.translation().y)})\""
  if elegido claude-animated-shorts; then
    REM_CHROME=(); [ -n "$CHROME" ] && REM_CHROME=(--browser-executable="$CHROME")
    prueba remotion bash -c "cd '$P' && mkdir -p remotion/src && cd remotion && npm init -y >/dev/null && npm i --silent remotion @remotion/cli @remotion/three three @react-three/fiber react react-dom \
      && printf '%s\n' \"import {registerRoot} from 'remotion'; import {Root} from './Root'; registerRoot(Root);\" > src/index.ts \
      && printf '%s\n' \"import React from 'react'; import {Composition, useCurrentFrame} from 'remotion'; import {ThreeCanvas} from '@remotion/three';\" \
        \"const Cubo: React.FC = () => { const f = useCurrentFrame(); return <ThreeCanvas width={640} height={360}><ambientLight/><mesh rotation={[f*0.05,f*0.08,0]}><boxGeometry args={[2,2,2]}/><meshStandardMaterial color='#f4c20d'/></mesh></ThreeCanvas>; };\" \
        \"export const Root: React.FC = () => <Composition id='Cubo' component={Cubo} durationInFrames={30} fps={30} width={640} height={360}/>;\" > src/Root.tsx \
      && npx remotion render src/index.ts Cubo out/cubo.mp4 --gl=swangle ${REM_CHROME[*]:-}"
  fi
fi

echo
echo "== Resumen"
for x in "${OK[@]}"; do echo "  ✓ $x"; done
for x in "${AVISOS[@]}"; do echo "  ! $x"; done
for x in "${FALLA[@]}"; do echo "  ✗ $x"; done
[ -d "$HOME/.local/ffmpeg-nuevo/bin" ] && echo "  Para Lemo-Opuscar: export PATH=\"\$HOME/.local/ffmpeg-nuevo/bin:\$PATH\""
[ ${#FALLA[@]} = 0 ]
