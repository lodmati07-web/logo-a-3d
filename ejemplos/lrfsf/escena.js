// LRFSF · Liga Regional de Fútbol San Francisco — motion 3D modelado sobre una referencia (solo el método).
// Método de la referencia (8 s, 6 planos, cortes ~cada 1-1,1 s, picos 0,8 / 2,5 / 5,4 s, pausa final ~1,1 s,
// plató claro con el producto oscuro, luz desde la derecha y desde abajo):
//   1 llega desde el fondo girando · 2 pasa rozando la cámara · 3 composición en espejo con la etiqueta
//   4 macro deslizándose por la superficie · 5 macro del logo impreso girando + latigazo · 6 plano final que se queda.
// El final es el isologo del cliente TAL CUAL: cada forma calcada de su imagen (logo_formas.json) y extruida en 3D,
// con los colores de su propio archivo; la pelota es una esfera real orientada como la del logo.
export const ajustes = {
  duracion: 8, formato: '16:9', fps: 25,
  post: {
    tonemap: 'neutro', exposicion: 1.0,
    bloom: { fuerza: 0.22, radio: 0.5, umbral: 2.4 },
    ao: { fuerza: 0.9, radio: 0.3 },
    grano: 0.025, vineta: 0.14, aberracion: 0.5,
    grado: { contraste: 1.0, saturacion: 1.0, sombras: '#2a1d6a', luces: '#fff0f8', mezcla: 0.05 },
  },
};

export async function crear(THREE, ctx) {
  const { escena } = ctx;
  const aqui = n => new URL('./' + n, import.meta.url).href;
  const L = await (await fetch(aqui('logo_vector.json'))).json();
  const carga = async n => { const t = await new THREE.TextureLoader().loadAsync(aqui(n)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const texMarca = await carga('marca_vector.png');

  // ---- Paleta (la del isologo) ----
  const AZUL = '#3d2fb3', VIOLETA = '#6a33c4', MAGENTA = '#d9389e', NEGRO = '#0d0c10', BLANCO = '#f6f5f9', LILA = '#e4ddf2';
  const CUTS = [1.4, 2.4, 3.4, 4.4, 5.5];
  const plano = t => (t < CUTS[0] ? 0 : t < CUTS[1] ? 1 : t < CUTS[2] ? 2 : t < CUTS[3] ? 3 : t < CUTS[4] ? 4 : 5);
  const E = ctx.ease;

  // plató claro (como el logo y como la referencia: fondo claro, producto oscuro)
  ctx.fondo({ tipo: 'radial', centro: '#ffffff', medio: '#f5f2fa', borde: '#d9d0ea', y: 0.48, radio: 0.95 });
  ctx.entornoEstudio({
    fondo: '#f4f1f9', suelo: '#cfc6e2', intensidad: 1.0,
    paneles: [
      { pos: [6, 2, 6], tam: [3, 8], color: '#ffffff', fuerza: 3.2 },        // clave a la derecha
      { pos: [-6, 1, 4], tam: [1, 8], color: '#ffffff', fuerza: 1.4 },
      { pos: [-5, 1, -5], tam: [1.2, 8], color: AZUL, fuerza: 2.2 },
      { pos: [5, 1, -5], tam: [1.2, 8], color: MAGENTA, fuerza: 2.2 },
      { pos: [0, -7, 3], tam: [9, 3], color: '#fff6fb', fuerza: 1.6 },       // más luz abajo
    ],
  });
  ctx.luces.producto({ centro: [0, 0.3, 0], direccion: [4, 2.5, 6], fuerzaClave: 2.6, area: 5, recortes: [MAGENTA, AZUL], fuerzaRecorte: 7, fuerzaTope: 0.8, ambiente: 0.75, cielo: '#ffffff', tierra: '#d8cdea' });

  // =====================================================================
  //  LA PELOTA: icosaedro truncado real (Voronoi de 12 + 20 centros), paneles abombados y costura hundida
  // =====================================================================
  const phi = (1 + Math.sqrt(5)) / 2;
  const ico = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]]
    .map(v => new THREE.Vector3(...v).normalize());
  const caras = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const hexC = caras.map(([a, b, c]) => ico[a].clone().add(ico[b]).add(ico[c]).normalize());
  const centros = [...ico.map(v => ({ v, pent: true })), ...hexC.map(v => ({ v, pent: false }))];
  const geo = new THREE.SphereGeometry(1, 640, 400);
  {
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), d = new THREE.Vector3();
    const cN = new THREE.Color(NEGRO), cB = new THREE.Color(BLANCO), cS = new THREE.Color('#25222c');
    for (let i = 0; i < p.count; i++) {
      d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      let b1 = -2, b2 = -2, k1 = 0;
      for (let k = 0; k < 32; k++) { const dd = d.dot(centros[k].v); if (dd > b1) { b2 = b1; b1 = dd; k1 = k; } else if (dd > b2) b2 = dd; }
      const s = Math.acos(Math.min(1, b2)) - Math.acos(Math.min(1, b1));
      const surco = Math.exp(-Math.pow(s / 0.018, 2));
      const r = 1 - 0.016 * surco + 0.012 * Math.min(1, s / 0.12);
      p.setXYZ(i, d.x * r, d.y * r, d.z * r);
      const c = (centros[k1].pent ? cN : cB).clone().lerp(cS, Math.min(1, surco * 1.3));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
  }
  const grano = ctx.texturas.ruido({ escala: 90, fuerza: 0.35, tam: 512, repetir: [10, 6] });
  const cuero = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.18, normalMap: grano.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) });
  const pelota = new THREE.Group();
  pelota.add(ctx.malla(geo, cuero));
  escena.add(pelota);

  // la marca impresa en un hexágono (recorte de la palabra del propio isologo)
  const HEX_LOGO = hexC[5];
  {
    const pg = new THREE.PlaneGeometry(0.66, 0.66 * 210 / 802, 64, 16), pp = pg.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pp.count; i++) { v.set(pp.getX(i), pp.getY(i), 1).normalize().multiplyScalar(1.0135); pp.setXYZ(i, v.x, v.y, v.z); }
    pg.computeVertexNormals();
    const logo = new THREE.Mesh(pg, new THREE.MeshPhysicalMaterial({ map: texMarca, transparent: true, alphaTest: 0.3, roughness: 0.35, clearcoat: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    logo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), HEX_LOGO);
    pelota.add(logo);
  }
  const Z = new THREE.Vector3(0, 0, 1);
  const qHex = new THREE.Quaternion().setFromUnitVectors(HEX_LOGO, Z);
  const qBonita = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, -0.5, 0.1));
  // orientación EXACTA del isologo: pentágono (ico[0]) de frente y un vértice apuntando arriba
  const qLogo = (() => {
    const q1 = new THREE.Quaternion().setFromUnitVectors(ico[0], Z);
    const n = ico[1].clone().applyQuaternion(q1);                         // vecino → dirección de un vértice del pentágono
    const ang = Math.PI / 2 - Math.atan2(n.y, n.x);
    return new THREE.Quaternion().setFromAxisAngle(Z, ang).multiply(q1);
  })();

  // =====================================================================
  //  EL ISOLOGO calcado (plano final). Unidades: s = mundo por píxel de la imagen.
  // =====================================================================
  const s = 6.4 / L.W, RB = L.R * s;
  const BOLA_Y = (L.H / 2 - L.cy) * s;                 // el isologo entero queda centrado en y = 0
  const CAM_FINAL = new THREE.Vector3(0, 0, 17.5);
  // materiales: la cara frontal sin luz (color exacto del logo), los costados con luz (volumen) y del mismo color
  const frenteGrad = new THREE.MeshBasicMaterial({ vertexColors: true });
  const ladoGrad = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.0 });
  const frenteNegro = new THREE.MeshBasicMaterial({ color: '#0d0c10' });
  const ladoNegro = new THREE.MeshStandardMaterial({ color: '#16151b', roughness: 0.4 });
  const frenteBlanco = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const ladoBlanco = new THREE.MeshStandardMaterial({ color: '#eeedf3', roughness: 0.5 });
  const subM = frenteNegro;
  const colorGrad = (gd, x, y, c) => { const k = [0, 1, 2].map(i => Math.min(255, Math.max(0, gd.a[i] + gd.bx[i] * x + gd.by[i] * y)) / 255); return c.setRGB(k[0], k[1], k[2], THREE.SRGBColorSpace); };
  const isologo = new THREE.Group(); escena.add(isologo);
  const piezas = [];
  const forma = arr => new THREE.Shape(arr.map(([x, y]) => new THREE.Vector2(x, L.H - y)));
  L.piezas.forEach(p => {
    const sh = forma(p.pts);
    p.holes.forEach(h => sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, L.H - y)))));
    const chica = p.c === 'sub';
    const fondo = chica ? 5 : p.c === 'relleno' ? 7 : 13;
    const bis = chica ? 0.7 : 1.6;
    const g = new THREE.ExtrudeGeometry(sh, { depth: fondo, bevelEnabled: !chica, bevelThickness: bis, bevelSize: bis * 0.7, bevelSegments: 2, curveSegments: 6 });
    const [bx, by, bw, bh] = p.bb;
    const pcx = bx + bw / 2, pcy = L.H - (by + bh / 2);
    if (p.grad) {                                                   // degradé del logo, vértice a vértice
      const pa = g.attributes.position, col = new Float32Array(pa.count * 3), c = new THREE.Color();
      for (let i = 0; i < pa.count; i++) { colorGrad(p.grad, pa.getX(i), L.H - pa.getY(i), c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const mats = chica ? subM : p.grad ? [frenteGrad, ladoGrad] : p.c === 'relleno' ? [frenteBlanco, ladoBlanco] : [frenteNegro, ladoNegro];
    g.translate(-pcx, -pcy, -(fondo + (chica ? 0 : bis)));        // la cara frontal queda en z = 0 (plano del logo)
    const m = new THREE.Mesh(g, mats);
    m.castShadow = true; m.receiveShadow = true;
    const x = (pcx - L.cx) * s, y = (pcy - (L.H - L.cy)) * s + BOLA_Y;
    m.scale.setScalar(s); m.position.set(x, y, p.c === 'relleno' ? -0.012 : 0);
    isologo.add(m);
    piezas.push({ m, g, c: p.c, x, y, pcx, pcy, lado: x < 0 ? -1 : 1, yy: by, bw: bw * s });
  });
  // orden de entrada: franjas de arriba abajo (por pares), líneas, aro, LRF, SF, subtítulo (de izquierda a derecha)
  const barras = piezas.filter(p => p.c === 'barra').sort((a, b) => a.yy - b.yy);
  const filas = [...new Set(barras.map(b => Math.round(b.yy / 20)))];
  barras.forEach(b => (b.fila = filas.indexOf(Math.round(b.yy / 20))));
  const subs = piezas.filter(p => p.c === 'sub').sort((a, b) => a.x - b.x);
  const lrf = piezas.filter(p => p.c === 'lrf' || p.c === 'relleno').sort((a, b) => a.x - b.x);
  const sfP = piezas.filter(p => p.c === 'sf').sort((a, b) => a.x - b.x);
  const aro = piezas.find(p => p.c === 'anillo');

  // recoge sombras suaves detrás del isologo (le da volumen sin cambiar el blanco)
  const recoge = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ opacity: 0.12 }));
  recoge.position.set(0, 0, -0.9); recoge.receiveShadow = true; escena.add(recoge);

  // =====================================================================
  //  PLANO 3 · espejo: franjas del isologo que se cierran sobre la placa con el subtítulo (en x = 40)
  // =====================================================================
  const texGrad = ctx.textura2d(512, 8, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, AZUL); gr.addColorStop(0.5, VIOLETA); gr.addColorStop(1, MAGENTA); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const barraM = k => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: texGrad, emissive: '#ffffff', emissiveMap: texGrad, emissiveIntensity: k, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
  const espejo = new THREE.Group(); espejo.position.set(40, 0, 0); escena.add(espejo);
  const pilas = [];
  for (let i = 0; i < 5; i++) [-1, 1].forEach(sg => {
    const gg = 0.17 - i * 0.025;
    const b = ctx.caja(6.2, gg, 0.09, barraM(0.55), Math.min(0.035, gg * 0.45));
    espejo.add(b); pilas.push({ b, i, s: sg, y: sg * (0.45 + i * 0.28) });
  });
  const placa = ctx.caja(4.9, 0.44, 0.12, new THREE.MeshPhysicalMaterial({ color: '#121018', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }), 0.05);
  {
    const blancoM = new THREE.MeshBasicMaterial({ color: '#f4f1fa' });
    const subsP = piezas.filter(p => p.c === 'sub');
    const x0 = Math.min(...subsP.map(p => p.pcx)), x1 = Math.max(...subsP.map(p => p.pcx));
    const yc = subsP.reduce((a, p) => a + p.pcy, 0) / subsP.length;
    const k = 4.2 / (x1 - x0 + 22);
    subsP.forEach(p => { const m = new THREE.Mesh(p.g, blancoM); m.scale.set(k, k, k * 0.5); m.position.set((p.pcx - (x0 + x1) / 2) * k, (p.pcy - yc) * k, 0.07); placa.add(m); });
  }
  espejo.add(placa);

  // ---- ambiente: motas de color y chispas al formarse el isologo ----
  const motas = ctx.particulas({ tipo: 'motas', cantidad: 40, centro: [0, 0.6, -8], zona: [24, 9, 4], tam: 0.08, colores: [MAGENTA, AZUL, VIOLETA], intensidad: 1.2, semilla: 4 });
  const motas2 = ctx.particulas({ tipo: 'motas', cantidad: 36, centro: [40, 0, -5], zona: [16, 7, 3], tam: 0.06, colores: [MAGENTA, AZUL], intensidad: 1.2, semilla: 9 });
  const chispas = ctx.particulas({ tipo: 'chispas', cantidad: 34, centro: [0, BOLA_Y, 0.5], tam: 0.014, colores: [MAGENTA, AZUL, VIOLETA], intensidad: 1.6, velocidad: 1.1, semilla: 7 });
  escena.add(motas, motas2, chispas);

  // ---- cámaras: una por plano, cortes secos como la referencia ----
  const F = CAM_FINAL.toArray();
  const cams = [
    ctx.camaraPorClaves([{ t: 0, pos: [0.5, 0.35, 7.6], mira: [0, 0.2, -6], fov: 30, apertura: 0.35 }, { t: 1.4, pos: [0.1, 0.3, 6.4], mira: [0, 0.3, -1], fov: 28, apertura: 0.4 }], { deriva: 0.015 }),
    ctx.camaraPorClaves([{ t: 1.4, pos: [0.3, 0.1, 4.4], mira: [-0.3, 0.2, 0], fov: 30, apertura: 0.5 }, { t: 2.4, pos: [-0.2, -0.1, 3.9], mira: [0.6, -0.2, 0.6], fov: 28, apertura: 0.6, giro: -4 }], { deriva: 0.02 }),
    ctx.camaraPorClaves([{ t: 2.4, pos: [40.35, 0.05, 6.6], mira: [40, 0, 0], fov: 27, apertura: 0.6, giro: 2 }, { t: 3.4, pos: [40.0, 0.0, 5.9], mira: [40, 0, 0], fov: 26, apertura: 0.7 }], { deriva: 0.02 }),
    ctx.camaraPorClaves([{ t: 3.4, pos: [-0.9, 1.35, 1.45], mira: [-0.25, 0.65, 0.4], fov: 24, apertura: 1.0 }, { t: 4.4, pos: [-0.5, 1.45, 1.5], mira: [0.05, 0.7, 0.45], fov: 23, apertura: 1.0 }], { deriva: 0.01 }),
    ctx.camaraPorClaves([{ t: 4.4, pos: [0.0, 0.0, 2.75], mira: [0, 0, 0], fov: 24, apertura: 1.0, giro: 8 }, { t: 5.5, pos: [0.0, 0.0, 2.45], mira: [0, 0, 0], fov: 23, apertura: 1.0, giro: -6 }], { deriva: 0.01 }),
    ctx.camaraPorClaves([
      { t: 5.5, pos: [-2.6, 1.0, 15.0], mira: [0, BOLA_Y * 0.4, 0], fov: 25, apertura: 0.2 },
      { t: 6.8, pos: F, mira: [0, 0, 0], fov: 24, apertura: 0.05, ease: 'salidaFuerte' },
      { t: 8, pos: [0, 0, 17.48], mira: [0, 0, 0], fov: 24, apertura: 0.05, ease: 'suave' },
    ]),
  ];

  const qTmp = new THREE.Quaternion(), eje = new THREE.Vector3();
  const girar = (qBase, ax, ang) => { eje.set(...ax).normalize(); qTmp.setFromAxisAngle(eje, ang); pelota.quaternion.copy(qTmp).multiply(qBase); };

  return {
    momentos: [{ t: 0.8, nombre: '1 · llega del fondo' }, { t: 1.95, nombre: '2 · pasa rozando' }, { t: 2.9, nombre: '3 · espejo' }, { t: 3.9, nombre: '4 · macro costuras' }, { t: 4.95, nombre: '5 · macro marca' }, { t: 6.2, nombre: '6a · se arma el isologo' }, { t: 7.6, nombre: '6b · isologo final' }],
    pintar(t) {
      const P = plano(t);
      cams[P](t);
      const hero = P === 5;
      pelota.visible = P !== 2;
      espejo.visible = P === 2; motas2.visible = P === 2;
      isologo.visible = hero; chispas.visible = hero; recoge.visible = hero;
      motas.visible = !hero && P !== 2;
      motas.pintar(t); motas2.pintar(t);
      pelota.scale.setScalar(hero ? RB : 1);

      if (P === 0) {
        const p = ctx.entre(t, 0, 1.4, E.suave);
        pelota.position.set(ctx.mezcla(-1.2, 0, p), ctx.mezcla(0.7, 0.3, p), ctx.mezcla(-16, -1.2, p));
        girar(qBonita, [0.3, 1, 0.2], 4.5 * p + 2);
        ctx.post.foco(pelota);
      } else if (P === 1) {
        const p = ctx.entre(t, 1.4, 2.4, E.entrada);
        pelota.position.set(ctx.mezcla(-1.6, 1.4, p), ctx.mezcla(0.4, -0.6, p), ctx.mezcla(-0.6, 1.2, p));
        girar(qBonita, [1, 0.4, 0], 4 + 3.5 * p);
        ctx.post.foco(pelota);
      } else if (P === 2) {
        const p = ctx.entre(t, 2.4, 3.1, E.salidaFuerte);
        pilas.forEach(o => o.b.position.set((1 - p) * (1.4 + o.i * 0.3) * o.s + o.s * 0.15 * (1 - ctx.entre(t, 2.4, 3.4)), o.y + o.s * (1 - p) * 0.5, -0.05 * o.i));
        placa.scale.set(ctx.mezcla(0.6, 1, ctx.entre(t, 2.45, 3.0, E.salidaFuerte)), 1, 1);
        ctx.post.foco([40, 0, 0]);
      } else if (P === 3) {
        pelota.position.set(0, 0, 0);
        girar(qBonita, [0.2, 1, 0.1], 1.2 + 0.35 * ctx.entre(t, 3.4, 4.4, E.lineal));
        ctx.post.foco([-0.4, 0.6, 0.75]);
      } else if (P === 4) {
        pelota.position.set(0, 0, 0);
        girar(qHex, [0, 0, 1], -0.12 + 0.25 * ctx.entre(t, 4.4, 5.25, E.suave));
        const latigo = ctx.entre(t, 5.28, 5.5, E.entrada) * 1.6;
        if (latigo > 0) { eje.set(0.2, 1, 0).normalize(); qTmp.setFromAxisAngle(eje, latigo); pelota.quaternion.premultiply(qTmp); }
        ctx.post.foco([0, 0, 1.0]);
      } else {
        // --- el isologo se arma y queda TAL CUAL ---
        pelota.position.set(0, BOLA_Y, 0);
        const fr = ctx.entre(t, 5.5, 6.75, E.salidaFuerte);               // la pelota frena y cae en la pose del logo
        eje.set(0.25, 1, 0.1).normalize(); qTmp.setFromAxisAngle(eje, (1 - fr) * 3.8);
        pelota.quaternion.copy(qTmp).multiply(qLogo);
        const aroK = ctx.entre(t, 5.55, 6.0, E.salidaFuerte);
        aro.m.scale.setScalar(s * ctx.mezcla(1.25, 1, aroK)); aro.m.position.z = (1 - aroK) * 0.6;
        aro.m.visible = aroK > 0.001;
        barras.forEach(b => {
          const k = ctx.entre(t, 5.62 + b.fila * 0.045, 6.02 + b.fila * 0.045, E.salidaFuerte);
          b.m.position.x = b.x + b.lado * (1 - k) * 3.0;
          b.m.scale.set(s * Math.max(0.001, 0.4 + 0.6 * k), s, s);
          b.m.visible = k > 0.001;
        });
        lrf.forEach((l, i) => { const k = ctx.muelle(t, 6.05 + Math.floor(i / 2) * 0.06, { frecuencia: 2.4, amortigua: 7 }); l.m.position.y = l.y - (1 - k) * 0.5; l.m.position.z = (l.c === 'relleno' ? -0.012 : 0) + (1 - Math.min(1, k)) * 0.8; l.m.visible = t > 6.05; });
        sfP.forEach((l, i) => { const k = ctx.muelle(t, 6.2 + i * 0.08, { frecuencia: 2.4, amortigua: 7 }); l.m.scale.setScalar(s * Math.max(0.001, k)); l.m.visible = t > 6.2; });
        subs.forEach((l, i) => { const k = ctx.entre(t, 6.35 + i * 0.008, 6.6 + i * 0.008, E.salidaFuerte); l.m.position.y = l.y - (1 - k) * 0.25; l.m.scale.setScalar(s * Math.max(0.001, k)); l.m.visible = k > 0.001; });
        chispas.pintar(t - 5.6, ctx.entre(t, 5.6, 5.9) * (1 - ctx.entre(t, 6.3, 6.75)));
        ctx.post.foco(t < 6.8 ? pelota : [0, 0, 0]);
      }
    },
  };
}
