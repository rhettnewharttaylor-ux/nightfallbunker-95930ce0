import { describe, expect, it, vi } from "vitest";
import { Game } from "@/game/sim";
import { stepHaunting, hauntedLight } from "@/game/haunted";
import { snapshotGame, restoreGame } from "@/game/saves";
import { sharedState, applySharedState } from "@/game/multiplayer";
import { AIR } from "@/game/world";
describe("Haunted Mode", () => {
  it("starts off by default and resets transient encounters for new worlds", () => {
    const g = new Game(); g.start(42, {haunted:true}); expect(g.haunted).toBe(true);
    g.world.data.fill(AIR); g.hauntTimer=0; stepHaunting(g,.05); expect(g.ghostWhispers).toHaveLength(1);
    g.start(43); expect(g.haunted).toBe(false); expect(g.ghostWhispers).toEqual([]); expect(g.apparition).toBeNull();
  });
  it("makes harmless bounded encounters without changing terrain or health", () => {
    const g=new Game(); g.start(42,{haunted:true}); g.world.data.fill(AIR); const terrain=g.world.data.slice();
    g.hauntTimer=0; stepHaunting(g,.05); expect(g.apparition?.life).toBe(6); expect(g.events).toContain("haunt:whisper");
    expect(g.p.health).toBe(100); expect(g.world.data).toEqual(terrain);
    stepHaunting(g,6.1); expect(g.apparition).toBeNull();
    for(let i=0;i<8;i++) {g.hauntTimer=0;stepHaunting(g,.05);} expect(g.ghostWhispers).toHaveLength(5);
    g.setHaunted(false); expect(g.apparition).toBeNull(); expect(g.ghostWhispers).toEqual([]);
  });
  it("preserves mode and flicker choices in backups and defaults old saves to off", () => {
    const g=new Game();g.start(42,{haunted:true});g.hauntedFlicker=false;
    const saved=snapshotGame(g), copy=new Game();restoreGame(copy,JSON.parse(JSON.stringify(saved)));
    expect(copy.haunted).toBe(true);expect(copy.hauntedFlicker).toBe(false);
    const {haunted,hauntedFlicker,...legacy}=saved;restoreGame(copy,legacy);expect(copy.haunted).toBe(false);
  });
  it("shares the host's mode and forwards follower changes", () => {
    const host=new Game();host.start(42,{haunted:true});const guest=new Game();guest.start(42);guest.netRole="follower";
    expect(applySharedState(guest,sharedState(host))).toBe(true);expect(guest.haunted).toBe(true);
    const action = vi.fn(); guest.onNetAction = action;
    expect(guest.setHaunted(false)).toBe(true); expect(action).toHaveBeenCalledWith({ type: "haunted", on: false }); expect(guest.haunted).toBe(true);
  });
  it("keeps flickering gentle and allows completely steady lights", () => {
    for(let t=0;t<100;t+=.1){expect(hauntedLight(t,true,true)).toBeGreaterThanOrEqual(.78);expect(hauntedLight(t,true,true)).toBeLessThanOrEqual(1);}
    expect(hauntedLight(4,true,false)).toBe(1);expect(hauntedLight(4,false,true)).toBe(1);
  });
});
