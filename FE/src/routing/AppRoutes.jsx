import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from '../pages/LandingPage';
import AuthSliderPage from '../pages/AuthSliderPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import DoctorDashboardPage from '../pages/DoctorDashboardPage';
import PatientMobileAppPage from '../pages/PatientMobileAppPage';
import PatientAppLoginPage from '../pages/PatientAppLoginPage';
import PatientAppRedirectPage from '../pages/PatientAppRedirectPage';
import PublicEmergencyCardPage from '../pages/PublicEmergencyCardPage';
import AdminClinicPage from '../pages/AdminClinicPage';
import AccessDeniedPage from '../pages/AccessDeniedPage';
import ProtectedRoute, { PublicOnlyRoute } from '../components/ProtectedRoute';
import DesktopOnlyGuard from '../components/DesktopOnlyGuard';
import { isPatientAppRuntime } from '../utils/appPlatform';

export default function AppRoutes() {
  const inPatientApp = isPatientAppRuntime();

  return (
    <BrowserRouter>
      <Routes>
        {/* Si corre dentro de la App Móvil (Android/PWA), la raíz abre directo la App de Pacientes */}
        <Route
          path="/"
          element={inPatientApp ? <Navigate to="/patient" replace /> : <LandingPage />}
        />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              {inPatientApp ? <PatientAppLoginPage /> : <AuthSliderPage />}
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/patient-login"
          element={
            inPatientApp ? (
              <PublicOnlyRoute>
                <PatientAppLoginPage />
              </PublicOnlyRoute>
            ) : (
              <PatientAppRedirectPage defaultMode="blocked" />
            )
          }
        />
        <Route
          path="/open-app"
          element={
            inPatientApp ? (
              <Navigate to="/patient" replace />
            ) : (
              <PatientAppRedirectPage defaultMode="blocked" />
            )
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <AuthSliderPage />
            </PublicOnlyRoute>
          }
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/emergency/:token" element={<PublicEmergencyCardPage />} />
        <Route path="/403" element={<AccessDeniedPage />} />

        {/* Rutas privadas estrictas por rol */}
        <Route
          path="/doctor/*"
          element={
            <DesktopOnlyGuard panelName="Dashboard Médico">
              <ProtectedRoute allowedRoles={['doctor']}>
                <DoctorDashboardPage />
              </ProtectedRoute>
            </DesktopOnlyGuard>
          }
        />
        <Route
          path="/patient/*"
          element={
            inPatientApp ? (
              <ProtectedRoute allowedRoles={['patient']} redirectTo="/patient-login">
                <PatientMobileAppPage />
              </ProtectedRoute>
            ) : (
              <PatientAppRedirectPage defaultMode="blocked" />
            )
          }
        />
        <Route
          path="/admin/*"
          element={
            <DesktopOnlyGuard panelName="Panel de Administración">
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminClinicPage />
              </ProtectedRoute>
            </DesktopOnlyGuard>
          }
        />
        <Route
          path="/auditor/*"
          element={
            <AccessDeniedPage reason="El módulo de auditoría externa está deshabilitado en este entorno." />
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
