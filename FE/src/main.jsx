import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/dark-theme.css';
import App from './App.jsx';

// Capturar evento nativo de instalación PWA (Android / Chrome / Edge)
if (typeof window !== 'undefined') {
  window.__higeaInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__higeaInstallPrompt = e;
    window.dispatchEvent(new CustomEvent('higea-install-ready'));
  });
  window.addEventListener('appinstalled', () => {
    window.__higeaInstallPrompt = null;
    window.dispatchEvent(new CustomEvent('higea-app-installed'));
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
