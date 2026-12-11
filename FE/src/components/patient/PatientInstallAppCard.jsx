import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';

function checkIsStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function checkIsIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

export default function PatientInstallAppCard() {
  const [installed, setInstalled] = useState(checkIsStandalone);
  const [canPrompt, setCanPrompt] = useState(() => Boolean(typeof window !== 'undefined' && window.__higeaInstallPrompt));
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const onReady = () => setCanPrompt(Boolean(window.__higeaInstallPrompt));
    const onInstalled = () => {
      setInstalled(true);
      setCanPrompt(false);
      setShowGuide(false);
    };
    window.addEventListener('higea-install-ready', onReady);
    window.addEventListener('higea-app-installed', onInstalled);
    return () => {
      window.removeEventListener('higea-install-ready', onReady);
      window.removeEventListener('higea-app-installed', onInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    const promptEvent = typeof window !== 'undefined' ? window.__higeaInstallPrompt : null;
    if (promptEvent) {
      promptEvent.prompt();
      try {
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          setInstalled(true);
          window.__higeaInstallPrompt = null;
          setCanPrompt(false);
          return;
        }
      } catch {
        // ignore
      }
    }
    setShowGuide((prev) => !prev);
  };

  if (installed) {
    return (
      <div
        style={{
          borderRadius: '18px',
          padding: '0.78rem 0.95rem',
          backgroundColor: '#F0FDFA',
          border: '1px solid rgba(13, 148, 136, 0.24)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          fontSize: '0.76rem',
          color: '#0F766E',
          fontWeight: 700,
        }}
      >
        <CheckCircle2 size={17} color="#0D9488" />
        <span>App Higea instalada en este dispositivo (conectada en vivo)</span>
      </div>
    );
  }

  const isIos = checkIsIos();

  return (
    <div
      style={{
        borderRadius: '20px',
        padding: '0.95rem 1.05rem',
        border: '1px solid rgba(13, 148, 136, 0.25)',
        background: 'linear-gradient(135deg, #F0FDFA 0%, #FFFFFF 70%)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.7rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '13px',
              background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Smartphone size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Aplicación Móvil Higea
            </div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              Descargar App en tu celular
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
              Acceso directo, pantalla completa y conexión en vivo
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstallClick}
          className="btn-primary"
          style={{ padding: '0.52rem 0.85rem', borderRadius: '12px', fontSize: '0.75rem', flexShrink: 0 }}
        >
          <Download size={14} /> {canPrompt ? 'Instalar' : 'Descargar'}
        </button>
      </div>

      {showGuide && (
        <div
          className="pm-expand-reveal"
          style={{
            padding: '0.68rem 0.78rem',
            borderRadius: '12px',
            backgroundColor: '#FFFFFF',
            border: '1px solid rgba(13, 148, 136, 0.2)',
            fontSize: '0.73rem',
            color: '#334155',
            lineHeight: 1.5,
          }}
        >
          {isIos ? (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
              <Share size={15} color="#0D9488" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                En Safari: toca el botón <strong>Compartir</strong> en la barra inferior y elige <strong>"Agregar a inicio"</strong> para instalar la app Higea.
              </span>
            </div>
          ) : (
            <span>
              En el menú de tu navegador (<strong>⋮</strong> arriba a la derecha), selecciona <strong>"Instalar aplicación"</strong> o <strong>"Agregar a pantalla principal"</strong>.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
