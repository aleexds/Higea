import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, FileText, CheckCircle2 } from 'lucide-react';
import { authApi } from '../services/api';

const FALLBACK_DOCS = {
  privacy_policy: {
    title: 'Política de Privacidad y Protección de Datos (Ley N.º 8968)',
    version: 'v1.0 · Costa Rica',
    content:
      'Higea resguarda sus datos personales y de salud conforme a la Ley de Protección de la Persona frente al Tratamiento de sus Datos Personales (Ley N.º 8968 de Costa Rica). Sus exámenes, recetas y antecedentes clínicos solo son accesibles por usted y por los profesionales autorizados de su clínica.\n\nUsted conserva en todo momento el derecho de consultar, rectificar, actualizar o solicitar la baja de su información personal directamente desde su cuenta en Higea.',
  },
  terms_of_service: {
    title: 'Términos y Condiciones de Uso de Higea',
    version: 'v1.0 · Costa Rica',
    content:
      'Higea es una plataforma de apoyo clínico y portal del paciente. Las herramientas de asistencia inteligente y voz sirven únicamente como apoyo informativo y organizativo: ningún informe de diagnóstico se libera sin revisión y firma formal de un médico debidamente incorporado.\n\nEn caso de emergencia médica, acuda de inmediato al servicio de urgencias más cercano o llame al 9-1-1 en Costa Rica.',
  },
};

export default function LegalDocumentModal({ openType, onClose, onAccept }) {
  const [docs, setDocs] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!openType || docs) return undefined;
    let cancelled = false;
    setLoading(true);
    authApi
      .getLegalDocuments()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const mapped = {};
        list.forEach((doc) => {
          if (doc?.doc_type) mapped[doc.doc_type] = doc;
        });
        setDocs(mapped);
      })
      .catch(() => {
        if (!cancelled) setDocs({});
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openType, docs]);

  useEffect(() => {
    if (!openType) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openType, onClose]);

  if (!openType) return null;

  const activeDoc = docs?.[openType] || FALLBACK_DOCS[openType] || FALLBACK_DOCS.privacy_policy;
  const isPrivacy = openType === 'privacy_policy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        className="higea-card-swap"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '600px',
          maxHeight: '82dvh',
          backgroundColor: '#FFFFFF',
          borderRadius: '24px',
          border: '1px solid rgba(15, 23, 42, 0.1)',
          boxShadow: '0 28px 70px -22px rgba(15, 23, 42, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Cabecera */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '11px',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                color: '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isPrivacy ? <ShieldCheck size={18} /> : <FileText size={18} />}
            </div>
            <div>
              <h2
                id="legal-modal-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 500,
                  fontSize: '1.02rem',
                  color: '#0F172A',
                }}
              >
                {activeDoc.title}
              </h2>
              <span style={{ fontSize: '0.74rem', color: '#0D9488', fontWeight: 600 }}>
                {activeDoc.version || 'Versión vigente · Ley N.º 8968'}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cerrar documento legal"
            onClick={onClose}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: '1px solid rgba(15, 23, 42, 0.1)',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Contenido */}
        <div
          style={{
            padding: '1.4rem 1.5rem',
            overflowY: 'auto',
            fontSize: '0.9rem',
            color: '#334155',
            lineHeight: 1.7,
            whiteSpace: 'pre-line',
          }}
        >
          {loading ? 'Cargando documento vigente...' : activeDoc.content}
        </div>

        {/* Pie */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid rgba(15, 23, 42, 0.08)',
            backgroundColor: '#F8FAFC',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          <button type="button" className="btn-ghost-light" onClick={onClose} style={{ padding: '0.62rem 1.1rem' }}>
            Cerrar
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onAccept(openType);
              onClose();
            }}
            style={{ padding: '0.62rem 1.25rem' }}
          >
            <CheckCircle2 size={16} />
            Entendido y aceptar
          </button>
        </div>
      </div>
    </div>
  );
}
