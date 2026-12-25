import { useEffect, useRef } from 'react';
import { init3DCharacter } from './lib/emeraldDice.js';

export function DiceStage({ pulse, onBurst }: { pulse: number; onBurst?: (strong: boolean) => void }) {
  const stageRef = useRef<HTMLElement | null>(null);
  const apiRef = useRef<{ triggerMicroPulse: (strong?: boolean) => void; dispose: () => void } | null>(null);
  const lastPulse = useRef(pulse);
  const burstRef = useRef(onBurst);
  burstRef.current = onBurst;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return undefined;
    let disposed = false;

    (async () => {
      try {
        const THREE = await import(/* @vite-ignore */ 'https://esm.sh/three@0.160.0');
        if (disposed || !stageRef.current) return;
        apiRef.current = init3DCharacter(THREE, stageRef.current, {
          onPulse: (strong: boolean) => burstRef.current?.(strong),
        });
      } catch {
        if (!disposed && stageRef.current) stageRef.current.dataset.dice = 'unavailable';
      }
    })();

    return () => {
      disposed = true;
      apiRef.current?.dispose();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (pulse === lastPulse.current) return;
    lastPulse.current = pulse;
    apiRef.current?.triggerMicroPulse(true);
  }, [pulse]);

  return <section ref={stageRef} id="character-stage" className="character-stage" aria-hidden="true" />;
}
