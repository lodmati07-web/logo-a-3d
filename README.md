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
