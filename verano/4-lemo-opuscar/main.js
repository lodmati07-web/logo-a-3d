// La isla del 3 — Tv Canal 3 Arroyito · separador de verano en el estilo Low-poly Isometric Island (Lemo-Opuscar)
// 8 s · 1920x1080 · 25 fps · música común a 118 bpm (compases 0 · 2.03 · 4.07 · 6.10 s) · sin grano
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { clamp, seg, ss, eio, eo, lerp } from '/core/lib.js';
import { makePost } from './post.js';
import { makeSea, waveH } from './sea.js';

const W = 1920, H = 1080, DUR = 8, BEAT = 60 / 118, BAR = 4 * BEAT, QS = new URLSearchParams(location.search);
const SSAA = +(QS.get('ssaa') ?? 2), DEG = Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-10, 10, 5, -5, 1, 1600);
const post = makePost(renderer, scene, camera, W, H, { ssaa: SSAA, aoRadius: .6, aoScale: 1.4, aoThickness: 1 });
post.bloom.strength = .16; post.bloom.threshold = .97; post.bloom.radius = .5;
const sea = makeSea(scene);
sea.U.uDeep.value.set('#0c9fc0'); sea.U.uShal.value.set('#6fe3d8');

// —— luz de mediodía de verano ——
const hemi = new THREE.HemisphereLight('#eaf4ff', '#e8d2a6', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix();
sun.position.set(28, 40, 30); scene.add(sun, sun.target);

// —— materiales (planos, sin texturas) ——
const M = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .9 });
const PAL = { arena: '#f6dfae', arenaL: '#ffeccb', pasto: '#7fd06a', pastoL: '#97dc78', tierra: '#d9b680', tronco: '#b98a5a',
  hoja: '#3dbd6a', azul: '#005AFF', amarillo: '#FFD21A', rojo: '#FF4D3D', blanco: '#ffffff', madera: '#e0b07a' };

// —— la isla: hexágonos (radio 2 en coordenadas axiales) que suben del mar a tiempo con la música ——
const R = 1, GAP = .94;
const tiles = [];
const axial = []; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { const s = -q - r; if (Math.abs(s) <= 2) axial.push([q, r]); }
const ring = ([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
axial.sort((a, b) => ring(a) - ring(b) || Math.atan2(a[1] * 1.5, Math.sqrt(3) * (a[0] + a[1] / 2)) - Math.atan2(b[1] * 1.5, Math.sqrt(3) * (b[0] + b[1] / 2)));
const EVS = [];
// horario: centro en el primer tiempo; anillo 1 en medios tiempos; anillo 2 en cuartos (se acelera por densidad, no por tempo)
let k1 = 0, k2 = 0;
axial.forEach((a, i) => {
  const rg = ring(a);
  const t = rg === 0 ? .05 : rg === 1 ? BEAT * (1 + k1++ * .5) : BAR + BEAT * .25 * k2++;
  const x = Math.sqrt(3) * (a[0] + a[1] / 2) * R, z = 1.5 * a[1] * R;
  const hgt = rg === 0 ? .62 : rg === 1 ? .42 : .24 + ((i * 37) % 5) * .012;
  const top = rg === 2 ? PAL.arena : PAL.pasto, topL = rg === 2 ? PAL.arenaL : PAL.pastoL;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(R * GAP, R * GAP, 3, 6), M(PAL.tierra));
  col.position.y = hgt - 1.5 - .03; col.castShadow = col.receiveShadow = true; g.add(col);
  const tint = new THREE.Color((i % 3 === 0) ? topL : top);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * GAP, R * GAP, .06, 6), M(tint)); cap.position.y = hgt - .03; cap.castShadow = cap.receiveShadow = true; g.add(cap);
  scene.add(g); tiles.push({ g, t, x, z, hgt, rg });
  EVS.push({ t: t + .35, type: rg === 2 ? 'splash' : 'pop' });
});
const hAt = (x, z) => { let best = tiles[0], d = 1e9; tiles.forEach(T => { const dd = (T.x - x) ** 2 + (T.z - z) ** 2; if (dd < d) { d = dd; best = T; } }); return best.hgt; };

// —— utilería de verano: palmeras, sombrillas tricolor, mangrullo de guardavidas, lona ——
const props = [];
function addProp(obj, x, z, t, kind) { obj.position.set(x, hAt(x, z), z); obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); obj.scale.setScalar(0); scene.add(obj); props.push({ obj, t }); EVS.push({ t, type: kind }); }
function palmera(rot) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.07 - i * .007, .085 - i * .007, .32, 6), M(PAL.tronco)); s.position.set(i * i * .012, .16 + i * .3, 0); s.rotation.z = -i * .06; g.add(s); }
  for (let j = 0; j < 6; j++) { const h = new THREE.Mesh(new THREE.ConeGeometry(.16, .9, 4), M(j % 2 ? PAL.hoja : '#2ea85a')); h.position.set(.2, 1.55, 0);
    const p = new THREE.Group(); p.position.set(.2, 1.55, 0); h.position.set(0, 0, .42); h.rotation.x = Math.PI / 2 + .35; p.add(h); p.rotation.y = j * Math.PI / 3 + rot; g.add(p); }
  return g;
}
function sombrilla(c) {
  const g = new THREE.Group();
  const palo = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .9, 5), M(PAL.blanco)); palo.position.y = .45; g.add(palo);
  const tela = new THREE.Mesh(new THREE.ConeGeometry(.55, .26, 8), M(c)); tela.position.y = .95; g.add(tela);
  const punta = new THREE.Mesh(new THREE.ConeGeometry(.56, .02, 8), M(PAL.blanco)); punta.position.y = .82; g.add(punta);
  const lona = new THREE.Mesh(new THREE.BoxGeometry(.38, .02, .7), M(c === PAL.amarillo ? PAL.azul : PAL.amarillo)); lona.position.set(.45, .01, .1); g.add(lona);
  return g;
}
function mangrullo() {
  const g = new THREE.Group();
  [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, .9, .05), M(PAL.madera)); p.position.set(x, .45, z); g.add(p); });
  const caja = new THREE.Mesh(new THREE.BoxGeometry(.56, .36, .56), M(PAL.rojo)); caja.position.y = 1.08; g.add(caja);
  const techo = new THREE.Mesh(new THREE.ConeGeometry(.5, .26, 4), M(PAL.blanco)); techo.position.y = 1.39; techo.rotation.y = Math.PI / 4; g.add(techo);
  const banda = new THREE.Mesh(new THREE.BoxGeometry(.58, .07, .58), M(PAL.blanco)); banda.position.y = 1.08; g.add(banda);
  return g;
}
const S = (n) => BAR * 2 + n * BEAT * .5;   // utilería en medios tiempos del compás 3
addProp(palmera(0), -.9, -.4, S(0), 'pop');
addProp(sombrilla(PAL.azul), 1.6, 1.6, S(1), 'pop');
addProp(palmera(1), .6, -1.2, S(2), 'pop');
addProp(sombrilla(PAL.amarillo), -1.8, 1.9, S(3), 'pop');
addProp(mangrullo(), 2.5, -.6, S(4), 'knock');
addProp(sombrilla(PAL.rojo), -.2, 2.6, S(5), 'pop');
addProp(palmera(2), -2.6, -.9, S(6), 'pop');

// —— el isologo del canal en 3D: piezas del PDF extruidas; cara frontal con los colores planos exactos ——
const L = await (await fetch('piezas.json')).json();
const logo = new THREE.Group(); scene.add(logo);
const COLS = { ala_arriba: '#005AFF', ala_medio: '#FFF000', ala_abajo: '#FF0613' };
const svgLoader = new SVGLoader();
for (const [nombre, ds] of Object.entries(L.piezas)) {
  const svgTxt = `<svg xmlns="http://www.w3.org/2000/svg">${ds.map(d => `<path d="${d}"/>`).join('')}</svg>`;
  const data = svgLoader.parse(svgTxt);
  const frente = new THREE.MeshBasicMaterial({ color: COLS[nombre] ?? '#ffffff' });
  const lado = new THREE.MeshStandardMaterial({ color: nombre.startsWith('ala') ? '#ffffff' : '#c9d8ff', roughness: .6, flatShading: true });
  data.paths.forEach(p => SVGLoader.createShapes(p).forEach(sh => {
    const geo = new THREE.ExtrudeGeometry(sh, { depth: nombre.startsWith('ala') ? 14 : 9, bevelEnabled: false, curveSegments: 10 });
    const m = new THREE.Mesh(geo, [frente, lado]); m.castShadow = true; logo.add(m);
  }));
}
// unidades del PDF → mundo: alto del logo ≈ 5.6; y invertida (SVG va hacia abajo)
const LS = 7.4 / L.h;
logo.children.forEach(m => { m.geometry.translate(-(L.x0 + L.w / 2), -(L.y0 + L.h / 2), -7); });
logo.scale.set(LS, -LS, LS);
EVS.push({ t: 3 * BAR, type: 'golpe' });


// —— cámara: giratorio que termina de frente (az 0) ——
let CAM = {};
function cam(t) {
  const e = eio(seg(t, 0, 3 * BAR));
  let az = lerp(-62, -8, e), el = lerp(34, 28, e), fh = lerp(7.2, 9.6, eo(seg(t, 0, 3 * BAR))), tg = [0, .4, 0];
  const f = eio(seg(t, 3 * BAR - .35, 3 * BAR + .9));
  az = lerp(az, 0, f); el = lerp(el, 14, f); fh = lerp(fh, 15.5, f); tg = [0, lerp(.4, 4.2, f), lerp(0, -1.5, f)];
  const D = Math.max(300, fh * 3), ce = Math.cos(el * DEG);
  camera.position.set(tg[0] + D * ce * Math.sin(az * DEG), tg[1] + D * Math.sin(el * DEG), tg[2] + D * ce * Math.cos(az * DEG));
  camera.up.set(0, 1, 0); camera.lookAt(...tg);
  const fw = fh * W / H; Object.assign(camera, { left: -fw / 2, right: fw / 2, top: fh / 2, bottom: -fh / 2, near: 1, far: D + fh * 5 + 800 }); camera.updateProjectionMatrix();
  const cot = 1 / Math.tan(el * DEG);
  post.comp.camDist.value = D; post.comp.hz0.value = lerp(.1, .02, f) * fh * cot; post.comp.hz1.value = lerp(.52, .3, f) * fh * cot;
  post.tilt.fy.value = .5; post.tilt.band.value = lerp(.3, .5, f);
  CAM = { tg, az, el, fh };
}

// curvas de llegada del estilo
const rise = s => s <= 0 ? 0 : s < .3 ? 1 - Math.pow(1 - s / .3, 3) : 1 + Math.sin((s - .3) * 16) * Math.exp(-(s - .3) * 9) * .12;
const pop = s => s <= 0 ? 0 : 1 - Math.exp(-7 * s) * Math.cos(14 * s);

function render(t) {
  cam(t);
  sea.U.uTime.value = t; sea.U.uAmp.value = 1;
  { const f = new THREE.Vector3(); camera.getWorldDirection(f); const fl = Math.hypot(f.x, f.z) || 1; sea.U.uFwd.value.set(f.x / fl, f.z / fl); sea.U.uTgt.value.set(CAM.tg[0], CAM.tg[2]); sea.U.uSpanF.value = CAM.fh / Math.tan(CAM.el * DEG) * .5; sea.U.uNight.value = 0; }
  // isla
  const blobs = [];
  tiles.forEach(T => { const s = t - T.t, k = rise(s); T.g.position.y = lerp(-3.2, 0, Math.min(k, 1)) + (k > 1 ? (k - 1) * .5 : 0); T.g.visible = s > -0.01;
    blobs.push([T.x, T.z, 2.1, clamp(s * 2, 0, 1)]); });
  sea.drawShallow(blobs);
  props.forEach(P => { const s = t - P.t; P.obj.scale.setScalar(Math.max(0, pop(s))); P.obj.visible = s > 0; });
  // logo: sube del agua detrás de la isla en el compás 4 y se queda; mira a la cámara final
  { const s = t - (3 * BAR - .25), k = rise(s * .9);
    logo.position.set(0, lerp(-11, 6.9, Math.min(k, 1)) + (k > 1 ? (k - 1) * 1.2 : 0), -4.2);
    logo.rotation.set(-14 * DEG * 0, 0, 0); logo.rotation.x = 0; logo.visible = s > 0;
    logo.quaternion.setFromEuler(new THREE.Euler(-14 * DEG, 0, 0));
    post.comp.glowAmt.value = ss(seg(t, 3 * BAR - .1, 3 * BAR + .7)); post.comp.glowPos.value.set(.47, .74); }
  // cielo de verano: cenit azul del canal → horizonte celeste claro
  { const f = ss(seg(t, 3 * BAR - .4, 3 * BAR + .6)); post.comp.zen.value.set('#1e63f0').lerp(new THREE.Color('#0a3fcf'), f); post.comp.hor.value.set('#bfe4ff').lerp(new THREE.Color('#2f7bff'), f); }
  post.comp.stars.value = 0; post.comp.time.value = t;
  const gd = post.grade; gd.sat.value = 1.02; gd.contrast.value = .04; gd.lift.value.setRGB(.01, .01, .014); gd.vig.value = .1;
  post.composer.render();
}
window.render = render; window.DUR = DUR; window.EV = EVS.sort((a, b) => a.t - b.t);
await document.fonts.ready;
render(parseFloat(QS.get('t') ?? '7'));
window.READY = true;
