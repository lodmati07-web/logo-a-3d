// Renderiza una pieza HTML (con window.armar + window.render) a MP4 1920x1080 25 fps sin grano.
// Uso: node renderizar.js separador_corto.html 4 salida.mp4 [--muestras 0,1,2]
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
(async()=>{
  const [html,dur,out]=process.argv.slice(2); const FPS=25, N=Math.round(+dur*FPS);
  const muestras=(process.argv.find(a=>a.startsWith('--muestras='))||'').split('=')[1];
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1920,height:1080}});
  await p.goto('file://'+path.resolve(html));
  const L=JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(html)),'logos/piezas.json'),'utf8'));
  await p.evaluate(L=>window.armar(L),L);
  if(muestras){ for(const s of muestras.split(',')){ await p.evaluate(t=>window.render(t),+s); await p.screenshot({path:`${out}-${s}s.png`}); } await b.close(); return; }
  const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(FPS),'-i','-','-c:v','libx264','-preset','slow','-crf','14','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  for(let i=0;i<N;i++){ await p.evaluate(t=>window.render(t),i/FPS); ff.stdin.write(await p.screenshot({type:'png'})); }
  ff.stdin.end(); await new Promise(r=>ff.on('close',r)); await b.close(); console.log('listo',out,N,'cuadros');
})();
