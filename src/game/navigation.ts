import { z } from "zod";
import type { Game } from "./sim";
import { SIGN } from "./world";

export const waypointSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(40), x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });
export const signSchema = z.array(z.tuple([z.string().regex(/^\d+,\d+,\d+$/), z.string().trim().max(160)])).max(500);
export function addWaypoint(game: Game, name: string) {
  if (game.waypoints.length >= 50) return false;
  const pin = waypointSchema.safeParse({ id: crypto.randomUUID(), name, x: game.p.x, y: game.p.y, z: game.p.z });
  if (!pin.success) return false;
  if (game.netRole === "follower") game.onNetAction?.({ type: "waypoint", waypoint: pin.data });
  else game.waypoints.push(pin.data);
  return true;
}
export function writeSign(game: Game, key: string, text: string) {
  const parsed = signSchema.safeParse([[key, text]]);
  if (!parsed.success) return false;
  const [x, y, z] = key.split(",").map(Number);
  if (x === undefined || y === undefined || z === undefined || game.world.get(x, y, z) !== SIGN) return false;
  game.world.signs.set(key, text.trim()); game.world.doorChanged(x, y, z); return true;
}
export function removeWaypoint(game: Game, id: string) {
  if (game.netRole === "follower") game.onNetAction?.({ type: "removeWaypoint", id });
  else game.waypoints = game.waypoints.filter((pin) => pin.id !== id);
}
