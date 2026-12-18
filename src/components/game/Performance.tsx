import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";

/** Sample without React redraws; reduce pixel work only after sustained slow frames. */
export function Performance({ display, maxDpr }: { display: RefObject<HTMLElement | null>; maxDpr: number }) {
  const { gl, setDpr } = useThree();
  const sample = useRef({ seconds: 0, frames: 0, worst: 0, slow: 0, dpr: 1, calls: 0 });
  useEffect(() => {
    sample.current.dpr = Math.min(window.devicePixelRatio, maxDpr);
    setDpr(sample.current.dpr);
    const auto = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => { gl.info.autoReset = auto; };
  }, [gl, setDpr, maxDpr]);
  useFrame((_, dt) => {
    const s = sample.current;
    s.calls = gl.info.render.calls; gl.info.reset();
    if (document.hidden) { s.seconds = 0; s.frames = 0; s.slow = 0; return; }
    s.seconds += dt; s.frames++; s.worst = Math.max(s.worst, dt * 1000);
    if (s.seconds < 1) return;
    const mean = s.seconds * 1000 / s.frames;
    s.slow = mean > 28 ? s.slow + s.seconds : 0;
    if (s.slow >= 5 && s.dpr > .75) {
      s.dpr = Math.max(.75, s.dpr * .85); setDpr(s.dpr); s.slow = 0;
    }
    if (display.current) display.current.textContent = `frame ${mean.toFixed(1)} ms, worst ${s.worst.toFixed(0)} ms, ${s.calls} draw calls, resolution ${s.dpr.toFixed(2)}×`;
    s.seconds = 0; s.frames = 0; s.worst = 0;
  });
  return null;
}
