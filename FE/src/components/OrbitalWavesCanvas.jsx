import React, { useEffect, useRef } from 'react';

/**
 * Fondo de ondas continuas sedosas estilo menú XMB de PS3 fusionado con los
 * trazos orbitales y nodos de precisión del Libro de Marca de Higea.
 */
export default function OrbitalWavesCanvas({ opacity = 1, theme = 'dark' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    let animId = 0;
    let time = 0;

    const waves = [
      { amp: 44, freq: 0.0022, speed: 0.007, yRatio: 0.52, stroke: 2.0, alpha: 0.58, fill: true },
      { amp: 62, freq: 0.0017, speed: -0.0055, yRatio: 0.48, stroke: 1.5, alpha: 0.42, fill: true },
      { amp: 32, freq: 0.0031, speed: 0.009, yRatio: 0.56, stroke: 1.15, alpha: 0.34, fill: false },
      { amp: 52, freq: 0.0014, speed: 0.0045, yRatio: 0.44, stroke: 1.25, alpha: 0.28, fill: true },
      { amp: 24, freq: 0.0026, speed: -0.008, yRatio: 0.61, stroke: 1.0, alpha: 0.3, fill: false, dashed: true },
    ];

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const isDark = theme === 'dark';
      const primaryRgb = isDark ? '20, 184, 166' : '13, 148, 136';
      const highlightRgb = isDark ? '94, 234, 212' : '20, 184, 166';

      // 1. Trazos orbitales concéntricos del Libro de Marca (movimiento respiratorio muy sutil)
      const orbitals = [
        { cx: width * 0.26, cy: height * 0.52, radii: [52, 118, 184, 245] },
        { cx: width * 0.72, cy: height * 0.47, radii: [38, 96, 152, 210] },
      ];

      orbitals.forEach((orb, oIdx) => {
        const driftX = Math.sin(time * 0.35 + oIdx * 2) * 10;
        const driftY = Math.cos(time * 0.28 + oIdx) * 8;
        const cx = orb.cx + driftX;
        const cy = orb.cy + driftY;

        orb.radii.forEach((r, rIdx) => {
          ctx.save();
          ctx.beginPath();
          if (rIdx % 2 === 1) ctx.setLineDash([4, 6]);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${primaryRgb}, ${isDark ? 0.16 - rIdx * 0.022 : 0.22 - rIdx * 0.03})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        });

        // Eje vertical de precisión del Libro de Marca
        ctx.beginPath();
        ctx.moveTo(cx, cy - orb.radii[orb.radii.length - 1] * 0.92);
        ctx.lineTo(cx, cy + orb.radii[orb.radii.length - 1] * 0.92);
        ctx.strokeStyle = `rgba(${primaryRgb}, ${isDark ? 0.22 : 0.26})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Nodos en extremos del eje
        [cy - orb.radii[orb.radii.length - 1] * 0.92, cy + orb.radii[orb.radii.length - 1] * 0.92].forEach((ny) => {
          ctx.beginPath();
          ctx.arc(cx, ny, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${highlightRgb}, ${isDark ? 0.65 : 0.75})`;
          ctx.fill();
        });
      });

      // 2. Ondas continuas sedosas estilo PS3 XMB
      waves.forEach((w, idx) => {
        const baseY = height * w.yRatio;
        ctx.save();
        ctx.beginPath();

        const step = 12;
        for (let x = 0; x <= width + step; x += step) {
          const phase = x * w.freq + time * w.speed * 60 + idx * 1.3;
          const secondary = Math.sin(x * w.freq * 0.55 - time * w.speed * 35) * (w.amp * 0.42);
          const y = baseY + Math.sin(phase) * w.amp + secondary;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        if (w.dashed) ctx.setLineDash([5, 6]);

        const strokeGrad = ctx.createLinearGradient(0, baseY - w.amp, width, baseY + w.amp);
        strokeGrad.addColorStop(0, `rgba(${primaryRgb}, 0.05)`);
        strokeGrad.addColorStop(0.3, `rgba(${highlightRgb}, ${w.alpha})`);
        strokeGrad.addColorStop(0.7, `rgba(${primaryRgb}, ${w.alpha * 0.9})`);
        strokeGrad.addColorStop(1, `rgba(${highlightRgb}, 0.06)`);

        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = w.stroke;
        ctx.stroke();

        // Cinta translúcida suave (sello visual PS3 XMB)
        if (w.fill) {
          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.closePath();

          const ribbonGrad = ctx.createLinearGradient(0, baseY - w.amp, 0, baseY + w.amp * 2.4);
          ribbonGrad.addColorStop(0, `rgba(${highlightRgb}, ${isDark ? 0.085 : 0.065})`);
          ribbonGrad.addColorStop(0.5, `rgba(${primaryRgb}, ${isDark ? 0.035 : 0.025})`);
          ribbonGrad.addColorStop(1, `rgba(${primaryRgb}, 0)`);
          ctx.fillStyle = ribbonGrad;
          ctx.fill();
        }
        ctx.restore();

        // Nodo luminoso viajando suavemente sobre las dos ondas principales
        if (idx < 2) {
          const nodeX = ((width * (0.28 + idx * 0.36) + Math.sin(time * 0.4 + idx) * 60) % width + width) % width;
          const phase = nodeX * w.freq + time * w.speed * 60 + idx * 1.3;
          const secondary = Math.sin(nodeX * w.freq * 0.55 - time * w.speed * 35) * (w.amp * 0.42);
          const nodeY = baseY + Math.sin(phase) * w.amp + secondary;

          ctx.beginPath();
          ctx.arc(nodeX, nodeY, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${highlightRgb}, 0.2)`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(nodeX, nodeY, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${highlightRgb}, 0.92)`;
          ctx.fill();
        }
      });

      if (!prefersReducedMotion) {
        time += 0.012;
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        opacity,
        transition: 'opacity 320ms var(--ease-out-expo)',
        pointerEvents: 'none',
      }}
    />
  );
}
