import React from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import AppRoutes from './routing/AppRoutes';
import ThemeBubbleToggle from './components/ThemeBubbleToggle';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRoutes />
        <ThemeBubbleToggle />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
