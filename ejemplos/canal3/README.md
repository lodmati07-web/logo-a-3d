# Canal 3 Arroyito · isologotipos y separadores

- `original_canal3_logo.pdf` → archivo original del canal (Illustrator, vectorial).
- `logos/` → SVG limpios sacados directo del PDF (no calcados): isologotipo e isotipo en azul `#005AFF`,
  rojo `#FF0613`, amarillo `#FFF000`, blanco y tricolor (alas azul/amarillo/rojo, como la versión de la esfera).
  `piezas.json` tiene cada pieza por separado (3 alas, el 3, HD, "Tv Canal 3", ARROYITO) para animarlas.
  Se regeneran con `python3 herramientas/extraer_canal3.py ejemplos/canal3/original_canal3_logo.pdf ejemplos/canal3/logos`.
- `hoja_logos.png` → hoja de control de todas las versiones.
- `separador_corto.html` → separador de 4 s (1920×1080, 25 fps). Cortina tricolor, las alas giran y arman la C,
  golpe del 3, HD, nombre y brillo; sale con cortina que termina en azul pleno. Sin grano ni ruido.
- `renderizar.js` → lo pasa a MP4: `node renderizar.js separador_corto.html 4 salida.mp4`
  (Playwright + ffmpeg; `--muestras=0.5,2,3.9` saca cuadros sueltos para revisar).
