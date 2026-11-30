import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, ArrowRight, ShieldCheck, FileCheck, Eye, UserCheck } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import OrbitalWavesCanvas from './OrbitalWavesCanvas';

const SAFEGUARDS = [
  { icon: ShieldCheck, label: 'Firma médica obligatoria en cada informe' },
  { icon: UserCheck, label: 'Consentimiento digital de cada paciente' },
  { icon: FileCheck, label: 'Cumplimiento Ley N.º 8968 de Costa Rica' },
  { icon: Eye, label: 'Auditoría clara para dirección clínica' },
];

export default function GovernanceCta() {
  return (
    <section id="confianza" style={{ paddingBlock: 'clamp(4rem, 8vw, 6.5rem)', backgroundColor: '#F8FAFC' }}>
      <div className="higea-container">
        <RevealOnScroll>
          <div
            style={{
              position: 'relative',
              overflow: 'hidden',
              background: 'linear-gradient(135deg, #0F172A 0%, #102e36 100%)',
              borderRadius: '28px',
              padding: 'clamp(2.25rem, 5.5vw, 4.25rem)',
              color: '#F8FAFC',
              border: '1px solid rgba(94, 234, 212, 0.14)',
            }}
          >
            <OrbitalWavesCanvas opacity={0.34} theme="dark" />

            <div
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '2.25rem',
              }}
            >
              <div style={{ maxWidth: '610px' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    letterSpacing: '0.15em',
                    textTransform: 'uppercase',
                    color: '#5EEAD4',
                    marginBottom: '0.9rem',
                  }}
                >
                  <Lock size={14} />
                  <span>Respaldo Clínico y Legal en Costa Rica</span>
                </div>

                <h2
                  style={{
                    margin: '0 0 0.9rem',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 300,
                    fontSize: 'clamp(1.75rem, 3.6vw, 2.55rem)',
                    lineHeight: 1.18,
                    color: '#FFFFFF',
                  }}
                >
                  Lleva tu clínica al siguiente nivel con total tranquilidad legal.
                </h2>

                <p
                  style={{
                    margin: '0 0 1.6rem',
                    color: 'rgba(248, 250, 252, 0.76)',
                    fontSize: '0.96rem',
                    lineHeight: 1.65,
                  }}
                >
                  Agenda una demostración personalizada con tu equipo médico y descubre en minutos
                  cómo Higea transforma la atención en tu clínica.
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                    gap: '0.75rem',
                  }}
                >
                  {SAFEGUARDS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          fontSize: '0.84rem',
                          color: '#CCFBF1',
                        }}
                      >
                        <Icon size={15} color="#5EEAD4" style={{ flexShrink: 0 }} />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem' }}>
                <Link to="/register" className="btn-primary">
                  Solicitar demostración
                  <ArrowRight size={17} />
                </Link>
                <Link to="/login" className="btn-ghost-dark">
                  Ingresar a mi cuenta
                </Link>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
