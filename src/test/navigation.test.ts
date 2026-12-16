import { describe, expect, it } from "vitest";
import { Game } from "@/game/sim";
import { addWaypoint, writeSign } from "@/game/navigation";
import { AIR, SIGN } from "@/game/world";
import { snapshotGame, restoreGame } from "@/game/saves";

describe("world navigation", () => {
  it("preserves map pins and sign text through the shared save format", () => {
    const game = new Game(); game.start(42);
    expect(addWaypoint(game, " River ")).toBe(true);
    game.world.set(30, 30, 30, SIGN); expect(writeSign(game, "30,30,30", "Bunker below")).toBe(true);
    const copy = new Game(); restoreGame(copy, snapshotGame(game));
    expect(copy.waypoints).toEqual(game.waypoints); expect(copy.world.signs.get("30,30,30")).toBe("Bunker below");
  });
  it("rejects invalid signs and removes text with the sign block", () => {
    const game = new Game(); game.start(42);
    expect(writeSign(game, "30,30,30", "No sign here")).toBe(false);
    game.world.set(30,30,30,SIGN); expect(writeSign(game,"30,30,30","x".repeat(161))).toBe(false);
    writeSign(game,"30,30,30","Exit"); game.world.set(30,30,30,AIR); expect(game.world.signs.size).toBe(0);
  });
  it("limits pins to fifty and accepts legacy saves without navigation fields", () => {
    const game = new Game(); game.start(42); for(let i=0;i<50;i++) expect(addWaypoint(game, `Pin ${i}`)).toBe(true);
    expect(addWaypoint(game,"Extra")).toBe(false);
    const { waypoints, signs, ...old } = snapshotGame(game); const copy = new Game(); restoreGame(copy,old);
    expect(copy.waypoints).toEqual([]); expect(copy.world.signs.size).toBe(0);
  });
});