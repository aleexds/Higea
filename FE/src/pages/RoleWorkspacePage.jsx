import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, Building2, Mail, BadgeCheck, Stethoscope, HeartPulse, Settings, Eye } from 'lucide-react';
import HigeaLogo from '../components/HigeaLogo';
import { useAuth, getRoleLabel } from '../context/AuthContext';

const ROLE_META = {
  doctor: {
    icon: Stethoscope,
    title: 'Panel del Médico Especialista',
    desc: 'Sesión verificada. Aquí se integrarán tus pacientes asignados, órdenes de estudios, herramientas de apoyo IA y validación con firma médica.',
  },
  patient: {
    icon: HeartPulse,
    title: 'Portal del Paciente Higea',
    desc: 'Sesión verificada. Aquí verás tus exámenes aprobados por tu médico, horarios de medicamentos, citas, asistente de voz y privacidad Ley N.º 8968.',
  },
  admin: {
    icon: Settings,
    title: 'Panel de Administración Clínica',
    desc: 'Sesión verificada. Aquí se integrará la gestión de clínicas, usuarios, integraciones, métricas operativas y tipo de cambio oficial del BCCR.',
  },
  auditor: {
    icon: Eye,
    title: 'Panel de Auditoría y Cumplimiento',
    desc: 'Sesión verificada. Aquí consultarás las bitácoras de actividad, registros del asistente IA y consentimientos Ley N.º 8968 en modo de solo lectura.',
  },
};

/**
 * Base autenticada por rol que valida la sesión en vivo con /api/auth/me
 * y sirve como punto de entrada inmediato mientras construimos cada panel completo.
 */
export default function RoleWorkspacePage({ role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const meta = ROLE_META[role] || ROLE_META.patient;
  const Icon = meta.icon;

  const handleLogout = async () => {
    await logout();
    navigate('/login', {
      replace: true,
      state: { message: 'Tu sesión se cerró de forma segura.' },
    });
  };

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#F8FAFC', color: '#0F172A' }}>
      <header
        style={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
          padding: '0.95rem clamp(1.25rem, 4vw, 2.5rem)',
        }}
      >
        <div
          style={{
            maxWidth: '1120px',
            marginInline: 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <Link to="/" aria-label="Higea Inicio">
            <HigeaLogo variant="positive" size="sm" />
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 600,
                padding: '0.35rem 0.8rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                color: '#0D9488',
              }}
            >
              {getRoleLabel(role)}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost-light"
              style={{ padding: '0.5rem 1rem', fontSize: '0.84rem' }}
            >
              <LogOut size={15} />
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="higea-container" style={{ paddingBlock: 'clamp(2.5rem, 6vw, 4.5rem)' }}>
        <div
          className="higea-card-swap"
          style={{
            maxWidth: '760px',
            marginInline: 'auto',
            backgroundColor: '#FFFFFF',
            borderRadius: '26px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: '0 20px 50px -28px rgba(15, 23, 42, 0.16)',
            padding: 'clamp(1.75rem, 4vw, 2.75rem)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', marginBottom: '1.25rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                color: '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={23} />
            </div>
            <div>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
                Sesión Activa · Higea
              </span>
              <h1 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(1.5rem, 3vw, 2rem)' }}>
                {meta.title}
              </h1>
            </div>
          </div>

          <p style={{ margin: '0 0 1.75rem', fontSize: '0.95rem', color: '#475569', lineHeight: 1.65 }}>
            {meta.desc}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.9rem',
              padding: '1.2rem',
              borderRadius: '18px',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(15, 23, 42, 0.07)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <BadgeCheck size={17} color="#0D9488" />
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Usuario</div>
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0F172A' }}>{user?.full_name}</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Mail size={17} color="#0D9488" />
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Identificación / Correo</div>
                <div style={{ fontSize: '0.88rem', fontWeight: 500, color: '#0F172A' }}>
                  {user?.cedula || 'Sin cédula'}
                  {user?.email ? ` · ${user.email}` : ' · Acceso por cédula'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Building2 size={17} color="#0D9488" />
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Clínica asignada</div>
                <div style={{ fontSize: '0.88rem', fontWeight: 500, color: '#0F172A' }}>
                  {user?.tenant?.name || 'Red Clínica Higea Costa Rica'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <ShieldCheck size={17} color="#0D9488" />
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Resguardo</div>
                <div style={{ fontSize: '0.88rem', fontWeight: 500, color: '#0F172A' }}>JWT + Ley N.º 8968</div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
