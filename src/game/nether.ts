import type { Game } from "./sim";
import type { DimensionSnapshot } from "./saves";
import { AIR, H, LAVA, NETHERRACK, NETHERITE, OBSIDIAN, GLOWSTONE, World } from "./world";

export function encodeTerrain(world: World): [number, number][] {
  const runs: [number, number][] = [];
  for (const block of world.data) {
    const last = runs[runs.length - 1];
    if (last?.[0] === block) last[1]++;
    else runs.push([block, 1]);
  }
  return runs;
}

export function captureDimension(game: Game): DimensionSnapshot {
  return structuredClone({ blocks: encodeTerrain(game.world), waterFlow: [...game.world.waterLevels],
    bunkers: game.world.bunkers, keypadDoors: [...game.world.keypadDoors], signs: [...game.world.signs],
    waypoints: game.waypoints, zombies: game.zombies, animals: game.animals, fish: game.fish,
    bombs: game.bombs, mobCharges: game.mobCharges, decoys: game.decoys, portal: game.portal });
}

function noise(x: number, z: number, seed: number) {
  let n = Math.imul(x + seed, 374761393) ^ Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function frame(world: World, [x, y, z]: [number, number, number]) {
  for (let dx = 0; dx < 4; dx++) for (let dy = 0; dy < 5; dy++)
    if (dx === 0 || dx === 3 || dy === 0 || dy === 4) world.set(x + dx, y + dy, z, OBSIDIAN);
}

/** Deterministic enclosed caverns, lava basins and a protected arrival island. */
export function generateNether(game: Game): DimensionSnapshot {
  const world = new World();
  for (let x = 0; x < world.w; x++) for (let z = 0; z < world.d; z++) {
    const floor = 8 + Math.floor((Math.sin(x / 9 + game.seed) + Math.cos(z / 11)) * 3 + noise(x, z, game.seed) * 3);
    const roof = 36 + Math.floor(Math.sin(x / 13) * 4 + Math.cos(z / 9) * 3);
    const pillar = noise(Math.floor(x / 3), Math.floor(z / 3), game.seed + 17) > .97;
    for (let y = 0; y < H; y++) {
      let block = y <= floor || y >= roof || pillar || x === 0 || z === 0 || x === world.w - 1 || z === world.d - 1 ? NETHERRACK : y < 12 ? LAVA : AIR;
      if (block === NETHERRACK && y > 1 && y < 8 && noise(x * 13 + y, z * 7, game.seed + 91) < .008) block = NETHERITE;
      if (block === NETHERRACK && y === roof && noise(x, z, game.seed + 37) < .09) block = GLOWSTONE;
      world.data[world.idx(x, y, z)] = block;
    }
  }
  const cx = Math.floor(world.w / 2), cz = Math.floor(world.d / 2);
  for (let x = cx - 6; x <= cx + 6; x++) for (let z = cz - 6; z <= cz + 6; z++)
    for (let y = 0; y < 23; y++) world.data[world.idx(x, y, z)] = y < 14 ? OBSIDIAN : AIR;
  const portal: [number, number, number] = [cx - 1, 14, cz];
  frame(world, portal);
  return { blocks: encodeTerrain(world), waterFlow: [], bunkers: [], keypadDoors: [], signs: [], waypoints: [],
    zombies: [], animals: [], fish: [], bombs: [], mobCharges: [], decoys: [], portal };
}

export function portalIntact(game: Game) {
  if (!game.portal) return false;
  const [x, y, z] = game.portal;
  for (let dx = 0; dx < 4; dx++) for (let dy = 0; dy < 5; dy++) {
    const block = game.world.get(x + dx, y + dy, z);
    if (dx === 0 || dx === 3 || dy === 0 || dy === 4) { if (block !== OBSIDIAN) return false; }
    else if (block !== AIR) return false;
  }
  return true;
}

export function nearPortal(game: Game, player = game.p) {
  return !!game.portal && portalIntact(game) && Math.hypot(player.x - (game.portal[0] + 2), player.y - (game.portal[1] + 1), player.z - (game.portal[2] + .5)) <= 5;
}

/** Never clear an existing building to make room for a portal. */
export function buildPortal(game: Game) {
  if (game.status !== "playing" || (game.netRole && !game.netReady)) return false;
  if (portalIntact(game)) { game.toast("This dimension already has a portal"); return false; }
  if (game.count(OBSIDIAN) < 14) { game.toast("A Nether portal needs 14 obsidian"); return false; }
  const px = Math.floor(game.p.x), py = Math.floor(game.p.y), pz = Math.floor(game.p.z);
  for (const direction of [1, -1]) {
    const portal: [number, number, number] = [px - 1, py, pz + direction * 4];
    const [x, y, z] = portal;
    let safe = true;
    for (let dx = -1; dx <= 4; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!game.world.inBounds(x + dx, y + 4, z + dz) || !game.world.solid(x + dx, y - 1, z + dz) || game.world.get(x + dx, y - 1, z + dz) === LAVA) safe = false;
      for (let dy = 0; dy < 5; dy++) if (game.world.get(x + dx, y + dy, z + dz) !== AIR) safe = false;
    }
    if (!safe) continue;
    frame(game.world, portal); game.portal = portal; game.add(OBSIDIAN, -14);
    game.world.doorChanged(x, y, z); game.toast("Portal ready — approach it and use Travel, or walk into it"); return true;
  }
  game.toast("Find a flat, empty area with room for a 4×5 portal"); return false;
}

/** Replace terrain in place so the multiplayer edit listener stays attached. */
export function loadDimension(game: Game, realm: DimensionSnapshot) {
  let offset = 0;
  for (const [block, length] of realm.blocks) { game.world.data.fill(block, offset, offset + length); offset += length; }
  game.world.waterLevels = new Map(realm.waterFlow); game.world.bunkers = structuredClone(realm.bunkers);
  game.world.keypadDoors = new Map(realm.keypadDoors); game.world.signs = new Map(realm.signs);
  game.world.poweredDoors.clear();
  const { blocks, waterFlow, bunkers, keypadDoors, signs, ...state } = structuredClone(realm);
  Object.assign(game, state);
  game.world.invalidateMeshes(); game.world.resumeWater(); game.updatePower();
}

export function landAtPortal(game: Game) {
  if (!game.portal) return;
  const [x, y, z] = game.portal;
  game.p.x = x + 2; game.p.y = y + 1.01; game.p.z = z + 2.5;
  // Find a clear supported landing, including when players have built beside the portal.
  for (const dz of [2, -1, 3, -2]) for (const dx of [1, 2, -1, 4]) {
    const xx = x + dx, zz = z + dz;
    for (let yy = y; yy <= y + 2; yy++) if (game.world.solid(xx, yy - 1, zz) && game.world.get(xx, yy, zz) === AIR && game.world.get(xx, yy + 1, zz) === AIR) {
      game.p.x = xx + .5; game.p.y = yy + .01; game.p.z = zz + .5;
      game.p.vy = 0; game.p.ground = false; game.air = 10; game.clearInput(); game.target = null;
      game.portalCooldown = 4; game.portalTime = 0; return;
    }
  }
  game.p.vy = 0; game.clearInput(); game.portalCooldown = 4; game.portalTime = 0;
}

export function travelDimension(game: Game, group = false) {
  if (game.status !== "playing" || game.portalCooldown > 0 || (!group && !nearPortal(game))) { game.toast("Get close to an intact portal first"); return false; }
  if (game.netRole && !game.netReady) { game.toast("Wait for the shared world to finish syncing"); return false; }
  if (game.netRole === "follower") { game.onNetAction?.({ type: "portalTravel", dimension: game.dimension, epoch: game.dimensionEpoch }); game.portalCooldown = 4; return true; }
  const next = game.dimension === "overworld" ? "nether" : "overworld";
  const realm = game.realms[next] ?? (next === "nether" ? generateNether(game) : null);
  if (!realm) return false;
  game.realms[game.dimension] = captureDimension(game);
  game.dimension = next; game.dimensionEpoch++; loadDimension(game, realm); landAtPortal(game);
  game.spawnQuota = next === "nether" ? 12 : 0; game.spawnedThisNight = 0; game.spawnT = 4;
  game.apparition = null; game.ghostWhispers = []; game.toast(next === "nether" ? "Entered the Nether — beware the lava" : "Returned to the Overworld");
  return true;
}

export function stepPortal(game: Game, dt: number) {
  game.portalCooldown = Math.max(0, game.portalCooldown - dt);
  const portal = game.portal;
  if (!portal || game.portalCooldown > 0 || !nearPortal(game)) { game.portalTime = 0; return; }
  const inside = game.p.x > portal[0] + 1 && game.p.x < portal[0] + 3 && Math.abs(game.p.z - (portal[2] + .5)) < .65;
  game.portalTime = inside ? game.portalTime + dt : 0;
  if (game.portalTime >= 1.2) travelDimension(game);
}