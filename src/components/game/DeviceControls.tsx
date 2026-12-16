import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Game } from '@/game/sim';
import { KEYPAD_DOOR } from '@/game/world';
import { KeyRound, X } from 'lucide-react';

type Device = { x: number; y: number; z: number; block: number; key: string };
export function DeviceControls({ game, active }: { game: Game; active: boolean }) {
  const [device, setDevice] = useState<Device | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const target = game.target;
  const block = target ? game.world.get(target.x,target.y,target.z) : 0;
  const door = game.keypadTarget();
  const aim = target ? { ...target, block, key: `${target.x},${target.y},${target.z}` } : null;
  const close = () => { setDevice(null); setPin(''); setError(''); game.clearInput(); game.paused = false; };
  const open = () => {
    if (!door || game.paused) return;
    setDevice({ ...door, block: KEYPAD_DOOR }); setPin(''); setError('');
    game.clearInput(); game.paused = true; document.exitPointerLock();
  };
  return <>
    {active && !game.paused && aim && block === KEYPAD_DOOR && <Button className="absolute right-4 top-40 z-30 bg-hud text-hud-ink" onMouseDown={(e) => e.stopPropagation()} onClick={open}><KeyRound />Keypad</Button>}
    {device && <div className="absolute inset-0 z-50 flex items-center justify-center bg-overlay/70 p-4" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
      <section role="dialog" aria-modal="true" aria-label="Keypad" className="hud-panel w-full max-w-sm space-y-4">
        <header className="flex items-center justify-between gap-2"><h2 className="font-display text-lg">Keypad</h2><Button variant="ghost" size="icon" aria-label="Close device" title="Close" onClick={close}><X /></Button></header>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (game.useKeypad(device.x,device.y,device.z,pin)) close(); else { setError('Incorrect PIN, or doorway is occupied'); setPin(''); } }}>
          <label className="block text-sm">PIN<input autoFocus aria-label="Keypad PIN" type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} required value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g,''))} className="mt-2 h-12 w-full bg-hud-track px-3 text-hud-ink" /></label>
          <Button type="submit" className="w-full">{game.world.keypadDoors.get(device.key)?.open ? 'Lock door' : 'Unlock door'}</Button>
        </form>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </section>
    </div>}
  </>;
}