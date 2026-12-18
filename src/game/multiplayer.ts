import { z } from "zod";
import type { Game } from "./sim";
import { snapshotSchema } from "./saves";
import { clearShot } from "./defense";
import { KEYPAD_DOOR, SIGN, H, MAP_SIZES, BLOCKS } from "./world";
import { waypointSchema } from "./navigation";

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
  | { type: "haunted"; on: boolean }
  | { type: "waypoint"; waypoint: Game["waypoints"][number] }
  | { type: "removeWaypoint"; id: string }
  | { type: "clear" }
  | { type: "sun"; night: boolean }
  | { type: "alwaysDay"; on: boolean }
  | { type: "charge"; charge: Game["mobCharges"][number] }
  | { type: "bomb"; bomb: Game["bombs"][number] };
export const terrainSchema = snapshotSchema.innerType().pick({ blocks: true, waterFlow: true, bunkers: true, size: true, seed: true, signs: true, keypadDoors: true, waypoints: true });
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("attack"), mob: finite.int().nonnegative(), animal: z.boolean() }),
  z.object({ type: z.literal("haunted"), on: z.boolean() }),
  z.object({ type: z.literal("waypoint"), waypoint: waypointSchema }),
  z.object({ type: z.literal("removeWaypoint"), id: z.string().uuid() }),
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
  keypadDoors: true, alwaysDay: true, haunted: true, hauntedFlicker: true, waypoints: true,
}).extend({
  apparition: z.object({ x: finite, y: finite, z: finite, life: finite, yaw: finite }).nullable(),
  ghostWhispers: z.array(z.object({ id: finite.int().nonnegative(), text: z.string().max(160) })).max(5),
  hauntTimer: finite, hauntCount: finite.int().nonnegative(),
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
    keypadDoors: [...game.world.keypadDoors], alwaysDay: game.alwaysDay, haunted: game.haunted, hauntedFlicker: game.hauntedFlicker,
    waypoints: game.waypoints, apparition: game.apparition, ghostWhispers: game.ghostWhispers, hauntTimer: game.hauntTimer, hauntCount: game.hauntCount,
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
  const newWhisper = state.data.hauntCount > game.hauntCount;
  Object.assign(game, values); game.dayLen = dayLen; game.nightLen = Math.round(dayLen * 80 / 140);
  applyKeypadDoors(game, keypadDoors);
  if (newWhisper && game.haunted) game.events.push("haunt:whisper", "haunt:drone");
  game.updatePower(false);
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

/** Apply the full live terrain without replacing the local player's progress. */
export function applyLiveTerrain(game: Game, input: unknown) {
  const parsed = terrainSchema.safeParse(input);
  if (!parsed.success) return false;
  const terrain = parsed.data;
  if (MAP_SIZES[terrain.size] !== game.world.w || terrain.blocks.reduce((n, [, count]) => n + count, 0) !== game.world.w * game.world.d * H) return false;
  let offset = 0;
  for (const [block, count] of terrain.blocks) { game.world.data.fill(block, offset, offset + count); offset += count; }
  game.world.waterLevels = new Map(terrain.waterFlow); game.world.bunkers = terrain.bunkers; game.seed = terrain.seed;
  game.world.signs = new Map(terrain.signs.filter(([key]) => {
    const [x, y, z] = key.split(",").map(Number);
    return x !== undefined && y !== undefined && z !== undefined && game.world.get(x, y, z) === SIGN;
  }));
  game.waypoints = terrain.waypoints;
  applyKeypadDoors(game, terrain.keypadDoors);
  game.world.invalidateMeshes(); game.world.resumeWater(); game.updatePower();
  return true;
}

export function applyWaypointAction(game: Game, action: SharedAction) {
  if (action.type === "waypoint") {
    const pin = waypointSchema.safeParse(action.waypoint);
    if (!pin.success || !game.world.inBounds(Math.floor(pin.data.x), Math.floor(pin.data.y), Math.floor(pin.data.z))) return false;
    const previous = game.waypoints.findIndex((p) => p.id === pin.data.id);
    if (previous >= 0) game.waypoints[previous] = pin.data;
    else if (game.waypoints.length < 50) game.waypoints.push(pin.data);
    else return false;
    return true;
  }
  if (action.type === "removeWaypoint") { game.waypoints = game.waypoints.filter((p) => p.id !== action.id); return true; }
  return false;
}


export const worldEditsSchema = z.object({
  edits: z.array(z.tuple([finite.int(), finite.int(), finite.int(), finite.int().refine((b) => b === 0 || Boolean(BLOCKS[b]))])).max(400),
  doors: keypadDoorListSchema.default([]),
  signs: snapshotSchema.innerType().shape.signs,
  water: z.array(z.tuple([finite.int().nonnegative(), finite.int().min(0).max(7)])).max(400).default([]),
});
export function applyWorldEdits(game: Game, input: unknown) {
  const result = worldEditsSchema.safeParse(input); if (!result.success) return false;
  const { edits, doors, signs, water } = result.data;
  const keys = new Set<string>(), indices = new Set<number>();
  for (const [x, y, z, block] of edits) if (game.world.inBounds(x, y, z)) {
    game.world.set(x, y, z, block); keys.add(`${x},${y},${z}`); indices.add(game.world.idx(x, y, z));
  }
  const next = new Map(game.world.keypadDoors);
  for (const [key, value] of doors) if (keys.has(key)) next.set(key, value);
  applyKeypadDoors(game, [...next]);
  for (const [key, value] of signs) if (keys.has(key)) {
    const [x, y, z] = key.split(",").map(Number);
    if (x !== undefined && y !== undefined && z !== undefined && game.world.get(x, y, z) === SIGN) {
      game.world.signs.set(key, value); game.world.doorChanged(x, y, z);
    }
  }
  for (const [index, level] of water) if (indices.has(index)) {
    if (level === 0) game.world.waterLevels.delete(index); else game.world.waterLevels.set(index, level);
  }
  return true;
}
export function worldEdits(game: Game, edits: [number, number, number, number][]) {
  const keys = new Set(edits.map(([x, y, z]) => `${x},${y},${z}`));
  return { edits, doors: [...game.world.keypadDoors].filter(([key]) => keys.has(key)),
    signs: [...game.world.signs].filter(([key]) => keys.has(key)),
    water: edits.map(([x,y,z]) => [game.world.idx(x,y,z), game.world.waterLevels.get(game.world.idx(x,y,z)) ?? 0] as [number,number]),
  };
}
