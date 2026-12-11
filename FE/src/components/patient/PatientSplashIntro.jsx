import React, { useEffect, useState } from 'react';

/**
 * Animación de entrada cinemática del Portal de Paciente:
 * 1) Aparece primero el nombre "HIGEA"
 * 2) Luego se dibuja la línea luminosa y entra el slogan
 * 3) Se desliza hacia arriba revelando la pantalla principal
 */
export default function PatientSplashIntro({ onFinish }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = setTimeout(() => {
      setExiting(true);
    }, 2050);

    const doneTimer = setTimeout(() => {
      onFinish?.();
    }, 2650);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      className={`pm-splash-overlay ${exiting ? 'pm-splash-exit' : ''}`}
      role="status"
      aria-label="Iniciando Higea"
    >
      <div className="pm-splash-orb" aria-hidden="true" />

      <h1 className="pm-splash-brand" style={{ marginTop: 0 }}>HIGEA</h1>

      <div className="pm-splash-divider" aria-hidden="true" />

      <p className="pm-splash-slogan">Inteligencia clínica, cercanía humana.</p>
    </div>
  );
}
