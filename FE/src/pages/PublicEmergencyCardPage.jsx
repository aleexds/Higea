import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  HeartPulse,
  Loader2,
  Phone,
  Pill,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { patientApi } from '../services/patientApi';

function extractPhone(str = '') {
  const match = String(str || '').match(/\+?[\d\s-]{8,}/);
  return match ? match[0].replace(/\s+/g, '') : null;
}

export default function PublicEmergencyCardPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [card, setCard] = useState(null);

  useEffect(() => {
    let active = true;
    patientApi
      .getPublicEmergencyCard(token)
      .then((res) => {
        if (active) setCard(res?.data || null);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'No se encontró una tarjeta de emergencia válida.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const emergencyTel = extractPhone(card?.emergency_contact);

  return (
    <main
      style={{
        minHeight: '100dvh',
        backgroundColor: '#F8FAFC',
        padding: '1.25rem 1rem 2rem',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: '440px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <HeartPulse size={13} /> Higea · Emergencia Médica ICE
            </span>
            <h1 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.28rem', fontWeight: 700, color: '#0F172A' }}>
              Ficha Vital de Urgencias
            </h1>
          </div>
          <a
            href="tel:911"
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '999px',
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '0.78rem',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <Phone size={14} /> 911
          </a>
        </header>

        {loading && (
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>
            <Loader2 size={24} className="animate-spin" color="#DC2626" style={{ margin: '0 auto 0.5rem' }} />
            Cargando ficha de emergencia...
          </div>
        )}

        {error && (
          <div style={{ backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.28)', borderRadius: '18px', padding: '1rem', color: '#991B1B', fontSize: '0.82rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {!loading && card && (
          <section
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '22px',
              padding: '1.15rem',
              border: '1px solid rgba(220, 38, 38, 0.24)',
              boxShadow: '0 18px 40px -22px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div>
                <div className="higea-tabular" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488' }}>
                  {card.medical_record_number}
                </div>
                <h2 style={{ margin: '0.15rem 0 0', fontSize: '1.18rem', fontWeight: 800, color: '#0F172A' }}>
                  {card.full_name}
                </h2>
                <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                  {card.age_years != null ? `${card.age_years} años` : 'Edad no registrada'}
                </div>
              </div>
              <div style={{ padding: '0.5rem 0.85rem', borderRadius: '16px', backgroundColor: '#DC2626', color: '#FFFFFF', textAlign: 'center' }}>
                <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', opacity: 0.9 }}>Tipo de Sangre</div>
                <div className="higea-tabular" style={{ fontSize: '1.15rem', fontWeight: 800 }}>{card.blood_type}</div>
              </div>
            </div>

            <div style={{ padding: '0.75rem', borderRadius: '14px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#991B1B' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase' }}>
                <ShieldAlert size={13} /> Alergias registradas
              </div>
              <div style={{ marginTop: '0.2rem', fontSize: '0.86rem', fontWeight: 700 }}>{card.allergies}</div>
            </div>

            <div style={{ padding: '0.75rem', borderRadius: '14px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.25)', color: '#92400E' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase' }}>Condiciones crónicas</div>
              <div style={{ marginTop: '0.2rem', fontSize: '0.84rem', fontWeight: 600 }}>{card.chronic_conditions}</div>
            </div>

            <div style={{ padding: '0.75rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
                <Pill size={13} /> Medicación activa
              </div>
              {Array.isArray(card.active_medications) && card.active_medications.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
                  {card.active_medications.map((m, idx) => (
                    <span key={idx} style={{ fontSize: '0.76rem', fontWeight: 700, padding: '0.24rem 0.62rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13, 148, 136, 0.24)', color: '#0F172A' }}>
                      {m.name} {m.dosage ? `· ${m.dosage}` : ''}
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ marginTop: '0.25rem', fontSize: '0.78rem', color: '#64748B' }}>Sin medicamentos activos registrados.</div>
              )}
            </div>

            <div style={{ padding: '0.75rem', borderRadius: '14px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div>
                <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase' }}>Contacto de emergencia</div>
                <strong style={{ fontSize: '0.88rem', color: '#115E59' }}>{card.emergency_contact}</strong>
              </div>
              {emergencyTel && (
                <a
                  href={`tel:${emergencyTel}`}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: '12px',
                    backgroundColor: '#0D9488',
                    color: '#FFFFFF',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    flexShrink: 0,
                  }}
                >
                  <Phone size={14} /> Llamar
                </a>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.68rem', color: '#64748B', paddingTop: '0.2rem' }}>
              <ShieldCheck size={13} color="#0D9488" />
              Vista pública limitada exclusivamente a datos críticos ICE · Higea Clinical
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
