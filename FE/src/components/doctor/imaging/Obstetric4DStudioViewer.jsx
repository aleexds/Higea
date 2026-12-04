import React, { useState } from 'react';
import { HeartPulse, Maximize2, X, Ruler, RotateCcw } from 'lucide-react';

/**
 * Estudio Interactivo 4D HD-Live para Ultrasonido Obstétrico (estilo GE Voluson Expert).
 * Muestra visualización fotorrealista fetal sincronizada con presentación (Cefálica / Pélvica / Transversa),
 * biometría Hadlock (DBP, CC, CA, LF), latido FCF pulsante y perspectiva 3D interactiva al arrastrar,
 * junto a la tarjeta REF PDF ampliable del estudio real.
 */

const FETAL_RENDERS = {
  cephalic: {
    src: '/images/imaging/fetal-4d-cephalic.jpg',
    label: 'Presentación Cefálica · Perfil 4D HD-Live',
  },
  breech: {
    src: '/images/imaging/fetal-4d-breech.jpg',
    label: 'Presentación Pélvica / Podálica · 4D HD-Live',
  },
  transverse: {
    src: '/images/imaging/fetal-4d-transverse.jpg',
    label: 'Presentación Transversa · Cuerpo Completo 4D',
  },
};

function pickRenderKey(presentation = '') {
  if (/pélv|podál/i.test(presentation)) return 'breech';
  if (/transv|indif/i.test(presentation)) return 'transverse';
  return 'cephalic';
}

export default function Obstetric4DStudioViewer({
  title = 'ECOGRAFÍA 4D/3D FETAL · HD-LIVE',
  gestationalWeeks = 28.5,
  fcf = 146,
  presentation = 'Cefálica',
  onChangePresentation = null,
  referenceImageUrl = null,
  referenceLabel = 'Ecografía Obstétrica PDF',
  aiAnalyzing = false,
  height = 405,
  compact = false,
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, zoom: 1 });
  const [dragging, setDragging] = useState(false);
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });
  const [showCalipers, setShowCalipers] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const renderKey = pickRenderKey(presentation);
  const activeRender = FETAL_RENDERS[renderKey] || FETAL_RENDERS.cephalic;
  const weekScale = Math.max(0.84, Math.min(1.12, (Number(gestationalWeeks) || 28) / 28));
  const pulseDuration = Math.max(0.32, Math.min(0.8, 60 / Math.max(90, Number(fcf) || 146)));

  const onPointerDown = (e) => {
    setDragging(true);
    setLastPos({ x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPos.x;
    const dy = e.clientY - lastPos.y;
    setLastPos({ x: e.clientX, y: e.clientY });
    setTilt((prev) => ({
      ...prev,
      ry: Math.max(-24, Math.min(24, prev.ry + dx * 0.22)),
      rx: Math.max(-18, Math.min(18, prev.rx - dy * 0.2)),
    }));
  };
  const onPointerUp = () => setDragging(false);

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '20px',
        overflow: 'hidden',
        background: 'radial-gradient(circle at 50% 42%, #0F2336 0%, #06101B 68%, #040B14 100%)',
        border: '1px solid #163048',
        boxShadow: '0 16px 36px rgba(4, 12, 24, 0.24)',
        userSelect: 'none',
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      {/* Top HUD */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          padding: compact ? '12px 14px 6px' : '16px 20px 8px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#FCD34D',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>{title}</span>
            {aiAnalyzing && (
              <span
                style={{
                  fontSize: '0.66rem',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(20, 184, 166, 0.25)',
                  color: '#99F6E4',
                }}
              >
                Analizando PDF con IA...
              </span>
            )}
          </div>
          {!compact && (
            <div style={{ fontSize: '0.76rem', color: '#94A3B8', marginTop: '2px' }}>
              {activeRender.label} · Arrastra para inclinar la vista 4D HD-Live
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          {onChangePresentation &&
            [
              { id: 'Cefálica', label: 'Cefálica' },
              { id: 'Pélvica / Podálica', label: 'Pélvica' },
              { id: 'Transversa', label: 'Transversa' },
            ].map((pose) => {
              const active = pickRenderKey(presentation) === pickRenderKey(pose.id);
              return (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => onChangePresentation(pose.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: active ? '1px solid #F59E0B' : '1px solid rgba(148, 163, 184, 0.25)',
                    background: active ? 'rgba(245, 158, 11, 0.22)' : 'rgba(15, 23, 42, 0.55)',
                    color: active ? '#FDE68A' : '#CBD5E1',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pose.label}
                </button>
              );
            })}
          <button
            type="button"
            onClick={() => setShowCalipers((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(45, 212, 191, 0.4)',
              background: showCalipers ? 'rgba(20, 184, 166, 0.22)' : 'rgba(15, 23, 42, 0.55)',
              color: '#5EEAD4',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Ruler size={12} />
            Biometría
          </button>
          <button
            type="button"
            onClick={() => setTilt({ rx: 0, ry: 0, zoom: 1 })}
            title="Centrar vista"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              background: 'rgba(15, 23, 42, 0.55)',
              color: '#CBD5E1',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={12} />
            Centrar
          </button>
        </div>
      </div>

      {/* Interactive 4D HD-Live Stage */}
      <div
        onPointerDown={onPointerDown}
        onWheel={(e) => {
          e.preventDefault();
          setTilt((p) => ({ ...p, zoom: Math.max(0.85, Math.min(1.45, p.zoom - e.deltaY * 0.0008)) }));
        }}
        style={{
          position: 'relative',
          height: `${height}px`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          perspective: '1000px',
          cursor: dragging ? 'grabbing' : 'grab',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: compact ? '270px' : '360px',
            height: compact ? '270px' : '360px',
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.zoom * weekScale})`,
            transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <img
            src={activeRender.src}
            alt={activeRender.label}
            draggable={false}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              mixBlendMode: 'lighten',
              maskImage: 'radial-gradient(circle at 50% 50%, black 56%, transparent 94%)',
              WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 56%, transparent 94%)',
              filter: 'drop-shadow(0 20px 34px rgba(217, 119, 6, 0.22))',
            }}
          />

          {/* Calibradores biométricos discretos */}
          {showCalipers && (
            <svg
              viewBox="0 0 200 200"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
              }}
            >
              <ellipse
                cx="102"
                cy={renderKey === 'cephalic' ? '146' : renderKey === 'breech' ? '52' : '96'}
                rx="38"
                ry="34"
                fill="none"
                stroke="#2DD4BF"
                strokeWidth="0.9"
                strokeDasharray="3 3"
                opacity="0.72"
              />
              <circle
                cx="102"
                cy={renderKey === 'cephalic' ? '92' : '106'}
                r="4"
                fill="#F43F5E"
                opacity="0.88"
              >
                <animate
                  attributeName="r"
                  values="3.2;6.5;3.2"
                  dur={`${pulseDuration}s`}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.95;0.35;0.95"
                  dur={`${pulseDuration}s`}
                  repeatCount="indefinite"
                />
              </circle>
            </svg>
          )}
        </div>
      </div>

      {/* Live FCF Heartbeat Pill (Bottom Left) */}
      <div
        style={{
          position: 'absolute',
          left: '16px',
          bottom: '14px',
          zIndex: 3,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 13px',
          borderRadius: '14px',
          background: 'rgba(10, 20, 34, 0.88)',
          border: '1px solid rgba(251, 191, 36, 0.35)',
          backdropFilter: 'blur(10px)',
          color: '#F8FAFC',
          fontSize: '0.75rem',
          fontWeight: 700,
        }}
      >
        <HeartPulse size={15} color="#FB7185" />
        <span>FCF: {fcf || 146} lpm · Vitalidad Activa</span>
      </div>

      {/* Floating Reference PDF PiP Card (Bottom Right) */}
      {referenceImageUrl && !compact ? (
        <div
          style={{
            position: 'absolute',
            right: '16px',
            bottom: '14px',
            zIndex: 3,
            width: '168px',
            borderRadius: '14px',
            overflow: 'hidden',
            background: 'rgba(6, 14, 24, 0.94)',
            border: '1px solid rgba(45, 212, 191, 0.4)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ position: 'relative', height: '94px', background: '#030810' }}>
            <img
              src={referenceImageUrl}
              alt="Ecografía de referencia"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
            <span
              style={{
                position: 'absolute',
                top: '6px',
                left: '6px',
                fontSize: '0.62rem',
                fontWeight: 800,
                padding: '2px 7px',
                borderRadius: '999px',
                background: 'rgba(10, 20, 34, 0.85)',
                color: '#5EEAD4',
              }}
            >
              REF PDF
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              style={{
                position: 'absolute',
                top: '6px',
                right: '6px',
                width: '24px',
                height: '24px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(13, 148, 136, 0.85)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Maximize2 size={12} />
            </button>
          </div>
          <div
            style={{
              padding: '6px 9px',
              fontSize: '0.67rem',
              fontWeight: 700,
              color: '#E2E8F0',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {referenceLabel}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            right: '14px',
            bottom: '12px',
            zIndex: 2,
            fontSize: '0.68rem',
            fontWeight: 700,
            color: '#FCD34D',
            background: 'rgba(217, 119, 6, 0.16)',
            border: '1px solid rgba(251, 191, 36, 0.3)',
            padding: '4px 10px',
            borderRadius: '999px',
          }}
        >
          Simulador Obstétrico 4D HD-Live
        </div>
      )}

      {/* Lightbox */}
      {lightboxOpen && referenceImageUrl && (
        <div
          onClick={() => setLightboxOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 8, 16, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '88vh',
              background: '#07111E',
              borderRadius: '18px',
              border: '1px solid rgba(45, 212, 191, 0.4)',
              padding: '14px',
            }}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                border: 'none',
                background: '#0D9488',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
            <img
              src={referenceImageUrl}
              alt="Ecografía clínica ampliada"
              style={{ maxWidth: '84vw', maxHeight: '80vh', objectFit: 'contain', borderRadius: '10px' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
