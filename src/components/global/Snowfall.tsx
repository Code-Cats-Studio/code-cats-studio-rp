import { useMemo } from 'react';
import '../../styles/snow.css';

const FLAKES = 45;

// Nieve navideña decorativa y eterna: copos CSS que caen en bucle sobre toda la página.
export default function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKES }, (_, i) => {
        const size = 4 + Math.random() * 8;
        return {
          id: i,
          left: `${Math.random() * 100}%`,
          size: `${size.toFixed(1)}px`,
          opacity: (0.45 + Math.random() * 0.5).toFixed(2),
          fall: `${(9 + Math.random() * 11).toFixed(1)}s`,
          sway: `${(3 + Math.random() * 4).toFixed(1)}s`,
          delay: `-${(Math.random() * 20).toFixed(1)}s`,
          drift: `${(Math.random() * 40 - 20).toFixed(0)}px`,
        };
      }),
    [],
  );

  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="snow__flake"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.fall}, ${f.sway}`,
            animationDelay: `${f.delay}, ${f.delay}`,
            ['--drift' as string]: f.drift,
          }}
        />
      ))}
    </div>
  );
}
