import { useEffect, useRef, useState } from 'react';

interface Props {
  end: number;
  duration?: number;
  separator?: string;
}

export function AnimatedNumber({ end, duration = 1.5, separator = '' }: Props) {
  const [current, setCurrent] = useState(0);
  const frameRef = useRef<number>(0);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (end === 0) return;
    startRef.current = performance.now();
    const ms = duration * 1000;

    const tick = (now: number) => {
      const t = Math.min((now - startRef.current) / ms, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const val = Math.round(ease * end);
      setCurrent(val);
      if (t < 1) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [end, duration]);

  const formatted = separator
    ? current.toLocaleString('en-IN')
    : current.toString();

  return <>{formatted}</>;
}
