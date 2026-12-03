"""Mezcla la música común + efectos de earshot sobre un video mudo y deja el audio a -23 LUFS (TV).
Uso: python3 mezclar.py video_mudo.mp4 salida.mp4 "whoosh@1.85:0.9" "golpe@6.10" ...
Cada efecto es <nombre en comun/sonidos>@<segundo>[:volumen]. Música: comun/musica/bright-step_8s.wav."""
import subprocess, sys, pathlib
aqui = pathlib.Path(__file__).parent
video, salida, *efectos = sys.argv[1:]
musica_vol = 0.75
entradas = ['-i', video, '-i', str(aqui / 'musica/bright-step_8s.wav')]
filtros = [f'[1:a]volume={musica_vol}[m]']
etiquetas = ['[m]']
for i, e in enumerate(efectos):
    nombre, resto = e.split('@'); t, _, vol = resto.partition(':')
    entradas += ['-i', str(aqui / 'sonidos' / f'{nombre}.wav')]
    ms = int(float(t) * 1000)
    filtros.append(f'[{i+2}:a]aresample=48000,volume={vol or 1},adelay={ms}|{ms}[e{i}]')
    etiquetas.append(f'[e{i}]')
filtros.append(''.join(etiquetas) + f'amix=inputs={len(etiquetas)}:normalize=0,atrim=0:8,'
               'loudnorm=I=-23:TP=-2:LRA=11,aresample=48000[a]')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *entradas, '-filter_complex', ';'.join(filtros),
                '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
                '-t', '8', '-movflags', '+faststart', salida], check=True)
print('listo', salida)
