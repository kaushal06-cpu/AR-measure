import * as THREE from 'three';
import type { SnapEdge, SnapVertex, Vec3 } from '../domain/measurementMath';

export interface SceneEnvironmentAssets {
  roomGroup: THREE.Group;
  interactables: THREE.Object3D[];
  snapVertices: SnapVertex[];
  snapEdges: SnapEdge[];
  lidarOverlayGroup: THREE.Group;
  planeOverlayGroup: THREE.Group;
  liveCameraPlaneGroup: THREE.Group;
  liveCameraPlaneMesh: THREE.Mesh;
  flashlightLight: THREE.SpotLight;
  dispose: () => void;
}

function createOakWoodTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = '#9c7349';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle plank seams and natural oak grain
  const plankCount = 6;
  const plankW = 512 / plankCount;
  for (let p = 0; p < plankCount; p += 1) {
    const shade = (p % 3) * 6 - 6;
    ctx.fillStyle = `rgb(${156 + shade}, ${115 + shade}, ${73 + Math.floor(shade * 0.7)})`;
    ctx.fillRect(p * plankW, 0, plankW - 2, 512);

    ctx.strokeStyle = 'rgba(42, 26, 12, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p * plankW, 0);
    ctx.lineTo(p * plankW, 512);
    ctx.stroke();

    for (let g = 0; g < 26; g += 1) {
      const gx = p * plankW + ((g * 19) % (plankW - 6)) + 3;
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(65, 40, 18, 0.14)' : 'rgba(195, 155, 108, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3, 170, gx - 3, 340, gx, 512);
      ctx.stroke();
    }
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let p = 0; p < plankCount; p += 1) {
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(p * plankW, 0, 2, 512);
    for (let g = 0; g < 20; g += 1) {
      const gx = p * plankW + ((g * 23) % (plankW - 4)) + 2;
      bCtx.fillStyle = g % 2 === 0 ? '#747474' : '#8c8c8c';
      bCtx.fillRect(gx, 0, 1, 512);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createA4SheetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 362;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 10mm architectural grid lines
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  const cols = 29.7;
  const rows = 21.0;
  for (let i = 1; i < cols; i += 1) {
    const x = (i / cols) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let j = 1; j < rows; j += 1) {
    const y = (j / rows) * canvas.height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Border and calibration label
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('ISO 216 A4 REFERENCE SHEET', 30, 50);
  ctx.font = '16px monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText('297.0 mm x 210.0 mm', 30, 78);

  // Crosshair ticks
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, 320);
  ctx.lineTo(482, 320);
  ctx.moveTo(30, 312);
  ctx.lineTo(30, 328);
  ctx.moveTo(482, 312);
  ctx.lineTo(482, 328);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createCreditCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 323;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 323);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.55, '#0f172a');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 323);

  // Subtle brushed wave
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc(410, 260, 70 + i * 24, Math.PI, Math.PI * 1.7);
    ctx.stroke();
  }

  // EMV Gold Chip
  ctx.fillStyle = '#eab308';
  ctx.fillRect(58, 115, 76, 56);
  ctx.strokeStyle = '#854d0e';
  ctx.lineWidth = 2;
  ctx.strokeRect(58, 115, 76, 56);
  ctx.beginPath();
  ctx.moveTo(58, 143);
  ctx.lineTo(134, 143);
  ctx.moveTo(96, 115);
  ctx.lineTo(96, 171);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('ISO/IEC 7810 ID-1', 58, 62);
  ctx.font = '18px monospace';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('85.6 mm x 53.98 mm', 58, 250);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createContactShadowDisc(radius: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  return mesh;
}

function registerBoxSnapTargets(
  idPrefix: string,
  label: string,
  min: Vec3,
  max: Vec3,
  vertices: SnapVertex[],
  edges: SnapEdge[]
): void {
  const corners: Vec3[] = [
    { x: min.x, y: max.y, z: min.z },
    { x: max.x, y: max.y, z: min.z },
    { x: max.x, y: max.y, z: max.z },
    { x: min.x, y: max.y, z: max.z },
  ];
  corners.forEach((pos, idx) => {
    vertices.push({ id: `${idPrefix}-v${idx}`, pos, label: `${label} Corner` });
  });
  for (let i = 0; i < 4; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    edges.push({ id: `${idPrefix}-e${i}`, a, b, label: `${label} Edge` });
  }
}

export function buildARStudioScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): SceneEnvironmentAssets {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const maxAnisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const roomGroup = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const snapVertices: SnapVertex[] = [];
  const snapEdges: SnapEdge[] = [];

  // 1. Studio Floor (6m x 6m hardwood planks)
  const floorTex = createOakWoodTexture(maxAnisotropy);
  track(floorTex.map);
  track(floorTex.bumpMap);

  const floorGeo = track(new THREE.PlaneGeometry(6.4, 6.4));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.68,
      metalness: 0.04,
    })
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = !isSoftwareGl;
  floorMesh.name = 'studio-floor';
  roomGroup.add(floorMesh);
  interactables.push(floorMesh);

  // Architectural back & left walls (corner room)
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x242a34,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const backWallGeo = track(new THREE.BoxGeometry(6.4, 3.0, 0.08));
  const backWall = new THREE.Mesh(backWallGeo, wallMat);
  backWall.position.set(0, 1.5, -1.55);
  backWall.receiveShadow = !isSoftwareGl;
  roomGroup.add(backWall);
  interactables.push(backWall);

  const sideWallGeo = track(new THREE.BoxGeometry(0.08, 3.0, 6.4));
  const sideWall = new THREE.Mesh(sideWallGeo, wallMat);
  sideWall.position.set(-2.25, 1.5, 1.6);
  sideWall.receiveShadow = !isSoftwareGl;
  roomGroup.add(sideWall);
  interactables.push(sideWall);

  // Baseboard molding
  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0x161a21, roughness: 0.55, metalness: 0.08 }));
  const backBaseboard = new THREE.Mesh(track(new THREE.BoxGeometry(6.32, 0.11, 0.025)), trimMat);
  backBaseboard.position.set(0, 0.055, -1.5);
  roomGroup.add(backBaseboard);

  // 2. Oak Carpenter Workbench (1.40m x 0.70m, tabletop at y = 0.75m)
  const benchGroup = new THREE.Group();
  const benchWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9b384,
      map: floorTex.map,
      roughness: 0.52,
      metalness: 0.05,
    })
  );
  const benchSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x272d38,
      roughness: 0.32,
      metalness: 0.85,
    })
  );
  const rubberMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92, metalness: 0.0 }));

  // Tabletop with beveled top
  const benchTopMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.045, 0.7)), benchWoodMat);
  benchTopMesh.position.set(0, 0.7275, 0);
  benchTopMesh.castShadow = !isSoftwareGl;
  benchTopMesh.receiveShadow = !isSoftwareGl;
  benchGroup.add(benchTopMesh);
  interactables.push(benchTopMesh);

  // Steel apron rails
  const frontApron = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 0.055, 0.03)), benchSteelMat);
  frontApron.position.set(0, 0.677, 0.31);
  const backApron = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 0.055, 0.03)), benchSteelMat);
  backApron.position.set(0, 0.677, -0.31);
  benchGroup.add(frontApron, backApron);

  // 4 steel legs + rubber feet + lower shelf
  const legGeo = track(new THREE.BoxGeometry(0.05, 0.69, 0.05));
  const footGeo = track(new THREE.CylinderGeometry(0.032, 0.036, 0.015, 16));
  const legOffsets: Array<[number, number]> = [
    [-0.64, -0.29],
    [0.64, -0.29],
    [-0.64, 0.29],
    [0.64, 0.29],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, benchSteelMat);
    leg.position.set(lx, 0.36, lz);
    leg.castShadow = !isSoftwareGl;
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(lx, 0.0075, lz);
    benchGroup.add(leg, foot);
  }

  const lowerShelf = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.025, 0.52)), benchWoodMat);
  lowerShelf.position.set(0, 0.19, 0);
  lowerShelf.receiveShadow = !isSoftwareGl;
  benchGroup.add(lowerShelf);
  interactables.push(lowerShelf);

  const benchShadow = createContactShadowDisc(1.1);
  benchShadow.scale.set(1.2, 0.72, 1);
  benchGroup.add(benchShadow);

  roomGroup.add(benchGroup);

  registerBoxSnapTargets(
    'workbench',
    'Workbench',
    { x: -0.7, y: 0.705, z: -0.35 },
    { x: 0.7, y: 0.75, z: 0.35 },
    snapVertices,
    snapEdges
  );

  // 3. ISO Credit Card (85.6 mm x 53.98 mm x 2.0 mm thick for clean raycast)
  const cardGroup = new THREE.Group();
  const cardTex = track(createCreditCardTexture(maxAnisotropy));
  const cardTopMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cardTex,
      roughness: 0.28,
      metalness: 0.35,
    })
  );
  const cardEdgeMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.5 }));
  const cardGeo = track(new THREE.BoxGeometry(0.0856, 0.0022, 0.05398));
  const cardMesh = new THREE.Mesh(cardGeo, [
    cardEdgeMat,
    cardEdgeMat,
    cardTopMat,
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
  ]);
  cardMesh.position.set(-0.42, 0.7511, 0.14);
  cardGroup.add(cardMesh);
  interactables.push(cardMesh);
  roomGroup.add(cardGroup);

  registerBoxSnapTargets(
    'credit-card',
    'Credit Card (85.6 mm)',
    { x: -0.42 - 0.0428, y: 0.75, z: 0.14 - 0.02699 },
    { x: -0.42 + 0.0428, y: 0.7522, z: 0.14 + 0.02699 },
    snapVertices,
    snapEdges
  );

  // 4. ISO A4 Engineering Sheet (297 mm x 210 mm)
  const a4Tex = track(createA4SheetTexture(maxAnisotropy));
  const a4Mat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: a4Tex,
      roughness: 0.85,
      metalness: 0.0,
    })
  );
  const a4Mesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.297, 0.0014, 0.21)), a4Mat);
  a4Mesh.position.set(0.24, 0.7508, 0.05);
  a4Mesh.receiveShadow = !isSoftwareGl;
  roomGroup.add(a4Mesh);
  interactables.push(a4Mesh);

  registerBoxSnapTargets(
    'a4-sheet',
    'A4 Sheet (297 mm)',
    { x: 0.24 - 0.1485, y: 0.75, z: 0.05 - 0.105 },
    { x: 0.24 + 0.1485, y: 0.7515, z: 0.05 + 0.105 },
    snapVertices,
    snapEdges
  );

  // 5. Precision 10 cm Calibration Cube (100 mm x 100 mm x 100 mm)
  const cubeGroup = new THREE.Group();
  const brushedMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
      anisotropy: 0.8,
    })
  );
  const accentRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.4,
    })
  );
  const cubeCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.1, 0.1)), brushedMat);
  cubeCore.position.set(-0.14, 0.8, -0.14);
  cubeCore.castShadow = !isSoftwareGl;
  const cubeCollar = new THREE.Mesh(track(new THREE.BoxGeometry(0.102, 0.012, 0.102)), accentRingMat);
  cubeCollar.position.set(-0.14, 0.756, -0.14);
  const cubeCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 24)), accentRingMat);
  cubeCap.position.set(-0.14, 0.853, -0.14);
  cubeGroup.add(cubeCore, cubeCollar, cubeCap);
  interactables.push(cubeCore);
  roomGroup.add(cubeGroup);

  registerBoxSnapTargets(
    'cal-cube',
    '100mm Cube',
    { x: -0.19, y: 0.75, z: -0.19 },
    { x: -0.09, y: 0.85, z: -0.09 },
    snapVertices,
    snapEdges
  );

  // 6. Ceramic Espresso Mug (Lathe + Torus Handle + Coffee)
  const mugGroup = new THREE.Group();
  const mugPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.041, 0.015),
    new THREE.Vector2(0.043, 0.088),
    new THREE.Vector2(0.037, 0.092),
    new THREE.Vector2(0.035, 0.018),
    new THREE.Vector2(0.0, 0.018),
  ];
  const ceramicMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.04 }));
  const coffeeMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.12, metalness: 0.0 }));
  const mugBody = new THREE.Mesh(track(new THREE.LatheGeometry(mugPoints, 28)), ceramicMat);
  mugBody.castShadow = !isSoftwareGl;
  const mugHandle = new THREE.Mesh(track(new THREE.TorusGeometry(0.024, 0.0055, 12, 24, Math.PI)), ceramicMat);
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.04, 0.05, 0);
  const coffeeDisc = new THREE.Mesh(track(new THREE.CircleGeometry(0.036, 24)), coffeeMat);
  coffeeDisc.rotation.x = -Math.PI / 2;
  coffeeDisc.position.y = 0.078;
  mugGroup.add(mugBody, mugHandle, coffeeDisc);
  mugGroup.position.set(0.5, 0.75, -0.17);
  interactables.push(mugBody);
  roomGroup.add(mugGroup);

  // 7. Drafting Stool beside workbench (0.52m tall)
  const stoolGroup = new THREE.Group();
  const cushionMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.04 }));
  const seatMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 28)), cushionMat);
  seatMesh.position.y = 0.495;
  seatMesh.castShadow = !isSoftwareGl;
  stoolGroup.add(seatMesh);
  interactables.push(seatMesh);

  const ringMesh = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.009, 10, 28)), benchSteelMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.18;
  stoolGroup.add(ringMesh);

  const stoolLegGeo = track(new THREE.CylinderGeometry(0.014, 0.011, 0.48, 12));
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(stoolLegGeo, benchSteelMat);
    leg.position.set(Math.cos(angle) * 0.13, 0.24, Math.sin(angle) * 0.13);
    leg.rotation.z = Math.cos(angle) * 0.12;
    leg.rotation.x = -Math.sin(angle) * 0.12;
    stoolGroup.add(leg);
  }
  stoolGroup.add(createContactShadowDisc(0.24));
  stoolGroup.position.set(-1.12, 0, 0.36);
  roomGroup.add(stoolGroup);

  // 8. Wall-mounted Floating Shelf (0.90m wide at y=1.35m) + Framed Blueprint
  const shelfGroup = new THREE.Group();
  const shelfPlank = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.032, 0.22)), benchWoodMat);
  shelfPlank.position.set(0, 1.35, -1.4);
  shelfPlank.castShadow = !isSoftwareGl;
  shelfGroup.add(shelfPlank);
  interactables.push(shelfPlank);

  for (const bx of [-0.34, 0.34]) {
    const bracketV = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.14, 0.02)), benchSteelMat);
    bracketV.position.set(bx, 1.27, -1.49);
    const bracketH = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.02, 0.17)), benchSteelMat);
    bracketH.position.set(bx, 1.325, -1.41);
    shelfGroup.add(bracketV, bracketH);
  }

  const frameOuter = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.34, 0.024)), trimMat);
  frameOuter.position.set(0.08, 1.54, -1.44);
  const frameArt = new THREE.Mesh(track(new THREE.PlaneGeometry(0.4, 0.28)), a4Mat);
  frameArt.position.set(0.08, 1.54, -1.425);
  shelfGroup.add(frameOuter, frameArt);
  interactables.push(frameOuter);
  roomGroup.add(shelfGroup);

  registerBoxSnapTargets(
    'wall-shelf',
    'Wall Shelf',
    { x: -0.45, y: 1.334, z: -1.51 },
    { x: 0.45, y: 1.366, z: -1.29 },
    snapVertices,
    snapEdges
  );

  scene.add(roomGroup);

  // 9. LiDAR Wireframe Mesh Overlay (visualizes spatial mesh reconstruction)
  const lidarOverlayGroup = new THREE.Group();
  const lidarMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  const lidarBenchMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.404, 0.048, 0.704, 14, 1, 7)), lidarMat);
  lidarBenchMesh.position.set(0, 0.728, 0);
  const lidarFloorMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(4.2, 4.2, 22, 22)), lidarMat);
  lidarFloorMesh.rotation.x = -Math.PI / 2;
  lidarFloorMesh.position.y = 0.008;
  lidarOverlayGroup.add(lidarBenchMesh, lidarFloorMesh);
  scene.add(lidarOverlayGroup);

  // 10. Detected Plane Grid Overlay (for non-LiDAR plane raycast mode)
  const planeOverlayGroup = new THREE.Group();
  const benchPlaneGrid = new THREE.GridHelper(1.4, 14, 0x38bdf8, 0x0284c7);
  benchPlaneGrid.position.set(0, 0.752, 0);
  (benchPlaneGrid.material as THREE.Material).transparent = true;
  (benchPlaneGrid.material as THREE.Material).opacity = 0.28;
  planeOverlayGroup.add(benchPlaneGrid);
  planeOverlayGroup.visible = false;
  scene.add(planeOverlayGroup);

  // 11. Live Camera AR Measurement Plane (invisible raycast surface + faint alignment grid)
  const liveCameraPlaneGroup = new THREE.Group();
  const livePlaneGeo = track(new THREE.PlaneGeometry(40, 40));
  const livePlaneMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const liveCameraPlaneMesh = new THREE.Mesh(livePlaneGeo, livePlaneMat);
  liveCameraPlaneMesh.name = 'live-camera-plane';

  const liveGrid = new THREE.GridHelper(4.0, 20, 0x38bdf8, 0x38bdf8);
  liveGrid.rotation.x = Math.PI / 2;
  (liveGrid.material as THREE.Material).transparent = true;
  (liveGrid.material as THREE.Material).opacity = 0.1;
  liveCameraPlaneGroup.add(liveCameraPlaneMesh, liveGrid);
  liveCameraPlaneGroup.visible = false;
  scene.add(liveCameraPlaneGroup);

  // 12. Flashlight SpotLight (user-toggleable torch)
  const flashlightLight = new THREE.SpotLight(0xfffbeb, 0, 8, Math.PI / 5, 0.45, 1.4);
  flashlightLight.position.set(0, 1.35, 1.2);
  scene.add(flashlightLight);
  scene.add(flashlightLight.target);

  return {
    roomGroup,
    interactables,
    snapVertices,
    snapEdges,
    lidarOverlayGroup,
    planeOverlayGroup,
    liveCameraPlaneGroup,
    liveCameraPlaneMesh,
    flashlightLight,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
