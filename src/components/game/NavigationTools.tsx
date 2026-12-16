import { useState } from "react";
import type { Game } from "@/game/sim";
import { addWaypoint, writeSign } from "@/game/navigation";
import { SIGN } from "@/game/world";
import { Button } from "@/components/ui/button";

export function NavigationTools({ game }: { game: Game }) {
  const [name, setName] = useState(""); const [text, setText] = useState(""); const [notice, setNotice] = useState("");
  const target = game.target;
  const sign = target && game.world.get(target.x, target.y, target.z) === SIGN ? `${target.x},${target.y},${target.z}` : null;
  return <section className="mt-4 space-y-3 border-t border-hud-track pt-3 text-left text-sm" aria-label="Waypoints and signs">
    <h3 className="font-display">Waypoints & signs</h3>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (addWaypoint(game, name)) { setName(""); setNotice("Waypoint added at your position."); } else setNotice("Use a name up to 40 characters; maximum 50 waypoints."); }}>
      <input aria-label="Waypoint name" maxLength={40} required value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 bg-hud-track p-2" placeholder="River crossing" />
      <Button type="submit">Add pin</Button>
    </form>
    {game.waypoints.map((pin) => <div key={pin.id} className="flex items-center justify-between gap-2"><span>{pin.name} · {Math.round(Math.hypot(pin.x-game.p.x, pin.z-game.p.z))}m</span><Button size="sm" variant="ghost" aria-label={`Remove waypoint ${pin.name}`} onClick={() => { game.waypoints = game.waypoints.filter((p) => p.id !== pin.id); }}>Remove</Button></div>)}
    <Button size="sm" onClick={() => game.equip(SIGN)}>Equip sign</Button><p className="text-xs text-hud-ink/70">Craft and place a sign, look at it, then open the map to write it.</p>
    {sign && <form onSubmit={(e) => { e.preventDefault(); setNotice(writeSign(game, sign, text) ? "Sign saved." : "Could not write this sign."); }} className="space-y-2"><p>{game.world.signs.get(sign) || "Blank sign"}</p><textarea aria-label="Sign text" maxLength={160} value={text} onChange={(e) => setText(e.target.value)} className="w-full bg-hud-track p-2" /><Button type="submit">Write sign</Button></form>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}