import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, Scale, ShieldCheck, X } from 'lucide-react';
import { patientApi } from '../../services/patientApi';

export default function PatientCostaRicaLegalModal({ onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    patientApi
      .getLegalConsents()
      .then((res) => {
        if (active) setItems(Array.isArray(res?.data) ? res.data : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async (item) => {
    setBusyKey(item.consent_key);
    setFeedback('');
    try {
      const nextVal = !item.accepted;
      const res = await patientApi.saveLegalConsent({
        consent_key: item.consent_key,
        accepted: nextVal,
      });
      setItems((prev) =>
        prev.map((x) =>
          x.consent_key === item.consent_key
            ? {
                ...x,
                accepted: nextVal,
                accepted_at: nextVal ? new Date().toISOString() : x.accepted_at,
                revoked_at: nextVal ? null : new Date().toISOString(),
              }
            : x
        )
      );
      setFeedback(res?.message || 'Consentimiento actualizado.');
    } catch {
      // ignore
    } finally {
      setBusyKey(null);
    }
  };

  const modalContent = (
    <div
      className="pm-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="pm-modal-sheet"
        data-no-tab-swipe="true"
        style={{
          width: '100%',
          maxWidth: '440px',
          maxHeight: 'calc(100dvh - 24px)',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          backgroundColor: '#FFFFFF',
          borderRadius: '24px',
          padding: '1.05rem 1.05rem 1.35rem',
          boxShadow: '0 22px 54px -14px rgba(15, 23, 42, 0.42)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.67rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <Scale size={12} /> Marco Legal de Costa Rica
            </span>
            <h2 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
              Privacidad, Ley N.º 8968 y ARCO
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar centro legal"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              border: '1px solid rgba(15, 23, 42, 0.08)',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.74rem', color: '#475569', lineHeight: 1.5 }}>
          Administra tus consentimientos informados conforme a la <strong>Ley N.º 8968 (PRODHAB)</strong>, la <strong>Ley General de Salud N.º 5395</strong> y tus derechos <strong>ARCO</strong> (Acceso, Rectificación, Cancelación y Oposición).
        </p>

        {feedback && (
          <div style={{ padding: '0.52rem 0.72rem', borderRadius: '11px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.25)', color: '#0F766E', fontSize: '0.73rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <CheckCircle2 size={14} /> {feedback}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '1.8rem 0', textAlign: 'center', color: '#64748B', fontSize: '0.8rem' }}>
            <Loader2 size={20} className="animate-spin" color="#0D9488" style={{ margin: '0 auto 0.4rem' }} />
            Cargando tus consentimientos...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.62rem' }}>
            {items.map((item) => (
              <div
                key={item.consent_key}
                style={{
                  padding: '0.8rem 0.88rem',
                  borderRadius: '15px',
                  backgroundColor: item.accepted ? '#F0FDFA' : '#F8FAFC',
                  border: item.accepted ? '1px solid rgba(13, 148, 136, 0.28)' : '1px solid rgba(15, 23, 42, 0.09)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <strong style={{ fontSize: '0.8rem', color: '#0F172A', lineHeight: 1.35 }}>
                    {item.title}
                  </strong>
                  <button
                    type="button"
                    disabled={busyKey === item.consent_key}
                    onClick={() => handleToggle(item)}
                    style={{
                      flexShrink: 0,
                      padding: '0.28rem 0.65rem',
                      borderRadius: '999px',
                      border: 'none',
                      backgroundColor: item.accepted ? '#0D9488' : '#CBD5E1',
                      color: item.accepted ? '#FFFFFF' : '#334155',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {busyKey === item.consent_key ? '...' : item.accepted ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
                <div style={{ fontSize: '0.71rem', color: '#475569', lineHeight: 1.42 }}>
                  {item.legal_basis}
                </div>
                <div style={{ fontSize: '0.64rem', color: '#64748B' }}>
                  Versión {item.version} · {item.accepted && item.accepted_at ? `Autorizado ${new Date(item.accepted_at).toLocaleDateString('es-CR')}` : item.revoked_at ? `Revocado ${new Date(item.revoked_at).toLocaleDateString('es-CR')}` : 'Sin activar'}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ padding: '0.68rem 0.78rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)', fontSize: '0.7rem', color: '#475569', lineHeight: 1.45, display: 'flex', gap: '0.42rem', alignItems: 'flex-start' }}>
          <ShieldCheck size={15} color="#0D9488" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            Cada activación o revocación queda auditada con fecha, versión e IP para respaldo legal ante la Agencia de Protección de Datos de los Habitantes (PRODHAB).
          </span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
