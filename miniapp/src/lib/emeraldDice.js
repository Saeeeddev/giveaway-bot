/* Ultra-faithful 3D emerald dice character from the provided design. */

export function init3DCharacter(THREE, container, { onPulse } = {}) {
  if (!container) return () => {};

  const scene = new THREE.Scene();
  const width = container.clientWidth || 380;
  const height = container.clientHeight || 292;

  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
  camera.position.set(0, 1.36, 5.32);
  camera.lookAt(0, -0.05, 0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  container.appendChild(renderer.domElement);

  function buildStudioEnvMap() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x021a10);

    const roomGeo = new THREE.SphereGeometry(20, 32, 16);
    const roomMat = new THREE.MeshBasicMaterial({
      color: 0x032618,
      side: THREE.BackSide,
    });
    envScene.add(new THREE.Mesh(roomGeo, roomMat));

    const addLightCard = (w, h, color, pos, lookAtPos) => {
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(...pos);
      mesh.lookAt(...lookAtPos);
      envScene.add(mesh);
    };

    addLightCard(11.2, 1.15, new THREE.Color(0xe8fff6).multiplyScalar(2.7), [0, 5.6, 4.2], [0, 0.4, 0]);
    addLightCard(2.4, 1.4, new THREE.Color(0xffffff).multiplyScalar(3.5), [-4.2, 4.5, 4.8], [0, 0.5, 0]);
    addLightCard(0.85, 6.2, new THREE.Color(0xbef2df).multiplyScalar(1.4), [-5.6, 0.2, 4.6], [0, 0, 0]);
    addLightCard(0.85, 6.2, new THREE.Color(0xbef2df).multiplyScalar(1.4), [5.6, 0.2, 4.6], [0, 0, 0]);
    addLightCard(4.6, 9.0, new THREE.Color(0xffc247).multiplyScalar(2.5), [-7.2, 0.5, -3.2], [0, 0, 0]);
    addLightCard(4.6, 9.0, new THREE.Color(0xffc247).multiplyScalar(2.5), [7.2, 0.5, -3.2], [0, 0, 0]);
    addLightCard(10.0, 3.8, new THREE.Color(0xf5a623).multiplyScalar(1.55), [0, -6.5, -1.2], [0, 0, 0]);

    const envRT = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    return envRT.texture;
  }

  scene.environment = buildStudioEnvMap();

  const hemiLight = new THREE.HemisphereLight(0x8be8c2, 0x031a10, 0.58);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xf5fffb, 1.28);
  keyLight.position.set(1.8, 4.8, 4.2);
  scene.add(keyLight);

  const rimLeft = new THREE.PointLight(0xffc038, 3.2, 12);
  rimLeft.position.set(-2.9, 0.2, -1.6);
  scene.add(rimLeft);

  const rimRight = new THREE.PointLight(0xffc038, 3.2, 12);
  rimRight.position.set(2.9, 0.2, -1.6);
  scene.add(rimRight);

  const bottomRim = new THREE.PointLight(0xffb424, 1.6, 10);
  bottomRim.position.set(0, -2.8, -0.8);
  scene.add(bottomRim);

  const W = 2.18;
  const H = 1.96;
  const D = 2.02;
  const N = 3.95;

  const pipPositions = [
    [-0.48, -0.38],
    [0.48, -0.38],
    [-0.48, 0.38],
    [0.48, 0.38],
  ];
  const pipRadius = 0.26;

  const eyeX = 0.53;
  const eyeY = -0.1;
  const eyeSocketRadius = 0.355;

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function createSculptedSuperellipsoid() {
    const seg = 84;
    const geo = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i);
      const uy = pos.getY(i);
      const uz = pos.getZ(i);

      const pNorm = Math.pow(
        Math.pow(Math.abs(ux), N) + Math.pow(Math.abs(uy), N) + Math.pow(Math.abs(uz), N),
        1 / N,
      );

      let x = (ux / pNorm) * (W / 2);
      let y = (uy / pNorm) * (H / 2);
      let z = (uz / pNorm) * (D / 2);

      if (y > 0.48) {
        for (let p = 0; p < pipPositions.length; p++) {
          const dx = x - pipPositions[p][0];
          const dz = z - pipPositions[p][1];
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < pipRadius * 1.15) {
            const factor = 1.0 - smoothstep(pipRadius * 0.12, pipRadius * 1.12, dist);
            y -= factor * 0.155;
          }
        }
      }

      if (z > 0.48) {
        const dxL = x + eyeX;
        const dyL = y - eyeY;
        const dL = Math.sqrt(dxL * dxL + dyL * dyL);
        if (dL < eyeSocketRadius * 1.14) {
          const fL = 1.0 - smoothstep(eyeSocketRadius * 0.15, eyeSocketRadius * 1.12, dL);
          z -= fL * 0.185;
        }

        const dxR = x - eyeX;
        const dyR = y - eyeY;
        const dR = Math.sqrt(dxR * dxR + dyR * dyR);
        if (dR < eyeSocketRadius * 1.14) {
          const fR = 1.0 - smoothstep(eyeSocketRadius * 0.15, eyeSocketRadius * 1.12, dR);
          z -= fR * 0.185;
        }
      }

      pos.setXYZ(i, x, y, z);
    }

    geo.computeVertexNormals();
    return geo;
  }

  const characterPivot = new THREE.Group();
  scene.add(characterPivot);

  const diceGroup = new THREE.Group();
  characterPivot.add(diceGroup);

  const bodyGeo = createSculptedSuperellipsoid();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x03492c,
    emissive: 0x01160d,
    roughness: 0.07,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.7,
    sheen: 0.35,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(0x0b6342),
  });
  diceGroup.add(new THREE.Mesh(bodyGeo, bodyMat));

  const sharedUniforms = {
    uTime: { value: 0 },
    uGlowBoost: { value: 0 },
  };

  const pipShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGlowBoost: sharedUniforms.uGlowBoost,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uGlowBoost;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float hot = length(p - vec2(0.0, 0.12));

        vec3 outerBronze = vec3(0.20, 0.065, 0.005);
        vec3 midAmber    = vec3(0.80, 0.36, 0.02);
        vec3 brightGold  = vec3(1.0, 0.74, 0.14);
        vec3 coreHot     = vec3(1.0, 0.98, 0.86);

        vec3 col = mix(coreHot, brightGold, smoothstep(0.05, 0.48, hot));
        col = mix(col, midAmber, smoothstep(0.42, 0.82, r));
        col = mix(col, outerBronze, smoothstep(0.78, 1.0, r));

        float pulse = 1.0 + sin(uTime * 2.2) * 0.03 + uGlowBoost * 0.32;
        col *= pulse;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const pipLipMat = new THREE.MeshPhysicalMaterial({
    color: 0x032619,
    roughness: 0.15,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  function getTopSurfaceY(x, z) {
    const term = Math.pow(Math.abs(x / (W / 2)), N) + Math.pow(Math.abs(z / (D / 2)), N);
    return Math.pow(Math.max(0.0001, 1.0 - term), 1 / N) * (H / 2);
  }

  pipPositions.forEach(([px, pz]) => {
    const surfY = getTopSurfaceY(px, pz);
    const pipHolder = new THREE.Group();
    pipHolder.position.set(px, surfY - 0.04, pz);

    const lipMesh = new THREE.Mesh(new THREE.TorusGeometry(pipRadius * 0.92, 0.024, 16, 48), pipLipMat);
    lipMesh.rotation.x = Math.PI / 2;
    lipMesh.position.y = 0.022;
    pipHolder.add(lipMesh);

    const dishGeo = new THREE.CircleGeometry(pipRadius * 0.9, 48);
    const dishPos = dishGeo.attributes.position;
    for (let i = 0; i < dishPos.count; i++) {
      const dx = dishPos.getX(i);
      const dy = dishPos.getY(i);
      const rr = Math.sqrt(dx * dx + dy * dy) / (pipRadius * 0.9);
      dishPos.setZ(i, -(1.0 - rr * rr) * 0.055);
    }
    dishGeo.computeVertexNormals();
    const dishMesh = new THREE.Mesh(dishGeo, pipShaderMat);
    dishMesh.rotation.x = -Math.PI / 2;
    dishMesh.position.y = 0.015;
    pipHolder.add(dishMesh);

    diceGroup.add(pipHolder);
  });

  const eyeShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGlowBoost: sharedUniforms.uGlowBoost,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uGlowBoost;
      varying vec2 vUv;
      varying vec3 vViewDir;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        vec2 parallax = vViewDir.xy * 0.06;

        vec3 espresso   = vec3(0.048, 0.014, 0.003);
        vec3 mahogany   = vec3(0.25, 0.08, 0.008);
        vec3 burntOrg   = vec3(0.78, 0.32, 0.012);
        vec3 richAmber  = vec3(0.97, 0.56, 0.045);
        vec3 radiantYel = vec3(1.0, 0.84, 0.28);
        vec3 creamGlow  = vec3(1.0, 0.98, 0.80);

        float yCurve = p.y + (p.x * p.x) * 0.22;

        vec3 col = espresso;
        col = mix(col, mahogany,   smoothstep(0.32, -0.05, yCurve));
        col = mix(col, burntOrg,   smoothstep(-0.02, -0.36, yCurve));
        col = mix(col, richAmber,  smoothstep(-0.32, -0.62, yCurve));
        col = mix(col, radiantYel, smoothstep(-0.56, -0.80, yCurve));
        col = mix(col, creamGlow,  smoothstep(-0.76, -0.95, yCurve));

        float lowerGlow = smoothstep(0.68, 0.0, length(p - vec2(0.0, -0.62)));
        col += vec3(0.28, 0.16, 0.02) * lowerGlow;

        float b1 = smoothstep(0.145, 0.095, length(p - vec2(-0.46, -0.44)));
        float b2 = smoothstep(0.088, 0.052, length(p - vec2(-0.30, -0.58)));
        col = mix(col, vec3(1.0, 0.93, 0.62), b1 * 0.36);
        col = mix(col, vec3(1.0, 0.97, 0.80), b2 * 0.44);

        float rimMask = smoothstep(0.84, 0.955, r) * (1.0 - smoothstep(0.975, 1.0, r));
        float bottomRimBoost = smoothstep(0.2, -0.85, p.y);
        vec3 rimColor = mix(vec3(0.90, 0.56, 0.10), vec3(1.0, 0.97, 0.78), bottomRimBoost);
        col = mix(col, rimColor, rimMask * (0.74 + bottomRimBoost * 0.26));

        vec2 c1 = (p - vec2(0.36, 0.38) - parallax);
        float ang = -0.62;
        vec2 c1Rot = vec2(c1.x * cos(ang) - c1.y * sin(ang), c1.x * sin(ang) + c1.y * cos(ang));
        float oval1 = smoothstep(1.0, 0.72, length(c1Rot / vec2(0.175, 0.125)));
        col = mix(col, vec3(1.0), oval1 * 0.98);

        vec2 c2 = p - vec2(0.55, 0.16) - parallax * 0.85;
        float dot2 = smoothstep(0.052, 0.032, length(c2));
        col = mix(col, vec3(1.0), dot2 * 0.96);

        float boost = 1.0 + sin(uTime * 2.0) * 0.02 + uGlowBoost * 0.28;
        col *= boost;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.02,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.1,
    depthWrite: false,
  });

  const socketShadowMat = new THREE.MeshStandardMaterial({
    color: 0x02120a,
    roughness: 0.35,
    metalness: 0.1,
  });

  const socketGoldRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a84e,
    emissive: 0x6b3f08,
    roughness: 0.22,
    metalness: 0.65,
    clearcoat: 0.85,
  });

  function getFrontSurfaceZ(x, y) {
    const term = Math.pow(Math.abs(x / (W / 2)), N) + Math.pow(Math.abs(y / (H / 2)), N);
    return Math.pow(Math.max(0.0001, 1.0 - term), 1 / N) * (D / 2);
  }

  const eyeGroups = [];
  function createEye(xPos) {
    const surfZ = getFrontSurfaceZ(xPos, eyeY);
    const g = new THREE.Group();
    g.position.set(xPos, eyeY, surfZ - 0.055);

    const shadowRing = new THREE.Mesh(new THREE.TorusGeometry(eyeSocketRadius * 0.96, 0.032, 16, 56), socketShadowMat);
    shadowRing.position.z = 0.02;
    g.add(shadowRing);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(eyeSocketRadius * 0.915, 0.014, 16, 56), socketGoldRimMat);
    goldRim.position.z = 0.038;
    g.add(goldRim);

    const orbGeo = new THREE.CircleGeometry(eyeSocketRadius * 0.9, 64);
    const orbPos = orbGeo.attributes.position;
    for (let i = 0; i < orbPos.count; i++) {
      const ox = orbPos.getX(i);
      const oy = orbPos.getY(i);
      const rr = Math.sqrt(ox * ox + oy * oy) / (eyeSocketRadius * 0.9);
      orbPos.setZ(i, Math.sqrt(Math.max(0, 1.0 - rr * rr * 0.85)) * 0.11);
    }
    orbGeo.computeVertexNormals();
    const orbMesh = new THREE.Mesh(orbGeo, eyeShaderMat);
    orbMesh.position.z = -0.02;
    g.add(orbMesh);

    const corneaGeo = new THREE.SphereGeometry(eyeSocketRadius * 0.9, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const corneaMesh = new THREE.Mesh(corneaGeo, corneaMat);
    corneaMesh.rotation.x = Math.PI / 2;
    corneaMesh.scale.set(1, 1, 0.58);
    corneaMesh.position.z = -0.05;
    g.add(corneaMesh);

    diceGroup.add(g);
    eyeGroups.push(g);
  }

  createEye(-eyeX);
  createEye(eyeX);

  const smileSurfZ = getFrontSurfaceZ(0, -0.22);
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.125, -0.175, smileSurfZ + 0.008),
    new THREE.Vector3(0, -0.325, smileSurfZ + 0.015),
    new THREE.Vector3(0.125, -0.175, smileSurfZ + 0.008),
  );

  const smileMat = new THREE.MeshPhysicalMaterial({
    color: 0x020c07,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  diceGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 28, 0.033, 14, false), smileMat));

  const smileRimCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.132, -0.184, smileSurfZ + 0.005),
    new THREE.Vector3(0, -0.345, smileSurfZ + 0.012),
    new THREE.Vector3(0.132, -0.184, smileSurfZ + 0.005),
  );
  const smileRimMat = new THREE.MeshBasicMaterial({
    color: 0x74c99e,
    transparent: true,
    opacity: 0.44,
  });
  diceGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileRimCurve, 28, 0.009, 8, false), smileRimMat));

  function createSparkleTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 252, 220, 1)');
    g.addColorStop(0.35, 'rgba(255, 206, 75, 0.85)');
    g.addColorStop(1, 'rgba(255, 180, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  const sparkleCount = 36;
  const sparklePositions = new Float32Array(sparkleCount * 3);
  const sparkleData = [];
  for (let i = 0; i < sparkleCount; i++) {
    const radius = 1.65 + Math.random() * 0.95;
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 2.2;
    sparklePositions[i * 3] = Math.cos(theta) * radius;
    sparklePositions[i * 3 + 1] = y;
    sparklePositions[i * 3 + 2] = Math.sin(theta) * radius;
    sparkleData.push({
      radius,
      theta,
      speed: (Math.random() * 0.22 + 0.08) * (Math.random() > 0.5 ? 1 : -1),
      yBase: y,
      yAmp: Math.random() * 0.14 + 0.06,
      phase: Math.random() * Math.PI * 2,
    });
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
  const sparkleMat = new THREE.PointsMaterial({
    size: 0.11,
    map: createSparkleTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.78,
  });
  scene.add(new THREE.Points(sparkleGeo, sparkleMat));

  const MAX_YAW = 0.26;
  const MAX_PITCH = 0.18;
  const MAX_SHIFT = 0.05;

  let targetYaw = 0;
  let targetPitch = 0;
  let targetShiftX = 0;
  let targetShiftY = 0;

  let currentYaw = 0;
  let currentPitch = 0;
  let currentShiftX = 0;
  let currentShiftY = 0;

  let isTouching = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;

  let pulseProgress = 0;
  let isPulsing = false;

  function triggerMicroPulse(strong = false) {
    isPulsing = true;
    pulseProgress = 0;
    if (typeof onPulse === 'function') onPulse(strong);
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const onMouseMove = (e) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    targetYaw = clamp(nx * MAX_YAW, -MAX_YAW, MAX_YAW);
    targetPitch = clamp(ny * MAX_PITCH, -MAX_PITCH, MAX_PITCH);
    targetShiftX = clamp(nx * MAX_SHIFT, -MAX_SHIFT, MAX_SHIFT);
    targetShiftY = clamp(-ny * MAX_SHIFT, -MAX_SHIFT, MAX_SHIFT);
  };

  const onMouseLeave = () => {
    targetYaw = 0;
    targetPitch = 0;
    targetShiftX = 0;
    targetShiftY = 0;
  };

  const onClick = () => {
    if (!touchMoved) triggerMicroPulse(false);
  };

  const onTouchStart = (e) => {
    if (!e.touches.length) return;
    isTouching = true;
    touchMoved = false;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  };

  const onTouchMove = (e) => {
    if (!isTouching || !e.touches.length) return;
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) touchMoved = true;

    const nx = clamp(dx / 110, -1, 1);
    const ny = clamp(dy / 110, -1, 1);
    targetYaw = nx * MAX_YAW;
    targetPitch = ny * MAX_PITCH;
    targetShiftX = nx * MAX_SHIFT;
    targetShiftY = -ny * MAX_SHIFT;
  };

  const resetTouch = () => {
    if (isTouching && !touchMoved) triggerMicroPulse(false);
    isTouching = false;
    targetYaw = 0;
    targetPitch = 0;
    targetShiftX = 0;
    targetShiftY = 0;
  };

  window.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseleave', onMouseLeave);
  container.addEventListener('click', onClick);
  container.addEventListener('touchstart', onTouchStart, { passive: true });
  container.addEventListener('touchmove', onTouchMove, { passive: true });
  container.addEventListener('touchend', resetTouch);
  container.addEventListener('touchcancel', resetTouch);

  let nextBlinkTime = performance.now() + 4500;
  const blinkDuration = 155;

  const onResize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  const clock = new THREE.Clock();
  let frame = 0;
  let disposed = false;

  function animate() {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const now = performance.now();
    const t = clock.getElapsedTime();
    sharedUniforms.uTime.value = t;

    currentYaw += (targetYaw - currentYaw) * 0.085;
    currentPitch += (targetPitch - currentPitch) * 0.085;
    currentShiftX += (targetShiftX - currentShiftX) * 0.085;
    currentShiftY += (targetShiftY - currentShiftY) * 0.085;

    const idleBob = Math.sin(t * 1.6) * 0.028;
    const idleSway = Math.sin(t * 1.05) * 0.018;

    let pulseScale = 1.0;
    let glowBoost = 0.0;
    if (isPulsing) {
      pulseProgress += 0.038;
      if (pulseProgress >= 1.0) {
        isPulsing = false;
        pulseProgress = 0;
      } else {
        const env = Math.sin(pulseProgress * Math.PI);
        pulseScale = 1.0 + env * 0.04;
        glowBoost = env;
      }
    }
    sharedUniforms.uGlowBoost.value = glowBoost;

    characterPivot.position.set(currentShiftX, currentShiftY + idleBob, 0);
    characterPivot.scale.setScalar(pulseScale);
    diceGroup.rotation.set(currentPitch, currentYaw, idleSway);

    if (now >= nextBlinkTime) {
      const elapsed = now - nextBlinkTime;
      if (elapsed < blinkDuration) {
        const b = Math.sin((elapsed / blinkDuration) * Math.PI);
        const sy = Math.max(0.08, 1.0 - b * 0.92);
        eyeGroups.forEach((eg) => {
          eg.scale.y = sy;
        });
      } else {
        eyeGroups.forEach((eg) => {
          eg.scale.y = 1.0;
        });
        nextBlinkTime = now + 4200 + Math.random() * 1400;
      }
    }

    const posArr = sparkleGeo.attributes.position.array;
    for (let i = 0; i < sparkleCount; i++) {
      const d = sparkleData[i];
      d.theta += d.speed * 0.008;
      posArr[i * 3] = Math.cos(d.theta) * d.radius;
      posArr[i * 3 + 1] = d.yBase + Math.sin(t * 1.3 + d.phase) * d.yAmp;
      posArr[i * 3 + 2] = Math.sin(d.theta) * d.radius;
    }
    sparkleGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }

  animate();

  return {
    triggerMicroPulse,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('click', onClick);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', resetTouch);
      container.removeEventListener('touchcancel', resetTouch);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
