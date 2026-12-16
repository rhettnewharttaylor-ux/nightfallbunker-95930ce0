import { useRef, useState, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadWorldBackup, restoreWorldBackup } from "@/game/backup";
import type { Game } from "@/game/sim";

export function WorldBackupControls({ game, name, onRestored }: { game: Game; name: string; onRestored: (name: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const exportBackup = () => {
    setMessage(""); setError("");
    try {
      downloadWorldBackup(game, name);
      setMessage("Backup downloaded. Keep this JSON file somewhere safe.");
    } catch {
      setError("The backup could not be created. Try again before closing this tab.");
    }
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!window.confirm("Restore this backup as a new world? Your current unsaved changes will be replaced.")) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const restored = restoreWorldBackup(game, JSON.parse(await file.text()));
      onRestored(restored.name);
      setMessage(`Restored “${restored.name}” as a new unsaved world. Save it when you are ready.`);
    } catch {
      setError("That file is not a valid Nightfall backup. Your current world was not changed.");
    } finally {
      setBusy(false);
    }
  };

  return <div className="border-y border-hud-track py-4 text-left">
    <h3 className="font-display text-sm">World backup</h3>
    <p className="mt-1 text-xs text-hud-ink/70">Download a JSON copy, or restore one as a new world without overwriting the original save.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <Button type="button" className="btn-ghost" disabled={busy} onClick={exportBackup}><Download />Export JSON backup</Button>
      <Button type="button" className="btn-ghost" disabled={busy} onClick={() => inputRef.current?.click()}><Upload />{busy ? "Restoring…" : "Restore JSON backup"}</Button>
      <input ref={inputRef} aria-label="World backup file" className="hidden" type="file" accept="application/json,.json" onChange={(event) => void importBackup(event)} />
    </div>
    {message && <p role="status" className="mt-2 text-xs text-primary">{message}</p>}
    {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
  </div>;
}
