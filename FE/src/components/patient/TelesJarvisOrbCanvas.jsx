import React, { useEffect, useRef } from 'react';

// Puntos precalculados de una esfera geodésica Fibonacci para el núcleo estilo Jarvis
const CORE_POINTS = (() => {
  const pts = [];
  const N = 135;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i += 1) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
  }
  return pts;
})();

/**
 * Esfera holográfica orgánica estilo Jarvis para Teles (Higea):
 * - Movimiento lento y fluido en reposo/escucha
 * - Pulso armónico mientras piensa/consulta
 * - Se expande suavemente y ondula con energía orgánica al hablar
 */
export default function TelesJarvisOrbCanvas({
  state = 'idle', // 'idle' | 'listening' | 'thinking' | 'speaking'
  audioLevel = 0,
  size = 248,
  onClick,
}) {
  const canvasRef = useRef(null);
  const liveRef = useRef({ state, audioLevel });
  liveRef.current = { state, audioLevel };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let smoothScale = 1.0;
    let smoothEnergy = 0.15;
    let smoothRot = 0;
    const startMs = performance.now();

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      const t = (performance.now() - startMs) * 0.001;
      const { state: st, audioLevel: lvl } = liveRef.current;

      // Escala y energía suaves según estado (se hace más grande al hablar!)
      let targetScale = 0.88;
      let targetEnergy = 0.14;
      let rotSpeed = 0.0045;

      if (st === 'listening') {
        targetScale = 0.94 + Math.min(0.14, lvl * 0.22);
        targetEnergy = 0.24 + Math.min(0.55, lvl * 0.95);
        rotSpeed = 0.0065;
      } else if (st === 'thinking') {
        targetScale = 0.96 + Math.sin(t * 2.6) * 0.035;
        targetEnergy = 0.42 + Math.sin(t * 3.2) * 0.12;
        rotSpeed = 0.011;
      } else if (st === 'speaking') {
        // Cadencia orgánica de habla: se expande claramente y respira con la voz
        const speechCadence =
          0.5 +
          0.28 * Math.sin(t * 6.4) +
          0.16 * Math.sin(t * 11.2 + 1.1) +
          0.1 * Math.cos(t * 3.8);
        targetScale = 1.12 + speechCadence * 0.11;
        targetEnergy = 0.58 + speechCadence * 0.36;
        rotSpeed = 0.009;
      }

      smoothScale += (targetScale - smoothScale) * 0.075;
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.09;
      smoothRot += rotSpeed;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.34 * smoothScale;

      // 1. Halo volumétrico suave sobre fondo blanco Higea
      const glow = ctx.createRadialGradient(cx, cy, baseR * 0.1, cx, cy, baseR * 1.46);
      glow.addColorStop(0, `rgba(20, 184, 166, ${0.22 + smoothEnergy * 0.16})`);
      glow.addColorStop(0.5, `rgba(13, 148, 136, ${0.1 + smoothEnergy * 0.08})`);
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.46, 0, Math.PI * 2);
      ctx.fill();

      // 2. Capas orgánicas exteriores ondulantes (efecto Jarvis nítido sobre blanco)
      const waveLayers = 4;
      for (let layer = 0; layer < waveLayers; layer += 1) {
        const layerRatio = layer / waveLayers;
        const ringR = baseR * (0.94 + layerRatio * 0.13);
        const amp = baseR * (0.045 + smoothEnergy * 0.085) * (1 + layerRatio * 0.25);
        const speed = 0.55 + layer * 0.22;
        const phaseShift = layer * 1.7;

        ctx.beginPath();
        const steps = 128;
        for (let i = 0; i <= steps; i += 1) {
          const a = (i / steps) * Math.PI * 2;
          const n1 = Math.sin(a * 4 + t * speed + phaseShift);
          const n2 = Math.cos(a * 7 - t * (speed * 1.35) + phaseShift * 1.4) * 0.55;
          const n3 = Math.sin(a * 11 + t * (speed * 0.7) - phaseShift) * 0.28;
          const r = ringR + (n1 + n2 + n3) * amp;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        const alpha = (0.42 + smoothEnergy * 0.36) * (1 - layerRatio * 0.34);
        ctx.strokeStyle =
          layer === 0
            ? `rgba(13, 148, 136, ${Math.min(0.95, alpha + 0.22)})`
            : layer === 1
              ? `rgba(15, 118, 110, ${alpha})`
              : `rgba(20, 184, 166, ${alpha * 0.85})`;
        ctx.lineWidth = layer === 0 ? 2.1 : 1.35;
        ctx.stroke();

        if (layer === 1) {
          ctx.fillStyle = `rgba(13, 148, 136, ${0.06 + smoothEnergy * 0.06})`;
          ctx.fill();
        }
      }

      // 3. Partículas flotantes suaves siguiendo la cresta exterior
      const pCount = 56;
      for (let i = 0; i < pCount; i += 1) {
        const a = (i / pCount) * Math.PI * 2 + t * 0.16 * (i % 2 === 0 ? 1 : -0.7);
        const wobble = Math.sin(a * 5 + t * 1.1 + i) * baseR * (0.06 + smoothEnergy * 0.06);
        const pr = baseR * (0.98 + (i % 3) * 0.055) + wobble;
        const px = cx + Math.cos(a) * pr;
        const py = cy + Math.sin(a) * pr;
        const pAlpha = 0.28 + 0.52 * Math.abs(Math.sin(t * 1.4 + i));
        ctx.fillStyle = `rgba(13, 148, 136, ${pAlpha})`;
        ctx.beginPath();
        ctx.arc(px, py, i % 4 === 0 ? 1.8 : 1.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Anillo interior festoneado estilo iris holográfico
      const irisR = baseR * 0.62;
      ctx.beginPath();
      const lobes = 16;
      for (let i = 0; i <= 120; i += 1) {
        const a = (i / 120) * Math.PI * 2 - smoothRot * 0.5;
        const r = irisR + Math.abs(Math.sin(a * (lobes / 2))) * (baseR * 0.048);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(13, 148, 136, ${0.34 + smoothEnergy * 0.26})`;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // Aro circular fino alrededor del núcleo
      const coreR = baseR * 0.44;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.06, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(15, 118, 110, ${0.46 + smoothEnergy * 0.3})`;
      ctx.lineWidth = 1.45;
      ctx.stroke();

      // 5. Núcleo geodésico 3D rotando lentamente (puntos proyectados)
      const cosY = Math.cos(smoothRot);
      const sinY = Math.sin(smoothRot);
      const cosX = Math.cos(smoothRot * 0.42);
      const sinX = Math.sin(smoothRot * 0.42);

      CORE_POINTS.forEach((pt) => {
        const x1 = pt.x * cosY - pt.z * sinY;
        const z1 = pt.x * sinY + pt.z * cosY;
        const y2 = pt.y * cosX - z1 * sinX;
        const z2 = pt.y * sinX + z1 * cosX;

        const depth = (z2 + 1) * 0.5;
        const sx = cx + x1 * coreR;
        const sy = cy + y2 * coreR;
        const dotSize = 0.85 + depth * 1.3;
        const alpha = 0.2 + depth * (0.62 + smoothEnergy * 0.25);

        ctx.fillStyle = `rgba(15, 118, 110, ${Math.min(0.96, alpha)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Orbe holográfico de Teles"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        padding: 0,
        border: 'none',
        background: 'transparent',
        borderRadius: '999px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <canvas ref={canvasRef} style={{ width: `${size}px`, height: `${size}px`, display: 'block' }} />
    </button>
  );
}
