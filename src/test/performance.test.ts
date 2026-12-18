import { describe, expect, it } from "vitest";
import { Game } from "@/game/sim";
import { sharedState, applySharedState } from "@/game/multiplayer";
import { TABLE } from "@/game/furniture";

describe("multiplayer performance", () => {
  it("keeps cached decorations when shared state changes without terrain changes", () => {
    const game = new Game(); game.start(42);
    const before = game.decorParts;
    const state = sharedState(game); state.time += .5;
    expect(applySharedState(game, state)).toBe(true);
    expect(game.time).toBe(state.time);
    expect(game.decorParts).toBe(before);
  });
  it("still refreshes furniture after a shared terrain edit", () => {
    const game = new Game(); game.start(42);
    const before = game.decorParts;
    game.world.set(4, 25, 4, TABLE);
    expect(applySharedState(game, sharedState(game))).toBe(true);
    expect(game.decorParts).not.toBe(before);
    expect(game.decorParts.some(p => p.key === "4,25,4" && p.block === TABLE)).toBe(true);
  });
});
