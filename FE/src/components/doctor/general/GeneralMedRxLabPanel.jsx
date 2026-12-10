import React, { useMemo, useState } from 'react';
import {
  Pill,
  FlaskConical,
  Sparkles,
  Plus,
  Printer,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';

function printPrescriptionPdf({ patient, doctorName, prescriptions, diagnosis, cie10 }) {
  const today = new Date().toLocaleDateString('es-CR', { year: 'numeric', month: 'long', day: 'numeric' });
  const rows = prescriptions
    .map(
      (rx, i) => `
      <div style="border:1px solid #E2E8F0; border-radius:9px; padding:10px 12px; margin-bottom:8px;">
        <div style="font-weight:700; font-size:13px; color:#0F172A;">${i + 1}. ${rx.medication} — ${rx.dosage} (${rx.route || 'Oral'})</div>
        <div style="font-size:11.5px; color:#0F766E; font-weight:600; margin-top:2px;">${rx.frequency} · Duración: ${rx.duration}</div>
        ${rx.instructions ? `<div style="font-size:11px; color:#334155; margin-top:4px;">Indicaciones: ${rx.instructions}</div>` : ''}
      </div>`
    )
    .join('');

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>Receta Médica Higea</title>
  <style>@page{size:A4;margin:15mm;} body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0F172A;margin:0;}</style>
  </head><body>
    <div style="display:flex;justify-content:space-between;border-bottom:2.5px solid #0D9488;padding-bottom:10px;margin-bottom:14px;">
      <div><div style="font-size:20px;font-weight:800;color:#0F766E;letter-spacing:0.08em;">HIGEA · MEDICINA GENERAL</div><div style="font-size:11px;color:#475569;">Receta Médica Electrónica Validada</div></div>
      <div style="text-align:right;font-size:11px;color:#334155;"><div><strong>Fecha:</strong> ${today}</div><div><strong>Expediente:</strong> ${patient?.medical_record_number || 'N/D'}</div></div>
    </div>
    <div style="background:#F4FAF9;border:1px solid #CCFBF1;border-radius:9px;padding:10px 12px;margin-bottom:14px;font-size:12px;">
      <div><strong>Paciente:</strong> ${patient?.user?.full_name || 'Paciente'}</div>
      <div><strong>Diagnóstico:</strong> ${diagnosis || 'Consulta Medicina General'} ${cie10 ? `(CIE-10: ${cie10})` : ''}</div>
      <div><strong>Alergias registradas:</strong> ${patient?.allergies || 'Ninguna conocida'}</div>
    </div>
    <h3 style="color:#0F766E;font-size:13px;text-transform:uppercase;letter-spacing:0.05em;">Rp / Prescripción Farmacológica</h3>
    ${rows}
    <div style="margin-top:28px;border-top:1px solid #CBD5E1;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;color:#475569;">
      <div><strong>Médico tratante:</strong> ${doctorName}</div>
      <div>Firma y Código Médico · Higea Costa Rica</div>
    </div>
  </body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 250);
}

export default function GeneralMedRxLabPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  generalRecord,
  onSaveRecord,
  saving = false,
  doctorName = 'Medicina General · Higea',
}) {
  const prescriptions = generalRecord?.prescriptions || [];
  const labOrders = generalRecord?.lab_orders || [];

  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('Cada 12 horas');
  const [duration, setDuration] = useState('7 días');
  const [instructions, setInstructions] = useState('');
  const [checkingRx, setCheckingRx] = useState(false);
  const [rxCheck, setRxCheck] = useState(null);

  const [newLabTest, setNewLabTest] = useState('');
  const [newLabCat, setNewLabCat] = useState('Metabólico');
  const [feedback, setFeedback] = useState(null);

  const activePatient = useMemo(
    () => patients.find((p) => Number(p.id) === Number(selectedPatientId)) || null,
    [patients, selectedPatientId]
  );

  const handleValidateDrugAi = async () => {
    if (!selectedPatientId || medName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Escribe el nombre del medicamento para validar alergias e interacciones.' });
      return;
    }
    setCheckingRx(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedRxCheck({
        patient_id: selectedPatientId,
        medication_name: medName.trim(),
        dosage,
        frequency,
        duration,
        indication: generalRecord?.primary_diagnosis || '',
      });
      const out = res?.data || res || {};
      setRxCheck(out);
      if (out.recommended_instructions && !instructions.trim()) {
        setInstructions(out.recommended_instructions);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo validar el fármaco con IA.' });
    } finally {
      setCheckingRx(false);
    }
  };

  const handleAddPrescription = async (e) => {
    e.preventDefault();
    if (!generalRecord || !medName.trim() || !dosage.trim()) {
      setFeedback({ type: 'error', text: 'Completa medicamento y dosis para añadir a la receta.' });
      return;
    }
    const entry = {
      id: `rx-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      medication: medName.trim(),
      dosage: dosage.trim(),
      frequency: frequency.trim() || 'Según indicación',
      duration: duration.trim() || '7 días',
      route: 'Oral',
      instructions: instructions.trim(),
      safety_status: rxCheck?.safety_status || 'safe',
    };
    const ok = await onSaveRecord({ ...generalRecord, prescriptions: [entry, ...prescriptions] }, true);
    if (ok) {
      setMedName('');
      setDosage('');
      setInstructions('');
      setRxCheck(null);
      setFeedback({ type: 'success', text: `Medicamento "${entry.medication}" agregado a la receta electrónica.` });
    }
  };

  const handleRemoveRx = async (id) => {
    if (!generalRecord) return;
    await onSaveRecord({ ...generalRecord, prescriptions: prescriptions.filter((r) => r.id !== id) }, true);
  };

  const handleAddLabOrder = async (e) => {
    e.preventDefault();
    if (!generalRecord || !newLabTest.trim()) return;
    const order = {
      id: `lab-${Date.now()}`,
      test: newLabTest.trim(),
      category: newLabCat,
      priority: 'normal',
      status: 'pendiente',
      date: new Date().toISOString().slice(0, 10),
    };
    const ok = await onSaveRecord({ ...generalRecord, lab_orders: [order, ...labOrders] }, true);
    if (ok) {
      setNewLabTest('');
      setFeedback({ type: 'success', text: `Orden de laboratorio "${order.test}" registrada en MySQL.` });
    }
  };

  const handleToggleLabStatus = async (id) => {
    if (!generalRecord) return;
    const next = labOrders.map((l) =>
      l.id === id ? { ...l, status: l.status === 'completado' ? 'pendiente' : 'completado' } : l
    );
    await onSaveRecord({ ...generalRecord, lab_orders: next }, true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="gm-rx-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="gm-rx-patient"
            value={selectedPatientId || ''}
            onChange={(e) => {
              setRxCheck(null);
              onSelectPatient(Number(e.target.value));
            }}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`} · {p.medical_record_number || ''}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={prescriptions.length === 0}
          onClick={() =>
            printPrescriptionPdf({
              patient: activePatient,
              doctorName,
              prescriptions,
              diagnosis: generalRecord?.primary_diagnosis,
              cie10: generalRecord?.cie10_code,
            })
          }
          className="btn-primary"
          style={{ padding: '0.52rem 1.05rem', fontSize: '0.8rem' }}
        >
          <Printer size={14} /> Imprimir / Guardar Receta PDF
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Grid: Receta Electrónica + Validador Farmacológico IA | Órdenes de Laboratorio */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        <div className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Pill size={17} color="#0D9488" /> Receta Electrónica y Validador de Interacciones IA
          </h3>

          <form onSubmit={handleAddPrescription} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.55rem' }}>
              <input
                type="text"
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Medicamento (ej. Amoxicilina, Losartán...)"
                className="higea-input"
                style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }}
              />
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="Dosis (ej. 500 mg)"
                className="higea-input"
                style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="Frecuencia (ej. Cada 8 horas)"
                className="higea-input"
                style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }}
              />
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Duración (ej. 7 días)"
                className="higea-input"
                style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }}
              />
            </div>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Indicaciones para el paciente..."
              className="higea-input"
              style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }}
            />

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" disabled={checkingRx || !medName.trim()} onClick={handleValidateDrugAi} className="btn-ghost-light" style={{ padding: '0.48rem 0.88rem', fontSize: '0.78rem', borderColor: 'rgba(13,148,136,0.35)', color: '#0F766E' }}>
                <Sparkles size={14} /> {checkingRx ? 'Verificando alergias...' : 'Validar Alergias e Interacciones IA'}
              </button>
              <button type="submit" disabled={saving || rxCheck?.safety_status === 'contraindicated'} className="btn-primary" style={{ padding: '0.48rem 0.95rem', fontSize: '0.78rem' }}>
                <Plus size={14} /> Añadir a Receta
              </button>
            </div>
          </form>

          {rxCheck && (
            <div
              style={{
                padding: '0.78rem 0.9rem',
                borderRadius: '11px',
                backgroundColor: rxCheck.safety_status === 'contraindicated' ? '#FEF2F2' : rxCheck.safety_status === 'caution' ? '#FFFBEB' : '#ECFDF5',
                border: `1px solid ${rxCheck.safety_status === 'contraindicated' ? '#FECACA' : rxCheck.safety_status === 'caution' ? '#FDE68A' : '#A7F3D0'}`,
                color: rxCheck.safety_status === 'contraindicated' ? '#991B1B' : rxCheck.safety_status === 'caution' ? '#92400E' : '#065F46',
                fontSize: '0.78rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.32rem',
              }}
            >
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldAlert size={14} /> {rxCheck.safety_label}
              </strong>
              <div>{rxCheck.allergy_alert}</div>
              {Array.isArray(rxCheck.interactions) && rxCheck.interactions.length > 0 && (
                <div>{rxCheck.interactions.join(' ')}</div>
              )}
              {rxCheck.alternative_suggestion && (
                <div><strong>Alternativa sugerida:</strong> {rxCheck.alternative_suggestion}</div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.2rem' }}>
            {prescriptions.map((rx) => (
              <div key={rx.id} style={{ padding: '0.75rem 0.88rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                    {rx.medication} · {rx.dosage}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#0F766E', fontWeight: 600 }}>
                    {rx.frequency} · {rx.duration}
                  </div>
                  {rx.instructions && <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '0.16rem' }}>{rx.instructions}</div>}
                </div>
                <button type="button" onClick={() => handleRemoveRx(rx.id)} style={{ border: 'none', background: 'transparent', color: '#94A3B8', cursor: 'pointer', padding: '0.2rem' }}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Órdenes de Laboratorio */}
        <div className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <FlaskConical size={17} color="#0D9488" /> Órdenes de Laboratorio y Gabinete ({labOrders.length})
          </h3>

          <form onSubmit={handleAddLabOrder} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={newLabTest}
              onChange={(e) => setNewLabTest(e.target.value)}
              placeholder="Ej. Hemograma completo, HbA1c, TSH, Perfil lipídico..."
              className="higea-input"
              style={{ flex: 1, minWidth: '180px', padding: '0.46rem 0.72rem', fontSize: '0.81rem' }}
            />
            <select value={newLabCat} onChange={(e) => setNewLabCat(e.target.value)} className="higea-input" style={{ width: 'auto', padding: '0.46rem 0.65rem', fontSize: '0.78rem' }}>
              <option value="Metabólico">Metabólico</option>
              <option value="Cardiovascular">Cardiovascular</option>
              <option value="Hematología">Hematología</option>
              <option value="Renal">Renal</option>
              <option value="Endocrinología">Endocrinología</option>
            </select>
            <button type="submit" disabled={saving || !newLabTest.trim()} className="btn-primary" style={{ padding: '0.46rem 0.85rem', fontSize: '0.78rem' }}>
              <Plus size={14} /> Ordenar
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {labOrders.map((l) => (
              <div key={l.id} style={{ padding: '0.72rem 0.85rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>{l.test}</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{l.category} · {l.date} {l.result ? `· ${l.result}` : ''}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleLabStatus(l.id)}
                  style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: '999px',
                    fontSize: '0.71rem',
                    fontWeight: 700,
                    border: 'none',
                    backgroundColor: l.status === 'completado' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.16)',
                    color: l.status === 'completado' ? '#047857' : '#B45309',
                    cursor: 'pointer',
                  }}
                >
                  {l.status === 'completado' ? 'Completado' : 'Pendiente'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
