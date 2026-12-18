import { DECORATIONS, decorationShape, decorationOffset } from "@/game/furniture";
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Game } from "@/game/sim";
import type { CameraView } from "@/game/camera";
import { BLOCKS, IRON_BARS, TORCH, PLANKS, STEEL, DIRT, POWER_DOOR, LAMP } from "@/game/world";

const color = (id: number) => new THREE.Color(...(BLOCKS[id]?.color ?? [0.5, 0.5, 0.5]));

type DetailBox = { position: [number, number, number]; size: [number, number, number]; color: string; glow?: boolean };

const DetailBatch = memo(function DetailBatch({ boxes, geometry, material }: { boxes: DetailBox[]; geometry: THREE.BoxGeometry; material: THREE.Material }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const transform = new THREE.Object3D(), tint = new THREE.Color();
    boxes.forEach((box, index) => {
      transform.position.set(...box.position); transform.scale.set(...box.size); transform.updateMatrix();
      mesh.current!.setMatrixAt(index, transform.matrix);
      mesh.current!.setColorAt(index, tint.set(box.color));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [boxes]);
  return <instancedMesh ref={mesh} args={[geometry, material, boxes.length]} dispose={null} />;
});

export function WorldDetails({ game }: { game: Game }) {
  // Batch every box by spatial chunk, retaining exact furniture shapes and colors.
  const batches = useMemo(() => {
    const groups = new Map<string, DetailBox[]>();
    for (const part of game.decorParts) {
      const pieces: DetailBox[] = DECORATIONS.includes(part.block) ? decorationShape(part.block) : part.block === IRON_BARS ? [
        ...[-.4, 0, .4].map(x => ({ position: [x, .5, 0] as [number, number, number], size: [.075, 1, .08] as [number, number, number], color: color(IRON_BARS).getStyle() })),
        ...[.15, .85].map(y => ({ position: [0, y, 0] as [number, number, number], size: [1, .08, .08] as [number, number, number], color: color(IRON_BARS).getStyle() })),
      ] : [
        { position: [0, .3, 0], size: [.13, .6, .13], color: color(PLANKS).getStyle() },
        { position: [0, .67, 0], size: [.21, .24, .21], color: color(TORCH).getStyle(), glow: true },
        { position: [0, .76, 0], size: [.1, .14, .1], color: color(LAMP).getStyle(), glow: true },
      ];
      const offset = decorationOffset(part.block, game.world.get(part.x, part.y - 1, part.z));
      for (const piece of pieces) {
        const key = `${Math.floor(part.x / 32)},${Math.floor(part.z / 32)},${piece.glow ? "glow" : "lit"}`;
        let group = groups.get(key); if (!group) { group = []; groups.set(key, group); }
        group.push({ ...piece, position: [part.x + .5 + piece.position[0], part.y + offset + piece.position[1], part.z + .5 + piece.position[2]] });
      }
    }
    return [...groups];
  }, [game.decorParts, game.world]);
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const lit = useMemo(() => new THREE.MeshLambertMaterial(), []);
  const glow = useMemo(() => new THREE.MeshBasicMaterial(), []);
  // The shared resources are owned here, not by each instance batch.
  useLayoutEffect(() => () => { geometry.dispose(); lit.dispose(); glow.dispose(); }, [geometry, lit, glow]);
  return <>{batches.map(([key, boxes]) => <DetailBatch key={key} boxes={boxes} geometry={geometry} material={key.endsWith("glow") ? glow : lit} />)}
    {game.decorParts.filter(p => p.block === TORCH).slice(0, 8).map(p => <pointLight key={`light-${p.key}`} position={[p.x + .5, p.y + .8, p.z + .5]} color={color(TORCH)} intensity={10} distance={9} decay={1.5} />)}
  </>;
}

export function LocalSurvivor({ game, view }: { game: Game; view: CameraView }) {
  const group = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const last = useRef({ x: game.p.x, z: game.p.z, stride: 0 });
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    g.visible = view !== "first" && game.status === "playing" && !game.invisible;
    g.scale.setScalar(game.mini ? 0.4 : 1);
    g.position.set(game.p.x, game.p.y, game.p.z); g.rotation.y = game.p.yaw + Math.PI;
    const moved = Math.hypot(game.p.x - last.current.x, game.p.z - last.current.z);
    last.current.stride = moved > 0.001 ? last.current.stride + moved * 4 : last.current.stride * Math.exp(-10 * dt);
    legs.current.forEach((leg, i) => { if (leg) leg.rotation.x = Math.sin(last.current.stride) * 0.5 * (i ? -1 : 1); });
    last.current.x = game.p.x; last.current.z = game.p.z;
  });
  return <group ref={group} visible={false}><SurvivorBody legs={legs} /></group>;
}

export function SurvivorBody({ legs }: { legs?: React.RefObject<(THREE.Group | null)[]> }) {
  return <>
    <mesh position={[0, 1.5, 0]}><boxGeometry args={[0.42, 0.42, 0.42]} /><meshLambertMaterial color={color(DIRT)} /></mesh>
    <mesh position={[0, 1.57, 0.215]}><boxGeometry args={[0.27, 0.07, 0.025]} /><meshLambertMaterial color={color(STEEL)} /></mesh>
    <mesh position={[0, 1, 0]}><boxGeometry args={[0.52, 0.7, 0.3]} /><meshLambertMaterial color={color(POWER_DOOR)} /></mesh>
    {[-0.35, 0.35].map((x) => <mesh key={x} position={[x, 1, 0]}><boxGeometry args={[0.16, 0.6, 0.16]} /><meshLambertMaterial color={color(POWER_DOOR)} /></mesh>)}
    {[-0.13, 0.13].map((x, i) => <group key={x} ref={(el) => { if (legs) legs.current[i] = el; }} position={[x, 0.65, 0]}><mesh position={[0, -0.32, 0]}><boxGeometry args={[0.22, 0.64, 0.25]} /><meshLambertMaterial color={color(STEEL)} /></mesh></group>)}
  </>;
}