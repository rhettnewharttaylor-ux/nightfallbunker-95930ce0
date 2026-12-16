import { describe, expect, it } from "vitest";
import { Game, HOTBAR, RECIPES } from "@/game/sim";
import { AIR, BLOCKS, GENERATOR, LOG, POWER_DOOR, POWER_LAMP, STEEL, WIRE } from "@/game/world";
import { powerKey } from "@/game/power";
import { restoreGame, snapshotGame } from "@/game/saves";

describe("simple electricity without energy items", () => {
  it.each([38, 39])("does not offer or equip removed energy item %i", (id) => {
    const g = new Game();
    expect(HOTBAR).not.toContain(id);
    expect(RECIPES.some((recipe) => recipe.out === id)).toBe(false);
    expect(BLOCKS[id]).toBeUndefined();
    expect(g.equip(id)).toBe(false);
  });

  it("powers wired lights and doors without fuel, in daylight and at night", () => {
    const g = new Game(); g.start(5); g.inv = { [LOG]: 7 };
    g.world.set(2, 50, 2, GENERATOR); g.world.set(3, 50, 2, WIRE);
    g.world.set(4, 50, 2, POWER_LAMP); g.world.set(5, 50, 2, POWER_DOOR);
    for (const time of [12, g.dayLen + 1, g.cycle * 50 + g.dayLen + 1]) {
      g.time = time; g.updatePower();
      expect(g.powered.has(powerKey(4, 50, 2))).toBe(true);
      expect(g.world.solid(5, 50, 2)).toBe(false);
      expect(g.count(LOG)).toBe(7);
    }
    g.world.set(3, 50, 2, AIR); g.updatePower();
    expect(g.powered.has(powerKey(4, 50, 2))).toBe(false);
    expect(g.world.solid(5, 50, 2)).toBe(true);
  });

  it("loads old energy saves without losing terrain, player progress or working generators", () => {
    const g = new Game(); g.start(5);
    g.world.set(2, 50, 2, 38); g.world.set(3, 50, 2, 39);
    g.world.set(4, 50, 2, STEEL); g.world.set(5, 50, 2, GENERATOR);
    g.world.set(6, 50, 2, POWER_LAMP);
    g.inv = { 38: 2, 39: 3, [STEEL]: 19 }; g.hotbar[0] = 38; g.hotbar[1] = 39;
    g.kills = 14; g.p.health = 83;
    const oldSave = { ...snapshotGame(g), energyDevices: { "5,50,2": { fuel: 0, charge: 0 } }, unlimitedEnergy: false };
    // Recreate the old encoded IDs before parsing, not just an already migrated save.
    oldSave.blocks = oldSave.blocks.map(([id, length]) => [id, length]);
    let offset = 0;
    oldSave.blocks = oldSave.blocks.flatMap(([id, length]) => {
      const runs: [number, number][] = [];
      for (let i = 0; i < length; i++) {
        const raw = g.world.data[offset++] ?? id;
        const last = runs[runs.length - 1];
        if (last && last[0] === raw) last[1]++; else runs.push([raw, 1]);
      }
      return runs;
    });
    oldSave.hotbar = [...g.hotbar]; oldSave.inv = { ...g.inv };
    const restored = new Game(); restoreGame(restored, oldSave);
    expect(restored.world.get(2, 50, 2)).toBe(AIR);
    expect(restored.world.get(3, 50, 2)).toBe(AIR);
    expect(restored.world.get(4, 50, 2)).toBe(STEEL);
    expect(restored.inv[38]).toBeUndefined(); expect(restored.inv[39]).toBeUndefined();
    expect(restored.count(STEEL)).toBe(19);
    expect(new Set(restored.hotbar).size).toBe(10);
    expect(restored.hotbar.every((id) => HOTBAR.includes(id))).toBe(true);
    expect(restored.kills).toBe(14); expect(restored.p.health).toBe(83);
    expect(restored.powered.has(powerKey(6, 50, 2))).toBe(true);
    expect(snapshotGame(restored)).not.toHaveProperty("energyDevices");
    expect(snapshotGame(restored)).not.toHaveProperty("unlimitedEnergy");
  });
});