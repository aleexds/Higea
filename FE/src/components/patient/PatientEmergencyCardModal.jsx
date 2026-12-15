import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  HeartPulse,
  Loader2,
  Phone,
  Pill,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';
import { dialEmergencyNumber, shareClinicalText } from '../../utils/nativeAndroid';

function extractPhone(str = '') {
  const match = String(str || '').match(/\+?[\d\s-]{8,}/);
  return match ? match[0].replace(/\s+/g, '') : null;
}

export default function PatientEmergencyCardModal({ onClose }) {
  const [loading, setLoading] = useState(true);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const loadCard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await patientApi.getEmergencyCard();
      const payload = res?.data || null;
      setData(payload);
      if (payload?.consented && payload?.share_path) {
        const fullUrl = `${window.location.origin}${payload.share_path}`;
        const png = await QRCode.toDataURL(fullUrl, {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        setQrDataUrl(png);
      } else {
        setQrDataUrl('');
      }
    } catch (err) {
      setError(err?.message || 'No se pudo cargar la tarjeta de emergencia.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCard();
  }, [loadCard]);

  const handleToggleIceConsent = async (accepted) => {
    setSavingConsent(true);
    setError(null);
    try {
      await patientApi.saveLegalConsent({
        consent_key: 'emergency_ice_card',
        accepted,
      });
      await loadCard();
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar tu consentimiento Ley N.º 8968.');
    } finally {
      setSavingConsent(false);
    }
  };

  const card = data?.card || null;
  const consented = Boolean(data?.consented);
  const shareUrl = data?.share_path ? `${window.location.origin}${data.share_path}` : '';
  const emergencyTel = extractPhone(card?.emergency_contact);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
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
          maxWidth: '430px',
          maxHeight: 'calc(100dvh - 24px)',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          backgroundColor: '#FFFFFF',
          borderRadius: '24px',
          padding: '1rem 1rem 1.35rem',
          boxShadow: '0 22px 54px -14px rgba(15, 23, 42, 0.42)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.67rem', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <HeartPulse size={12} /> Identificación Médica ICE · Ley N.º 8968
            </span>
            <h2 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', fontWeight: 700, color: '#0F172A' }}>
              Tarjeta de Emergencia + QR
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tarjeta de emergencia"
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

        {loading && (
          <div style={{ padding: '2rem 0', textAlign: 'center', color: '#64748B', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
            <Loader2 size={22} className="animate-spin" color="#DC2626" />
            Verificando consentimiento Ley N.º 8968...
          </div>
        )}

        {error && (
          <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '0.76rem' }}>
            {error}
          </div>
        )}

        {/* PASO OBLIGATORIO: CONSENTIMIENTO INFORMADO LEY N.º 8968 ANTES DE ACTIVAR EL QR PÚBLICO */}
        {!loading && card && !consented && (
          <div
            style={{
              borderRadius: '18px',
              padding: '1rem',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(13, 148, 136, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#0F766E' }}>
              <ShieldCheck size={18} />
              <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>
                Consentimiento Informado Requerido (Ley N.º 8968)
              </strong>
            </div>

            <p style={{ margin: 0, fontSize: '0.75rem', color: '#334155', lineHeight: 1.5 }}>
              Conforme a los <strong>Artículos 5, 9 y 10 de la Ley N.º 8968 de Costa Rica</strong> (Protección de Datos Sensibles de Salud), tu Tarjeta de Emergencia ICE permanece <strong>desactivada por defecto</strong> hasta que otorgues tu autorización expresa.
            </p>

            <div style={{ padding: '0.68rem 0.78rem', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)', fontSize: '0.72rem', color: '#475569', lineHeight: 1.48 }}>
              <strong style={{ color: '#0F172A' }}>Qué se mostrará al escanear tu QR:</strong>
              <div>• Nombre, edad, tipo de sangre ({card.blood_type}), alergias críticas, condiciones crónicas, lista de medicamentos activos y contacto de emergencia.</div>
              <div style={{ marginTop: '0.28rem', color: '#0F766E', fontWeight: 600 }}>
                Nunca se expondrán reportes médicos, estudios, correo, dirección ni notas clínicas privadas. Puedes revocar este permiso en cualquier momento.
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.75rem', color: '#0F172A', cursor: 'pointer', lineHeight: 1.42 }}>
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                style={{ marginTop: '0.12rem', width: '16px', height: '16px', accentColor: '#0D9488', flexShrink: 0 }}
              />
              <span>
                Otorgo mi <strong>consentimiento libre, expreso e informado (Ley N.º 8968)</strong> para activar mi Tarjeta Médica ICE con código QR para atención de urgencias.
              </span>
            </label>

            <button
              type="button"
              disabled={!consentChecked || savingConsent}
              onClick={() => handleToggleIceConsent(true)}
              className="btn-primary"
              style={{ width: '100%', padding: '0.68rem', borderRadius: '14px', fontSize: '0.8rem', opacity: consentChecked ? 1 : 0.55 }}
            >
              {savingConsent ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {savingConsent ? 'Registrando consentimiento...' : 'Activar Tarjeta ICE (Ley N.º 8968)'}
            </button>
          </div>
        )}

        {/* TARJETA ACTIVA CON CONSENTIMIENTO REGISTRADO */}
        {!loading && card && consented && (
          <>
            <div
              style={{
                position: 'relative',
                overflow: 'hidden',
                borderRadius: '20px',
                border: '1px solid rgba(220, 38, 38, 0.24)',
                background: 'linear-gradient(160deg, #FEF2F2 0%, #FFFFFF 55%, #F8FAFC 100%)',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
                <div>
                  <div className="higea-tabular" style={{ fontSize: '0.66rem', fontWeight: 700, color: '#DC2626' }}>
                    {card.medical_record_number}
                  </div>
                  <strong style={{ fontSize: '1rem', color: '#0F172A' }}>{card.full_name}</strong>
                  <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                    {card.age_years != null ? `${card.age_years} años` : 'Edad N/D'}
                  </div>
                </div>
                <div
                  className="pm-ice-pulse"
                  style={{
                    padding: '0.42rem 0.72rem',
                    borderRadius: '14px',
                    backgroundColor: '#DC2626',
                    color: '#FFFFFF',
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: '0.56rem', fontWeight: 700, opacity: 0.9, textTransform: 'uppercase' }}>Sangre</div>
                  <div className="higea-tabular" style={{ fontSize: '0.96rem', fontWeight: 800, lineHeight: 1.1 }}>
                    {card.blood_type || 'N/D'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', backgroundColor: '#FFFFFF', padding: '0.75rem', borderRadius: '16px', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Código QR de emergencia médica"
                    style={{ width: '112px', height: '112px', borderRadius: '10px', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '112px', height: '112px', borderRadius: '10px', backgroundColor: '#F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <QrCode size={32} color="#94A3B8" />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.66rem', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
                    <ShieldCheck size={12} /> Activa · Ley N.º 8968
                  </div>
                  <p style={{ margin: 0, fontSize: '0.7rem', color: '#475569', lineHeight: 1.4 }}>
                    Autorizada por ti el {data?.consented_at ? new Date(data.consented_at).toLocaleDateString('es-CR') : 'hoy'}. Escaneable en emergencias.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '12px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.22)', fontSize: '0.74rem', color: '#991B1B' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontWeight: 800, fontSize: '0.64rem', textTransform: 'uppercase' }}>
                    <ShieldAlert size={12} /> Alergias críticas
                  </div>
                  <div style={{ marginTop: '0.12rem' }}>{card.allergies}</div>
                </div>

                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '12px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.24)', fontSize: '0.74rem', color: '#92400E' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.64rem', textTransform: 'uppercase' }}>Condiciones crónicas</div>
                  <div style={{ marginTop: '0.12rem' }}>{card.chronic_conditions}</div>
                </div>

                {Array.isArray(card.active_medications) && card.active_medications.length > 0 && (
                  <div style={{ padding: '0.55rem 0.7rem', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)', fontSize: '0.73rem', color: '#1E293B' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontWeight: 800, fontSize: '0.64rem', color: '#0F766E', textTransform: 'uppercase' }}>
                      <Pill size={12} /> Medicación activa ({card.active_medications.length})
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.32rem' }}>
                      {card.active_medications.map((m, i) => (
                        <span key={i} style={{ fontSize: '0.69rem', fontWeight: 600, padding: '0.16rem 0.5rem', borderRadius: '999px', backgroundColor: '#F0FDFA', color: '#0F766E', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                          {m.name} {m.dosage ? `· ${m.dosage}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '12px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.73rem', color: '#115E59' }}>
                    <div style={{ fontSize: '0.63rem', fontWeight: 800, textTransform: 'uppercase', color: '#0D9488' }}>Contacto ICE</div>
                    <strong>{card.emergency_contact}</strong>
                  </div>
                  {emergencyTel && (
                    <button
                      type="button"
                      onClick={() => dialEmergencyNumber(emergencyTel)}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '11px',
                        border: 'none',
                        backgroundColor: '#0D9488',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                      aria-label="Llamar contacto ICE"
                    >
                      <Phone size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() =>
                  shareClinicalText({
                    title: 'Tarjeta Médica de Emergencia (ICE) · Higea',
                    text: [
                      `TARJETA MÉDICA DE EMERGENCIA (ICE) · HIGEA`,
                      `Paciente: ${card.full_name}`,
                      `Tipo de sangre: ${card.blood_type}`,
                      `Alergias: ${card.allergies}`,
                      `Condiciones: ${card.chronic_conditions}`,
                      `Contacto ICE: ${card.emergency_contact}`,
                      data?.share_path ? `Enlace QR clínico: ${window.location.origin}${data.share_path}` : null,
                    ]
                      .filter(Boolean)
                      .join('\n'),
                  })
                }
                className="btn-ghost-light"
                style={{ padding: '0.6rem', borderRadius: '13px', fontSize: '0.76rem', fontWeight: 700 }}
              >
                <Share2 size={14} color="#0D9488" />
                Compartir ICE
              </button>
              <button
                type="button"
                onClick={() => dialEmergencyNumber('911')}
                style={{
                  padding: '0.6rem',
                  borderRadius: '13px',
                  border: 'none',
                  backgroundColor: '#DC2626',
                  color: '#FFFFFF',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <Phone size={14} />
                Llamar 911
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="btn-ghost-light"
                style={{ padding: '0.6rem', borderRadius: '13px', fontSize: '0.76rem', fontWeight: 700 }}
              >
                {copied ? <Check size={14} color="#0D9488" /> : <Copy size={14} />}
                {copied ? 'Enlace copiado' : 'Copiar enlace QR'}
              </button>
              <a
                href={data.share_path}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
                style={{ padding: '0.6rem', borderRadius: '13px', fontSize: '0.76rem', textDecoration: 'none' }}
              >
                <ExternalLink size={14} /> Vista paramédico
              </a>
            </div>

            <button
              type="button"
              disabled={savingConsent}
              onClick={() => handleToggleIceConsent(false)}
              style={{
                width: '100%',
                padding: '0.55rem',
                borderRadius: '12px',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                backgroundColor: '#FEF2F2',
                color: '#B91C1C',
                fontSize: '0.74rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                cursor: 'pointer',
              }}
            >
              <ShieldOff size={14} /> Revocar consentimiento y desactivar QR
            </button>
          </>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
