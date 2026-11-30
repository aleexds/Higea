import { useRef, useState } from 'react';

/**
 * Tarjeta interactiva con perspectiva 3D muy sutil (±4.5°) y reflejo especular suave
 * únicamente en dispositivos con puntero fino (evita sticky hover en pantallas táctiles).
 */
export default function TiltCard3D({ children, style = {}, className = '', dark = false }) {
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handlePointerMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const ry = (px - 0.5) * 8.5;
    const rx = (0.5 - py) * 8.5;

    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt((prev) => ({ ...prev, rx: 0, ry: 0, active: false }));
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(0, ${tilt.active ? -3 : 0}px, 0)`,
        transition: tilt.active
          ? 'transform 120ms ease-out, box-shadow 220ms var(--ease-out-expo), border-color 220ms var(--ease-out-expo)'
          : 'transform 380ms var(--ease-out-expo), box-shadow 260ms var(--ease-out-expo), border-color 260ms var(--ease-out-expo)',
        ...style,
      }}
    >
      {/* Brillo especular suave que acompaña al cursor */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: tilt.active ? 1 : 0,
          transition: 'opacity 240ms var(--ease-out-expo)',
          background: dark
            ? `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(94, 234, 212, 0.14), transparent 72%)`
            : `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(20, 184, 166, 0.11), transparent 72%)`,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>{children}</div>
    </div>
  );
}
