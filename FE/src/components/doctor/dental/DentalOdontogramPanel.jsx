import React, { useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Database, ScanSearch, UserCheck } from 'lucide-react';

const UPPER_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
const UPPER_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];
const LOWER_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];

const STATUS_STYLE = {
  healthy: { bg: '#FFFFFF', border: 'rgba(15,23,42,0.14)', text: '#334155', label: 'Sano' },
  missing: { bg: '#F1F5F9', border: 'rgba(100,116,139,0.45)', text: '#94A3B8', label: 'Ausente' },
  malocclusion: { bg: 'rgba(245,158,11,0.14)', border: '#F59E0B', text: '#B45309', label: 'Torcido' },
  caries_incipient: { bg: 'rgba(245,158,11,0.18)', border: '#F59E0B', text: '#B45309', label: 'Caries incipiente' },
  gingivitis: { bg: 'rgba(245,158,11,0.16)', border: '#D97706', text: '#B45309', label: 'Gingivitis' },
  fracture: { bg: 'rgba(249,115,22,0.16)', border: '#EA580C', text: '#C2410C', label: 'Fractura' },
  caries_deep: { bg: 'rgba(239,68,68,0.16)', border: '#EF4444', text: '#B91C1C', label: 'Caries profunda' },
  endodontics: { bg: 'rgba(239,68,68,0.22)', border: '#DC2626', text: '#991B1B', label: 'Endodoncia' },
  restoration: { bg: 'rgba(20,184,166,0.18)', border: '#0D9488', text: '#0F766E', label: 'Resina' },
  crown: { bg: 'rgba(13,148,136,0.24)', border: '#0D9488', text: '#0F766E', label: 'Corona' },
  implant: { bg: 'rgba(14,165,233,0.18)', border: '#0284C7', text: '#0369A1', label: 'Implante' },
};

/**
 * Odontograma FDI completo (32 piezas en 4 cuadrantes) + Periodontograma interactivo
 * vinculado bidireccionalmente con el Escáner Dental 3D y persistido por paciente en MySQL.
 */
export default function DentalOdontogramPanel({
  patients = [],
  selectedPatientId,
  selectedPatient,
  selectedPatientName,
  onSelectPatient,
  loadingRecord = false,
  hasSavedRecord = false,
  syncStatus = 'idle',
  teeth = [],
  onUpdateToothStatus,
  onUpdatePocket,
  onOpenScanner3D,
}) {
  const [selectedFdi, setSelectedFdi] = useState(11);
  const teethMap = new Map(teeth.map((t) => [t.fdi, t]));
  const active = teethMap.get(selectedFdi) || teeth[0];
  const hasPatient = Boolean(selectedPatientId);

  const renderQuadrant = (fdiList, title) => (
    <div style={{ padding: '0.9rem', borderRadius: '16px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B', marginBottom: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {title}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: '0.35rem' }}>
        {fdiList.map((fdi) => {
          const t = teethMap.get(fdi);
          const isMissing = t?.present === false || t?.status === 'missing';
          const st = STATUS_STYLE[t?.status] || STATUS_STYLE.healthy;
          const isSel = fdi === selectedFdi;
          return (
            <button
              key={fdi}
              type="button"
              onClick={() => setSelectedFdi(fdi)}
              style={{
                padding: '0.45rem 0.2rem',
                borderRadius: '11px',
                border: isSel ? '2px solid #0F172A' : isMissing ? '1.5px dashed rgba(100,116,139,0.55)' : `1.5px solid ${st.border}`,
                backgroundColor: st.bg,
                color: st.text,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.2rem',
              }}
            >
              <span style={{ fontSize: '0.74rem', fontWeight: 700, textDecoration: isMissing ? 'line-through' : 'none' }}>{fdi}</span>
              <span style={{ fontSize: '0.64rem', opacity: 0.85 }}>{isMissing ? 'Aus.' : `${t?.pocket_mm || 2}mm`}</span>
              {!isMissing && t?.bleeding && (
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#EF4444' }} title="Sangrado al sondaje" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const isWisdom = (fdi) => [18, 28, 38, 48].includes(fdi);
  const deepPockets = teeth.filter((t) => t.present !== false && (t.pocket_mm || 0) >= 4).length;
  const bopCount = teeth.filter((t) => t.present !== false && t.bleeding).length;
  const presentCount = teeth.filter((t) => t.present !== false && t.status !== 'missing').length;
  const flaggedCount = teeth.filter(
    (t) => t.status !== 'healthy' && !(isWisdom(t.fdi) && (t.present === false || t.status === 'missing'))
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Selector de paciente sincronizado con BD y Escáner 3D */}
      <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.9rem' }}>
        <div>
          <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
            Vinculado al Escáner 3D y Expediente MySQL
          </span>
          <h2 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.22rem', color: '#0F172A' }}>
            Odontograma FDI (ISO 3950) &amp; Periodontograma
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          <select
            aria-label="Paciente para odontograma FDI"
            className="higea-input"
            style={{
              width: 'auto',
              minWidth: '250px',
              padding: '0.54rem 0.9rem',
              fontSize: '0.84rem',
              borderColor: hasPatient ? 'rgba(13, 148, 136, 0.45)' : 'rgba(245, 158, 11, 0.7)',
              backgroundColor: hasPatient ? '#FFFFFF' : 'rgba(245, 158, 11, 0.06)',
              fontWeight: hasPatient ? 600 : 500,
            }}
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient?.(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">— Selecciona un paciente primero —</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name} ({p.medical_record_number})
              </option>
            ))}
          </select>

          {hasPatient && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.74rem',
                fontWeight: 600,
                padding: '0.32rem 0.72rem',
                borderRadius: '999px',
                backgroundColor:
                  syncStatus === 'saving'
                    ? 'rgba(245, 158, 11, 0.14)'
                    : hasSavedRecord
                      ? 'rgba(13, 148, 136, 0.12)'
                      : 'rgba(100, 116, 139, 0.1)',
                color: syncStatus === 'saving' ? '#B45309' : hasSavedRecord ? '#0F766E' : '#475569',
              }}
            >
              <Database size={13} />
              {loadingRecord
                ? 'Cargando dientes...'
                : syncStatus === 'saving'
                  ? 'Guardando en BD...'
                  : hasSavedRecord
                    ? `Sincronizado · ${selectedPatientName || 'Paciente'}`
                    : 'Sin escaneo guardado'}
            </span>
          )}

          {hasPatient && selectedPatient?.allergies && !['ninguna', 'no refiere', 'sin alergias'].includes(selectedPatient.allergies.trim().toLowerCase()) && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                fontSize: '0.73rem',
                fontWeight: 700,
                padding: '0.32rem 0.72rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#B91C1C',
              }}
            >
              Alergia: {selectedPatient.allergies}
            </span>
          )}

          <button
            type="button"
            onClick={onOpenScanner3D}
            className="btn-ghost-light"
            style={{ padding: '0.52rem 0.9rem', fontSize: '0.8rem' }}
          >
            <ScanSearch size={14} /> Ver en Escáner 3D
          </button>
        </div>
      </div>

      {!hasPatient && (
        <div
          style={{
            padding: '0.9rem 1.05rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            color: '#92400E',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            fontSize: '0.84rem',
          }}
        >
          <UserCheck size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Selecciona un paciente arriba</strong> para ver y editar su odontograma vinculado a su modelo 3D en la base de datos.
          </div>
        </div>
      )}

      {/* Resumen periodontal */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '0.9rem' }}>
        <div className="higea-card" style={{ padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>Piezas con hallazgo clínico</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 500, color: '#0F172A' }}>
            {flaggedCount} / 32
          </div>
        </div>
        <div className="higea-card" style={{ padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>Bolsas ≥ 4 mm (Periodoncia)</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 500, color: deepPockets > 0 ? '#D97706' : '#0D9488' }}>
            {deepPockets} zonas
          </div>
        </div>
        <div className="higea-card" style={{ padding: '1rem 1.2rem' }}>
          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>Índice de Sangrado (BOP)</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 500, color: bopCount > 0 ? '#DC2626' : '#0D9488' }}>
            {Math.round((bopCount / Math.max(presentCount, 1)) * 100)}%
          </div>
        </div>
      </div>

      {/* Grilla de los 4 cuadrantes FDI */}
      <div className="higea-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748B' }}>
            {hasPatient
              ? `Mostrando las 32 piezas de ${selectedPatientName || 'el paciente'}. Cada cambio que hagas aquí se refleja al instante en el Escáner 3D y se guarda automáticamente en la base de datos.`
              : 'Toca cualquier pieza para inspeccionar la nomenclatura FDI. Selecciona un paciente arriba para habilitar la edición guardada.'}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '0.85rem' }}>
          {renderQuadrant(UPPER_RIGHT, 'Cuadrante 1 · Superior Derecho (18–11)')}
          {renderQuadrant(UPPER_LEFT, 'Cuadrante 2 · Superior Izquierdo (21–28)')}
          {renderQuadrant(LOWER_RIGHT, 'Cuadrante 4 · Inferior Derecho (48–41)')}
          {renderQuadrant(LOWER_LEFT, 'Cuadrante 3 · Inferior Izquierdo (31–38)')}
        </div>
      </div>

      {/* Editor rápido de la pieza seleccionada */}
      {active && (
        <div className="higea-card higea-card-swap" style={{ padding: '1.35rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', alignItems: 'center', opacity: hasPatient ? 1 : 0.7 }}>
          <div>
            <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.1em' }}>
              EDITANDO PIEZA #{active.fdi}
            </span>
            <h3 style={{ margin: '0.2rem 0 0.35rem', fontSize: '1.12rem', color: '#0F172A' }}>{active.name}</h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#475569', lineHeight: 1.55 }}>{active.finding}</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                Condición clínica de la pieza:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {Object.entries(STATUS_STYLE).map(([key, st]) => (
                  <button
                    key={key}
                    type="button"
                    disabled={!hasPatient}
                    onClick={() => onUpdateToothStatus?.(active.fdi, key)}
                    style={{
                      border: active.status === key ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.12)',
                      backgroundColor: active.status === key ? '#0D9488' : '#FFFFFF',
                      color: active.status === key ? '#FFFFFF' : '#334155',
                      borderRadius: '999px',
                      padding: '0.28rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                    }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {active.present !== false && active.status !== 'missing' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Activity size={15} color="#0D9488" />
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Sondaje:</span>
                  {[1, 2, 3, 4, 5, 6].map((mm) => (
                    <button
                      key={mm}
                      type="button"
                      disabled={!hasPatient}
                      onClick={() => onUpdatePocket?.(active.fdi, mm, active.bleeding)}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        border: active.pocket_mm === mm ? '1.5px solid #0D9488' : '1px solid rgba(15,23,42,0.12)',
                        backgroundColor: active.pocket_mm === mm ? 'rgba(13,148,136,0.14)' : '#FFFFFF',
                        color: mm >= 4 ? '#B45309' : '#0F172A',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                      }}
                    >
                      {mm}
                    </button>
                  ))}
                  <span style={{ fontSize: '0.76rem', color: '#64748B' }}>mm</span>
                </div>

                <button
                  type="button"
                  disabled={!hasPatient}
                  onClick={() => onUpdatePocket?.(active.fdi, active.pocket_mm || 2, !active.bleeding)}
                  style={{
                    border: active.bleeding ? '1px solid #EF4444' : '1px solid rgba(15,23,42,0.14)',
                    backgroundColor: active.bleeding ? 'rgba(239,68,68,0.12)' : '#FFFFFF',
                    color: active.bleeding ? '#B91C1C' : '#475569',
                    borderRadius: '999px',
                    padding: '0.32rem 0.78rem',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  {active.bleeding ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                  {active.bleeding ? 'Con sangrado (BOP)' : 'Sin sangrado'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
