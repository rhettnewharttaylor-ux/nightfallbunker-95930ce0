import { personalProgressSchema, type WorldSnapshot } from "./saves";

/** World state is shared, but another member never inherits the owner's body or supplies. */
export function progressForPlayer(snapshot: WorldSnapshot, playerId: string, ownerId: string): WorldSnapshot {
  const personal = snapshot.playerProgress[playerId];
  if (personal) return { ...snapshot, ...personal };
  if (playerId === ownerId) return snapshot;
  const fresh = personalProgressSchema.parse({ ...snapshot,
    p: { ...snapshot.p, health: 100, vy: 0, ground: false }, inv: {}, tools: { pick: false, sword: false },
    kills: 0, air: 10, sandbox: false, infinite: false, invincible: false, instantDig: false, creative: false,
    extendedSandbox: false, flight: false, invisible: false, radar: false, mini: false, mirror: false,
    keypadPin: "", mobLoadout: { kind: "walker", count: 5 },
  });
  return { ...snapshot, ...fresh };
}
