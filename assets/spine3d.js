/* ==========================================================================
   Xperience Aligned: spine3d.js (ES module, lazy-loaded by motion.js)
   Procedural "Living Spine": no external 3D assets.
     mode "spine-hero"   vertical column; misaligned → snaps into alignment on xp:ready,
                         nerve pulse travels up, follows cursor / device tilt, scrubs on scroll.
     mode "spine-finder" horizontal column split into 5 zones; hover/tap picks a zone
                         (dispatches xp:zone-pick on the [data-zones] wrapper), glows on xp:zone.
   Performance: DPR capped (2 desktop / 1.5 mobile), renders only while visible,
   FPS watchdog falls back to the pre-rendered video/poster if it cannot hold ~45fps.
   ========================================================================== */
import * as THREE from 'three';

const SKY = new THREE.Color('#48B4DD');
const LIME = new THREE.Color('#8DC63F');

function readBrand(el) {
  const cs = getComputedStyle(document.documentElement);
  const sky = cs.getPropertyValue('--c-sky').trim(), lime = cs.getPropertyValue('--c-lime').trim();
  if (sky) SKY.set(sky); if (lime) LIME.set(lime);
}

/* ---------- Geometry ---------- */
function vertebraBodyGeometry() {
  // rounded "drum" profile, lathe-turned
  const pts = [], r = 1, h = 0.32, b = 0.15;
  pts.push(new THREE.Vector2(0, -h));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, -h + b + Math.sin(a) * b)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0, h));
  const g = new THREE.LatheGeometry(pts, 40);
  g.scale(1, 1, 0.82); // slightly kidney-shaped footprint
  return g;
}
function buildParts() {
  return {
    body: vertebraBodyGeometry(),
    arch: (() => { const g = new THREE.TorusGeometry(0.46, 0.12, 10, 28, Math.PI); g.rotateX(Math.PI / 2); g.rotateY(Math.PI); g.translate(0, 0, -0.86); return g; })(),
    spinous: (() => { const g = new THREE.ConeGeometry(0.15, 1.05, 12); g.rotateX(-Math.PI / 2 - 0.4); g.translate(0, -0.2, -1.72); return g; })(),
    transverse: (() => { const g = new THREE.CapsuleGeometry(0.1, 0.8, 4, 10); g.rotateZ(Math.PI / 2); return g; })(),
    disc: (() => { const g = new THREE.CylinderGeometry(0.9, 0.9, 0.26, 36, 1); g.scale(1, 1, 0.8); return g; })()
  };
}

/* Natural S-curve: sacrum → lumbar lordosis → thoracic kyphosis → cervical lordosis */
function spineCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -3.2, -0.55),
    new THREE.Vector3(0, -2.1, 0.32),
    new THREE.Vector3(0, -0.6, 0.05),
    new THREE.Vector3(0, 0.9, -0.42),
    new THREE.Vector3(0, 2.2, -0.12),
    new THREE.Vector3(0, 3.0, 0.22),
    new THREE.Vector3(0, 3.55, 0.1)
  ], false, 'centripetal');
}

/* Tiny environment for the pearl material (no addons needed) */
function makeEnv(renderer) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }));
  scene.add(room);
  const panel = (c, x, y, z, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m); };
  panel(SKY.clone().multiplyScalar(1.6), -9, 4, 2, 8);
  panel(LIME.clone().multiplyScalar(1.4), 9, -3, 3, 7);
  panel(new THREE.Color(2.2, 2.2, 2.2), 0, 9.5, 0, 10);
  panel(new THREE.Color(1.6, 1.6, 1.6), 0, 2, 9.5, 9);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.04).texture;
  pm.dispose(); room.geometry.dispose();
  return tex;
}

/* Nerve: a tube along the canal with a travelling gradient band */
function nerveMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uSky: { value: SKY.clone() }, uLime: { value: LIME.clone() }, uBoost: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform float uTime; uniform float uPulse; uniform vec3 uSky; uniform vec3 uLime; uniform float uBoost; varying vec2 vUv;',
      'void main(){',
      '  float t = vUv.x;',
      '  float band = exp(-pow((t - uPulse) * 9.0, 2.0));',
      '  float shimmer = 0.18 + 0.08 * sin(t * 40.0 - uTime * 3.0);',
      '  vec3 col = mix(uLime, uSky, smoothstep(0.0, 1.0, t));',
      '  float a = clamp(shimmer + band * 1.4 + uBoost, 0.0, 1.0);',
      '  gl_FragColor = vec4(col * (0.6 + band * 1.6 + uBoost), a * 0.85);',
      '}'
    ].join('\n')
  });
}

export function mount(el, opts = {}) {
  readBrand(el);
  const mode = opts.mode || 'spine-hero';
  const M = opts.motion || {};
  const isHero = mode === 'spine-hero';
  const mobile = window.matchMedia('(max-width: 768px)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const gsap = window.gsap;

  /* ---------- renderer ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'spine3d__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  el.appendChild(canvas);
  const record = !!opts.record;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !mobile || record, powerPreference: 'high-performance', preserveDrawingBuffer: record });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;

  const scene = new THREE.Scene();
  scene.environment = makeEnv(renderer);
  const camera = new THREE.PerspectiveCamera(isHero ? 28 : 24, 1, 0.1, 100);
  camera.position.set(0, 0, isHero ? 17 : 19);

  scene.add(new THREE.HemisphereLight(0xffffff, SKY.getHex(), 0.45));
  const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(5, 7, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(SKY.getHex(), 2.2); rim.position.set(-7, 2, -5); scene.add(rim);
  const fill = new THREE.DirectionalLight(LIME.getHex(), 0.9); fill.position.set(6, -5, -2); scene.add(fill);

  const BASE_YAW = isHero ? -0.75 : 0;
  /* ---------- build the column ---------- */
  const parts = buildParts();
  const curve = spineCurve();
  const root = new THREE.Group(); scene.add(root);
  const column = new THREE.Group(); root.add(column);

  // C1..C7 (7), T1..T12 (12), L1..L5 (5): bottom → top order for layout
  const defs = [];
  // s = vertebral body radius in world units (anatomical taper lumbar → cervical)
  for (let i = 5; i >= 1; i--) defs.push({ name: 'L' + i, s: 0.33 + i * 0.014, zone: 2 });
  for (let i = 12; i >= 1; i--) defs.push({ name: 'T' + i, s: 0.21 + i * 0.009, zone: 3 });
  for (let i = 7; i >= 1; i--) defs.push({ name: 'C' + i, s: 0.16 + i * 0.006, zone: i <= 2 ? 5 : 4 });
  // place along the curve by cumulative pitch (body height + disc), scaled to fill the curve
  const BODY_H = 0.64, DISC_H = 0.3;
  const pitch = defs.map((d) => d.s * (BODY_H + DISC_H));
  const sumPitch = pitch.reduce((a, b) => a + b, 0);
  const curveLen = curve.getLength();
  const SACRUM_LEN = 0.11; // fraction of the curve reserved for the sacrum
  const kFill = (curveLen * (0.985 - SACRUM_LEN)) / sumPitch;
  defs.forEach((d) => { d.s *= kFill; });
  let acc = SACRUM_LEN * curveLen;
  defs.forEach((d, i) => { const half = pitch[i] * kFill / 2; d.u = (acc + half) / curveLen; d.discU = (acc + pitch[i] * kFill) / curveLen; acc += pitch[i] * kFill; });

  const baseMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfe9ee, roughness: 0.38, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.22,
    sheen: 0.6, sheenColor: SKY.clone().lerp(new THREE.Color(1, 1, 1), 0.4), sheenRoughness: 0.5,
    transmission: mobile ? 0 : 0.28, thickness: 1.2, ior: 1.38, iridescence: 0.25, iridescenceIOR: 1.3,
    emissive: SKY.clone(), emissiveIntensity: 0
  });
  const discMat = new THREE.MeshPhysicalMaterial({ color: SKY.clone().lerp(new THREE.Color(1, 1, 1), 0.15), roughness: 0.18, transmission: mobile ? 0 : 0.45, thickness: 0.4, transparent: true, opacity: 0.92, clearcoat: 1, emissive: SKY.clone(), emissiveIntensity: 0.18 });

  const vertebrae = [];
  const total = defs.length + 1; // + sacrum
  // sacrum
  {
    const mat = baseMat.clone();
    const sr = defs[0].s * 1.05, sl = SACRUM_LEN * curveLen * 1.05;
    const g = new THREE.ConeGeometry(sr, sl, 28, 1); g.rotateX(Math.PI); g.scale(1, 1, 0.62);
    const m = new THREE.Mesh(g, mat);
    const grp = new THREE.Group(); grp.add(m);
    const p = curve.getPointAt(SACRUM_LEN / 2), tan = curve.getTangentAt(SACRUM_LEN / 2);
    grp.position.copy(p);
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    grp.userData = { zone: 1, t: 0, mat, base: grp.position.clone(), baseQ: grp.quaternion.clone(), off: new THREE.Vector3(), rot: new THREE.Euler(), a: { v: 1 } };
    grp.traverse((o) => { if (o.isMesh) o.userData.zone = 1; });
    column.add(grp); vertebrae.push(grp);
  }
  defs.forEach((d, i) => {
    const t = d.u;
    const mat = baseMat.clone();
    const grp = new THREE.Group();
    const body = new THREE.Mesh(parts.body, mat);
    const arch = new THREE.Mesh(parts.arch, mat);
    const sp = new THREE.Mesh(parts.spinous, mat);
    const tl = new THREE.Mesh(parts.transverse, mat); tl.position.set(0.78, 0.05, -0.75); tl.rotation.y = 0.35;
    const tr = new THREE.Mesh(parts.transverse, mat); tr.position.set(-0.78, 0.05, -0.75); tr.rotation.y = -0.35;
    [body, arch, sp, tl, tr].forEach((m) => { m.userData.zone = d.zone; grp.add(m); });
    grp.scale.setScalar(d.s);
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    grp.position.copy(p);
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    grp.userData = { zone: d.zone, t: (i + 1) / total, mat, base: grp.position.clone(), baseQ: grp.quaternion.clone(), off: new THREE.Vector3(), rot: new THREE.Euler(), a: { v: 1 } };
    column.add(grp); vertebrae.push(grp);
    // disc above (except top)
    if (i < defs.length - 1) {
      const tn = Math.min(0.999, d.discU - (d.s * DISC_H) / 2 / curveLen);
      const disc = new THREE.Mesh(parts.disc, discMat);
      disc.position.copy(curve.getPointAt(tn)); disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(tn));
      disc.scale.setScalar(d.s); disc.userData.zone = d.zone;
      column.add(disc);
    }
  });

  // nerve (spinal cord) running through the canal, behind the bodies
  const nervePts = curve.getPoints(80).map((p, i, arr) => { const t = i / (arr.length - 1); const tan = curve.getTangentAt(Math.min(0.999, t)); const back = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan)); return p.clone().add(back.multiplyScalar(0.86 * (0.17 + 0.2 * (1 - t)) * kFill)); });
  const nerveCurve = new THREE.CatmullRomCurve3(nervePts);
  const nMat = nerveMaterial();
  const nerve = new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 160, 0.05, 10, false), nMat);
  column.add(nerve);

  // drifting particles (sky + lime)
  const pCount = mobile ? 70 : 160;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(pCount * 3), col = new Float32Array(pCount * 3), seed = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    const r = 2.2 + Math.random() * 3.2, a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = (Math.random() - 0.5) * 9; pos[i * 3 + 2] = Math.sin(a) * r * 0.6;
    const c = Math.random() > 0.5 ? SKY : LIME; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; seed[i] = Math.random() * 10;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, map: dot, transparent: true, depthWrite: false, opacity: 0.75, blending: THREE.AdditiveBlending }));
  root.add(points);

  // orientation per mode
  if (!isHero) { column.rotation.z = -Math.PI / 2; column.rotation.y = -0.25; points.rotation.z = -Math.PI / 2; }

  /* ---------- misalignment state ---------- */
  const misalign = (amt) => vertebrae.forEach((v, i) => {
    const u = v.userData; const k = amt * (0.6 + Math.random() * 0.4);
    u.off.set((Math.random() - 0.5) * 0.55 * k, (Math.random() - 0.5) * 0.06 * k, (Math.random() - 0.5) * 0.3 * k);
    u.rot.set((Math.random() - 0.5) * 0.35 * k, (Math.random() - 0.5) * 0.9 * k, (Math.random() - 0.5) * 0.45 * k);
    u.a.v = 0;
  });
  const applyAlign = () => vertebrae.forEach((v) => {
    const u = v.userData, k = 1 - u.a.v;
    v.position.copy(u.base).addScaledVector(u.off, k);
    v.quaternion.copy(u.baseQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(u.rot.x * k, u.rot.y * k, u.rot.z * k)));
  });

  let flash = { v: 0 };
  const align = (delay = 0) => {
    if (!gsap) { vertebrae.forEach((v) => (v.userData.a.v = 1)); return; }
    vertebrae.forEach((v, i) => gsap.to(v.userData.a, { v: 1, duration: 1.6, ease: 'expo.out', delay: delay + i * 0.045 }));
    gsap.fromTo(flash, { v: 0 }, { v: 1, duration: 0.5, ease: 'power2.out', delay: delay + vertebrae.length * 0.045 + 0.2, yoyo: true, repeat: 1 });
  };

  if (record) { /* deterministic frames for the fallback video */ }
  else if (isHero) {
    misalign(1);
    (M.onReady || ((cb) => cb()))(() => align(0.15));
  } else {
    misalign(0.6);
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); align(0); } }, { threshold: 0.35 });
    io.observe(el);
  }

  /* ---------- zones (finder) ---------- */
  const wrap = el.closest('[data-zones]');
  let activeZone = 0;
  const raycaster = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  if (!isHero && wrap) {
    wrap.addEventListener('xp:zone', (e) => { activeZone = parseInt(e.detail.zone, 10) || 0; });
    const pick = (ev) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(column.children, true).find((h) => h.object.userData.zone);
      return hit ? hit.object.userData.zone : 0;
    };
    canvas.style.cursor = 'pointer';
    if (fine && wrap.hasAttribute('data-zones-hover')) canvas.addEventListener('pointermove', (ev) => { const z = pick(ev); if (z && z !== activeZone) wrap.dispatchEvent(new CustomEvent('xp:zone-pick', { detail: { zone: z } })); });
    canvas.addEventListener('click', (ev) => { const z = pick(ev); if (z) wrap.dispatchEvent(new CustomEvent('xp:zone-pick', { detail: { zone: z } })); });
  }

  /* ---------- input: cursor / tilt / scroll ---------- */
  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  const onMove = (ev) => { target.y = ((ev.clientX / window.innerWidth) - 0.5) * (isHero ? 0.9 : 0.5); target.x = ((ev.clientY / window.innerHeight) - 0.5) * (isHero ? 0.35 : 0.25); };
  if (fine) window.addEventListener('pointermove', onMove, { passive: true });
  const onTilt = (ev) => { if (ev.gamma == null) return; target.y = Math.max(-1, Math.min(1, ev.gamma / 35)) * 0.6; target.x = Math.max(-1, Math.min(1, (ev.beta - 45) / 45)) * 0.25; };
  if (!fine && isHero) {
    const enableTilt = () => { (window.XP && window.XP.requestTilt ? window.XP.requestTilt() : Promise.resolve(true)).then((ok) => { if (ok) window.addEventListener('deviceorientation', onTilt, { passive: true }); }); };
    if (typeof (window.DeviceOrientationEvent || {}).requestPermission === 'function') el.closest('section')?.addEventListener('touchend', enableTilt, { once: true });
    else enableTilt();
  }
  const scrollState = { p: 0 };
  let st = null;
  if (isHero && window.ScrollTrigger && gsap) {
    st = window.ScrollTrigger.create({ trigger: el.closest('section') || el, start: 'top top', end: 'bottom top', scrub: 0.8, onUpdate: (s) => { scrollState.p = s.progress; } });
  }

  /* ---------- sizing ---------- */
  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    // fit: hero spine height ~7.2 units, finder width ~7.2 units
    const fitH = isHero ? 7.4 : 3.4;
    const fitW = isHero ? 3.0 : 8.4;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const distH = fitH / 2 / Math.tan(vFov / 2);
    const distW = fitW / 2 / Math.tan(vFov / 2) / camera.aspect;
    camera.position.z = Math.max(distH, distW) + 2;
  };
  const ro = new ResizeObserver(resize); ro.observe(el); resize();

  /* ---------- loop ---------- */
  let visible = true, raf = 0, last = performance.now(), t0 = last;
  const fps = { frames: 0, start: 0, checked: false };
  const fallback = () => { el.classList.add('is-fallback'); el.dispatchEvent(new CustomEvent('xp:webgl-fallback', { bubbles: true })); destroy(); };
  const tick = (now) => {
    raf = visible ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const time = (now - t0) / 1000;
    applyAlign();
    cur.x += (target.x - cur.x) * 0.05; cur.y += (target.y - cur.y) * 0.05;
    if (record) {
      const T = 7.2, ph = (time % T) / T;
      root.rotation.y = BASE_YAW + Math.sin(ph * Math.PI * 2) * 0.32; root.rotation.x = 0; root.position.y = Math.sin(ph * Math.PI * 4) * 0.05;
    } else if (isHero) {
      root.rotation.y = BASE_YAW + cur.y + Math.sin(time * 0.25) * 0.12 + scrollState.p * Math.PI * 0.9;
      root.rotation.x = cur.x;
      root.position.y = -scrollState.p * 1.4 + Math.sin(time * 0.6) * 0.06;
      const s = 1 - scrollState.p * 0.18; root.scale.setScalar(s);
    } else {
      root.rotation.y = cur.y * 0.6 + Math.sin(time * 0.3) * 0.08;
      root.rotation.x = cur.x * 0.6;
    }
    // nerve pulse travels up the column every 3.6s
    const pulse = (time % 3.6) / 3.6;
    nMat.uniforms.uTime.value = time; nMat.uniforms.uPulse.value = pulse * 1.15 - 0.05; nMat.uniforms.uBoost.value = flash.v * 0.6;
    vertebrae.forEach((v) => {
      const u = v.userData; let e = Math.exp(-Math.pow((u.t - pulse) * 7, 2)) * 0.55 + flash.v * 0.5;
      if (!isHero) { e = activeZone ? (u.zone === activeZone ? 0.55 + Math.sin(time * 3) * 0.12 : 0.02) : e * 0.6; }
      u.mat.emissiveIntensity += (e - u.mat.emissiveIntensity) * 0.15;
      u.mat.emissive.copy(u.t > 0.5 ? SKY : LIME);
    });
    const pa = points.geometry.attributes.position;
    for (let i = 0; i < pCount; i++) { let y = pa.array[i * 3 + 1] + dt * (0.15 + (seed[i] % 1) * 0.25); if (y > 4.6) y = -4.6; pa.array[i * 3 + 1] = y; }
    pa.needsUpdate = true; points.rotation.y += dt * 0.04;
    renderer.render(scene, camera);
    // FPS watchdog: from 1.5s to 4.5s after start
    if (!record && !fps.checked && time > 1.5) {
      if (!fps.start) fps.start = now; fps.frames++;
      if (now - fps.start > 3000) { fps.checked = true; const f = fps.frames / ((now - fps.start) / 1000); el.setAttribute('data-fps', f.toFixed(0)); if (f < (mobile ? 45 : 30)) fallback(); }
    }
  };
  const io2 = new IntersectionObserver((en) => { visible = en[0].isIntersecting && !document.hidden; if (!record && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }, { rootMargin: '100px' });
  io2.observe(el);
  const onVis = () => { visible = !document.hidden; if (!record && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', onVis);
  if (!record) raf = requestAnimationFrame(tick);
  el.classList.add('is-live');
  const renderAt = (sec) => { visible = false; t0 = 0; last = sec * 1000 - 16.7; tick(sec * 1000); };

  function destroy() {
    cancelAnimationFrame(raf); raf = 0; visible = false;
    io2.disconnect(); ro.disconnect(); if (st) st.kill();
    window.removeEventListener('pointermove', onMove); window.removeEventListener('deviceorientation', onTilt);
    document.removeEventListener('visibilitychange', onVis);
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    if (scene.environment) scene.environment.dispose();
    renderer.dispose(); canvas.remove(); el.classList.remove('is-live');
  }
  return { destroy, align, misalign, renderAt };
}
