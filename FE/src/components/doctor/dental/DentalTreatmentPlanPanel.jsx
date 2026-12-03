import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Calculator,
  Database,
  UserCheck,
  ScanSearch,
  ShieldAlert,
  Pill,
  HeartPulse,
  User,
  Stethoscope,
  RefreshCw,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';

function isMeaningfulClinicalValue(val) {
  const clean = String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return Boolean(clean && !['ninguna', 'ninguno', 'ninguna conocida', 'ninguno conocido', 'ninguna registrada', 'no refiere', 'no conocidas', 'sin alergias', 'sin alergias conocidas', 'sin antecedentes', 'n/a', 'na', '-'].includes(clean));
}

function calcAgeYears(dateOfBirth) {
  if (!dateOfBirth) return null;
  const parsed = new Date(dateOfBirth);
  if (Number.isNaN(parsed.getTime())) return null;
  const diff = Date.now() - parsed.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

export default function DentalTreatmentPlanPanel({
  patients = [],
  selectedPatientId,
  selectedPatient,
  selectedPatientName,
  onSelectPatient,
  loadingRecord = false,
  hasSavedRecord = false,
  teeth = [],
  planResult,
  onPlanGenerated,
  onOpenScanner3D,
}) {
  const [budgetMode, setBudgetMode] = useState('phased');
  const [loading, setLoading] = useState(false);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [liveAiAdvice, setLiveAiAdvice] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setLiveAiAdvice(null);
  }, [selectedPatientId]);

  const hasPatient = Boolean(selectedPatientId);
  const isWisdom = (fdi) => [18, 28, 38, 48].includes(fdi);
  const flaggedTeeth = teeth.filter(
    (t) => t.status !== 'healthy' && !(isWisdom(t.fdi) && (t.present === false || t.status === 'missing'))
  );

  // Perfil clínico unificado desde el registro en vivo de MySQL (o el guardado dentro del plan)
  const liveProfile = selectedPatient
    ? {
        full_name: selectedPatient.user?.full_name || selectedPatientName || 'Paciente',
        cedula: selectedPatient.user?.cedula || 'No registrada',
        medical_record_number: selectedPatient.medical_record_number || 'Sin expediente',
        age_years: calcAgeYears(selectedPatient.date_of_birth) ?? planResult?.patient_profile?.age_years ?? null,
        blood_type: selectedPatient.blood_type || 'No registrado',
        allergies: selectedPatient.allergies || 'Ninguna registrada',
        chronic_conditions: selectedPatient.chronic_conditions || 'Ninguna registrada',
        insurance_info: selectedPatient.insurance_info || 'No especificado',
        emergency_contact: selectedPatient.emergency_contact || '',
        active_medications: (selectedPatient.medications || []).map((m) => ({
          name: m.name,
          dosage: m.dosage || '',
        })),
      }
    : planResult?.patient_profile || null;

  const hasAllergyAlert = isMeaningfulClinicalValue(liveProfile?.allergies);
  const hasChronicAlert = isMeaningfulClinicalValue(liveProfile?.chronic_conditions);
  const precautionItems = Array.isArray(planResult?.precaution_items) ? planResult.precaution_items : [];
  const activeAdvice = liveAiAdvice || planResult?.ai_clinical_advice || null;
  const allergyNote = activeAdvice?.allergy_advice || precautionItems.find((p) => p.type === 'allergy')?.detail || '';
  const chronicNote = activeAdvice?.chronic_advice || precautionItems.find((p) => p.type === 'chronic')?.detail || '';
  const medNote = activeAdvice?.medication_advice || precautionItems.find((p) => p.type === 'medication')?.detail || '';
  const generalAdvice = activeAdvice?.general_multidisciplinary_advice || '';
  const isAiLive = Boolean(activeAdvice && !activeAdvice.used_fallback);

  const handleRefreshAiAdvice = async () => {
    if (!selectedPatientId) return;
    setLoadingAdvice(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.runMultidisciplinaryAdvisor({
        patient_id: Number(selectedPatientId),
        specialty_focus: 'Ortodoncia, Odontología y Seguridad Farmacológica',
        teeth_findings: flaggedTeeth,
      });
      const data = res?.data || null;
      if (data) {
        setLiveAiAdvice({
          allergy_advice: data.allergy_advice,
          chronic_advice: data.chronic_advice,
          medication_advice: data.medication_advice,
          general_multidisciplinary_advice: data.general_multidisciplinary_advice,
          specialist_recommendations: data.specialist_recommendations,
          red_flags: data.red_flags,
          provider: data.ai_provider || res?.provider,
          model: data.ai_model || res?.model,
          used_fallback: Boolean(data.used_fallback),
        });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron generar los consejos clínicos con IA.');
    } finally {
      setLoadingAdvice(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedPatientId) {
      setErrorMsg('Selecciona un paciente primero para calcular y guardar su plan dental.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.runDentalTreatmentPlanner({
        patient_id: Number(selectedPatientId),
        teeth_findings: flaggedTeeth,
        budget_mode: budgetMode,
      });
      setLiveAiAdvice(null);
      onPlanGenerated?.(res?.data || null);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo generar el plan de tratamiento dental.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="higea-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
              Planificador Odontológico IA · Vinculado a BD
            </span>
            <h2 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.25rem', color: '#0F172A' }}>
              Plan por Fases y Presupuesto en Colones (₡)
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
              {hasPatient
                ? `Cruza automáticamente las ${flaggedTeeth.length} pieza(s) con hallazgo del Escáner 3D / Odontograma de ${selectedPatientName || 'el paciente'} con sus alergias y condiciones.`
                : 'Selecciona un paciente para ver su presupuesto guardado en MySQL o calcular uno nuevo desde su modelo 3D.'}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
            <select
              aria-label="Paciente para plan de tratamiento y costos"
              className="higea-input"
              style={{
                width: 'auto',
                minWidth: '245px',
                padding: '0.54rem 0.85rem',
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

            <select
              className="higea-input"
              disabled={!hasPatient}
              style={{ width: 'auto', padding: '0.54rem 0.85rem', fontSize: '0.84rem' }}
              value={budgetMode}
              onChange={(e) => setBudgetMode(e.target.value)}
            >
              <option value="phased">Por fases prioritarias</option>
              <option value="standard">Integral estándar</option>
              <option value="aesthetic">Enfoque estético</option>
            </select>

            <button
              type="button"
              disabled={loading || !hasPatient || loadingRecord}
              onClick={handleGenerate}
              className="btn-primary"
              style={{ padding: '0.62rem 1.2rem', fontSize: '0.84rem', opacity: !hasPatient ? 0.55 : 1 }}
            >
              <Sparkles size={15} />
              {loading ? 'Calculando plan...' : planResult ? 'Recalcular Plan IA' : 'Generar Plan IA'}
            </button>
          </div>
        </div>

        {/* Ficha clínica única y completa del paciente con consejos personalizados de IA */}
        {hasPatient && liveProfile && (
          <div
            style={{
              padding: '0.95rem 1.05rem',
              borderRadius: '14px',
              backgroundColor: hasAllergyAlert ? 'rgba(239, 68, 68, 0.045)' : '#F8FAFC',
              border: hasAllergyAlert ? '1px solid rgba(239, 68, 68, 0.28)' : '1px solid rgba(15, 23, 42, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', paddingBottom: '0.55rem', borderBottom: '1px solid rgba(15, 23, 42, 0.07)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.73rem', fontWeight: 600, color: '#0F766E' }}>
                <Stethoscope size={14} color="#0D9488" />
                <span>
                  {isAiLive
                    ? 'Consejos clínicos personalizados · Asistente Odontológico IA Higea'
                    : activeAdvice
                      ? 'Consejos clínicos del expediente'
                      : 'Expediente del paciente listo para análisis clínico IA'}
                </span>
              </div>
              <button
                type="button"
                disabled={loadingAdvice || loading}
                onClick={handleRefreshAiAdvice}
                className="btn-ghost-light"
                style={{ padding: '0.28rem 0.68rem', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <RefreshCw size={12} />
                {loadingAdvice ? 'Analizando expediente...' : activeAdvice ? 'Actualizar consejos IA' : 'Generar consejos IA'}
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
                gap: '0.85rem',
              }}
            >
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <User size={12} color="#0D9488" /> Expediente del Paciente
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0F172A', marginTop: '0.18rem' }}>
                  {liveProfile.full_name}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#475569', lineHeight: 1.45, marginTop: '0.08rem' }}>
                  Céd. {liveProfile.cedula} · {liveProfile.medical_record_number}
                  {liveProfile.age_years != null ? ` · ${liveProfile.age_years} años` : ''} · Sangre: <strong>{liveProfile.blood_type}</strong>
                </div>
                {liveProfile.emergency_contact && (
                  <div style={{ fontSize: '0.71rem', color: '#64748B', marginTop: '0.18rem' }}>
                    Emergencia: {liveProfile.emergency_contact}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 700, color: hasAllergyAlert ? '#B91C1C' : '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <ShieldAlert size={12} color={hasAllergyAlert ? '#DC2626' : '#0D9488'} /> Alergias Registradas
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: hasAllergyAlert ? 700 : 500, color: hasAllergyAlert ? '#B91C1C' : '#334155', marginTop: '0.18rem' }}>
                  {liveProfile.allergies}
                </div>
                {allergyNote && (
                  <div style={{ fontSize: '0.72rem', color: hasAllergyAlert ? '#991B1B' : '#475569', lineHeight: 1.42, marginTop: '0.24rem' }}>
                    {allergyNote}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 700, color: hasChronicAlert ? '#B45309' : '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <HeartPulse size={12} color={hasChronicAlert ? '#D97706' : '#0D9488'} /> Condiciones Crónicas
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: hasChronicAlert ? 600 : 500, color: '#334155', marginTop: '0.18rem' }}>
                  {liveProfile.chronic_conditions}
                </div>
                {chronicNote && (
                  <div style={{ fontSize: '0.72rem', color: hasChronicAlert ? '#92400E' : '#475569', lineHeight: 1.42, marginTop: '0.24rem' }}>
                    {chronicNote}
                  </div>
                )}
              </div>

              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Pill size={12} color="#0D9488" /> Medicación Activa / Seguro
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 500, color: '#334155', marginTop: '0.18rem' }}>
                  {liveProfile.active_medications?.length > 0
                    ? liveProfile.active_medications.map((m) => `${m.name} ${m.dosage}`.trim()).join(', ')
                    : 'Sin medicación activa'}
                </div>
                <div style={{ fontSize: '0.71rem', color: '#64748B', marginTop: '0.1rem' }}>
                  {liveProfile.insurance_info}
                </div>
                {medNote && (
                  <div style={{ fontSize: '0.72rem', color: '#92400E', lineHeight: 1.42, marginTop: '0.24rem' }}>
                    {medNote}
                  </div>
                )}
              </div>
            </div>

            {generalAdvice && (
              <div
                style={{
                  paddingTop: '0.6rem',
                  borderTop: '1px solid rgba(15, 23, 42, 0.07)',
                  fontSize: '0.75rem',
                  color: '#334155',
                  lineHeight: 1.48,
                }}
              >
                <strong style={{ color: '#0F766E' }}>Criterio odontológico IA: </strong>
                {generalAdvice}
              </div>
            )}
          </div>
        )}

        {/* Tira de hallazgos activos vinculados al Escáner 3D / Odontograma del paciente */}
        {hasPatient && (
          <div
            style={{
              padding: '0.75rem 0.95rem',
              borderRadius: '13px',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(15, 23, 42, 0.08)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.65rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', fontSize: '0.77rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: '#0F766E' }}>
                <Database size={13} />
                {loadingRecord
                  ? 'Cargando dientes desde BD...'
                  : hasSavedRecord
                    ? `Piezas vinculadas (${flaggedTeeth.length} hallazgos):`
                    : 'Sin escaneo 3D guardado (dentición base sana):'}
              </span>
              {flaggedTeeth.slice(0, 10).map((t) => (
                <span
                  key={t.fdi}
                  style={{
                    padding: '0.18rem 0.55rem',
                    borderRadius: '999px',
                    backgroundColor:
                      t.status === 'caries_deep' || t.status === 'endodontics'
                        ? 'rgba(239, 68, 68, 0.14)'
                        : t.present === false || t.status === 'missing'
                          ? 'rgba(15, 23, 42, 0.09)'
                          : 'rgba(245, 158, 11, 0.16)',
                    color:
                      t.status === 'caries_deep' || t.status === 'endodontics'
                        ? '#B91C1C'
                        : t.present === false || t.status === 'missing'
                          ? '#475569'
                          : '#B45309',
                    fontWeight: 600,
                    fontSize: '0.72rem',
                  }}
                >
                  #{t.fdi} {t.present === false || t.status === 'missing' ? 'Ausente' : t.status === 'caries_deep' ? 'Caries' : t.status === 'malocclusion' ? 'Torcido' : t.status}
                </span>
              ))}
              {flaggedTeeth.length === 0 && !loadingRecord && (
                <span style={{ color: '#0F766E', fontWeight: 500 }}>Sin caries ni ausencias (solo mantenimiento preventivo)</span>
              )}
            </div>

            {onOpenScanner3D && (
              <button
                type="button"
                onClick={onOpenScanner3D}
                className="btn-ghost-light"
                style={{ padding: '0.34rem 0.72rem', fontSize: '0.74rem' }}
              >
                <ScanSearch size={13} /> Ir al Escáner 3D
              </button>
            )}
          </div>
        )}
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
            <strong>Selecciona un paciente primero</strong> para cargar sus hallazgos dentales y su plan de tratamiento guardado en la base de datos.
          </div>
        </div>
      )}

      {errorMsg && (
        <div style={{ padding: '0.85rem 1rem', borderRadius: '13px', backgroundColor: 'rgba(239,68,68,0.08)', color: '#B91C1C', fontSize: '0.85rem' }}>
          {errorMsg}
        </div>
      )}

      {!planResult ? (
        <div className="higea-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
          <Calculator size={28} color="#0D9488" style={{ marginBottom: '0.6rem' }} />
          <div style={{ fontSize: '0.94rem', color: '#0F172A', fontWeight: 500 }}>
            {hasPatient
              ? `Aún no hay un presupuesto guardado para ${selectedPatientName || 'este paciente'}`
              : 'Selecciona un paciente para ver o calcular su presupuesto'}
          </div>
          <p style={{ margin: '0.35rem auto 0', maxWidth: '480px', fontSize: '0.84rem' }}>
            {hasPatient
              ? 'Haz clic en «Generar Plan IA» para organizar automáticamente sus hallazgos del Escáner 3D / Odontograma por fases clínicas y guardarlo en su expediente.'
              : 'Cada paciente conserva en MySQL su propio modelo 3D, odontograma y presupuesto por fases.'}
          </p>
        </div>
      ) : (
        <div className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {/* Resumen financiero y explicación al paciente (Blanco limpio con acento Teal Higea) */}
          <div
            className="higea-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '20px',
              backgroundColor: 'rgba(255, 255, 255, 0.94)',
              color: '#0F172A',
              padding: '1.5rem',
              border: '1px solid rgba(13, 148, 136, 0.22)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '1.25rem',
              alignItems: 'center',
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 60%, #5EEAD4 100%)',
              }}
            />
            <div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                Inversión Total Estimada
              </span>
              <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.85rem, 3.2vw, 2.4rem)', color: '#0F172A', marginTop: '0.25rem' }}>
                ₡{(planResult.total_crc || 0).toLocaleString('es-CR')}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#0F766E', fontWeight: 500 }}>
                Aprox. ${planResult.total_usd || 0} USD · {planResult.estimated_sessions || 2} cita(s) estimadas
              </div>
            </div>

            <div style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#F5FBFA', border: '1px solid rgba(13, 148, 136, 0.16)', fontSize: '0.85rem', color: '#334155', lineHeight: 1.6 }}>
              <strong style={{ display: 'block', color: '#0D9488', fontSize: '0.74rem', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
                Explicación sugerida para el paciente
              </strong>
              {planResult.patient_explanation}
            </div>
          </div>

          {/* Fases detalladas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
            {(planResult.phases || []).map((phase, idx) => (
              <div key={idx} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>{phase.phase}</strong>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0D9488', backgroundColor: 'rgba(13,148,136,0.1)', padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
                    {phase.sessions} cita(s)
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {phase.items.map((item, j) => (
                    <div key={j} style={{ padding: '0.68rem 0.8rem', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.06)', display: 'flex', justifyContent: 'space-between', gap: '0.6rem', alignItems: 'center' }}>
                      <div style={{ fontSize: '0.81rem', color: '#334155' }}>
                        <CheckCircle2 size={13} color="#0D9488" style={{ marginRight: '0.35rem', verticalAlign: '-2px' }} />
                        {item.fdi ? <strong>#{item.fdi} · </strong> : null}
                        {item.procedure}
                      </div>
                      <strong style={{ fontSize: '0.8rem', color: '#0F172A', whiteSpace: 'nowrap' }}>
                        ₡{(item.cost_crc || 0).toLocaleString('es-CR')}
                      </strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: '0.6rem', borderTop: '1px solid rgba(15,23,42,0.08)', display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span style={{ color: '#64748B' }}>Subtotal de fase</span>
                  <strong style={{ color: '#0D9488' }}>₡{(phase.subtotal_crc || 0).toLocaleString('es-CR')}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
