import * as THREE from 'three';

export type FleetVehicleId = 'car' | 'bike' | 'lorry';

export interface BuiltVehicle {
  id: FleetVehicleId;
  group: THREE.Group;
  bodyTiltGroup: THREE.Group;
  wheels: THREE.Object3D[];
  contactShadow: THREE.Mesh;
  baseZ: number;
}

export interface FleetTextureBundle {
  shadowTex: THREE.CanvasTexture;
  lorrySideTex: THREE.CanvasTexture;
  roadTex: THREE.CanvasTexture;
}

export function createFleetTextures(maxAnisotropy: number): FleetTextureBundle {
  // 1. Soft radial contact shadow texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, 'rgba(3, 8, 20, 0.78)');
    grad.addColorStop(0.5, 'rgba(3, 8, 20, 0.36)');
    grad.addColorStop(1, 'rgba(3, 8, 20, 0.0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  // 2. Crisp procedural livery for Commercial Lorry side panels
  const liveryCanvas = document.createElement('canvas');
  liveryCanvas.width = 1024;
  liveryCanvas.height = 512;
  const lCtx = liveryCanvas.getContext('2d');
  if (lCtx) {
    lCtx.fillStyle = '#f1f5f9';
    lCtx.fillRect(0, 0, 1024, 512);

    // Subtle vertical ribbing shadow lines
    lCtx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    for (let x = 28; x < 1024; x += 48) {
      lCtx.fillRect(x, 18, 8, 476);
    }

    // Deep navy and electric blue diagonal accent bands
    lCtx.fillStyle = '#0b162c';
    lCtx.fillRect(0, 340, 1024, 172);
    lCtx.fillStyle = '#2563eb';
    lCtx.fillRect(0, 318, 1024, 24);

    // Metallic top trim stripe
    lCtx.fillStyle = '#94a3b8';
    lCtx.fillRect(0, 0, 1024, 22);

    // Livery Typography
    lCtx.fillStyle = '#0b162c';
    lCtx.font = '800 58px sans-serif';
    lCtx.fillText('ARUL JOTHI', 64, 148);
    lCtx.fillStyle = '#1d4ed8';
    lCtx.font = '700 34px sans-serif';
    lCtx.fillText('AUTO CONSULTING', 64, 204);

    lCtx.fillStyle = '#475569';
    lCtx.font = '600 24px sans-serif';
    lCtx.fillText('NATIONAL PERMIT  ·  FC & TAX COMPLIANCE', 64, 268);

    lCtx.fillStyle = '#e2e8f0';
    lCtx.font = '600 26px monospace';
    lCtx.fillText('RTO FLEET SERVICES  ·  7373531010', 64, 434);
  }
  const lorrySideTex = new THREE.CanvasTexture(liveryCanvas);
  lorrySideTex.colorSpace = THREE.SRGBColorSpace;
  lorrySideTex.anisotropy = maxAnisotropy;

  // 3. Textured highway asphalt surface
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d');
  if (rCtx) {
    rCtx.fillStyle = '#0f172a';
    rCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      const x = (i * 73) % 512;
      const y = (i * 139) % 512;
      const shade = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(2,6,23,0.16)';
      rCtx.fillStyle = shade;
      rCtx.fillRect(x, y, 2, 2);
    }
    // Subtle shoulder guidelines
    rCtx.fillStyle = 'rgba(59, 130, 246, 0.38)';
    rCtx.fillRect(0, 12, 512, 6);
    rCtx.fillRect(0, 494, 512, 6);
  }
  const roadTex = new THREE.CanvasTexture(roadCanvas);
  roadTex.colorSpace = THREE.SRGBColorSpace;
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.set(16, 1);
  roadTex.anisotropy = maxAnisotropy;

  return { shadowTex, lorrySideTex, roadTex };
}

function createWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material
): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 20);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.04, 14);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  wheelGroup.add(hub);

  // 5-spoke accent bars on outer face
  const spokeGeo = new THREE.BoxGeometry(radius * 1.15, radius * 0.11, width + 0.03);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    wheelGroup.add(spoke);
  }

  return wheelGroup;
}

function createContactShadow(
  width: number,
  depth: number,
  shadowTex: THREE.CanvasTexture
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  return mesh;
}

export function buildCarModel(
  textures: FleetTextureBundle,
  isSoftwareGl: boolean
): BuiltVehicle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x2563eb,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.25,
    roughness: 0.72,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    metalness: 0.1,
    roughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.65,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.92,
    ior: 1.5,
    clearcoat: 1.0,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.05,
    roughness: 0.88,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.95,
    roughness: 0.12,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });

  // 1. Extruded aerodynamic lower sedan chassis (+X is forward)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.1, 0.34);
  hullShape.lineTo(2.08, 0.34);
  hullShape.lineTo(2.14, 0.58);
  hullShape.lineTo(1.96, 0.82);
  hullShape.lineTo(0.92, 0.92);
  hullShape.lineTo(0.32, 1.38);
  hullShape.lineTo(-0.88, 1.38);
  hullShape.lineTo(-1.58, 0.96);
  hullShape.lineTo(-2.06, 0.9);
  hullShape.lineTo(-2.14, 0.56);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.62,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -0.81);
  hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // 2. Tinted greenhouse cabin glass
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.42, 0.94);
  cabinShape.lineTo(0.84, 0.94);
  cabinShape.lineTo(0.3, 1.35);
  cabinShape.lineTo(-0.85, 1.35);
  cabinShape.closePath();
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.46,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -0.73);
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  bodyGroup.add(cabinGlass);

  // 3. Lower aerodynamic splitter / sill skirts
  const skirtGeo = new THREE.BoxGeometry(4.32, 0.14, 1.76);
  const skirt = new THREE.Mesh(skirtGeo, darkTrimMat);
  skirt.position.set(0, 0.31, 0);
  skirt.castShadow = true;
  bodyGroup.add(skirt);

  // 4. Front metallic grille
  const grilleGeo = new THREE.BoxGeometry(0.08, 0.24, 0.96);
  const grille = new THREE.Mesh(grilleGeo, chromeMat);
  grille.position.set(2.18, 0.56, 0);
  bodyGroup.add(grille);

  // 5. Dual LED Headlights
  const headGeo = new THREE.BoxGeometry(0.12, 0.13, 0.34);
  for (const zSign of [-1, 1]) {
    const hl = new THREE.Mesh(headGeo, headlightMat);
    hl.position.set(2.14, 0.68, zSign * 0.62);
    bodyGroup.add(hl);
  }

  // 6. Dual Ruby Taillights
  const tailGeo = new THREE.BoxGeometry(0.1, 0.12, 0.42);
  for (const zSign of [-1, 1]) {
    const tl = new THREE.Mesh(tailGeo, taillightMat);
    tl.position.set(-2.14, 0.72, zSign * 0.58);
    bodyGroup.add(tl);
  }

  // 7. Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.1, 0.18);
  for (const zSign of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.position.set(0.66, 0.96, zSign * 0.96);
    bodyGroup.add(mirror);
  }

  // 8. 4 Multi-part Wheels
  const wheelRadius = 0.36;
  const wheelPositions: [number, number][] = [
    [1.36, 0.84],
    [1.36, -0.84],
    [-1.34, 0.84],
    [-1.34, -0.84],
  ];
  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of wheelPositions) {
    const wheel = createWheel(wheelRadius, 0.24, tireMat, alloyMat, chromeMat);
    wheel.position.set(wx, wheelRadius, wz);
    root.add(wheel);
    wheels.push(wheel);
  }

  const contactShadow = createContactShadow(5.1, 2.35, textures.shadowTex);
  root.add(contactShadow);

  return {
    id: 'car',
    group: root,
    bodyTiltGroup: bodyGroup,
    wheels,
    contactShadow,
    baseZ: 0.25,
  };
}

export function buildBikeModel(
  textures: FleetTextureBundle,
  isSoftwareGl: boolean
): BuiltVehicle {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.7,
    roughness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.95,
    roughness: 0.12,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.05,
    roughness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.05,
    roughness: 0.9,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x60a5fa,
    metalness: 0.1,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.6,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.85,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.4,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
  });

  // 1. Sculpted fuel tank & sport fairing (+X forward)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.92, 0.72);
  tankShape.lineTo(-0.32, 0.74);
  tankShape.lineTo(0.18, 1.02);
  tankShape.lineTo(0.68, 1.06);
  tankShape.lineTo(0.95, 0.82);
  tankShape.lineTo(0.62, 0.58);
  tankShape.lineTo(-0.68, 0.58);
  tankShape.closePath();

  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  tankGeo.translate(0, 0, -0.18);
  const tankMesh = new THREE.Mesh(tankGeo, bodyMat);
  tankMesh.castShadow = true;
  leanGroup.add(tankMesh);

  // 2. Engine crankcase block
  const engineGeo = new THREE.BoxGeometry(0.56, 0.38, 0.34);
  const engine = new THREE.Mesh(engineGeo, frameMat);
  engine.position.set(0.05, 0.48, 0);
  engine.castShadow = true;
  leanGroup.add(engine);

  // 3. Rider ergonomic saddle
  const seatGeo = new THREE.BoxGeometry(0.76, 0.12, 0.32);
  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.position.set(-0.46, 0.82, 0);
  seat.rotation.z = -0.1;
  leanGroup.add(seat);

  // 4. Chrome telescopic front forks
  const forkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.84, 12);
  for (const zSign of [-1, 1]) {
    const fork = new THREE.Mesh(forkGeo, chromeMat);
    fork.position.set(0.76, 0.68, zSign * 0.12);
    fork.rotation.z = 0.36;
    leanGroup.add(fork);
  }

  // 5. Rear swingarm
  const swingGeo = new THREE.BoxGeometry(0.86, 0.07, 0.24);
  const swingarm = new THREE.Mesh(swingGeo, frameMat);
  swingarm.position.set(-0.48, 0.38, 0);
  leanGroup.add(swingarm);

  // 6. Handlebars & grips
  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 10);
  barGeo.rotateX(Math.PI / 2);
  const handlebar = new THREE.Mesh(barGeo, chromeMat);
  handlebar.position.set(0.56, 1.08, 0);
  leanGroup.add(handlebar);

  // 7. Aerodynamic front windshield visor
  const visorGeo = new THREE.BoxGeometry(0.28, 0.24, 0.3);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0.78, 1.12, 0);
  visor.rotation.z = -0.55;
  leanGroup.add(visor);

  // 8. Twin curved exhaust pipes via TubeGeometry
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 0.36, 0.18),
    new THREE.Vector3(-0.22, 0.28, 0.22),
    new THREE.Vector3(-0.96, 0.42, 0.23),
  ]);
  const exhaustGeo = new THREE.TubeGeometry(exhaustCurve, 20, 0.045, 10, false);
  const exhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaust.castShadow = true;
  leanGroup.add(exhaust);

  // 9. Headlight & Tail lamp
  const headGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.12, 16);
  headGeo.rotateZ(Math.PI / 2);
  const headlight = new THREE.Mesh(headGeo, headMat);
  headlight.position.set(0.95, 0.88, 0);
  leanGroup.add(headlight);

  const tailGeo = new THREE.BoxGeometry(0.1, 0.08, 0.18);
  const taillight = new THREE.Mesh(tailGeo, tailMat);
  taillight.position.set(-0.98, 0.82, 0);
  leanGroup.add(taillight);

  // 10. Front & Rear motorcycle wheels
  const wheelRadius = 0.34;
  const frontWheel = createWheel(wheelRadius, 0.15, tireMat, chromeMat, frameMat);
  frontWheel.position.set(0.9, wheelRadius, 0);
  leanGroup.add(frontWheel);

  const rearWheel = createWheel(wheelRadius, 0.19, tireMat, chromeMat, frameMat);
  rearWheel.position.set(-0.88, wheelRadius, 0);
  leanGroup.add(rearWheel);

  const contactShadow = createContactShadow(2.7, 1.15, textures.shadowTex);
  root.add(contactShadow);

  return {
    id: 'bike',
    group: root,
    bodyTiltGroup: leanGroup,
    wheels: [frontWheel, rearWheel],
    contactShadow,
    baseZ: 2.35,
  };
}

export function buildLorryModel(
  textures: FleetTextureBundle,
  isSoftwareGl: boolean
): BuiltVehicle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    metalness: 0.55,
    roughness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.45,
    roughness: 0.62,
  });
  const cargoSideMat = new THREE.MeshStandardMaterial({
    map: textures.lorrySideTex,
    metalness: 0.22,
    roughness: 0.42,
  });
  const cargoEndMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.25,
    roughness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.95,
    roughness: 0.15,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    metalness: 0.1,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.6,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.9,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.05,
    roughness: 0.88,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.3,
  });
  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.9,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.7,
  });

  // 1. Heavy steel chassis frame rails
  const frameGeo = new THREE.BoxGeometry(6.6, 0.26, 1.56);
  const frame = new THREE.Mesh(frameGeo, chassisMat);
  frame.position.set(-0.2, 0.62, 0);
  frame.castShadow = true;
  bodyGroup.add(frame);

  // 2. Extruded Cab-Over-Engine Truck Cab (+X forward)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(1.22, 0.66);
  cabShape.lineTo(3.04, 0.66);
  cabShape.lineTo(3.1, 1.38);
  cabShape.lineTo(2.92, 2.38);
  cabShape.lineTo(2.58, 2.66);
  cabShape.lineTo(1.22, 2.66);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.96,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  cabGeo.translate(0, 0, -0.98);
  cabGeo.computeVertexNormals();
  const cabMesh = new THREE.Mesh(cabGeo, cabPaintMat);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  bodyGroup.add(cabMesh);

  // 3. Panoramic truck windshield
  const windGeo = new THREE.BoxGeometry(0.1, 0.82, 1.76);
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(3.02, 1.94, 0);
  windshield.rotation.z = 0.16;
  bodyGroup.add(windshield);

  // 4. Aerodynamic roof wind deflector
  const deflectorShape = new THREE.Shape();
  deflectorShape.moveTo(1.24, 2.66);
  deflectorShape.lineTo(2.38, 2.66);
  deflectorShape.lineTo(1.24, 3.12);
  deflectorShape.closePath();
  const deflectorGeo = new THREE.ExtrudeGeometry(deflectorShape, {
    depth: 1.82,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  deflectorGeo.translate(0, 0, -0.91);
  const deflector = new THREE.Mesh(deflectorGeo, cabPaintMat);
  deflector.castShadow = true;
  bodyGroup.add(deflector);

  // 5. Chrome front grille & heavy-duty bumper
  const grilleGeo = new THREE.BoxGeometry(0.1, 0.56, 1.48);
  const grille = new THREE.Mesh(grilleGeo, chromeMat);
  grille.position.set(3.12, 1.12, 0);
  bodyGroup.add(grille);

  const bumperGeo = new THREE.BoxGeometry(0.22, 0.24, 2.12);
  const bumper = new THREE.Mesh(bumperGeo, chromeMat);
  bumper.position.set(3.12, 0.64, 0);
  bodyGroup.add(bumper);

  // 6. Cargo container box with multi-material (textured sides + crisp roof/ends)
  const cargoGeo = new THREE.BoxGeometry(4.55, 2.38, 2.12);
  const cargoMats = [
    cargoEndMat, // +X front
    cargoEndMat, // -X rear
    cargoEndMat, // +Y roof
    chassisMat, // -Y floor
    cargoSideMat, // +Z right livery wall
    cargoSideMat, // -Z left livery wall
  ];
  const cargoBox = new THREE.Mesh(cargoGeo, cargoMats);
  cargoBox.position.set(-1.32, 1.94, 0);
  cargoBox.castShadow = true;
  cargoBox.receiveShadow = true;
  bodyGroup.add(cargoBox);

  // 7. Side diesel fuel tanks
  const tankGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.92, 16);
  tankGeo.rotateZ(Math.PI / 2);
  for (const zSign of [-1, 1]) {
    const tank = new THREE.Mesh(tankGeo, chromeMat);
    tank.position.set(0.35, 0.62, zSign * 0.88);
    bodyGroup.add(tank);
  }

  // 8. Headlights, roof amber marker lights, and rear tail lamps
  const headGeo = new THREE.BoxGeometry(0.1, 0.16, 0.3);
  for (const zSign of [-1, 1]) {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(3.14, 0.88, zSign * 0.78);
    bodyGroup.add(hl);
  }

  const markerGeo = new THREE.BoxGeometry(0.08, 0.08, 0.14);
  for (const zPos of [-0.62, 0, 0.62]) {
    const ml = new THREE.Mesh(markerGeo, markerMat);
    ml.position.set(2.62, 2.66, zPos);
    bodyGroup.add(ml);
  }

  const tailGeo = new THREE.BoxGeometry(0.08, 0.14, 0.36);
  for (const zSign of [-1, 1]) {
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(-3.62, 0.88, zSign * 0.78);
    bodyGroup.add(tl);
  }

  // 9. 6 Heavy-Duty Wheels (front axle + dual rear tandem axles)
  const wheelRadius = 0.48;
  const wheelCoords: [number, number][] = [
    [2.16, 0.98],
    [2.16, -0.98],
    [-1.46, 0.98],
    [-1.46, -0.98],
    [-2.62, 0.98],
    [-2.62, -0.98],
  ];
  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of wheelCoords) {
    const wheel = createWheel(wheelRadius, 0.34, tireMat, chromeMat, chassisMat);
    wheel.position.set(wx, wheelRadius, wz);
    root.add(wheel);
    wheels.push(wheel);
  }

  const contactShadow = createContactShadow(7.8, 2.9, textures.shadowTex);
  root.add(contactShadow);

  return {
    id: 'lorry',
    group: root,
    bodyTiltGroup: bodyGroup,
    wheels,
    contactShadow,
    baseZ: -2.4,
  };
}
