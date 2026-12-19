import { useEffect, useRef } from 'react';

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  warmTint: boolean;
}

export function SnowfallCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(150, Math.max(75, Math.floor((width * height) / 14500)));

    const makeFlake = (randomY: boolean): Flake => {
      const depth = Math.random(); // 0 = distant tiny, 1 = close soft bokeh
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10 - Math.random() * 40,
        r: 0.9 + depth * 2.8,
        vy: 0.35 + depth * 1.15,
        vx: -0.15 + Math.random() * 0.45,
        swayAmp: 0.25 + depth * 0.65,
        swayFreq: 0.006 + Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.24 + depth * 0.58,
        warmTint: Math.random() < 0.16, // subtle golden moonlight flakes
      };
    };

    const flakes: Flake[] = Array.from({ length: count }, () => makeFlake(true));

    let tick = 0;
    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp;

        if (f.y > height + 12) {
          flakes[i] = makeFlake(false);
          continue;
        }
        if (f.x > width + 12) f.x = -12;
        if (f.x < -12) f.x = width + 12;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        if (f.warmTint) {
          ctx.fillStyle = `rgba(255, 241, 210, ${f.alpha})`;
        } else {
          ctx.fillStyle = `rgba(232, 242, 255, ${f.alpha})`;
        }
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[1] pointer-events-none"
    />
  );
}
