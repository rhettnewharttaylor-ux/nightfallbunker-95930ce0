import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Game } from "@/game/sim";
import { hauntedLight } from "@/game/haunted";

/** Cosmetic ruins never overwrite terrain or alter collision in existing worlds. */
export function HauntedScene({ game }: { game: Game }) {
  const ghost = useRef<THREE.Group>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const ruins = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ruins.current) {
      ruins.current.visible = game.haunted && game.status === "playing";
      ruins.current.children.forEach((group, i) => {
        const bunker = game.world.bunkers[i];
        group.visible = !!bunker;
        if (!bunker) return;
        const x = Math.max(3, Math.min(game.world.w - 4, bunker.x - 7));
        const z = Math.max(3, Math.min(game.world.d - 4, bunker.z - 5));
        group.position.set(x, game.world.surface(x, z), z);
      });
    }
    const a = game.apparition;
    if (ghost.current) {
      ghost.current.visible = game.haunted && !!a;
      if (a) { ghost.current.position.set(a.x, a.y + Math.sin(game.time * 1.7) * .12, a.z); ghost.current.rotation.y = a.yaw; }
    }
    if (material.current && a) material.current.opacity = Math.min(1, a.life, (6 - a.life) * 2) * .42;
  });
  return <>
    <group ref={ghost} visible={false}>
      <mesh position={[0,.95,0]}><boxGeometry args={[.6,1.4,.32]} /><meshBasicMaterial ref={material} color="#b9d8d4" transparent opacity={.35} depthWrite={false} /></mesh>
      <mesh position={[0,1.8,0]}><boxGeometry args={[.43,.43,.43]} /><meshBasicMaterial color="#c8e6de" transparent opacity={.45} depthWrite={false} /></mesh>
      {[-.11,.11].map(x => <mesh key={x} position={[x,1.85,.22]}><boxGeometry args={[.055,.045,.02]} /><meshBasicMaterial color="#273944" /></mesh>)}
      {[-.42,.42].map(x => <mesh key={x} position={[x,1.2,0]} rotation={[0,0,x]}><boxGeometry args={[.16,.75,.18]} /><meshBasicMaterial color="#b9d8d4" transparent opacity={.3} depthWrite={false} /></mesh>)}
    </group>
    <group ref={ruins} visible={false}>{Array.from({length:3},(_,i) => <group key={i}>
      {[-1,1].map(x => <mesh key={x} position={[x,1.3,0]}><boxGeometry args={[.45,2.6,.5]} /><meshLambertMaterial color="#555e5c" /></mesh>)}
      <mesh position={[0,2.7,0]}><boxGeometry args={[2.5,.4,.6]} /><meshLambertMaterial color="#6b7370" /></mesh>
      <mesh position={[0,.4,-.5]}><boxGeometry args={[.7,.8,.2]} /><meshLambertMaterial color="#737c77" /></mesh>
      <mesh position={[0,.5,-.38]}><boxGeometry args={[.04,.32,.02]} /><meshBasicMaterial color="#b0cbb8" /></mesh>
      <mesh position={[0,.57,-.38]}><boxGeometry args={[.24,.04,.02]} /><meshBasicMaterial color="#b0cbb8" /></mesh>
    </group>)}</group>
  </>;
}
export function HauntedLamp({ game, position }: {game: Game; position: [number,number,number]}) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => { if (light.current) light.current.intensity = 12 * hauntedLight(game.time, game.haunted, game.hauntedFlicker); });
  return <pointLight ref={light} position={position} intensity={12} distance={9} decay={1.5} color="#ffe0a2" />;
}
