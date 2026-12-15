import React, { useState } from 'react';
import {
  BellRing,
  Building2,
  ChevronRight,
  HeartPulse,
  LogOut,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import PatientEmergencyCardModal from './PatientEmergencyCardModal';
import PatientCostaRicaLegalModal from './PatientCostaRicaLegalModal';
import PatientInstallAppCard from './PatientInstallAppCard';
import TwoFactorSettingsModal from '../TwoFactorSettingsModal';
import { scheduleNativeReminder, showNativeNotification } from '../../utils/nativeAndroid';

const GENDER_LABELS = {
  M: 'Masculino',
  F: 'Femenino',
  other: 'Otro',
  unspecified: 'No especificado',
};

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'PA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function calcAge(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
}

function extractPhone(str = '') {
  const match = String(str || '').match(/\+?[\d\s-]{8,}/);
  return match ? match[0].replace(/\s+/g, '') : null;
}

export default function PatientMobileProfile({
  user,
  overview,
  loading = false,
  onRefresh,
  onLogout,
}) {
  const patient = overview?.patient || null;
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState(false);
  const [show2faModal, setShow2faModal] = useState(false);
  const ageYears = calcAge(patient?.date_of_birth);
  const assignedAreas = Array.isArray(patient?.assigned_areas) ? patient.assigned_areas : [];
  const emergencyTel = extractPhone(patient?.emergency_contact);

  const statusMeta =
    patient?.clinical_status === 'critical'
      ? { label: 'Seguimiento prioritario', bg: 'rgba(239, 68, 68, 0.1)', color: '#B91C1C' }
      : patient?.clinical_status === 'observation'
        ? { label: 'En observación', bg: 'rgba(245, 158, 11, 0.14)', color: '#B45309' }
        : { label: 'Estado estable', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' };

  return (
    <div style={{ padding: '1rem 1.1rem 1.6rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Cabecera */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Identidad y seguridad
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: '#0F172A' }}>
            Mi Perfil
          </h1>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Sincronizar perfil"
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '13px',
            border: '1px solid rgba(13, 148, 136, 0.16)',
            backgroundColor: '#FFFFFF',
            color: '#0F766E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </header>

      {/* 1. CARNÉ DIGITAL DEL PACIENTE */}
      <section
        style={{
          position: 'relative',
          overflow: 'hidden',
          backgroundColor: '#FFFFFF',
          borderRadius: '22px',
          padding: '1.15rem',
          border: '1px solid rgba(13, 148, 136, 0.18)',
          boxShadow: '0 14px 34px -20px rgba(15, 23, 42, 0.22)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '3.5px',
            background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 65%, #5EEAD4 100%)',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
              color: '#FFFFFF',
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '1.12rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 12px 24px -10px rgba(13, 148, 136, 0.6)',
            }}
          >
            {getInitials(user?.full_name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              <span className="higea-tabular" style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0D9488' }}>
                {patient?.medical_record_number || 'EXP-HIGEA'}
              </span>
              <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: '999px', backgroundColor: statusMeta.bg, color: statusMeta.color }}>
                {statusMeta.label}
              </span>
            </div>
            <h2 style={{ margin: '0.22rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.08rem', fontWeight: 700, color: '#0F172A' }}>
              {user?.full_name || 'Paciente Higea'}
            </h2>
            <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.12rem' }}>
              Cédula: <strong style={{ color: '#334155' }}>{user?.cedula || '—'}</strong>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
          <div style={{ padding: '0.48rem', borderRadius: '12px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
            <div style={{ fontSize: '0.6rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase' }}>Edad</div>
            <div className="higea-tabular" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A' }}>
              {ageYears != null ? `${ageYears} años` : '—'}
            </div>
          </div>
          <div style={{ padding: '0.48rem', borderRadius: '12px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
            <div style={{ fontSize: '0.6rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase' }}>Sexo</div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A' }}>
              {GENDER_LABELS[patient?.gender] || 'N/D'}
            </div>
          </div>
          <div style={{ padding: '0.48rem', borderRadius: '12px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
            <div style={{ fontSize: '0.6rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase' }}>Sangre</div>
            <div className="higea-tabular" style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0F766E' }}>
              {patient?.blood_type || 'N/D'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.75rem', color: '#475569' }}>
          {user?.email && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
              <Mail size={13} color="#0D9488" /> <span>{user.email}</span>
            </div>
          )}
          {user?.phone && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
              <Phone size={13} color="#0D9488" /> <span className="higea-tabular">{user.phone}</span>
            </div>
          )}
          {patient?.insurance_info && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
              <ShieldCheck size={13} color="#0D9488" /> <span>Seguro: <strong>{patient.insurance_info}</strong></span>
            </div>
          )}
        </div>
      </section>

      {/* INTEGRACIÓN NATIVA ANDROID: NOTIFICACIONES Y RECORDATORIOS DEL SISTEMA */}
      <section
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          padding: '0.95rem 1.05rem',
          border: '1px solid rgba(13, 148, 136, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              backgroundColor: 'rgba(13, 148, 136, 0.12)',
              color: '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Smartphone size={18} />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0F172A' }}>
              Notificaciones nativas del dispositivo
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748B', lineHeight: 1.35 }}>
              Recordatorios en tu barra de Android para citas, medicamentos y calendario.
            </div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={() =>
              showNativeNotification({
                title: 'Higea Clínica conectada',
                body: `Hola ${user?.full_name?.split(' ')[0] || 'paciente'}, tus alertas clínicas nativas están activas.`,
                id: 9001,
              })
            }
            className="btn-ghost-light"
            style={{ padding: '0.52rem 0.65rem', borderRadius: '11px', fontSize: '0.74rem', fontWeight: 700, color: '#0F766E' }}
          >
            <BellRing size={13} /> Probar ahora
          </button>
          <button
            type="button"
            onClick={() =>
              scheduleNativeReminder({
                title: 'Recordatorio clínico · Higea',
                body: 'Notificación programada en segundo plano desde Android AlarmManager.',
                triggerAtMs: Date.now() + 5000,
                requestCode: 9002,
              })
            }
            className="btn-primary"
            style={{ padding: '0.52rem 0.65rem', borderRadius: '11px', fontSize: '0.74rem' }}
          >
            <BellRing size={13} /> Avisar en 5s
          </button>
        </div>
      </section>

      {/* TARJETA MÉDICA DE EMERGENCIA + QR CLÍNICO (ICE) */}
      <button
        type="button"
        onClick={() => setShowEmergencyModal(true)}
        className="pm-tap-card"
        style={{
          width: '100%',
          borderRadius: '20px',
          padding: '0.95rem 1.05rem',
          border: '1px solid rgba(220, 38, 38, 0.26)',
          background: 'linear-gradient(135deg, #FEF2F2 0%, #FFFFFF 65%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          cursor: 'pointer',
          textAlign: 'left',
          boxShadow: '0 12px 26px -18px rgba(220, 38, 38, 0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.72rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '14px',
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <QrCode size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Acceso rápido urgencias (ICE)
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>
              Tarjeta Médica + Código QR
            </div>
            <div style={{ fontSize: '0.71rem', color: '#64748B' }}>
              Sangre, alergias, medicamentos y contacto
            </div>
          </div>
        </div>
        <ChevronRight size={18} color="#DC2626" style={{ flexShrink: 0 }} />
      </button>

      {/* CENTRO LEGAL Y CONSENTIMIENTOS COSTA RICA (LEY 8968 / ARCO) */}
      <button
        type="button"
        onClick={() => setShowLegalModal(true)}
        className="pm-tap-card"
        style={{
          width: '100%',
          borderRadius: '20px',
          padding: '0.9rem 1.05rem',
          border: '1px solid rgba(13, 148, 136, 0.22)',
          backgroundColor: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.72rem' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '13px', backgroundColor: '#F0FDFA', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Scale size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Ley N.º 8968 · Ley General de Salud
            </div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              Consentimientos y Privacidad CR
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
              Compartir datos, IA clínica, ICE QR y derechos ARCO
            </div>
          </div>
        </div>
        <ChevronRight size={18} color="#0D9488" style={{ flexShrink: 0 }} />
      </button>

      {/* AUTENTICACIÓN EN DOS PASOS (GOOGLE AUTHENTICATOR 2FA) */}
      <button
        type="button"
        onClick={() => setShow2faModal(true)}
        className="pm-tap-card"
        style={{
          width: '100%',
          borderRadius: '20px',
          padding: '0.9rem 1.05rem',
          border: '1px solid rgba(13, 148, 136, 0.22)',
          backgroundColor: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.72rem' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '13px', backgroundColor: '#F0FDFA', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <ShieldCheck size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Seguridad Reforzada · TOTP
            </div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              Google Authenticator (2FA)
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
              Verificación en dos pasos para proteger tu cuenta
            </div>
          </div>
        </div>
        <ChevronRight size={18} color="#0D9488" style={{ flexShrink: 0 }} />
      </button>

      {/* 2. DATOS MÉDICOS CRÍTICOS Y EMERGENCIA */}
      <section style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>Información clínica clave</strong>

        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '12px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.2)', fontSize: '0.75rem', color: '#991B1B' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700, fontSize: '0.68rem', textTransform: 'uppercase', marginBottom: '0.12rem' }}>
            <ShieldAlert size={12} /> Alergias registradas
          </div>
          <div>{patient?.allergies || 'Sin alergias conocidas'}</div>
        </div>

        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '12px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.22)', fontSize: '0.75rem', color: '#92400E' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700, fontSize: '0.68rem', textTransform: 'uppercase', marginBottom: '0.12rem' }}>
            <HeartPulse size={12} /> Condiciones crónicas
          </div>
          <div>{patient?.chronic_conditions || 'Ninguna registrada'}</div>
        </div>

        {patient?.emergency_contact && (
          <div style={{ padding: '0.6rem 0.75rem', borderRadius: '12px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.74rem', color: '#115E59' }}>
              <div style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', color: '#0D9488' }}>Contacto de emergencia</div>
              <strong>{patient.emergency_contact}</strong>
            </div>
            {emergencyTel && (
              <a
                href={`tel:${emergencyTel}`}
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '11px',
                  backgroundColor: '#0D9488',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  textDecoration: 'none',
                }}
                aria-label="Llamar a contacto de emergencia"
              >
                <Phone size={15} />
              </a>
            )}
          </div>
        )}

        {assignedAreas.length > 0 && (
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.68rem', fontWeight: 700, color: '#64748B', marginBottom: '0.35rem' }}>
              <Building2 size={12} color="#0D9488" /> Áreas médicas activas
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {assignedAreas.map((area) => (
                <span key={area} style={{ fontSize: '0.68rem', fontWeight: 600, padding: '0.18rem 0.56rem', borderRadius: '999px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.2)', color: '#0F766E' }}>
                  {area}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* DESCARGAR APP HIGEA (PWA INSTALABLE CONECTADA EN VIVO) */}
      <PatientInstallAppCard />

      {/* 3. CERRAR SESIÓN */}
      <button
        type="button"
        onClick={onLogout}
        style={{
          width: '100%',
          padding: '0.72rem',
          borderRadius: '16px',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          backgroundColor: '#FEF2F2',
          color: '#B91C1C',
          fontSize: '0.82rem',
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.45rem',
          cursor: 'pointer',
        }}
      >
        <LogOut size={16} /> Cerrar sesión
      </button>
      {showEmergencyModal && (
        <PatientEmergencyCardModal onClose={() => setShowEmergencyModal(false)} />
      )}

      {showLegalModal && (
        <PatientCostaRicaLegalModal onClose={() => setShowLegalModal(false)} />
      )}

      {show2faModal && (
        <TwoFactorSettingsModal onClose={() => setShow2faModal(false)} />
      )}
    </div>
  );
}
