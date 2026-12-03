// Captura una escena HTML (window.render(t) llamado en orden) a MP4 mudo 1920x1080 25 fps.
// Sirve los archivos del repo desde disco (http://repo/...) para que funcionen los módulos ES.
// Uso: node comun/capturar.js <ruta relativa al repo> <segundos> <salida.mp4> [--muestras=0.5,2,7.9 (salen PNG)]
const {chromium}=require('playwright');const {spawn}=require('child_process');const fs=require('fs'),path=require('path');
const RAIZ=path.resolve(__dirname,'..','..');
const TIPOS={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.wav':'audio/wav','.glb':'model/gltf-binary','.css':'text/css'};
(async()=>{
  const [rel,dur,out]=process.argv.slice(2); const FPS=25,N=Math.round(+dur*FPS);
  const m=(process.argv.find(a=>a.startsWith('--muestras='))||'').split('=')[1];
  const marcas=m?m.split(',').map(s=>Math.round(+s*FPS)):null;
  const b=await chromium.launch();
  const p=await b.newPage({viewport:{width:1920,height:1080}});
  await p.route('http://repo/**',r=>{const f=path.join(RAIZ,decodeURIComponent(new URL(r.request().url()).pathname));
    fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:TIPOS[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404});});
  p.on('pageerror',e=>console.log('ERROR',e.message)); p.on('console',x=>{if(x.type()==='error')console.log('consola',x.text())});
  await p.goto('http://repo/'+rel); await p.waitForFunction(()=>window.listo===true,null,{timeout:180000});
  const ff=marcas?null:spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','25','-i','-','-c:v','libx264','-preset','slow','-crf','14','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  for(let i=0;i<N;i++){
    await p.evaluate(t=>window.render(t),i/FPS);
    if(marcas){ if(marcas.includes(i)) await p.screenshot({path:`${out}-${(i/FPS).toFixed(2)}.png`}); }
    else ff.stdin.write(await p.screenshot({type:'png'}));
  }
  if(ff){ff.stdin.end(); await new Promise(r=>ff.on('close',r));}
  await b.close(); console.log('listo',out);
})();
