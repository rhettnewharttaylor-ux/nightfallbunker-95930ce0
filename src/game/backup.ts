import { z } from "zod";
import type { Game } from "./sim";
import { restoreGame, snapshotGame, snapshotSchema } from "./saves";

const backupSchema = z.object({
  version: z.literal(1),
  name: z.string().trim().min(1).max(60),
  exportedAt: z.string().optional(),
  snapshot: z.unknown(),
});

export function createWorldBackup(game: Game, name: string) {
  return {
    version: 1 as const,
    name: name.trim() || "My bunker world",
    exportedAt: new Date().toISOString(),
    snapshot: snapshotGame(game),
  };
}

export function restoreWorldBackup(game: Game, input: unknown) {
  const backup = backupSchema.parse(input);
  const snapshot = snapshotSchema.parse(backup.snapshot);
  restoreGame(game, snapshot);
  return { name: backup.name, snapshot };
}

export function downloadWorldBackup(game: Game, name: string) {
  const backup = createWorldBackup(game, name);
  const safeName = backup.name.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "nightfall-world";
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
