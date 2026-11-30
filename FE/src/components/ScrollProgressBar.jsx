import React, { useEffect, useState } from 'react';

/**
 * Línea sutil de progreso de lectura fija en la parte superior una vez terminada la intro 3D.
 */
export default function ScrollProgressBar({ visible = false }) {
  const [ratio, setRatio] = useState(0);

  useEffect(() => {
    if (!visible) return undefined;
    let raf = 0;

    const update = () => {
      raf = 0;
      const docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      setRatio(Math.min(1, Math.max(0, window.scrollY / docHeight)));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [visible]);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '3px',
        zIndex: 60,
        pointerEvents: 'none',
        opacity: visible ? 1 : 0,
        transition: 'opacity 300ms ease',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 55%, #5EEAD4 100%)',
          transformOrigin: 'left center',
          transform: `scaleX(${ratio})`,
          transition: 'transform 80ms linear',
        }}
      />
    </div>
  );
}
