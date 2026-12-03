// Canal 3 Arroyito · "Lluvia de pelotas" · react-three-rapier · 8 s · 1920x1080 · 25 fps
// Pelotas de playa (azul, amarillo, rojo) caen sobre la arena a tiempo con la música (118 bpm) y rebotan con física real.
// En el compás 3 entran las piezas del isologo como cuerpos cinemáticos: empujan las pelotas y el 3 cae en 6.10 s.
// Todo es determinista: la física se avanza a mano en pasos fijos (1/100 s) y cada cuadro se dibuja con advance().
import React, { useRef, useMemo, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { Canvas, useThree } from '@react-three/fiber';
import { Physics, RigidBody, CuboidCollider, BallCollider, useRapier } from '@react-three/rapier';
import L from '../../comun/logos/piezas.json';

const B = 60 / 118, BAR = 4 * B, PASO = 1 / 100;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const tramo = (t, a, b) => clamp((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3), eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = (x, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
function azar(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- pelota de playa: 6 gajos (azul, blanco, amarillo, blanco, rojo, blanco) ----------
const GAJOS = ['#005AFF', '#ffffff', '#FFD21A', '#ffffff', '#FF2A2A', '#ffffff'].map(c => new THREE.Color(c));
const geoPelota = (() => {
  const g = new THREE.SphereGeometry(1, 36, 24).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const k = Math.abs(cy) > .93 ? 1 : Math.floor(((Math.atan2(cz, cx) + Math.PI) / (2 * Math.PI)) * 6) % 6;
    for (let j = 0; j < 3; j++) GAJOS[k].toArray(col, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
})();
const matPelota = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: 0 });

const r = azar(3);
const PELOTAS = Array.from({ length: 18 }, (_, i) => ({
  t: .05 + i * (B / 2) * (i < 8 ? 1 : .5) + (i >= 8 ? 4 * B / 2 : 0),   // medios tiempos y después cuartos
  pos: [(r() - .5) * 11, 7 + r() * 3, (r() - .5) * 5 - .5], radio: .38 + r() * .22,
  rot: [r() * 6, r() * 6, r() * 6], spin: [(r() - .5) * 8, (r() - .5) * 8, (r() - .5) * 8],
}));

function Pelota({ p, relojes }) {
  const ref = useRef();
  useLayoutEffect(() => { relojes.push({ t: p.t, ref, p }); }, []);
  return (
    <RigidBody ref={ref} colliders={false} position={[p.pos[0], -50 - p.t * 3, p.pos[2]]} rotation={p.rot} restitution={.72} friction={.7}
      linearDamping={.05} angularDamping={.25} type="kinematicPosition">
      <BallCollider args={[p.radio]} />
      <mesh geometry={geoPelota} material={matPelota} scale={p.radio} castShadow receiveShadow />
    </RigidBody>
  );
}

// ---------- isologo extruido: cara frontal con colores planos exactos ----------
const COLS = { ala_arriba: '#005AFF', ala_medio: '#FFF000', ala_abajo: '#FF0613' };
const ESC = 4.4 / L.h;   // alto del logo en el mundo
function geoPieza(nombre) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">${L.piezas[nombre].map(d => `<path d="${d}"/>`).join('')}</svg>`;
  const shapes = []; new SVGLoader().parse(svg).paths.forEach(p => shapes.push(...SVGLoader.createShapes(p)));
  const g = new THREE.ExtrudeGeometry(shapes, { depth: nombre.startsWith('ala') ? 16 : 12, bevelEnabled: false, curveSegments: 10 });
  g.translate(-(L.x0 + L.w / 2), -(L.y0 + L.h / 2), -8); g.scale(ESC, -ESC, ESC);
  g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, -c.z);
  return { g, c };
}
// coreografía de cada pieza: dónde termina (centro), y cómo llega (posición/rotación en función del tiempo)
const BASE = new THREE.Vector3(0, 3.7, 0);
const LLEGADAS = {
  ala_arriba: (t, c) => { const k = back(tramo(t, 2 * BAR, 2 * BAR + .55)); return [c.x - (1 - k) * 9, c.y + (1 - k) * 3, c.z, 0, 0, (1 - k) * 2.2]; },
  ala_medio:  (t, c) => { const k = back(tramo(t, 2 * BAR + B, 2 * BAR + B + .55)); return [c.x - (1 - k) * 10, c.y + (1 - k) * 1, c.z, 0, 0, (1 - k) * 2.6]; },
  ala_abajo:  (t, c) => { const k = back(tramo(t, 2 * BAR + 2 * B, 2 * BAR + 2 * B + .55)); return [c.x - (1 - k) * 9, c.y - (1 - k) * 1.2, c.z, 0, 0, (1 - k) * 3]; },
  tres:       (t, c) => { if (t < 3 * BAR - .45) return null; const u = tramo(t, 3 * BAR - .45, 3 * BAR), k = u < 1 ? u * u : 1 + Math.sin((t - 3 * BAR) * 22) * Math.exp(-(t - 3 * BAR) * 9) * .04;
                          return [c.x, c.y + (1 - Math.min(k, 1)) * 9 + (k > 1 ? (k - 1) * 3 : 0), c.z, 0, (1 - clamp(u)) * 1.5, 0]; },
  hd:         (t, c) => { if (t < 3 * BAR + .2) return null; const k = back(tramo(t, 3 * BAR + .2, 3 * BAR + .55), 2.4); return [c.x, c.y + (1 - k) * 1.5, c.z + (1 - k) * 2, 0, 0, 0, Math.max(.001, k)]; },
  tv_canal3:  (t, c) => { if (t < 3 * BAR + .3) return null; const k = eo(tramo(t, 3 * BAR + .3, 3 * BAR + .8)); return [c.x, c.y - (1 - k) * 1.2, c.z, (1 - k) * -1.2, 0, 0]; },
  arroyito:   (t, c) => { if (t < 3 * BAR + .5) return null; const k = eo(tramo(t, 3 * BAR + .5, 3 * BAR + 1.0)); return [c.x, c.y - (1 - k) * 1.2, c.z, (1 - k) * -1.2, 0, 0]; },
};
const FUERA = [0, -40, 0, 0, 0, 0];
function Pieza({ nombre, cinematicas }) {
  const ref = useRef(), malla = useRef();
  const { g, c } = useMemo(() => geoPieza(nombre), [nombre]);
  const centro = c.clone().add(BASE);
  const frente = useMemo(() => new THREE.MeshBasicMaterial({ color: COLS[nombre] ?? '#ffffff' }), []);
  const lado = useMemo(() => new THREE.MeshStandardMaterial({ color: nombre.startsWith('ala') ? '#ffffff' : '#cfdcff', roughness: .5 }), []);
  useLayoutEffect(() => { cinematicas.push({ ref, malla, f: t => LLEGADAS[nombre](t, centro) }); }, []);
  const choca = !['tv_canal3', 'arroyito'].includes(nombre);
  return (
    <RigidBody ref={ref} type="kinematicPosition" colliders={choca ? 'hull' : false} position={[FUERA[0], FUERA[1], FUERA[2]]}>
      <mesh ref={malla} geometry={g} material={[frente, lado]} castShadow />
    </RigidBody>
  );
}

// ---------- motor: avanza física y cuadro a mano ----------
function Motor({ relojes, cinematicas }) {
  const { step } = useRapier();
  const { advance, camera, gl } = useThree();
  const estado = useRef({ t: 0, sueltas: new Set() });
  useLayoutEffect(() => {
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const ponerCinematicas = (t) => cinematicas.forEach(k => {
      const [x, y, z, rx, ry, rz, s = 1] = (t < 2 * BAR - .1 ? null : k.f(t)) ?? FUERA;
      k.ref.current.setNextKinematicTranslation({ x, y, z });
      q.setFromEuler(e.set(rx, ry, rz)); k.ref.current.setNextKinematicRotation(q);
      k.malla.current.scale.setScalar(s);
    });
    const soltar = (t) => relojes.forEach(b => {
      if (estado.current.sueltas.has(b) || t < b.t) return;
      const rb = b.ref.current; rb.setBodyType(0, true);   // 0 = dinámico
      rb.setTranslation({ x: b.p.pos[0], y: b.p.pos[1], z: b.p.pos[2] }, true);
      rb.setLinvel({ x: 0, y: -6, z: 0 }, true); rb.setAngvel({ x: b.p.spin[0], y: b.p.spin[1], z: b.p.spin[2] }, true);
      estado.current.sueltas.add(b);
    });
    window.render = (t) => {
      while (estado.current.t + PASO <= t + 1e-9) { const tt = estado.current.t + PASO; soltar(tt); ponerCinematicas(tt); step(PASO); estado.current.t = tt; }
      // cámara: baja, con un travelling lento; en el compás 4 queda de frente al logo
      const u = eio(tramo(t, 0, 3 * BAR)), f = eio(tramo(t, 3 * BAR - .6, 3 * BAR + .8));
      const az = THREE.MathUtils.lerp(.55, .12, u) * (1 - f), dist = THREE.MathUtils.lerp(15, 13.2, u) * (1 - f) + 12.4 * f;
      camera.position.set(Math.sin(az) * dist, THREE.MathUtils.lerp(3.6, 3.0, u) * (1 - f) + 3.4 * f, Math.cos(az) * dist);
      camera.lookAt(0, THREE.MathUtils.lerp(1.4, 3.3, f), 0);
      advance(t * 1000);
      return true;
    };
    window.listo = true;
  }, []);
  return null;
}

function Cielo() {
  const { scene } = useThree();
  useLayoutEffect(() => {
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 512; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#0a3fcf'); gr.addColorStop(.55, '#2f7bff'); gr.addColorStop(1, '#a9dcff');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; scene.background = tx;
  }, []);
  return null;
}

function Escena() {
  const relojes = useMemo(() => [], []), cinematicas = useMemo(() => [], []);
  return (
    <>
      <Cielo />
      <hemisphereLight args={['#eaf4ff', '#f0d9a8', 1.3]} />
      <directionalLight position={[6, 12, 8]} intensity={2.4} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-.0004} />
      {/* sol */}
      <mesh position={[-24, 14, -60]}><circleGeometry args={[3.2, 48]} /><meshBasicMaterial color="#FFD21A" toneMapped={false} /></mesh>
      {/* mar */}
      <mesh rotation-x={-Math.PI / 2} position={[0, .005, -156]}><planeGeometry args={[900, 300]} /><meshStandardMaterial color="#00C2C7" roughness={.3} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, .01, -6.4]}><planeGeometry args={[200, .5]} /><meshBasicMaterial color="#e9fbff" /></mesh>
      <Physics paused timeStep={PASO} gravity={[0, -14, 0]}>
        <Motor relojes={relojes} cinematicas={cinematicas} />
        {/* arena */}
        <RigidBody type="fixed" colliders={false} friction={.9} restitution={.5}>
          <CuboidCollider args={[40, .5, 40]} position={[0, -.5, 0]} />
          <CuboidCollider args={[.5, 6, 40]} position={[-11.5, 5, 0]} />
          <CuboidCollider args={[.5, 6, 40]} position={[11.5, 5, 0]} />
          <CuboidCollider args={[40, 6, .5]} position={[0, 5, -6.5]} />
          <CuboidCollider args={[40, 6, .5]} position={[0, 5, 6]} />
          <mesh rotation-x={-Math.PI / 2} position={[0, 0, 11.85]} receiveShadow><planeGeometry args={[200, 36.3]} /><meshStandardMaterial color="#FFE9C2" roughness={.95} /></mesh>
        </RigidBody>
        {PELOTAS.map((p, i) => <Pelota key={i} p={p} relojes={relojes} />)}
        {Object.keys(LLEGADAS).map(n => <Pieza key={n} nombre={n} cinematicas={cinematicas} />)}
      </Physics>
    </>
  );
}

createRoot(document.getElementById('raiz')).render(
  <Canvas frameloop="never" flat shadows dpr={1} gl={{ preserveDrawingBuffer: true, antialias: true }}
    camera={{ fov: 32, near: .1, far: 400, position: [6, 3.5, 14] }} style={{ width: 1920, height: 1080 }}>
    <Escena />
  </Canvas>
);
