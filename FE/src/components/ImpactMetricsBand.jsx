import React, { useEffect, useRef, useState } from 'react';
import { Activity, Building2, Clock, ShieldCheck } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

/**
 * Fondo cinematográfico animado estilo video corporativo en duotono oficial Higea
 * (#0F172A -> #14B8A6): halos volumétricos fluidos, bokeh clínico y pulso de escaneo.
 */
function AmbientClinicalVideoBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let isVisible = true;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || 480;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    // Partículas bokeh suaves (estética de video macro clínico desenfocado)
    const bokeh = Array.from({ length: 26 }, (_, i) => ({
      x: (i * 97) % 100 / 100,
      y: (i * 53) % 100 / 100,
      r: 18 + (i % 5) * 14,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.00018 + (i % 4) * 0.00008)),
      vy: -0.00012 - (i % 3) * 0.00007,
      alpha: 0.04 + (i % 4) * 0.025,
    }));

    let t = 0;
    let animId = 0;

    const draw = () => {
      animId = window.requestAnimationFrame(draw);
      if (!isVisible) return;

      ctx.clearRect(0, 0, width, height);

      // 1. Haces volumétricos fluidos en duotono (#0F172A -> #0D9488 -> #14B8A6)
      const blobs = [
        { x: width * (0.24 + Math.sin(t * 0.35) * 0.12), y: height * (0.35 + Math.cos(t * 0.28) * 0.14), r: width * 0.38, c: 'rgba(13, 148, 136, 0.32)' },
        { x: width * (0.76 + Math.cos(t * 0.3) * 0.12), y: height * (0.62 + Math.sin(t * 0.25) * 0.14), r: width * 0.34, c: 'rgba(20, 184, 166, 0.24)' },
        { x: width * (0.52 + Math.sin(t * 0.22 + 1.5) * 0.18), y: height * 0.48, r: width * 0.26, c: 'rgba(94, 234, 212, 0.12)' },
      ];

      blobs.forEach((b) => {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, b.c);
        g.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      });

      // 2. Línea horizontal de escaneo radiológico recorriendo suavemente la escena
      const scanX = ((t * 95) % (width + 260)) - 130;
      const scanGrad = ctx.createLinearGradient(scanX - 110, 0, scanX + 110, 0);
      scanGrad.addColorStop(0, 'rgba(94, 234, 212, 0)');
      scanGrad.addColorStop(0.5, 'rgba(94, 234, 212, 0.14)');
      scanGrad.addColorStop(1, 'rgba(94, 234, 212, 0)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(scanX - 110, 0, 220, height);

      // 3. Partículas bokeh flotantes
      bokeh.forEach((p) => {
        if (!prefersReduced) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const g = ctx.createRadialGradient(px, py, 0, px, py, p.r);
        g.addColorStop(0, `rgba(153, 246, 228, ${p.alpha})`);
        g.addColorStop(1, 'rgba(20, 184, 166, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 4. Retícula médica ultra sutil
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
      ctx.lineWidth = 1;
      const grid = 64;
      for (let x = 0; x < width; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      if (!prefersReduced) t += 0.016;
    };

    draw();

    return () => {
      window.cancelAnimationFrame(animId);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}

function AnimatedStat({ target, prefix = '', suffix = '', decimals = 0, start }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!start) return undefined;
    let raf = 0;
    const duration = 1200;
    const t0 = performance.now();

    const step = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(target * eased);
      if (p < 1) raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [start, target]);

  const formatted =
    decimals > 0
      ? val.toFixed(decimals)
      : Math.round(val).toLocaleString('es-CR');

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

const METRICS = [
  { icon: Clock, target: 68, prefix: '-', suffix: '%', decimals: 0, label: 'Reducción en tiempo de redacción y entrega de reportes clínicos' },
  { icon: Activity, target: 54, prefix: '-', suffix: '%', decimals: 0, label: 'Menos llamadas repetitivas en recepción sobre recetas y resultados' },
  { icon: ShieldCheck, target: 100, prefix: '', suffix: '%', decimals: 0, label: 'Estudios validados con firma médica antes de llegar al paciente' },
  { icon: Building2, target: 42, prefix: '+', suffix: '', decimals: 0, label: 'Clínicas y centros de diagnóstico conectados en Costa Rica' },
];

export default function ImpactMetricsBand() {
  const sectionRef = useRef(null);
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setTriggered(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      style={{
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#0F172A',
        color: '#F8FAFC',
        paddingBlock: 'clamp(4.5rem, 9vw, 6.75rem)',
      }}
    >
      {/* Fondo animado tipo video cinematográfico duotono */}
      <AmbientClinicalVideoBackdrop />

      <div className="higea-container" style={{ position: 'relative', zIndex: 2 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '1.5rem',
            marginBottom: '3.25rem',
          }}
        >
          <RevealOnScroll direction="left">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.73rem',
                fontWeight: 600,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: '#5EEAD4',
                marginBottom: '0.75rem',
              }}
            >
              <span
                style={{
                  position: 'relative',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#14B8A6',
                  display: 'inline-block',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    inset: '-4px',
                    borderRadius: '50%',
                    border: '1.5px solid #5EEAD4',
                    animation: 'higea-pulse-ring 2s ease-out infinite',
                  }}
                />
              </span>
              Impacto Real en tu Clínica
            </span>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.9rem, 4vw, 2.85rem)',
                lineHeight: 1.15,
                maxWidth: '620px',
                color: '#FFFFFF',
              }}
            >
              Resultados medibles desde las primeras semanas de implementación.
            </h2>
          </RevealOnScroll>

          <RevealOnScroll direction="right" delay={80}>
            <p
              style={{
                margin: 0,
                maxWidth: '380px',
                fontSize: '0.94rem',
                color: 'rgba(248, 250, 252, 0.72)',
                lineHeight: 1.65,
              }}
            >
              Más capacidad de atención sin ampliar nómina administrativa y mayor satisfacción de tus
              pacientes desde su primera consulta.
            </p>
          </RevealOnScroll>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {METRICS.map((m, idx) => {
            const Icon = m.icon;
            return (
              <RevealOnScroll key={m.label} delay={idx * 70} direction="up">
                <div
                  style={{
                    padding: '1.75rem',
                    borderRadius: '20px',
                    backgroundColor: 'rgba(15, 23, 42, 0.62)',
                    backdropFilter: 'blur(14px)',
                    WebkitBackdropFilter: 'blur(14px)',
                    border: '1px solid rgba(94, 234, 212, 0.14)',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem',
                  }}
                >
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '11px',
                      backgroundColor: 'rgba(20, 184, 166, 0.16)',
                      color: '#5EEAD4',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={18} />
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 300,
                      fontSize: 'clamp(1.85rem, 3.2vw, 2.55rem)',
                      color: '#FFFFFF',
                      letterSpacing: '-0.02em',
                      lineHeight: 1.05,
                    }}
                  >
                    <AnimatedStat
                      target={m.target}
                      prefix={m.prefix}
                      suffix={m.suffix}
                      decimals={m.decimals}
                      start={triggered}
                    />
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'rgba(248, 250, 252, 0.68)', lineHeight: 1.5 }}>
                    {m.label}
                  </p>
                </div>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
