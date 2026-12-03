# Logo a 3D

Convierte un isologo (imagen PNG) en un **cierre de motion 3D** hecho 100 % en código con three.js:
el logo se vectoriza, cada pieza se extruye con volumen y se anima hasta quedar **igual al logo original**.

Pensado para usarse con la skill **motion-3d** de Claude Code.

## Cómo funciona
1. **Vectorizar** el logo (`herramientas/vectorizar_logo.py`):
   - franjas y líneas → polígonos de bordes rectos + degradé de color medido del logo
   - círculos (aro de la pelota) → círculo perfecto ajustado al borde
   - letras grandes → contornos suavizados calcados en alta precisión
   - textos chicos → tipografía real (se elige comparando varias de Google Fonts con el logo)
   - resultado: `logo_vector.json` (todo vectorial, sin pixelado a ninguna resolución)
2. **Escena 3D** (`ejemplos/lrfsf/escena.js`): lee `logo_vector.json`, extruye cada pieza
   y arma la animación (la cámara termina de frente y el logo queda tal cual).
3. **Render** con la skill motion-3d:
   `/motion-3d Renderiza ejemplos/lrfsf/escena.js en calidad final`
   (con tarjeta gráfica: 1920×1080 con desenfoque de movimiento en 1-2 minutos).

## Ejemplo incluido: LRFSF · Liga Regional de Fútbol San Francisco
- `logo.png` → logo original · `logo_vector.json` → logo vectorizado · `marca_vector.png` → marca impresa en la pelota
- `referencia.mp4` + `referencia.mp4-medidas/` → video de referencia (Pinterest) y su medición (solo se copió el método)
- `resultado_1080p.mp4` → render hecho en la nube (sin GPU, sin desenfoque de movimiento)
- Estructura de 8 s, 6 planos: llega del fondo · pasa rozando · espejo con etiqueta · macro costuras · macro marca · se arma el isologo

## Para un logo nuevo
1. Copiar `ejemplos/lrfsf` a `ejemplos/<cliente>` y reemplazar `logo.png`.
2. Ajustar en `herramientas/vectorizar_logo.py` las zonas del logo (círculo, franjas, texto, tipografía) y correrlo dentro de esa carpeta.
3. Ajustar `escena.js` (textos de la placa, colores de la paleta) y renderizar.

Requisitos para vectorizar: Python 3 con `opencv-python-headless`, `numpy`, `fonttools`.

## Herramientas externas (video, sonido y 3D)

Diez repos de GitHub que se suman al flujo (ficha completa: https://claude.ai/artifact/PgTv65dWw3gGsHb5QCnauq).
No se copian a este repo: `setup/instalar_herramientas.sh` los clona en `herramientas/externas/` (ignorada por git)
y los instala. La lista, con el commit probado de cada uno, está en `setup/repos.txt`.

```bash
bash setup/instalar_herramientas.sh --probar     # instala y hace una prueba corta de cada una
bash setup/instalar_herramientas.sh --fijado     # usa exactamente los commits probados
bash setup/instalar_herramientas.sh --con-gpu    # suma Wan 2.2 y LTX-Video (solo con tarjeta NVIDIA)
bash setup/instalar_herramientas.sh --solo earshot,pixelfx
```

Requisitos: git, Node.js 22.19+, ffmpeg y Python (el script instala `uv` si falta). En Windows se corre desde
**Git Bash**. Se puede volver a correr cuando quieras: actualiza lo que ya está clonado.

| Herramienta | Para qué en este proyecto | Cómo se usa | Nube (sin GPU) |
|---|---|---|---|
| [rea-video](https://github.com/JuneYaooo/rea-video) | Desarmar un video de referencia plano a plano | `rea-video --lang en decompose referencia.mp4` | ✓ |
| [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) | Que Claude modele y renderice en Blender | servidor MCP `mcp-for-blender` + `addon.py` en Blender | arranca, pero necesita Blender |
| [earshot](https://github.com/Leonxlnx/earshot) | Efectos de sonido (whoosh, impactos) generados en CPU | `earshot make "a soft whoosh" -o whoosh.wav` | ✓ |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | Montaje y motion en HTML → MP4 | `hyperframes init x && cd x && hyperframes render` | ✓ |
| [huashu-motion](https://github.com/alchaincyf/huashu-motion) | Motion graphics con editor que marca el fotograma | `om new x && om render x` | ✓ |
| [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) | Películas cortas en 100 estilos con motor three.js | `node core/render/video.mjs <demo>` | ✓ (pide ffmpeg 7+, ver abajo) |
| [pixelfx](https://github.com/patch-gg/pixelfx) | 244 efectos pixel art (chispas, explosiones, transiciones) | `node tools/render.mjs explosions/firework-burst --mp4` | ✓ |
| [react-three-rapier](https://github.com/pmndrs/react-three-rapier) | Física (caídas, rebotes) para escenas three.js | `npm i @react-three/rapier` en el proyecto | ✓ |
| [claude-animated-shorts](https://github.com/mromidev/claude-animated-shorts) | Skill de cortos cartoon 3D con Remotion | skill `cartoon-3d-short` en `~/.claude/skills` | ✓ |
| [Wan 2.2](https://github.com/Wan-Video/Wan2.2) / [LTX-Video](https://github.com/Lightricks/LTX-Video) | Video generado por IA a partir de texto o imagen | ver su README | ✗ necesitan GPU NVIDIA |

Notas:
- **Blender MCP**: en la PC, instalar Blender 4.x, abrir *Edit → Preferences → Add-ons → Install* y elegir
  `herramientas/externas/mcp-for-blender/addon.py`; en Blender, panel lateral **BlenderMCP → Connect**. Para Claude
  Code: `claude mcp add blender -- uvx mcp-for-blender`.
- **earshot como MCP**: `claude mcp add earshot --scope user -- earshot mcp`.
- **ffmpeg 7+ para Lemo-Opuscar**: si el ffmpeg del sistema es más viejo, el script deja uno nuevo en
  `~/.local/ffmpeg-nuevo/bin` sin reemplazar el del sistema; usarlo con `export PATH="$HOME/.local/ffmpeg-nuevo/bin:$PATH"`.
- **Remotion sin internet libre**: si no puede bajar su Chrome, pasarle uno con `--browser-executable=<ruta>`
  (en la nube: el `chrome-headless-shell` de Playwright, en `/opt/pw-browsers`).
- **Wan 2.2 / LTX-Video**: con `--con-gpu` se clonan y se les arma un entorno Python; los pesos del modelo
  (varios GB) se bajan aparte siguiendo el README de cada uno. Wan 2.2 TI2V-5B pide unos 24 GB de VRAM.
- Las skills de Claude Code de HyperFrames, rea-video y Lemo-Opuscar son opcionales:
  `claude plugin marketplace add <dueño>/<repo>` y luego `claude plugin install …` (ver el README de cada uno).
