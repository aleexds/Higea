import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import LandingPage from '../pages/LandingPage';
import HigeaLogo from '../components/HigeaLogo';

function ComingSoonRoute({ title }) {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.25rem',
        backgroundColor: '#0F172A',
        color: '#F8FAFC',
        padding: '2rem',
        textAlign: 'center',
      }}
    >
      <HigeaLogo variant="negative" size="md" />
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, margin: 0 }}>{title}</h1>
      <p style={{ margin: 0, color: 'rgba(248,250,252,0.72)', maxWidth: '420px' }}>
        Módulo en preparación para la siguiente fase de desarrollo del frontend.
      </p>
      <Link to="/" className="btn-primary">
        Volver al inicio
      </Link>
    </div>
  );
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<ComingSoonRoute title="Iniciar sesión en Higea" />} />
        <Route path="/register" element={<ComingSoonRoute title="Crear cuenta en Higea" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
