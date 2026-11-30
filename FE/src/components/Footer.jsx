import { Link } from 'react-router-dom';
import { ShieldCheck, MapPin } from 'lucide-react';
import HigeaLogo from './HigeaLogo';

export default function Footer() {
  return (
    <footer
      style={{
        backgroundColor: '#0F172A',
        color: 'rgba(248, 250, 252, 0.72)',
        borderTop: '1px solid rgba(248, 250, 252, 0.08)',
        paddingTop: '4rem',
        paddingBottom: '2.5rem',
      }}
    >
      <div className="higea-container">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '2.5rem',
            paddingBottom: '3rem',
            borderBottom: '1px solid rgba(248, 250, 252, 0.08)',
          }}
        >
          {/* Columna 1: Marca */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <HigeaLogo variant="negative" size="sm" />
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'rgba(248, 250, 252, 0.6)', lineHeight: 1.6 }}>
              Inteligencia clínica, cercanía humana. Plataforma digital para clínicas, diagnóstico
              por imágenes y cuidado cercano de pacientes.
            </p>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: '#5EEAD4' }}>
              <MapPin size={14} />
              <span>San José, Costa Rica</span>
            </div>
          </div>

          {/* Columna 2: Plataforma */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.85rem' }}>
            <strong style={{ color: '#FFFFFF', fontFamily: 'var(--font-display)', fontWeight: 500, marginBottom: '0.25rem' }}>
              Soluciones
            </strong>
            <a href="#problema-solucion">Por qué Higea</a>
            <a href="#asistente-voz">Asistente de Voz</a>
            <a href="#soluciones">Módulos Clínicos</a>
            <a href="#flujo-clinico">Validación Médica</a>
          </div>

          {/* Columna 3: Clínicas y Accesos */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.85rem' }}>
            <strong style={{ color: '#FFFFFF', fontFamily: 'var(--font-display)', fontWeight: 500, marginBottom: '0.25rem' }}>
              Para Clínicas
            </strong>
            <a href="#simulador">Simulador de Ahorro</a>
            <a href="#resenas">Casos y Reseñas</a>
            <Link to="/login">Iniciar sesión</Link>
            <Link to="/register">Solicitar demostración</Link>
          </div>

          {/* Columna 4: Gobernanza */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem' }}>
            <strong style={{ color: '#FFFFFF', fontFamily: 'var(--font-display)', fontWeight: 500, marginBottom: '0.25rem' }}>
              Privacidad y Confianza
            </strong>
            <a href="#confianza">Política de Privacidad (Ley N.º 8968)</a>
            <a href="#confianza">Términos y Condiciones</a>
            <a href="#confianza">Derechos del Paciente</a>
            <div
              style={{
                marginTop: '0.35rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.76rem',
                color: '#99F6E4',
              }}
            >
              <ShieldCheck size={15} />
              <span>Supervisión Médica Obligatoria</span>
            </div>
          </div>
        </div>

        <div
          style={{
            paddingTop: '1.5rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            fontSize: '0.78rem',
            color: 'rgba(248, 250, 252, 0.48)',
          }}
        >
          <span>© 2026 Higea — Plataforma Clínica Inteligente.</span>
          <span>Cumplimiento Ley N.º 8968 · Costa Rica</span>
        </div>
      </div>
    </footer>
  );
}
