import { describe, expect, it } from "vitest";
import { Game } from "@/game/sim";
import { applyKeypadDoors } from "@/game/multiplayer";
import { AIR, KEYPAD_DOOR } from "@/game/world";

function doorWorld() {
  const game = new Game(); game.start(7);
  game.world.data.fill(AIR); game.world.bunkers = [];
  game.world.set(32, 11, 30, KEYPAD_DOOR);
  game.world.set(32, 12, 30, KEYPAD_DOOR);
  game.world.keypadDoors.set("32,11,30", { pin: "0427", open: false });
  game.world.invalidateMeshes();
  game.p = { x: 32.5, y: 11, z: 32.5, yaw: 0, pitch: 0, health: 100, vy: 0, ground: true };
  return game;
}

describe("multiplayer keypad doors", () => {
  it("updates both unlocked and locked states on an existing door", () => {
    const game = doorWorld();
    expect(applyKeypadDoors(game, [["32,11,30", { pin: "0427", open: true }]])).toBe(true);
    expect(game.world.keypadDoors.get("32,11,30")?.open).toBe(true);
    expect(game.world.solid(32, 12, 30)).toBe(false);
    expect(applyKeypadDoors(game, [["32,11,30", { pin: "0427", open: false }]])).toBe(true);
    expect(game.world.keypadDoors.get("32,11,30")?.open).toBe(false);
    expect(game.world.solid(32, 12, 30)).toBe(true);
  });

  it("queues a multiplayer update when a player toggles a keypad", () => {
    const game = doorWorld();
    const edits: [number, number, number, number][] = [];
    game.world.onEdit = (x, y, z, block) => edits.push([x, y, z, block]);
    expect(game.useKeypad(32, 11, 30, "0427")).toBe(true);
    expect(edits).toEqual([[32, 11, 30, KEYPAD_DOOR]]);
  });
});
