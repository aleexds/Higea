import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from '../pages/LandingPage';
import AuthSliderPage from '../pages/AuthSliderPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import DoctorDashboardPage from '../pages/DoctorDashboardPage';
import PatientMobileAppPage from '../pages/PatientMobileAppPage';
import AdminClinicPage from '../pages/AdminClinicPage';
import RoleWorkspacePage from '../pages/RoleWorkspacePage';
import ProtectedRoute from '../components/ProtectedRoute';

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthSliderPage />} />
        <Route path="/register" element={<AuthSliderPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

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
            <ProtectedRoute allowedRoles={['auditor']}>
              <RoleWorkspacePage role="auditor" />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
