import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildMesh, BLOCKS, BARRIER, TERRAIN_CHUNK, type World } from "@/game/world";

function updateGeometry(geometry: THREE.BufferGeometry, mesh: ReturnType<typeof buildMesh>) {
  geometry.setAttribute("position", new THREE.BufferAttribute(mesh.pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.nor, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(mesh.col, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(mesh.uv, 2));
  geometry.setIndex(new THREE.BufferAttribute(mesh.ind, 1));
  geometry.computeBoundingSphere();
}

/** Share materials, cull chunks, and rebuild only the blocks touched by an edit. */
export function Terrain({ world, texture, time, onReady, showBarriers = () => false }: { world: World; texture: THREE.Texture; time: () => number; onReady: () => void; showBarriers?: () => boolean }) {
  const ready = useRef(false);
  const barriers = useRef<THREE.Group>(null);
  const chunks = useMemo(() => {
    const result = [];
    for (let x = 0; x < world.w; x += TERRAIN_CHUNK) for (let z = 0; z < world.d; z += TERRAIN_CHUNK) {
      result.push({ key: `${x / TERRAIN_CHUNK},${z / TERRAIN_CHUNK}`, bounds: { x, z, width: TERRAIN_CHUNK, depth: TERRAIN_CHUNK }, version: -1, solid: new THREE.BufferGeometry(), lava: new THREE.BufferGeometry(), water: new THREE.BufferGeometry(), glass: new THREE.BufferGeometry(), barrier: new THREE.BufferGeometry() });
    }
    return result;
  }, [world, world.w, world.d]);
  const solid = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, map: texture }), [texture]);
  const water = useMemo(() => new THREE.MeshPhongMaterial({ vertexColors: true, map: texture, transparent: true, opacity: 0.66, shininess: 95, depthWrite: false, side: THREE.DoubleSide }), [texture]);
  const lavaTexture = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext("2d");
    if (ctx) for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) {
      const vein = (x * 3 + y * 5 + Math.floor(Math.sin(y) * 4)) % 11 < 3;
      ctx.fillStyle = vein ? "#ffb344" : (x + y) % 3 ? "#b62509" : "#ed4010";
      ctx.fillRect(x, y, 1, 1);
    }
    const map = new THREE.CanvasTexture(canvas); map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestFilter;
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; return map;
  }, []);
  const lava = useMemo(() => new THREE.MeshPhongMaterial({ map: lavaTexture, emissiveMap: lavaTexture, emissive: "#e53b16", emissiveIntensity: .65, transparent: true, opacity: .88, shininess: 85, depthWrite: false, side: THREE.DoubleSide }), [lavaTexture]);
  useEffect(() => () => { lava.dispose(); lavaTexture.dispose(); }, [lava, lavaTexture]);
  const glass = useMemo(() => new THREE.MeshPhongMaterial({ vertexColors: true, map: texture, transparent: true, opacity: 0.28, shininess: 110, depthWrite: false, side: THREE.DoubleSide }), [texture]);
  const barrierMaterial = useMemo(() => new THREE.LineBasicMaterial({ color: new THREE.Color(...(BLOCKS[BARRIER]?.color ?? [1,0,0])) }), []);
  useEffect(() => () => { for (const chunk of chunks) { chunk.solid.dispose(); chunk.lava.dispose(); chunk.water.dispose(); chunk.glass.dispose(); chunk.barrier.dispose(); } }, [chunks]);
  useEffect(() => () => { solid.dispose(); water.dispose(); glass.dispose(); }, [solid, water, glass]);
  useEffect(() => () => barrierMaterial.dispose(), [barrierMaterial]);
  useFrame(({ camera }) => {
    const started = performance.now();
    const pending = chunks.filter(chunk => chunk.version !== (world.chunkVersions.get(chunk.key) ?? 0));
    pending.sort((a, b) => Math.hypot(a.bounds.x + TERRAIN_CHUNK / 2 - camera.position.x, a.bounds.z + TERRAIN_CHUNK / 2 - camera.position.z) - Math.hypot(b.bounds.x + TERRAIN_CHUNK / 2 - camera.position.x, b.bounds.z + TERRAIN_CHUNK / 2 - camera.position.z));
    let rebuilt = 0;
    if (barriers.current) barriers.current.visible = showBarriers();
    for (const chunk of pending) {
      if (rebuilt >= 2 || (rebuilt > 0 && performance.now() - started > 6)) break;
      rebuilt++;
      const version = world.chunkVersions.get(chunk.key) ?? 0;
      if (chunk.version === version) continue;
      chunk.version = version;
      updateGeometry(chunk.solid, buildMesh(world, "solid", chunk.bounds));
      updateGeometry(chunk.lava, buildMesh(world, "lava", chunk.bounds));
      updateGeometry(chunk.water, buildMesh(world, "water", chunk.bounds));
      updateGeometry(chunk.glass, buildMesh(world, "glass", chunk.bounds));
      const mesh = new THREE.BufferGeometry(); updateGeometry(mesh, buildMesh(world, "barrier", chunk.bounds));
      const edges = new THREE.EdgesGeometry(mesh); chunk.barrier.copy(edges); mesh.dispose(); edges.dispose();
    }
    lavaTexture.offset.set(Math.sin(time() * .2) * .06, time() * .025 % 1);
    lava.opacity = .86 + Math.sin(time() * 1.2) * .025;
    water.opacity = 0.66 + Math.sin(time() * 1.5) * 0.04;
    if (!ready.current && chunks.every((chunk) => chunk.version >= 0) && chunks.some((chunk) => (chunk.solid.index?.count ?? 0) > 0)) { ready.current = true; onReady(); }
  });
  return <>{chunks.map((chunk) => <group key={chunk.key}>
    <mesh geometry={chunk.solid} material={solid} />
    <mesh geometry={chunk.lava} material={lava} />
    <mesh geometry={chunk.water} material={water} />
    <mesh geometry={chunk.glass} material={glass} />
  </group>)}<group ref={barriers} visible={false}>{chunks.map((chunk) => <lineSegments key={chunk.key} geometry={chunk.barrier} material={barrierMaterial} />)}</group></>;
}