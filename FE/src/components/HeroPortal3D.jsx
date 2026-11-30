import { useCallback, useEffect, useRef, useState } from 'react';
import GlassHeadScene from './GlassHeadScene';
import OrbitalWavesCanvas from './OrbitalWavesCanvas';
import InsideBrandReveal from './InsideBrandReveal';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Intro 3D completamente automática (sin necesidad de scroll):
 * 1. Al cargar el modelo humanoide 3D, inicia mirando al frente y gira suavemente 180°.
 * 2. Entra en 3D por la nuca revelando el cerebro y su red sináptica.
 * 3. Muestra únicamente HIGEA y luego el eslogan sobre las ondas estilo PS3.
 * 4. Se desvanece suavemente dejando al usuario directamente en la landing page + Navbar.
 */
export default function HeroPortal3D({ onComplete }) {
  const progressRef = useRef(0);
  const [modelReady, setModelReady] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [unmounted, setUnmounted] = useState(false);
  const [uiState, setUiState] = useState({
    darkBlend: 0,
    titleProgress: 0,
    sloganProgress: 0,
  });

  const finishIntro = useCallback(() => {
    setExiting((alreadyExiting) => {
      if (alreadyExiting) return true;
      if (typeof onComplete === 'function') onComplete();
      window.setTimeout(() => setUnmounted(true), 1620);
      return true;
    });
  }, [onComplete]);

  // Respetar prefers-reduced-motion: ir directo a la landing sin bloquear
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      if (typeof onComplete === 'function') onComplete();
      setUnmounted(true);
    }
  }, [onComplete]);

  // Bloquear scroll solo durante la intro automática y asegurar inicio arriba (y = 0)
  useEffect(() => {
    if (unmounted) return undefined;
    window.scrollTo(0, 0);
    const prevOverflow = document.body.style.overflow;
    if (!exiting) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = prevOverflow || '';
    }
    return () => {
      document.body.style.overflow = prevOverflow || '';
    };
  }, [exiting, unmounted]);

  // Seguridad: si el modelo tardara demasiado en cargar, arrancar igualmente tras 1.2s
  useEffect(() => {
    if (modelReady || unmounted) return undefined;
    const fallbackTimer = window.setTimeout(() => setModelReady(true), 1200);
    return () => window.clearTimeout(fallbackTimer);
  }, [modelReady, unmounted]);

  // Línea de tiempo automática (duración total ~7.4s con ritmo pausado y cinematográfico)
  useEffect(() => {
    if (!modelReady || exiting || unmounted) return undefined;

    const HOLD_FRONT_MS = 750;     // Breve pausa viendo al frente (con parpadeo)
    const MOTION_MS = 6800;        // Giro 180° -> Entrada al cerebro -> HIGEA -> Eslogan
    const HOLD_TITLE_MS = 2600;    // Pausa cómoda apreciando HIGEA + eslogan + ondas PS3
    const TOTAL_MS = HOLD_FRONT_MS + MOTION_MS + HOLD_TITLE_MS;

    let animId = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;

      if (elapsed >= TOTAL_MS) {
        progressRef.current = 1;
        finishIntro();
        return;
      }

      const p = clamp((elapsed - HOLD_FRONT_MS) / MOTION_MS, 0, 1);
      progressRef.current = p;

      const darkBlend = clamp((p - 0.42) / 0.24, 0, 1);
      const titleProgress = clamp((p - 0.76) / 0.12, 0, 1);
      const sloganProgress = clamp((p - 0.88) / 0.1, 0, 1);

      setUiState({ darkBlend, titleProgress, sloganProgress });
      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, [modelReady, exiting, unmounted, finishIntro]);

  if (unmounted) return null;

  const { darkBlend, titleProgress, sloganProgress } = uiState;
  const shadowOpacity = clamp(1 - darkBlend * 1.4, 0, 1);
  const ps3WavesOpacity = clamp(0.56 + darkBlend * 0.44, 0.56, 1);

  return (
    <div
      role="region"
      aria-label="Introducción 3D de Higea"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        height: '100dvh',
        width: '100%',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#DCE6EC',
        transform: exiting ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 0, 0)',
        pointerEvents: exiting ? 'none' : 'auto',
        boxShadow: exiting ? '0 24px 60px rgba(15, 23, 42, 0.28)' : 'none',
        transition: 'transform 1550ms cubic-bezier(0.65, 0, 0.25, 1)',
      }}
    >
      {/* Fondo de estudio fotográfico suave */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 68% 64% at 50% 44%, #f2f7f9 0%, #dee9ef 54%, #c0d1dc 100%)',
        }}
      />

      {/* Halo sutil detrás de la cabeza */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: 'min(520px, 76vw)',
          height: 'min(520px, 76vw)',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(13, 148, 136, 0.16) 0%, rgba(15, 23, 42, 0.05) 48%, transparent 72%)',
          filter: 'blur(26px)',
          opacity: shadowOpacity,
          pointerEvents: 'none',
        }}
      />

      {/* Sombra de contacto bajo la base del cuello */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: '14vh',
          width: 'min(210px, 36vw)',
          height: '26px',
          borderRadius: '50%',
          background:
            'radial-gradient(ellipse at center, rgba(15, 23, 42, 0.22) 0%, transparent 72%)',
          filter: 'blur(10px)',
          opacity: shadowOpacity,
          pointerEvents: 'none',
        }}
      />

      {/* Espacio interior oscuro (#0F172A) donde viven el cerebro y las ondas PS3 */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 48%, #0f3038 0%, #0f172a 58%, #060b16 100%)',
          opacity: darkBlend,
        }}
      />

      {/* Ondas sedosas estilo menú inicial de PS3 + trazos orbitales del Libro de Marca */}
      <OrbitalWavesCanvas
        opacity={ps3WavesOpacity}
        theme={darkBlend > 0.45 ? 'dark' : 'light'}
      />

      {/* Cabeza humana cristalina 3D + cerebro neural interior */}
      <GlassHeadScene
        progressRef={progressRef}
        onModelReady={() => setModelReady(true)}
      />

      {/* Pantalla interior pura: únicamente HIGEA y un poco después el eslogan */}
      <InsideBrandReveal titleProgress={titleProgress} sloganProgress={sloganProgress} />

      {/* Botón discreto de omitir en esquina inferior derecha (desaparece durante el título) */}
      <button
        type="button"
        onClick={finishIntro}
        style={{
          position: 'absolute',
          right: 'clamp(1.25rem, 3vw, 2.25rem)',
          bottom: 'clamp(1.25rem, 3vw, 2rem)',
          zIndex: 30,
          padding: '0.45rem 0.9rem',
          borderRadius: '999px',
          border:
            darkBlend > 0.5
              ? '1px solid rgba(248, 250, 252, 0.18)'
              : '1px solid rgba(15, 23, 42, 0.12)',
          backgroundColor:
            darkBlend > 0.5
              ? 'rgba(15, 23, 42, 0.35)'
              : 'rgba(255, 255, 255, 0.45)',
          backdropFilter: 'blur(8px)',
          color: darkBlend > 0.5 ? 'rgba(248, 250, 252, 0.68)' : 'rgba(15, 23, 42, 0.55)',
          fontSize: '0.74rem',
          fontWeight: 500,
          letterSpacing: '0.06em',
          opacity: titleProgress > 0.2 ? 0 : 0.85,
          pointerEvents: titleProgress > 0.2 ? 'none' : 'auto',
          transition: 'opacity 260ms var(--ease-out-expo)',
        }}
      >
        Omitir
      </button>
    </div>
  );
}
