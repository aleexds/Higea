import React, { useEffect, useRef, useState } from 'react';

/**
 * Revelación GPU-composited (transform + opacity) con soporte multi-direccional:
 * direction: 'up' | 'left' | 'right' | 'scale'
 */
export default function RevealOnScroll({
  children,
  delay = 0,
  direction = 'up',
  distance = 26,
  className = '',
  style = {},
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const getHiddenTransform = () => {
    if (direction === 'left') return `translate3d(-${distance}px, 0, 0)`;
    if (direction === 'right') return `translate3d(${distance}px, 0, 0)`;
    if (direction === 'scale') return 'scale(0.95)';
    return `translate3d(0, ${distance}px, 0)`;
  };

  return (
    <div
      ref={ref}
      className={className}
      style={{
        ...style,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0) scale(1)' : getHiddenTransform(),
        transition: `opacity 460ms var(--ease-out-expo) ${delay}ms, transform 540ms var(--ease-out-expo) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}
