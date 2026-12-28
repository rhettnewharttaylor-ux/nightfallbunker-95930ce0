import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Game } from "@/game/sim";
import { portalIntact } from "@/game/nether";

export function NetherPortal({ game }: { game: Game }) {
  const group = useRef<THREE.Group>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    if (!group.current) return;
    group.current.visible = portalIntact(game);
    if (game.portal) group.current.position.set(game.portal[0] + 2, game.portal[1] + 2.5, game.portal[2] + .5);
    if (material.current) material.current.opacity = .64 + Math.sin(game.time * 2) * .09;
  });
  return <group ref={group} visible={false}>
    <mesh><planeGeometry args={[2, 3]} /><meshBasicMaterial ref={material} color="#bd48ef" transparent opacity={.7} side={THREE.DoubleSide} depthWrite={false} /></mesh>
    <pointLight color="#b85aff" intensity={9} distance={8} decay={2} />
  </group>;
}