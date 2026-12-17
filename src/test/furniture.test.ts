import { describe, expect, it } from "vitest";
import { Game, HOTBAR, RECIPES } from "@/game/sim";
import { AIR, STONE, buildMesh, raycast } from "@/game/world";
import { DECORATIONS, FURNITURE, FLOWERS, FLOWERPOT, POPPY, POTTED_POPPY, TABLE, TV, decorationShape, decorationOffset } from "@/game/furniture";
import { snapshotGame, restoreGame } from "@/game/saves";

function setup() {
  const game = new Game(); game.start(42); game.world.data.fill(AIR);
  game.p = { ...game.p, x: 32.5, y: 11, z: 32.5, yaw: 0, pitch: 0 };
  game.world.set(32, 10, 30, STONE);
  game.target = { x: 32, y: 10, z: 30, n: [0, 1, 0] };
  return game;
}
describe("furniture and flowers", () => {
  it.each(FURNITURE)("furniture %i places once, even in wall-build mode, and is craftable", (id) => {
    const game = setup(); game.buildMode = "wall"; game.inv[id] = 3; game.equip(id); game.place();
    expect(game.world.get(32, 11, 30)).toBe(id); expect(game.count(id)).toBe(2);
    expect(game.world.get(32, 12, 30)).toBe(AIR);
    expect(RECIPES.some(r => r.out === id)).toBe(true);
  });
  it("plants one flower inside an empty pot without placing an extra block", () => {
    const game = setup(); game.world.set(32, 11, 30, FLOWERPOT);
    game.target = { x: 32, y: 11, z: 30, n: [0, 1, 0] };
    game.inv[POPPY] = 2; game.equip(POPPY); game.place();
    expect(game.world.get(32, 11, 30)).toBe(POTTED_POPPY);
    expect(game.world.get(32, 12, 30)).toBe(AIR); expect(game.count(POPPY)).toBe(1);
  });
  it("requires a surface for flowers and pots but allows a pot on a table", () => {
    const game = setup(); game.world.set(32, 10, 30, AIR); game.inv[FLOWERPOT] = 2; game.equip(FLOWERPOT); game.place();
    expect(game.world.get(32, 11, 30)).toBe(AIR); expect(game.count(FLOWERPOT)).toBe(2);
    game.world.set(32, 10, 30, TABLE); game.place();
    expect(game.world.get(32, 11, 30)).toBe(FLOWERPOT);
    expect(decorationOffset(FLOWERPOT, TABLE)).toBeCloseTo(-.18);
    expect(decorationOffset(TV, TABLE)).toBeCloseTo(-.18);
  });
  it("targets passable flowers and keeps furniture out of cube terrain", () => {
    const game = setup(); game.world.set(32, 12, 30, POPPY);
    expect(raycast(game.world, game.eye(), game.look(), 5.5)?.z).toBe(30);
    game.world.data.fill(AIR); game.world.set(32, 11, 30, TABLE);
    expect(buildMesh(game.world).ind.length).toBe(0);
    game.step(.05); expect(game.decorParts.some(p => p.block === TABLE)).toBe(true);
  });
  it("round-trips every furniture, flower and planted pot through JSON saves", () => {
    const game = setup(); DECORATIONS.forEach((id, i) => { game.world.set(10 + i, 12, 10, id); game.inv[id] = 2; });
    game.equip(POTTED_POPPY, 9);
    const copy = new Game(); restoreGame(copy, JSON.parse(JSON.stringify(snapshotGame(game))));
    DECORATIONS.forEach((id, i) => { expect(copy.world.get(10 + i, 12, 10)).toBe(id); expect(copy.count(id)).toBe(2); expect(HOTBAR).toContain(id); });
    expect(copy.hotbar[9]).toBe(POTTED_POPPY);
  });
  it("does not treat flowers as elevated terrain when finding the ground", () => {
    const game = setup(); game.world.set(32, 11, 30, POPPY);
    expect(game.world.surface(32, 30)).toBe(11);
  });
  it("gives every requested decoration a distinct multi-part voxel shape", () => {
    [...FURNITURE, ...FLOWERS, FLOWERPOT].forEach(id => expect(decorationShape(id).length).toBeGreaterThan(1));
  });
});
