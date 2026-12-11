import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from '../pages/LandingPage';
import AuthSliderPage from '../pages/AuthSliderPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import DoctorDashboardPage from '../pages/DoctorDashboardPage';
import PatientMobileAppPage from '../pages/PatientMobileAppPage';
import PublicEmergencyCardPage from '../pages/PublicEmergencyCardPage';
import AdminClinicPage from '../pages/AdminClinicPage';
import AccessDeniedPage from '../pages/AccessDeniedPage';
import ProtectedRoute, { PublicOnlyRoute } from '../components/ProtectedRoute';

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Rutas públicas controladas */}
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <AuthSliderPage />
            </PublicOnlyRoute>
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
        <Route path="/emergency/:token" element={<PublicEmergencyCardPage />} />
        <Route path="/403" element={<AccessDeniedPage />} />

        {/* Rutas privadas estrictas por rol */}
        <Route
          path="/doctor/*"
          element={
            <ProtectedRoute allowedRoles={['doctor']}>
              <DoctorDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/*"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <PatientMobileAppPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminClinicPage />
            </ProtectedRoute>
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
