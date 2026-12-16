import { describe, expect, it } from "vitest";
import { Game } from "@/game/sim";
import { createWorldBackup, restoreWorldBackup } from "@/game/backup";

describe("JSON world backups", () => {
  it("round-trips the world and keeps the chosen world name", () => {
    const game = new Game(); game.start(42); game.day = 7;
    const backup = createWorldBackup(game, "Bunker 2");
    const restored = new Game();
    const result = restoreWorldBackup(restored, JSON.parse(JSON.stringify(backup)));
    expect(result.name).toBe("Bunker 2");
    expect(restored.day).toBe(7);
    expect(restored.world.data).toEqual(game.world.data);
  });

  it("rejects an invalid backup without changing the current game", () => {
    const game = new Game(); game.start(8);
    expect(() => restoreWorldBackup(game, { version: 1, name: "Bad backup", snapshot: {} })).toThrow();
    expect(game.seed).toBe(8);
  });
});
