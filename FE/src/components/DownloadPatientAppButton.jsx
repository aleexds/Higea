import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { APK_DOWNLOAD_PATH } from '../utils/appPlatform';

export default function DownloadPatientAppButton({
  label = 'Descargar App',
  className = 'btn-ghost-light',
  style = {},
  tabIndex = 0,
}) {
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (APK_DOWNLOAD_PATH.startsWith('http')) {
      window.open(APK_DOWNLOAD_PATH, '_blank', 'noopener,noreferrer');
      return;
    }

    setBusy(true);
    try {
      const head = await fetch(APK_DOWNLOAD_PATH, { method: 'HEAD' });
      const contentType = head.headers.get('content-type') || '';
      if (head.ok && !contentType.includes('text/html')) {
        const a = document.createElement('a');
        a.href = APK_DOWNLOAD_PATH;
        a.download = 'Higea-Pacientes.apk';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
    } catch {
      // Fallback a instalación directa PWA
    } finally {
      setBusy(false);
    }

    const promptEvent = typeof window !== 'undefined' ? window.__higeaInstallPrompt : null;
    if (promptEvent) {
      promptEvent.prompt();
      return;
    }

    window.location.href = '/patient-login';
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={busy}
      className={className}
      style={style}
      tabIndex={tabIndex}
    >
      <Download size={15} /> {busy ? 'Preparando...' : label}
    </button>
  );
}
