import { z } from "zod";
import type { Game } from "./sim";
import { snapshotSchema } from "./saves";
import { clearShot } from "./defense";
import { KEYPAD_DOOR } from "./world";

const keypadDoorListSchema = z.array(z.tuple([
  z.string().regex(/^\d+,\d+,\d+$/),
  z.object({ pin: z.string().regex(/^\d{4}$/), open: z.boolean() }),
])).max(10000);

const finite = z.number().finite();
export const playerStateSchema = z.object({
  id: z.string().uuid(), x: finite, y: finite, z: finite, ry: finite,
  yaw: finite, pitch: finite, health: finite.min(0).max(100),
  sword: z.boolean(), invisible: z.boolean(), flight: z.boolean(), mini: z.boolean(), shareTools: z.boolean(),
});
export type SharedPlayer = z.infer<typeof playerStateSchema>;
export type SharedAction =
  | { type: "attack"; mob: number; animal: boolean }
  | { type: "clear" }
  | { type: "sun"; night: boolean }
  | { type: "alwaysDay"; on: boolean }
  | { type: "charge"; charge: Game["mobCharges"][number] }
  | { type: "bomb"; bomb: Game["bombs"][number] };
export const terrainSchema = snapshotSchema.innerType().pick({ blocks: true, waterFlow: true, bunkers: true, size: true, seed: true });
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("attack"), mob: finite.int().nonnegative(), animal: z.boolean() }),
  z.object({ type: z.literal("clear") }),
  z.object({ type: z.literal("sun"), night: z.boolean() }),
  z.object({ type: z.literal("alwaysDay"), on: z.boolean() }),
  z.object({ type: z.literal("charge"), charge: snapshotSchema.innerType().shape.mobCharges.removeDefault().element }),
  z.object({ type: z.literal("bomb"), bomb: snapshotSchema.innerType().shape.bombs.element }),
]);
export const sharedStateSchema = snapshotSchema.innerType().pick({
  time: true, day: true, dayLen: true, nightsSurvived: true,
  nextId: true, spawnQuota: true, spawnedThisNight: true, spawnT: true,
  zombies: true, animals: true, fish: true, mobCharges: true, decoys: true, bombs: true,
  keypadDoors: true, alwaysDay: true, haunted: true,
});
export type SharedState = z.infer<typeof sharedStateSchema>;

/** The world owner coordinates while present; succession is deterministic. */
export function coordinator(players: readonly string[], owner: string) {
  return players.includes(owner) ? owner : [...players].sort()[0] ?? null;
}
export function sharedState(game: Game): SharedState {
  return sharedStateSchema.parse({
    time: game.time, day: game.day, dayLen: game.dayLen, nightsSurvived: game.nightsSurvived,
    nextId: game.nextId, spawnQuota: game.spawnQuota, spawnedThisNight: game.spawnedThisNight, spawnT: game.spawnT,
    zombies: game.zombies, animals: game.animals, fish: game.fish,
    mobCharges: game.mobCharges, decoys: game.decoys, bombs: game.bombs,
    keypadDoors: [...game.world.keypadDoors], alwaysDay: game.alwaysDay, haunted: game.haunted,
  });
}
export function applyKeypadDoors(game: Game, input: unknown) {
  const parsed = keypadDoorListSchema.safeParse(input);
  if (!parsed.success) return false;
  const next = new Map<string, { pin: string; open: boolean }>();
  for (const [key, door] of parsed.data) {
    const [x, y, z] = key.split(",").map(Number);
    if (x === undefined || y === undefined || z === undefined || game.world.get(x, y, z) !== KEYPAD_DOOR) continue;
    next.set(key, door);
  }
  const previous = game.world.keypadDoors;
  const changed = new Set([...previous.keys(), ...next.keys()]);
  game.world.keypadDoors = next;
  for (const key of changed) {
    const before = previous.get(key), after = next.get(key);
    if (before?.pin === after?.pin && before?.open === after?.open) continue;
    const [x, y, z] = key.split(",").map(Number);
    if (x !== undefined && y !== undefined && z !== undefined) game.world.doorChanged(x, y, z);
  }
  return true;
}

export function applySharedState(game: Game, input: unknown) {
  const state = sharedStateSchema.safeParse(input); if (!state.success) return false;
  const { keypadDoors, dayLen, ...values } = state.data;
  const before = JSON.stringify([...game.world.keypadDoors]);
  Object.assign(game, values); game.dayLen = dayLen; game.nightLen = Math.round(dayLen * 80 / 140);
  game.world.keypadDoors = new Map(keypadDoors);
  if (before !== JSON.stringify(keypadDoors)) for (const [key] of keypadDoors) {
    const [x, y, z] = key.split(",").map(Number);
    if (x !== undefined && y !== undefined && z !== undefined) game.world.doorChanged(x, y, z);
  }
  game.updatePower();
  return true;
}
/** Shared combat checks the host's current creature and solid terrain. */
export function applySharedAttack(game: Game, player: SharedPlayer, mobId: number, animal: boolean) {
  if (player.health <= 0) return false;
  const list = animal ? game.animals : game.zombies;
  const mob = list.find((m) => m.id === mobId);
  if (!mob || mob.hp <= 0 || Math.hypot(mob.x - player.x, mob.y - player.y, mob.z - player.z) > 3.6) return false;
  if (!clearShot(game.world, [player.x, player.y + 1.6, player.z], [mob.x, mob.y + (animal ? 0.5 : 0.9), mob.z])) return false;
  mob.hp -= player.sword ? 50 : 20; mob.hurt = 0.2;
  if (animal) game.animals = game.animals.filter((m) => m.hp > 0);
  else game.zombies = game.zombies.filter((m) => m.hp > 0);
  return true;
}