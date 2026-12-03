// Canal 3 Arroyito · "Tarde de balneario" · Remotion + three.js en el estilo de claude-animated-shorts
// (personajes 2D de tinta en un mundo 3D pintado con contorno negro). 8 s · 1920x1080 · 25 fps.
// Reusa del skill cartoon-3d-short: toon.ts (dibujo de personajes), ink.ts (contorno del mundo), shade.ts (sombreado a dos tonos).
// Planos: 0-2 s primer plano del chico con helado · 2-6 s general del balneario a la orilla del río, la cámara viaja
// hasta el cartel · 6.1 s se enrolla la lona y aparece el logo del canal · queda quieto con un empuje mínimo. Sin grano.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, NOINK } from "./ink";
import { twoTone, TONE } from "./shade";
import { Pen, bodyFront, KID, PARENT, Outfit } from "./toon";

const FPS = 25, B = 60 / 118, BAR = 4 * B;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const tramo = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const sstep = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------- materiales ----------
const mat = (c: string) => { const m = twoTone(new THREE.MeshLambertMaterial({ color: c })); return m; };
const PAL = { arena: "#f2d7a2", pasto: "#86c45e", pastoO: "#5f9f48", rio: "#2bb3c0", madera: "#c98d55", tronco: "#8a5a36",
  copa: "#4f9a45", azul: "#005AFF", amarillo: "#FFD21A", coral: "#FF4D3D", blanco: "#f7f4ec", conserv: "#1f6fe0" };

function caja(w: number, h: number, d: number, c: string, x: number, y: number, z: number, root: THREE.Object3D, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m); return m;
}
function sombrilla(root: THREE.Object3D, x: number, z: number, c: string, inclin = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.z = inclin;
  const palo = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.1, 8), mat(PAL.blanco)); palo.position.y = 1.05; g.add(palo);
  const tela = new THREE.Mesh(new THREE.ConeGeometry(1.25, .5, 10, 1, true), mat(c)); tela.position.y = 2.05; g.add(tela);
    g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  (tela.material as THREE.Material).side = THREE.DoubleSide;
  root.add(g);
}
function arbol(root: THREE.Object3D, x: number, z: number, s = 1) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(.12 * s, .18 * s, 1.6 * s, 7), mat(PAL.tronco)); t.position.set(x, .8 * s, z); t.castShadow = true; root.add(t);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 1), mat(PAL.copa)); c.position.set(x, 2.2 * s, z); c.castShadow = true; root.add(c);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(.8 * s, 1), mat("#62ad52")); c2.position.set(x + .6 * s, 2.7 * s, z + .2); c2.castShadow = true; root.add(c2);
}

// ---------- personajes: tarjetas 2D dibujadas con toon.ts ----------
const SU = 0.00216;
type Card = { mesh: THREE.Mesh; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; draw: (p: Pen, f: number) => void };
function tarjeta(root: THREE.Object3D, x: number, z: number, draw: (p: Pen, f: number) => void): Card {
  const cv = document.createElement("canvas"); cv.width = 600; cv.height = 1000;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(600 * SU, 1000 * SU); geo.translate(0, (975 - 500) * SU, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide }));
  m.position.set(x, 0, z); m.layers.set(NOINK); root.add(m);
  // sombra de contacto
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.32, 24), new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: .22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(x, .012, z); sh.scale.set(1, .55, 1); sh.layers.set(NOINK); root.add(sh);
  return { mesh: m, cv, tex, draw };
}
const CHICO: Outfit = { ...KID, jacket: "#FF4D3D", pants: "#005AFF", boots: "#f4f1ea", cap: "#FFD21A" };
const MAMA: Outfit = { ...PARENT, jacket: "#00b3b8", pants: "#f2e7d0", boots: "#a0643a", hair: "#4a2e1e", dress: "#00b3b8" };

// ---------- el mundo ----------
function mundo(logo: HTMLImageElement) {
  const root = new THREE.Group();
  // cielo (domo con degradé) y niebla del color del horizonte
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 2.2, 0., 1.); vec3 c = mix(vec3(.78,.9,1.), vec3(.16,.45,.95), pow(h,.8)); gl_FragColor = vec4(c,1.); }" }));
  cielo.layers.set(NOINK); root.add(cielo);
  // nubes planas
  [[-30, 34, -150, 1.2], [40, 40, -170, 1.5], [10, 52, -200, 1]].forEach(([x, y, z, s]) => {
    const n = new THREE.Group(); [[0, 0, 9], [8, 2, 7], [-8, 1, 6], [15, -1, 5]].forEach(([dx, dy, r]) => { const b = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color: "#ffffff" })); b.position.set(dx, dy, 0); b.layers.set(NOINK); n.add(b); });
    n.position.set(x, y, z); n.scale.setScalar(s); root.add(n);
  });
  // sol
  const sol = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: "#FFD21A" })); sol.position.set(-120, 60, -220); sol.layers.set(NOINK); root.add(sol);
  // arena (orilla), río y la otra orilla con árboles
  const arena = new THREE.Mesh(new THREE.PlaneGeometry(120, 40), mat(PAL.arena)); arena.rotation.x = -Math.PI / 2; arena.position.set(0, 0, 12); arena.receiveShadow = true; root.add(arena);
  const borde = new THREE.Mesh(new THREE.BoxGeometry(120, .3, .6), mat("#e7c88e")); borde.position.set(0, -.12, -7.7); root.add(borde);
  const rio = new THREE.Mesh(new THREE.PlaneGeometry(400, 26), new THREE.MeshLambertMaterial({ color: PAL.rio })); rio.rotation.x = -Math.PI / 2; rio.position.set(0, -.18, -21); rio.layers.set(NOINK); root.add(rio);
  const brillos = new THREE.Group(); for (let i = 0; i < 40; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + (i % 3) * .6, .08), new THREE.MeshBasicMaterial({ color: "#c9f6f7" })); b.rotation.x = -Math.PI / 2; b.position.set(((i * 37) % 80) - 40, -.15, -10 - ((i * 13) % 20)); b.layers.set(NOINK); brillos.add(b); } root.add(brillos);
  const otra = new THREE.Mesh(new THREE.BoxGeometry(400, 1.6, 30), mat(PAL.pasto)); otra.position.set(0, .2, -49); otra.receiveShadow = true; root.add(otra);
  for (let i = 0; i < 16; i++) arbol(root, -44 + i * 6 + ((i * 7) % 3), -38 - ((i * 5) % 6), 1.6 + ((i * 3) % 4) * .25);
  // balneario: sombrillas, lonas, conservadora, termo
  sombrilla(root, -2.6, 1.0, PAL.azul, .05); sombrilla(root, 1.2, -1.6, PAL.amarillo, -.04); sombrilla(root, -6.5, -2.2, PAL.coral, .06); sombrilla(root, 8.8, -.5, PAL.azul, -.05);
  caja(1.0, .02, 1.8, PAL.amarillo, -2.0, .01, 1.6, root, .2); caja(1.0, .02, 1.8, PAL.coral, 1.9, .01, -1.0, root, -.15); caja(1.0, .02, 1.8, "#00b3b8", -6.0, .01, -1.4, root, .1);
  caja(.7, .45, .45, PAL.conserv, -.6, .23, 1.2, root, .3); caja(.74, .1, .49, PAL.blanco, -.6, .5, 1.2, root, .3);
  { const termo = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .42, 12), mat("#2a7a4a")); termo.position.set(2.3, .21, -.6); termo.castShadow = true; root.add(termo);
    const mate = new THREE.Mesh(new THREE.CylinderGeometry(.08, .06, .14, 12), mat("#b07a45")); mate.position.set(2.55, .07, -.45); mate.castShadow = true; root.add(mate); }
  // el cartel del canal (cara sin luz: los colores del logo quedan exactos)
  const cartel = new THREE.Group(); cartel.position.set(5.2, 0, -3.2); root.add(cartel);
  [-2.9, 2.9].forEach(x => caja(.22, 2.2, .22, PAL.madera, x, 1.1, 0, cartel));
  caja(6.3, 3.9, .3, PAL.madera, 0, 3.95, -.05, cartel);
  const cv = document.createElement("canvas"); cv.width = 2048; cv.height = 1240; const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(1024, 600, 50, 1024, 620, 1200); gr.addColorStop(0, "#2f74ff"); gr.addColorStop(.5, "#005AFF"); gr.addColorStop(1, "#0039b8");
  g.fillStyle = gr; g.fillRect(0, 0, 2048, 1240);
  const sol2 = g.createRadialGradient(1024, 560, 0, 1024, 560, 640); sol2.addColorStop(0, "rgba(255,210,26,.55)"); sol2.addColorStop(.45, "rgba(255,210,26,.16)"); sol2.addColorStop(1, "rgba(255,210,26,0)");
  g.fillStyle = sol2; g.fillRect(0, 0, 2048, 1240);
  const lh = 1080, lw = lh * 224 / 273; g.drawImage(logo, 1024 - lw / 2, 620 - lh / 2, lw, lh);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  const cara = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 5.9 * 1240 / 2048), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  cara.position.set(0, 3.95, .11); cara.layers.set(NOINK); cartel.add(cara);
  // lona a rayas que tapa el cartel y se enrolla hacia arriba en el golpe
  const cl = document.createElement("canvas"); cl.width = 512; cl.height = 256; const lg = cl.getContext("2d")!;
  for (let i = 0; i < 16; i++) { lg.fillStyle = i % 2 ? "#fff1d6" : "#FF4D3D"; lg.fillRect(i * 32, 0, 32, 256); }
  const ltex = new THREE.CanvasTexture(cl); ltex.colorSpace = THREE.SRGBColorSpace;
  const lonaGeo = new THREE.PlaneGeometry(5.95, 3.65); lonaGeo.translate(0, -3.65 / 2, 0);
  const lona = new THREE.Mesh(lonaGeo, new THREE.MeshBasicMaterial({ map: ltex, toneMapped: false })); lona.position.set(0, 3.95 + 3.65 / 2, .13); lona.layers.set(NOINK); cartel.add(lona);
  const rollo = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 6.1, 12), new THREE.MeshBasicMaterial({ color: "#e83a2c", toneMapped: false })); rollo.rotation.z = Math.PI / 2; rollo.layers.set(NOINK); cartel.add(rollo);
  // personajes
  const chico = tarjeta(root, -2.0, 2.4, (p, f) => bodyFront(p, CHICO, { mode: "stand", expr: f < 50 ? "lick" : "grin", prop: "icecream", blink: [18, 19, 20, 21, 120, 121, 122, 123].includes(f), look: f < 50 ? 0 : .6, seed: 3 }));
  const mama = tarjeta(root, .3, 1.0, (p, f) => bodyFront(p, MAMA, { mode: "stand", expr: f > 150 ? "laugh" : "smile", wave: Math.sin(f * .5), blink: [70, 71, 72, 73].includes(f), look: .8, seed: 7 }));
  // sol de la escena (luz) y cielo
  const luz = new THREE.DirectionalLight("#fff4e0", 2.4); luz.position.set(-12, 18, 10); luz.castShadow = true;
  luz.shadow.mapSize.set(2048, 2048); Object.assign(luz.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 }); luz.shadow.bias = -.0005; luz.shadow.camera.updateProjectionMatrix();
  root.add(luz, luz.target);
  root.add(new THREE.HemisphereLight("#dbeeff", "#f3d9a8", .6));
  return { root, cards: [chico, mama], lona, rollo, cartel, brillos };
}

// ---------- cámara ----------
function camara(f: number) {
  const t = f / FPS;
  if (f < 51) {   // primer plano del chico, empuje lento
    const k = f / 50;
    return { pos: V(-1.75, 1.05 + k * .02, 4.6 - k * .35), look: V(-2.0, .98, 2.4), fov: 26 };
  }
  // general que viaja hasta quedar de frente al cartel
  const k = sstep(tramo(t, 2.04, 6.1));
  const pos = new THREE.Vector3().lerpVectors(V(-6.8, 2.6, 8.8), V(5.2, 3.95, 3.9), k);
  const look = new THREE.Vector3().lerpVectors(V(-1.0, 1.2, 0), V(5.2, 3.95, -3.2), k);
  const push = t > 6.1 ? (t - 6.1) * .12 : 0; pos.z -= push;
  return { pos, look, fov: lerp(38, 40, k) };
}

const Inner: React.FC<{ logo: HTMLImageElement }> = ({ logo }) => {
  const f = useCurrentFrame(), t = f / FPS;
  const { camera, scene } = useThree();
  const W = useMemo(() => mundo(logo), [logo]);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera, { widthNear: 8.5, widthFar: 5, distNear: 4, distFar: 80 }),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
  }), [camera, scene]);
  useEffect(() => { scene.fog = new THREE.Fog("#c7e2ff", 60, 420); }, [scene]);
  // luz a dos tonos de día
  TONE.uLitCol.value.set(1.45, 1.4, 1.3); TONE.uShadeCol.value.set(.62, .62, .78); TONE.uSat.value = 1.08;
  // personajes: repintar la tarjeta del cuadro y mirar a cámara (solo yaw)
  const cam = camera as THREE.PerspectiveCamera, c = camara(f);
  cam.position.copy(c.pos); cam.fov = c.fov; cam.lookAt(c.look); cam.updateProjectionMatrix();
  W.cards.forEach(k => {
    const g = k.cv.getContext("2d")!; g.clearRect(0, 0, 600, 1000); k.draw(new Pen(g), f); k.tex.needsUpdate = true;
    k.mesh.rotation.y = Math.atan2(cam.position.x - k.mesh.position.x, cam.position.z - k.mesh.position.z);
  });
  W.brillos.children.forEach((b, i) => { b.position.x = ((i * 37 + t * (1.2 + (i % 3) * .4)) % 80) - 40; });
  // lona: se enrolla hacia arriba en el golpe (6.10 s)
  const r = sstep(tramo(t, 3 * BAR - .2, 3 * BAR + .15));
  W.lona.scale.y = Math.max(.001, 1 - r); W.lona.visible = r < .999;
  W.rollo.position.set(0, 3.95 + 3.65 / 2 - 3.65 * (1 - r), .25); W.rollo.visible = r < .999;
  // golpe de cámara al descubrir el logo (se apaga en 7 cuadros, como en el skill)
  const fk = f - Math.round(3 * BAR * FPS); if (fk >= 0 && fk < 7) cam.position.y += (fk % 2 ? -1 : 1) * .03 * (1 - fk / 7);
  return (
    <>
      <primitive object={W.root} dispose={null} />
      <EffectComposer multisampling={4}>
        <primitive object={fx.ink} dispose={null} />
        <primitive object={fx.tone} dispose={null} />
      </EffectComposer>
    </>
  );
};

export const VeranoBalneario: React.FC = () => {
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [h] = useState(() => delayRender("logo"));
  useEffect(() => { const i = new Image(); i.onload = () => { setLogo(i); continueRender(h); }; i.src = staticFile("logo.svg"); }, [h]);
  if (!logo) return null;
  return (
    <AbsoluteFill style={{ background: "#c7e2ff" }}>
      <ThreeCanvas width={1920} height={1080} shadows gl={{ antialias: false, stencil: false }} camera={{ fov: 38, near: .1, far: 900 }}>
        <Inner logo={logo} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
