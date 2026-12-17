import type { Game } from "./sim";
export type Apparition = { x: number; y: number; z: number; life: number; yaw: number };
export type GhostWhisper = { id: number; text: string };
export const WHISPERS = ["Something is waiting beyond the door…", "Do not follow the footsteps.", "We remember this place.", "The lights cannot keep us out.", "You are not alone down here."];
export const HAUNT_INTERVAL = 24;
/** Slow, shallow light dips, never rapid flashes or total darkness. */
export function hauntedLight(time: number, enabled: boolean, flicker: boolean) {
  return enabled && flicker ? .78 + .22 * (.5 + .5 * Math.sin(time * 2.1) * Math.sin(time * .73)) : 1;
}
export function stepHaunting(game: Game, dt: number) {
  if (!game.haunted) { game.apparition = null; game.ghostWhispers = []; return; }
  if (game.apparition) {
    game.apparition.life -= dt;
    if (game.apparition.life <= 0) game.apparition = null;
  }
  game.hauntTimer -= dt;
  if (game.hauntTimer > 0) return;
  game.hauntTimer = HAUNT_INTERVAL;
  const id = ++game.hauntCount;
  const text = WHISPERS[(game.seed + id) % WHISPERS.length] ?? WHISPERS[0] ?? "You are not alone.";
  game.ghostWhispers = [...game.ghostWhispers, { id, text }].slice(-5);
  game.events.push("haunt:whisper", "haunt:drone");
  // A harmless apparition appears in front and to one side, then fades away.
  const yaw = game.p.yaw + (id % 2 ? .4 : -.4);
  const x = game.p.x - Math.sin(yaw) * 5, z = game.p.z - Math.cos(yaw) * 5;
  if (game.world.inBounds(Math.floor(x), Math.floor(game.p.y), Math.floor(z)) && !game.world.solid(Math.floor(x), Math.floor(game.p.y), Math.floor(z))) {
    game.apparition = { x, y: game.p.y, z, yaw: game.p.yaw, life: 6 };
  }
}
