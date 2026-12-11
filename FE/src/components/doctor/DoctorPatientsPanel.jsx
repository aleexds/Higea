import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Pill,
  FileText,
  ScanSearch,
  Sparkles,
  Plus,
  CheckCircle2,
  ClipboardList,
  Phone,
  Mail,
  ShieldAlert,
  UserPlus,
  Building2,
  HeartPulse,
  Calendar,
  Clock,
  Edit3,
  Stethoscope,
  Activity,
  ShieldCheck,
  User,
  Box,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';
import AddRegisteredPatientModal from './AddRegisteredPatientModal';
import MedicalImaging3DCanvas from './imaging/MedicalImaging3DCanvas';
import GeneralMedPrimaryControlCard from './general/GeneralMedPrimaryControlCard';

const STATUS_BADGE = {
  stable: { label: 'Estable', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  observation: { label: 'En observación', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  critical: { label: 'Prioritario', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
};

const GENDER_LABELS = {
  M: 'Masculino',
  F: 'Femenino',
  other: 'Otro',
  unspecified: 'No especificado',
};

const MODALITY_LABELS = {
  xray: 'Rayos X',
  ct: 'TAC',
  mri: 'Resonancia (RM)',
  ultrasound: 'Ultrasonido',
  lab_panel: 'Laboratorio',
  other: 'Otro',
};

const ORDER_TYPES = {
  radiology: 'Radiología',
  laboratory: 'Laboratorio',
  pharmacy: 'Farmacia',
  consultation: 'Interconsulta',
};

const PRIORITY_BADGE = {
  low: { label: 'Baja', bg: '#F1F5F9', color: '#475569' },
  normal: { label: 'Normal', bg: 'rgba(13, 148, 136, 0.11)', color: '#0F766E' },
  high: { label: 'Alta', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  urgent: { label: 'Urgente', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
};

const TIME_SLOTS = [
  { value: 'morning', label: 'Mañana' },
  { value: 'noon', label: 'Mediodía' },
  { value: 'afternoon', label: 'Tarde' },
  { value: 'night', label: 'Noche' },
];

const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

function isRealClinicalAlert(val) {
  const clean = String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return Boolean(
    clean &&
      ![
        'ninguna',
        'ninguno',
        'ninguna conocida',
        'ninguno conocido',
        'ninguna registrada',
        'no refiere',
        'no conocidas',
        'sin alergias',
        'sin alergias conocidas',
        'sin antecedentes',
        'n/a',
        'na',
        '-',
      ].includes(clean)
  );
}

function calcAge(dob) {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
}

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'PT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateCR(iso, includeTime = false) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

const DENTAL_MODALITY_LABELS = {
  xray: 'Radiografía Panorámica / Periapical',
  ct: 'CBCT / Tomografía Dental 3D',
  other: 'Cefalometría / Escaneo Intraoral',
};

const DENTAL_ORDER_TYPES = {
  radiology: 'Imagenología Dental',
  laboratory: 'Laboratorio Ortodoncia / Prótesis',
  pharmacy: 'Farmacia Odontológica',
  consultation: 'Interconsulta Odontológica',
};

const IMAGING_MODALITY_LABELS = {
  ultrasound: 'Ultrasonido (General / Doppler)',
  xray: 'Rayos X Digital',
};

const IMAGING_ORDER_TYPES = {
  radiology: 'Estudio de Imágenes (US / RX)',
  consultation: 'Interconsulta Especializada',
};

function isDentalAreaName(area) {
  return /ortodon|odont|periodon|endodon|maxilo|dental|rehabilitaci[oó]n oral/i.test(String(area || ''));
}

export default function DoctorPatientsPanel({
  patients = [],
  doctorSpecialty = '',
  allowReceptionActions = false,
  onDataChanged,
  onJumpToValidation,
  onOpenPatientScanner3D,
}) {
  const isDentist = useMemo(() => /odontolog|ortodon|dent/i.test(doctorSpecialty || ''), [doctorSpecialty]);
  const isImaging = useMemo(() => /im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(doctorSpecialty || ''), [doctorSpecialty]);
  const isPhysio = useMemo(() => /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol|terapia\s+f[ií]sica/i.test(doctorSpecialty || ''), [doctorSpecialty]);
  const isNutrition = useMemo(() => /nutrici[oó]n|diet[eé]t|metabolis/i.test(doctorSpecialty || ''), [doctorSpecialty]);
  const isGeneralMed = useMemo(() => /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(doctorSpecialty || ''), [doctorSpecialty]);
  const activeModalities = isDentist
    ? DENTAL_MODALITY_LABELS
    : isImaging
    ? IMAGING_MODALITY_LABELS
    : MODALITY_LABELS;
  const activeOrderTypes = isDentist
    ? DENTAL_ORDER_TYPES
    : isImaging
    ? IMAGING_ORDER_TYPES
    : ORDER_TYPES;

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(patients[0]?.id || null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [ehrTab, setEhrTab] = useState('summary'); // 'summary' | 'studies' | 'medications' | 'history'
  const [activeAction, setActiveAction] = useState(null); // 'edit' | 'order' | 'study' | 'medication' | null
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [aiBusyId, setAiBusyId] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingAreaPatient, setEditingAreaPatient] = useState(null);
  const [expanded3DStudyId, setExpanded3DStudyId] = useState(null);
  const [patientAlerts, setPatientAlerts] = useState([]);

  useEffect(() => {
    let active = true;
    clinicalApi
      .getPatientAlerts()
      .then((res) => {
        if (active) setPatientAlerts(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [patients]);

  // Formularios inline
  const [profileForm, setProfileForm] = useState({
    clinical_status: 'stable',
    blood_type: '',
    gender: 'unspecified',
    date_of_birth: '',
    allergies: '',
    chronic_conditions: '',
    insurance_info: '',
    emergency_contact: '',
  });
  const [orderForm, setOrderForm] = useState({ order_type: 'radiology', title: '', priority: 'normal', description: '' });
  const [studyForm, setStudyForm] = useState({
    modality: isDentist ? 'xray' : isImaging ? 'ultrasound' : 'ct',
    title: '',
  });
  const [medForm, setMedForm] = useState({
    name: '',
    dosage: '',
    route: 'oral',
    instructions: '',
    food_warnings: '',
    start_date: new Date().toISOString().slice(0, 10),
    time_of_day: 'morning',
    scheduled_time: '08:00',
    dose_amount: '1 tableta',
  });

  useEffect(() => {
    if (!selectedId && patients.length > 0) {
      setSelectedId(patients[0].id);
    }
  }, [patients, selectedId]);

  const loadDetail = async (id, { silent = false } = {}) => {
    if (!id) return;
    if (!silent) {
      setLoadingDetail(true);
      setAiResult(null);
      setActiveAction(null);
    }
    try {
      const res = await clinicalApi.getPatientDetail(id);
      const data = res?.data || null;
      setDetail(data);
      if (data) {
        setProfileForm({
          clinical_status: data.clinical_status || 'stable',
          blood_type: data.blood_type || '',
          gender: data.gender || 'unspecified',
          date_of_birth: data.date_of_birth || '',
          allergies: data.allergies || '',
          chronic_conditions: data.chronic_conditions || '',
          insurance_info: data.insurance_info || '',
          emergency_contact: data.emergency_contact || '',
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo cargar el expediente.' });
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const name = (p.user?.full_name || '').toLowerCase();
      const cedula = (p.user?.cedula || '').toLowerCase();
      const mrn = (p.medical_record_number || '').toLowerCase();
      return name.includes(q) || cedula.includes(q) || mrn.includes(q);
    });
  }, [patients, search]);

  // Resumen dental si existe `dentalRecord` (estrictamente oculto para Imágenes Médicas, Fisioterapia, Nutrición y Medicina General)
  const dentalStats = useMemo(() => {
    if (isImaging || isPhysio || isNutrition || isGeneralMed) return null;
    const rec = detail?.dentalRecord;
    if (!rec) return null;
    const teeth = Array.isArray(rec.teeth_json) ? rec.teeth_json : [];
    const isWisdom = (fdi) => [18, 28, 38, 48].includes(Number(fdi));
    const caries = teeth.filter((t) => t.present !== false && ['caries_deep', 'caries_incipient', 'endodontics'].includes(t.status));
    const missing = teeth.filter((t) => !isWisdom(t.fdi) && (t.present === false || t.status === 'missing'));
    const crooked = teeth.filter((t) => t.present !== false && t.status === 'malocclusion');
    const planTotal = rec.treatment_plan_json?.total_crc || null;
    return {
      score: rec.oral_health_score ?? 100,
      occlusion: rec.occlusion_class || 'Registrado',
      cariesCount: caries.length,
      missingCount: missing.length,
      crookedCount: crooked.length,
      planTotal,
      updatedAt: rec.updated_at || rec.updatedAt,
    };
  }, [detail]);

  // Línea de tiempo cronológica unificada del expediente
  const timelineEvents = useMemo(() => {
    if (!detail) return [];
    const items = [];
    (detail.appointments || []).forEach((a) => {
      items.push({
        id: `appt-${a.id}`,
        date: a.scheduled_at,
        kind: 'Cita',
        title: a.reason,
        meta: `${a.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'} · Estado: ${a.status}`,
        tone: '#0D9488',
      });
    });
    (detail.diagnosticReports || []).forEach((r) => {
      items.push({
        id: `rep-${r.id}`,
        date: r.validated_at || r.created_at || r.createdAt,
        kind: r.status === 'approved' ? 'Reporte Firmado' : 'Reporte Pendiente',
        title: (r.conclusion || r.findings || `Reporte clínico #${r.id}`).slice(0, 120),
        meta: `Prioridad: ${r.priority || 'normal'} · Estado: ${r.status}`,
        tone: r.status === 'approved' ? '#0F766E' : '#D97706',
      });
    });
    (detail.diagnosticStudies || []).forEach((st) => {
      items.push({
        id: `st-${st.id}`,
        date: st.performed_at || st.created_at || st.createdAt,
        kind: activeModalities[st.modality] || MODALITY_LABELS[st.modality] || 'Estudio',
        title: st.title,
        meta: `${st.reports?.length || 0} reporte(s) asociado(s)`,
        tone: '#14B8A6',
      });
    });
    (detail.medications || []).forEach((m) => {
      items.push({
        id: `med-${m.id}`,
        date: m.start_date || m.created_at || m.createdAt,
        kind: 'Receta',
        title: `${m.name} ${m.dosage}`.trim(),
        meta: m.instructions || `Vía ${m.route || 'oral'}`,
        tone: '#0D9488',
      });
    });
    (detail.clinicalOrders || []).forEach((o) => {
      items.push({
        id: `ord-${o.id}`,
        date: o.created_at || o.createdAt,
        kind: `Orden · ${activeOrderTypes[o.order_type] || ORDER_TYPES[o.order_type] || o.order_type}`,
        title: o.title,
        meta: `Prioridad: ${o.priority}`,
        tone: '#0F172A',
      });
    });

    return items
      .filter((x) => x.date)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [detail]);

  const handleSaveClinicalProfile = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.updatePatientClinicalProfile(detail.id, {
        clinical_status: profileForm.clinical_status,
        blood_type: profileForm.blood_type || undefined,
        gender: profileForm.gender,
        date_of_birth: profileForm.date_of_birth || undefined,
        allergies: profileForm.allergies,
        chronic_conditions: profileForm.chronic_conditions,
        insurance_info: profileForm.insurance_info,
        emergency_contact: profileForm.emergency_contact,
      });
      if (res?.data) setDetail(res.data);
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Expediente clínico actualizado en MySQL correctamente.' });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudieron guardar los cambios clínicos.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!detail || !orderForm.title.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.createOrder({
        patient_id: detail.id,
        order_type: orderForm.order_type,
        title: orderForm.title.trim(),
        priority: orderForm.priority,
        description: orderForm.description.trim() || undefined,
      });
      setOrderForm({ order_type: 'radiology', title: '', priority: 'normal', description: '' });
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Orden clínica registrada en el expediente.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo crear la orden clínica.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStudy = async (e) => {
    e.preventDefault();
    if (!detail || !studyForm.title.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.createStudy({
        patient_id: detail.id,
        modality: studyForm.modality,
        title: studyForm.title.trim(),
      });
      setStudyForm({ modality: 'ct', title: '' });
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Estudio diagnóstico registrado. Puedes generar un pre-informe con IA.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo registrar el estudio.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMedication = async (e) => {
    e.preventDefault();
    if (!detail || !medForm.name.trim() || !medForm.dosage.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.prescribeMedication({
        patient_id: detail.id,
        name: medForm.name.trim(),
        dosage: medForm.dosage.trim(),
        route: medForm.route || 'oral',
        instructions: medForm.instructions.trim() || undefined,
        food_warnings: medForm.food_warnings.trim() || undefined,
        start_date: medForm.start_date,
        schedules: [
          {
            time_of_day: medForm.time_of_day,
            scheduled_time: medForm.scheduled_time,
            dose_amount: medForm.dose_amount || '1 dosis',
          },
        ],
      });
      setMedForm((prev) => ({ ...prev, name: '', dosage: '', instructions: '', food_warnings: '' }));
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Medicamento y horario prescritos correctamente.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo prescribir el medicamento.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunRadiologyAi = async (study) => {
    setAiBusyId(`study-${study.id}`);
    setFeedback(null);
    try {
      const res = await clinicalApi.runRadiologyPreAnalysis({
        study_id: study.id,
        clinical_notes: `Estudio ${study.title} de ${detail?.user?.full_name || 'paciente'}.`,
      });
      setFeedback({
        type: 'success',
        text: `Borrador de pre-análisis generado (${res?.data?.priority || 'normal'}). Revísalo en Validación y Firma Médica.`,
        jumpToValidation: true,
      });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo ejecutar el pre-análisis IA.' });
    } finally {
      setAiBusyId(null);
    }
  };

  const handleCheckInteractions = async () => {
    if (!detail) return;
    setAiBusyId('interactions');
    setFeedback(null);
    try {
      const res = await clinicalApi.runMedicationInteraction({
        patient_id: detail.id,
        additional_substances: isDentist
          ? ['Anestésico local con epinefrina', 'Antibiótico / Analgésico odontológico']
          : ['Contraste yodado'],
      });
      const data = res?.data || {};
      setAiResult({
        title: isDentist
          ? 'Verificación de Seguridad Farmacológica Odontológica (IA)'
          : 'Verificación de Interacciones Farmacológicas (IA)',
        body: data.summary || data.recommendation || 'Análisis completado.',
        alerts: Array.isArray(data.alerts) ? data.alerts : [],
      });
      setEhrTab('summary');
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo verificar interacciones.' });
    } finally {
      setAiBusyId(null);
    }
  };

  const handleRunClinicalAiSummary = async () => {
    if (!detail) return;
    setAiBusyId('ai-ehr');
    setFeedback(null);
    try {
      const res = await clinicalApi.runMultidisciplinaryAdvisor({
        patient_id: detail.id,
        specialty_focus: isDentist
          ? 'Ortodoncia, Odontología y Seguridad Farmacológica en Sillón'
          : isImaging
            ? 'Imágenes Médicas (Rayos X Digitales, Ultrasonido, Doppler y TAC)'
            : isPhysio
              ? 'Fisioterapia y Rehabilitación Funcional'
              : isNutrition
                ? 'Nutrición Clínica y Metabolismo'
                : isGeneralMed
                  ? 'Medicina General y Atención Primaria'
                  : doctorSpecialty || 'Medicina Clínica',
        clinical_question: isDentist
          ? 'Genera una valoración ejecutiva exclusivamente odontológica y ortodóntica del paciente destacando seguridad en sillón, alergias, manejo de anestesia y prioridades bucodentales.'
          : isImaging
            ? 'Genera una valoración ejecutiva exclusivamente de Imágenes Médicas del paciente destacando estudios radiológicos/ecográficos/TAC activos, seguridad de medios de contraste, alergias y seguimiento diagnóstico. No menciones odontología ni otras áreas.'
            : isPhysio
              ? 'Genera una valoración ejecutiva exclusivamente de Fisioterapia y Rehabilitación Funcional del paciente destacando dolor EVA, mapa corporal, seguridad cardiopulmonar/alergias en sesión y prioridades terapéuticas. No menciones odontología ni imágenes médicas.'
              : isNutrition
                ? 'Genera una valoración ejecutiva exclusivamente de Nutrición Clínica y Metabolismo del paciente destacando composición corporal, metas calóricas, carga glucémica, alergias/intolerancias e interacciones fármaco-nutriente. No menciones odontología, fisioterapia ni imágenes médicas.'
                : isGeneralMed
                  ? 'Genera una valoración ejecutiva de Medicina General y Atención Primaria integrando obligatoriamente los signos vitales y antropometría registrados (estatura, peso, IMC, pulso cardíaco, presión arterial, frecuencia respiratoria, temperatura, SpO2 y glucemia), los antecedentes de registro (alergias, condiciones crónicas, tipo de sangre, edad) y las áreas médicas donde el paciente tiene procesos activos, proponiendo recomendaciones concretas y prioridades de derivación.'
                  : 'Genera una valoración ejecutiva integral del expediente médico destacando riesgos, interacciones y próximos pasos prioritarios.',
      });
      const envelope = res?.data || {};
      const data = envelope?.data || envelope;
      setAiResult({
        title: isDentist
          ? 'Valoración Odontológica y Ortodóntica IA Higea'
          : isImaging
            ? 'Valoración de Imágenes Médicas IA Higea'
            : isPhysio
              ? 'Valoración de Fisioterapia y Rehabilitación IA Higea'
              : isNutrition
                ? 'Valoración de Nutrición Clínica y Metabolismo IA Higea'
                : isGeneralMed
                  ? 'Valoración Integral de Medicina General IA Higea'
                  : 'Valoración Clínica Integral IA Higea',
        body: data.direct_answer || data.general_multidisciplinary_advice || 'Evaluación generada.',
        allergyAdvice: data.allergy_advice,
        chronicAdvice: data.chronic_advice,
        medAdvice: data.medication_advice,
        specialties: Array.isArray(data.specialist_recommendations) ? data.specialist_recommendations : [],
        redFlags: Array.isArray(data.red_flags) ? data.red_flags : [],
      });
      setEhrTab('summary');
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar el resumen clínico con IA.' });
    } finally {
      setAiBusyId(null);
    }
  };

  const handleMarkAttendance = async (apptId, attendanceStatus) => {
    if (!detail) return;
    setFeedback(null);
    try {
      await clinicalApi.updateAppointmentStatus(apptId, { attendance_status: attendanceStatus });
      setFeedback({
        type: 'success',
        text:
          attendanceStatus === 'present'
            ? 'Asistencia registrada como Presente en el expediente.'
            : 'Inasistencia registrada como Ausente en el expediente.',
      });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo actualizar la asistencia de la cita.' });
    }
  };

  const hasAllergyAlert = isRealClinicalAlert(detail?.allergies);
  const hasChronicAlert = isRealClinicalAlert(detail?.chronic_conditions);
  const ageYears = calcAge(detail?.date_of_birth);
  const detailBadge = STATUS_BADGE[detail?.clinical_status] || STATUS_BADGE.stable;

  return (
    <div className="higea-ehr-layout">
      {/* Columna izquierda: cartera compacta de pacientes */}
      <aside className="higea-card" style={{ padding: '1.15rem', position: 'sticky', top: '86px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.98rem', color: '#0F172A' }}>
            Cartera ({patients.length})
          </h2>
          {allowReceptionActions ? (
            <button
              type="button"
              onClick={() => {
                setEditingAreaPatient(null);
                setAddModalOpen(true);
              }}
              className="btn-primary"
              style={{ padding: '0.4rem 0.78rem', fontSize: '0.74rem' }}
            >
              <UserPlus size={13} /> Añadir
            </button>
          ) : (
            <span style={{ fontSize: '0.67rem', color: '#0F766E', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.18)', padding: '0.18rem 0.52rem', borderRadius: '999px', fontWeight: 600 }}>
              Admisión en Clínica
            </span>
          )}
        </div>

        {/* Alertas de Check-in Diario enviadas desde el Portal del Paciente */}
        {patientAlerts.filter((a) => a.alert_level !== 'none').length > 0 && (
          <div
            style={{
              marginBottom: '0.8rem',
              padding: '0.65rem 0.75rem',
              borderRadius: '14px',
              backgroundColor: '#FEF2F2',
              border: '1px solid rgba(239, 68, 68, 0.26)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', fontWeight: 800, color: '#B91C1C', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <AlertTriangle size={13} /> Alertas del Portal Paciente ({patientAlerts.filter((a) => a.alert_level !== 'none').length})
            </div>
            {patientAlerts
              .filter((a) => a.alert_level !== 'none')
              .slice(0, 3)
              .map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => al.patient_id && setSelectedId(al.patient_id)}
                  style={{
                    textAlign: 'left',
                    border: '1px solid rgba(239, 68, 68, 0.18)',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    padding: '0.45rem 0.58rem',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.3rem' }}>
                    <strong style={{ fontSize: '0.75rem', color: '#0F172A' }}>
                      {al.patient?.user?.full_name || 'Paciente'}
                    </strong>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        padding: '0.1rem 0.42rem',
                        borderRadius: '999px',
                        backgroundColor: al.alert_level === 'urgent' ? '#FEE2E2' : '#FEF3C7',
                        color: al.alert_level === 'urgent' ? '#B91C1C' : '#B45309',
                      }}
                    >
                      {al.alert_level === 'urgent' ? 'Urgente' : 'Seguimiento'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '0.12rem', lineHeight: 1.35 }}>
                    {al.alert_summary || `Adherencia ${al.adherence_pct}% · EVA ${al.pain_level}/10`}
                  </div>
                </button>
              ))}
          </div>
        )}

        <div style={{ position: 'relative', marginBottom: '0.85rem' }}>
          <Search size={15} color="#0D9488" style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nombre, cédula o EXP..."
            className="higea-input"
            style={{ paddingLeft: '2.3rem', paddingBlock: '0.58rem', fontSize: '0.82rem' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 'calc(100dvh - 250px)', overflowY: 'auto' }}>
          {filteredPatients.length === 0 ? (
            <p style={{ margin: '1rem 0', fontSize: '0.82rem', color: '#64748B', textAlign: 'center' }}>
              Sin pacientes con ese criterio.
            </p>
          ) : (
            filteredPatients.map((p) => {
              const selected = p.id === selectedId;
              const badge = STATUS_BADGE[p.clinical_status] || STATUS_BADGE.stable;
              const pHasAllergy = isRealClinicalAlert(p.allergies);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.8rem 0.88rem',
                    borderRadius: '13px',
                    border: selected ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                    backgroundColor: selected ? '#F4FAF9' : '#FFFFFF',
                    transition: 'border-color 160ms ease, background-color 160ms ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '10px',
                        background: selected
                          ? 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)'
                          : 'rgba(13, 148, 136, 0.1)',
                        color: selected ? '#FFFFFF' : '#0F766E',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(p.user?.full_name)}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                        <strong style={{ fontSize: '0.86rem', color: '#0F172A', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.user?.full_name || 'Paciente'}
                        </strong>
                        <span style={{ fontSize: '0.63rem', fontWeight: 700, padding: '0.12rem 0.45rem', borderRadius: '999px', backgroundColor: badge.bg, color: badge.color, flexShrink: 0 }}>
                          {badge.label}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.12rem' }}>
                        {p.medical_record_number} · {p.user?.cedula || '—'}
                      </div>
                    </div>
                  </div>

                  {Array.isArray(p.assigned_areas) &&
                    p.assigned_areas.filter((a) => !isDentist || isDentalAreaName(a)).length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.45rem' }}>
                      {p.assigned_areas
                        .filter((a) => !isDentist || isDentalAreaName(a))
                        .map((area) => (
                        <span
                          key={area}
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 600,
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            backgroundColor: 'rgba(13, 148, 136, 0.1)',
                            color: '#0F766E',
                          }}
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}

                  {pHasAllergy && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.7rem', color: '#DC2626', marginTop: '0.35rem', fontWeight: 600 }}>
                      <AlertTriangle size={11} /> Alergia: {p.allergies}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Columna derecha: Expediente Clínico Electrónico Completo */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0 }}>
        {feedback && (
          <div
            role="status"
            className="higea-card-swap"
            style={{
              padding: '0.88rem 1.05rem',
              borderRadius: '14px',
              backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.09)',
              border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.28)' : '1px solid rgba(13, 148, 136, 0.25)',
              color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
              fontSize: '0.85rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={16} />
              {feedback.text}
            </span>
            {feedback.jumpToValidation && (
              <button type="button" onClick={onJumpToValidation} className="btn-primary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.76rem' }}>
                Ir a firmar reporte
              </button>
            )}
          </div>
        )}

        {loadingDetail ? (
          <div className="higea-card" style={{ padding: '2.8rem', textAlign: 'center', color: '#64748B' }}>
            Cargando expediente clínico completo...
          </div>
        ) : !detail ? (
          <div className="higea-card" style={{ padding: '2.8rem', textAlign: 'center', color: '#64748B' }}>
            Selecciona un paciente de tu cartera para abrir su expediente médico electrónico.
          </div>
        ) : (
          <>
            {/* 1. CABECERA INTEGRAL DEL EXPEDIENTE MÉDICO */}
            <section
              className="higea-card higea-card-swap"
              style={{ position: 'relative', overflow: 'hidden', padding: '1.45rem 1.55rem' }}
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

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1.1rem', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', minWidth: 0, flex: '1 1 340px' }}>
                  <div
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '15px',
                      background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
                      color: '#FFFFFF',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 600,
                      fontSize: '1.1rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      boxShadow: '0 10px 22px -10px rgba(13, 148, 136, 0.55)',
                    }}
                  >
                    {getInitials(detail.user?.full_name)}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="higea-tabular" style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                        {detail.medical_record_number}
                      </span>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.58rem', borderRadius: '999px', backgroundColor: detailBadge.bg, color: detailBadge.color }}>
                        {detailBadge.label}
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569', backgroundColor: '#F1F5F9', padding: '0.16rem 0.55rem', borderRadius: '999px' }}>
                        Sangre: <strong style={{ color: '#0F172A' }}>{detail.blood_type || 'N/D'}</strong>
                      </span>
                    </div>

                    <h2 style={{ margin: '0.28rem 0 0.35rem', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.48rem', color: '#0F172A', letterSpacing: '-0.02em' }}>
                      {detail.user?.full_name}
                    </h2>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.8rem', color: '#475569' }}>
                      <span className="higea-tabular">Cédula: <strong style={{ color: '#0F172A' }}>{detail.user?.cedula || '—'}</strong></span>
                      {ageYears != null && <span>Edad: <strong style={{ color: '#0F172A' }}>{ageYears} años</strong></span>}
                      <span>Sexo: <strong style={{ color: '#0F172A' }}>{GENDER_LABELS[detail.gender] || 'N/D'}</strong></span>
                      {detail.user?.phone && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                          <Phone size={12} color="#0D9488" /> {detail.user.phone}
                        </span>
                      )}
                      {detail.user?.email && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                          <Mail size={12} color="#0D9488" /> {detail.user.email}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem', marginTop: '0.6rem' }}>
                      <span style={{ fontSize: '0.71rem', fontWeight: 600, color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Building2 size={12} color="#0D9488" /> {isDentist ? 'Área:' : 'Áreas:'}
                      </span>
                      {Array.isArray(detail.assigned_areas) &&
                      detail.assigned_areas.filter((a) => !isDentist || isDentalAreaName(a)).length > 0 ? (
                        detail.assigned_areas
                          .filter((a) => !isDentist || isDentalAreaName(a))
                          .map((area) => (
                          <span key={area} style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.18rem 0.56rem', borderRadius: '999px', backgroundColor: 'rgba(13, 148, 136, 0.11)', border: '1px solid rgba(13, 148, 136, 0.24)', color: '#0F766E' }}>
                            {area}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.71rem', color: '#94A3B8' }}>
                          {isDentist ? 'Ortodoncia / Odontología' : 'Sin área asignada'}
                        </span>
                      )}
                      {detail.insurance_info && (
                        <span style={{ fontSize: '0.71rem', color: '#475569', marginLeft: '0.3rem' }}>
                          · Seguro: <strong>{detail.insurance_info}</strong>
                        </span>
                      )}
                      {detail.emergency_contact && (
                        <span style={{ fontSize: '0.71rem', color: '#475569' }}>
                          · Emergencia: <strong>{detail.emergency_contact}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Barra de acciones clínicas en colores de marca */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'edit' ? null : 'edit')}
                    className="btn-ghost-light"
                    style={{ padding: '0.48rem 0.8rem', fontSize: '0.77rem' }}
                  >
                    <Edit3 size={13} /> Editar ficha
                  </button>
                  <button
                    type="button"
                    disabled={aiBusyId === 'ai-ehr'}
                    onClick={handleRunClinicalAiSummary}
                    className="btn-primary"
                    style={{ padding: '0.48rem 0.88rem', fontSize: '0.77rem' }}
                  >
                    <Stethoscope size={14} />
                    {aiBusyId === 'ai-ehr' ? 'Analizando...' : 'Resumen Clínico IA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'medication' ? null : 'medication')}
                    className="btn-ghost-light"
                    style={{ padding: '0.48rem 0.8rem', fontSize: '0.77rem' }}
                  >
                    <Pill size={13} /> Recetar
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'order' ? null : 'order')}
                    className="btn-ghost-light"
                    style={{ padding: '0.48rem 0.8rem', fontSize: '0.77rem' }}
                  >
                    <Plus size={13} /> Orden
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'study' ? null : 'study')}
                    className="btn-ghost-light"
                    style={{ padding: '0.48rem 0.8rem', fontSize: '0.77rem' }}
                  >
                    <ScanSearch size={13} /> Estudio
                  </button>
                  {onOpenPatientScanner3D && (
                    <button
                      type="button"
                      onClick={() => onOpenPatientScanner3D(detail.id)}
                      className="btn-ghost-light"
                      style={{ padding: '0.48rem 0.8rem', fontSize: '0.77rem' }}
                    >
                      <ScanSearch size={13} /> Abrir en 3D
                    </button>
                  )}
                </div>
              </div>

              {/* Formularios inline de edición / acciones */}
              {activeAction === 'edit' && (
                <form onSubmit={handleSaveClinicalProfile} className="higea-card-swap" style={{ marginTop: '1.1rem', padding: '1.1rem', borderRadius: '14px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'grid', gap: '0.75rem' }}>
                  <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>Actualizar datos clínicos del expediente</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.65rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Estado clínico</label>
                      <select className="higea-input" value={profileForm.clinical_status} onChange={(e) => setProfileForm({ ...profileForm, clinical_status: e.target.value })}>
                        <option value="stable">Estable</option>
                        <option value="observation">En observación</option>
                        <option value="critical">Prioritario</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Tipo de sangre</label>
                      <select className="higea-input" value={profileForm.blood_type} onChange={(e) => setProfileForm({ ...profileForm, blood_type: e.target.value })}>
                        <option value="">No registrado</option>
                        {BLOOD_TYPES.map((bt) => <option key={bt} value={bt}>{bt}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Sexo</label>
                      <select className="higea-input" value={profileForm.gender} onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}>
                        <option value="M">Masculino</option>
                        <option value="F">Femenino</option>
                        <option value="other">Otro</option>
                        <option value="unspecified">No especificado</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Fecha de nacimiento</label>
                      <input type="date" className="higea-input" value={profileForm.date_of_birth} onChange={(e) => setProfileForm({ ...profileForm, date_of_birth: e.target.value })} />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#B91C1C', marginBottom: '0.2rem' }}>Alergias registradas</label>
                      <input className="higea-input" value={profileForm.allergies} onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })} placeholder="Ej. Penicilina (rash), Sulfas, o Ninguna conocida" />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Antecedentes / Condiciones crónicas</label>
                      <input className="higea-input" value={profileForm.chronic_conditions} onChange={(e) => setProfileForm({ ...profileForm, chronic_conditions: e.target.value })} placeholder="Ej. Diabetes Tipo 2, Hipertensión..." />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Seguro médico</label>
                      <input className="higea-input" value={profileForm.insurance_info} onChange={(e) => setProfileForm({ ...profileForm, insurance_info: e.target.value })} placeholder="Ej. CCSS / INS / Privado" />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>Contacto de emergencia</label>
                      <input className="higea-input" value={profileForm.emergency_contact} onChange={(e) => setProfileForm({ ...profileForm, emergency_contact: e.target.value })} placeholder="Nombre (Parentesco) +506..." />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.48rem 0.9rem', fontSize: '0.79rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.79rem' }}>
                      {submitting ? 'Guardando...' : 'Guardar expediente'}
                    </button>
                  </div>
                </form>
              )}

              {activeAction === 'order' && (
                <form onSubmit={handleCreateOrder} className="higea-card-swap" style={{ marginTop: '1.1rem', padding: '1rem', borderRadius: '14px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'grid', gap: '0.7rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>
                    {isDentist ? 'Crear nueva orden odontológica' : 'Crear nueva orden clínica'}
                  </strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
                    <select className="higea-input" value={orderForm.order_type} onChange={(e) => setOrderForm({ ...orderForm, order_type: e.target.value })}>
                      {Object.entries(activeOrderTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <select className="higea-input" value={orderForm.priority} onChange={(e) => setOrderForm({ ...orderForm, priority: e.target.value })}>
                      <option value="low">Prioridad baja</option>
                      <option value="normal">Prioridad normal</option>
                      <option value="high">Prioridad alta</option>
                      <option value="urgent">Urgente</option>
                    </select>
                  </div>
                  <input
                    className="higea-input"
                    placeholder={
                      isDentist
                        ? 'Título de la orden (ej. Radiografía panorámica y cefalometría lateral)'
                        : 'Título de la orden (ej. Hemograma completo y perfil renal)'
                    }
                    value={orderForm.title}
                    onChange={(e) => setOrderForm({ ...orderForm, title: e.target.value })}
                    required
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.48rem 0.9rem', fontSize: '0.79rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.79rem' }}>
                      {submitting ? 'Guardando...' : 'Guardar orden'}
                    </button>
                  </div>
                </form>
              )}

              {activeAction === 'study' && (
                <form onSubmit={handleCreateStudy} className="higea-card-swap" style={{ marginTop: '1.1rem', padding: '1rem', borderRadius: '14px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'grid', gap: '0.7rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>
                    {isDentist ? 'Registrar estudio odontológico' : 'Registrar estudio diagnóstico'}
                  </strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                    <select className="higea-input" value={studyForm.modality} onChange={(e) => setStudyForm({ ...studyForm, modality: e.target.value })}>
                      {Object.entries(activeModalities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input
                      className="higea-input"
                      placeholder={
                        isDentist
                          ? 'Nombre del estudio (ej. Radiografía panorámica / Cefalometría lateral)'
                          : 'Nombre del estudio (ej. Radiografía de tórax PA)'
                      }
                      value={studyForm.title}
                      onChange={(e) => setStudyForm({ ...studyForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.48rem 0.9rem', fontSize: '0.79rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.79rem' }}>
                      {submitting ? 'Registrando...' : 'Registrar estudio'}
                    </button>
                  </div>
                </form>
              )}

              {activeAction === 'medication' && (
                <form onSubmit={handleCreateMedication} className="higea-card-swap" style={{ marginTop: '1.1rem', padding: '1rem', borderRadius: '14px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'grid', gap: '0.7rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>Prescribir medicamento y horario</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
                    <input className="higea-input" placeholder="Medicamento (ej. Azitromicina)" value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} required />
                    <input className="higea-input" placeholder="Dosis (ej. 500 mg)" value={medForm.dosage} onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })} required />
                    <select className="higea-input" value={medForm.time_of_day} onChange={(e) => setMedForm({ ...medForm, time_of_day: e.target.value })}>
                      {TIME_SLOTS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                    <input type="time" className="higea-input" value={medForm.scheduled_time} onChange={(e) => setMedForm({ ...medForm, scheduled_time: e.target.value })} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                    <input className="higea-input" placeholder="Indicaciones (ej. Tomar después del desayuno por 5 días)" value={medForm.instructions} onChange={(e) => setMedForm({ ...medForm, instructions: e.target.value })} />
                    <input className="higea-input" placeholder="Advertencias alimentarias opcionales (ej. Evitar alcohol)" value={medForm.food_warnings} onChange={(e) => setMedForm({ ...medForm, food_warnings: e.target.value })} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.48rem 0.9rem', fontSize: '0.79rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.79rem' }}>
                      {submitting ? 'Guardando...' : 'Prescribir receta'}
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* 2. PESTAÑAS INTERNAS DEL EXPEDIENTE */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {[
                { id: 'summary', label: 'Resumen Clínico', icon: Activity },
                { id: 'studies', label: `Estudios y Reportes (${(detail.diagnosticStudies?.length || 0) + (detail.diagnosticReports?.length || 0)})`, icon: FileText },
                { id: 'medications', label: `Medicación (${detail.medications?.length || 0})`, icon: Pill },
                { id: 'history', label: `Órdenes y Citas (${(detail.clinicalOrders?.length || 0) + (detail.appointments?.length || 0)})`, icon: Calendar },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = ehrTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEhrTab(tab.id)}
                    className={active ? 'btn-primary' : 'btn-ghost-light'}
                    style={{ padding: '0.46rem 0.92rem', fontSize: '0.79rem', borderRadius: '11px' }}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 3. CONTENIDO DE PESTAÑA ACTIVA */}
            <div key={ehrTab} className="higea-view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {/* PESTAÑA 1: RESUMEN CLÍNICO + ALERTAS + DENTAL 3D + IA + TIMELINE */}
              {ehrTab === 'summary' && (
                <>
                  {/* Tarjetas clave de antecedentes */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.9rem' }}>
                    <div
                      className="higea-card"
                      style={{
                        padding: '1.1rem',
                        borderColor: hasAllergyAlert ? 'rgba(239, 68, 68, 0.3)' : 'rgba(13, 148, 136, 0.16)',
                        backgroundColor: hasAllergyAlert ? 'rgba(239, 68, 68, 0.03)' : '#FFFFFF',
                      }}
                    >
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: hasAllergyAlert ? '#B91C1C' : '#0D9488' }}>
                        <ShieldAlert size={14} /> Alergias Registradas
                      </div>
                      <div style={{ fontSize: '0.88rem', fontWeight: hasAllergyAlert ? 700 : 500, color: hasAllergyAlert ? '#991B1B' : '#334155', marginTop: '0.3rem', lineHeight: 1.45 }}>
                        {detail.allergies || 'Sin alergias conocidas'}
                      </div>
                    </div>

                    <div className="higea-card" style={{ padding: '1.1rem' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: hasChronicAlert ? '#B45309' : '#0D9488' }}>
                        <HeartPulse size={14} /> Condiciones Crónicas
                      </div>
                      <div style={{ fontSize: '0.88rem', fontWeight: hasChronicAlert ? 600 : 500, color: '#0F172A', marginTop: '0.3rem', lineHeight: 1.45 }}>
                        {detail.chronic_conditions || 'Ninguna registrada'}
                      </div>
                    </div>

                    {isDentist ? (
                      <div className="higea-card" style={{ padding: '1.1rem' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                          <ScanSearch size={14} /> Expediente Dental 3D
                        </div>
                        {dentalStats ? (
                          <div style={{ marginTop: '0.28rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div className="higea-tabular" style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>
                              Salud Bucal: <span style={{ color: '#0D9488' }}>{dentalStats.score}/100</span>
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                              {dentalStats.cariesCount} caries · {dentalStats.missingCount} ausencias · {dentalStats.crookedCount} maloclusiones
                            </div>
                            {dentalStats.planTotal && (
                              <div className="higea-tabular" style={{ fontSize: '0.75rem', fontWeight: 600, color: '#0F766E' }}>
                                Plan guardado: ₡{Number(dentalStats.planTotal).toLocaleString('es-CR')}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '0.3rem' }}>
                            Sin escaneo dental 3D guardado todavía.
                          </div>
                        )}
                      </div>
                    ) : isPhysio ? (
                      <div className="higea-card" style={{ padding: '1.1rem' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                          <HeartPulse size={14} /> Expediente Fisioterapia 3D
                        </div>
                        {detail.physioRecord ? (
                          <div style={{ marginTop: '0.28rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div className="higea-tabular" style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>
                              EVA Reposo {detail.physioRecord.eva_rest ?? 0}/10 · Carga {detail.physioRecord.eva_load ?? 0}/10
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                              {(detail.physioRecord.pain_zones_json || []).length} zona(s) dolorosa(s) ·{' '}
                              {(detail.physioRecord.exercise_plan_json || []).length} ejercicio(s) 3D
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '0.3rem' }}>
                            Sin evaluación de mapa corporal 3D guardada todavía.
                          </div>
                        )}
                      </div>
                    ) : isNutrition ? (
                      <div className="higea-card" style={{ padding: '1.1rem' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                          <Activity size={14} /> Expediente Nutrición 3D
                        </div>
                        {detail.nutritionRecord ? (
                          <div style={{ marginTop: '0.28rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div className="higea-tabular" style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>
                              {detail.nutritionRecord.weight_kg} kg · Meta {detail.nutritionRecord.kcal_target} kcal
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                              Grasa {detail.nutritionRecord.body_fat_pct}% · Músculo {detail.nutritionRecord.muscle_mass_pct}% · Visceral {detail.nutritionRecord.visceral_fat_level}
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '0.3rem' }}>
                            Sin evaluación metabólica 3D guardada todavía.
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="higea-card" style={{ padding: '1.1rem' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                          <ScanSearch size={14} /> {isImaging ? 'Estudios de Imágenes' : 'Estudios Diagnósticos'}
                        </div>
                        <div style={{ marginTop: '0.28rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <div className="higea-tabular" style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>
                            {detail.diagnosticStudies?.length || 0} estudio(s) registrado(s)
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                            {(detail.diagnosticStudies || []).filter((s) => s.modality === 'ultrasound').length} ultrasonido(s) ·{' '}
                            {(detail.diagnosticStudies || []).filter((s) => s.modality === 'xray').length} rayos X digitales
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="higea-card" style={{ padding: '1.1rem' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                        <Calendar size={14} /> Citas y Asistencia ({isDentist ? 'Ortodoncia' : isImaging ? 'Imágenes Médicas' : isPhysio ? 'Fisioterapia' : isNutrition ? 'Nutrición' : isGeneralMed ? 'Medicina General' : 'Tu Área'})
                      </div>
                      {detail.appointment_summary ? (
                        <div style={{ marginTop: '0.28rem', display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
                          <div className="higea-tabular" style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>
                            {detail.appointment_summary.total} cita(s) ·{' '}
                            <span style={{ color: '#0D9488' }}>
                              {detail.appointment_summary.in_person_present} presente(s)
                            </span>{' '}
                            ·{' '}
                            <span style={{ color: detail.appointment_summary.in_person_absent > 0 ? '#DC2626' : '#64748B' }}>
                              {detail.appointment_summary.in_person_absent} ausente(s)
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                            Presenciales: {detail.appointment_summary.in_person_total} · Pendientes: {detail.appointment_summary.pending_count}
                            {detail.appointment_summary.attendance_rate_pct != null
                              ? ` · Asistencia: ${detail.appointment_summary.attendance_rate_pct}%`
                              : ''}
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '0.3rem' }}>
                          Sin citas registradas en tu área.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Resultado del Asistente Especialista IA (Blanco limpio con acento teal, igual en todos los dashboards) */}
                  {aiResult && (
                    <div
                      id="higea-ai-summary-card"
                      className="higea-card higea-card-swap"
                      style={{ position: 'relative', overflow: 'hidden', padding: '1.3rem', borderColor: 'rgba(13, 148, 136, 0.28)' }}
                    >
                      <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3.5px', background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)' }} />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#0D9488', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>
                        <Sparkles size={15} />
                        <span>{aiResult.title}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: '#1E293B', lineHeight: 1.62, whiteSpace: 'pre-line' }}>
                        {aiResult.body}
                      </p>

                      {(aiResult.allergyAdvice || aiResult.chronicAdvice || aiResult.medAdvice) && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem', marginTop: '0.85rem' }}>
                          {aiResult.allergyAdvice && (
                            <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.22)', fontSize: '0.78rem', color: '#991B1B' }}>
                              <strong style={{ display: 'block', marginBottom: '0.18rem' }}>Recomendación en Alergias</strong>
                              {aiResult.allergyAdvice}
                            </div>
                          )}
                          {aiResult.chronicAdvice && (
                            <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '0.78rem', color: '#92400E' }}>
                              <strong style={{ display: 'block', marginBottom: '0.18rem' }}>Manejo de Condiciones Crónicas</strong>
                              {aiResult.chronicAdvice}
                            </div>
                          )}
                          {aiResult.medAdvice && (
                            <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.2)', fontSize: '0.78rem', color: '#0F766E' }}>
                              <strong style={{ display: 'block', marginBottom: '0.18rem' }}>Seguridad en Medicación</strong>
                              {aiResult.medAdvice}
                            </div>
                          )}
                        </div>
                      )}

                      {Array.isArray(aiResult.specialties) && aiResult.specialties.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem', marginTop: '0.8rem' }}>
                          {aiResult.specialties.map((sp, idx) => (
                            <div key={idx} style={{ padding: '0.7rem 0.82rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', fontSize: '0.78rem' }}>
                              <strong style={{ color: '#0F766E' }}>{sp.specialty}</strong>
                              <div style={{ color: '#334155', marginTop: '0.15rem', lineHeight: 1.45 }}>{sp.recommendation}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {Array.isArray(aiResult.alerts) && aiResult.alerts.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.8rem' }}>
                          {aiResult.alerts.map((al, i) => (
                            <div key={i} style={{ padding: '0.65rem 0.85rem', borderRadius: '11px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.3)', fontSize: '0.8rem', color: '#92400E' }}>
                              <strong>{al.pair || al.severity || 'Alerta preventiva'}:</strong> {al.message || al.detail || JSON.stringify(al)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Panel exclusivo de Medicina General: Áreas activas, Signos Vitales + IA y Referencia a otras áreas */}
                  {isGeneralMed && (
                    <GeneralMedPrimaryControlCard
                      detail={detail}
                      onRefreshPatient={async () => {
                        await loadDetail(detail.id, { silent: true });
                        onDataChanged?.();
                      }}
                      onRunAiSummary={async () => {
                        await handleRunClinicalAiSummary();
                        setTimeout(() => {
                          document.getElementById('higea-ai-summary-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }, 120);
                      }}
                      aiBusy={aiBusyId === 'ai-ehr'}
                    />
                  )}

                  {/* Línea de tiempo clínica unificada */}
                  <div className="higea-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Clock size={16} color="#0D9488" />
                        <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                          Línea de Tiempo Clínica Reciente
                        </h3>
                      </div>
                      <span className="higea-tabular" style={{ fontSize: '0.73rem', color: '#64748B' }}>
                        {timelineEvents.length} evento(s)
                      </span>
                    </div>

                    {timelineEvents.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>
                        Sin eventos clínicos registrados todavía en este expediente.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', borderLeft: '2px solid rgba(13, 148, 136, 0.2)', paddingLeft: '1rem', marginLeft: '0.35rem' }}>
                        {timelineEvents.map((ev) => (
                          <div key={ev.id} style={{ position: 'relative' }}>
                            <span
                              style={{
                                position: 'absolute',
                                left: '-1.38rem',
                                top: '0.35rem',
                                width: '9px',
                                height: '9px',
                                borderRadius: '999px',
                                backgroundColor: ev.tone,
                                border: '2px solid #FFFFFF',
                                boxShadow: '0 0 0 1px rgba(13, 148, 136, 0.25)',
                              }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'baseline' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: ev.tone, backgroundColor: '#F4FAF9', padding: '0.12rem 0.5rem', borderRadius: '999px' }}>
                                  {ev.kind}
                                </span>
                                <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>{ev.title}</strong>
                              </div>
                              <span className="higea-tabular" style={{ fontSize: '0.72rem', color: '#64748B' }}>
                                {formatDateCR(ev.date, true)}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.12rem' }}>{ev.meta}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* PESTAÑA 2: ESTUDIOS Y REPORTES DIAGNÓSTICOS */}
              {ehrTab === 'studies' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.1rem' }}>
                  <div className="higea-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <ScanSearch size={17} color="#0D9488" />
                        <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                          Estudios Diagnósticos ({detail.diagnosticStudies?.length || 0})
                        </h3>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {(detail.diagnosticStudies || []).length === 0 ? (
                        <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>Sin estudios registrados.</p>
                      ) : (
                        detail.diagnosticStudies.map((st) => {
                          const meta = st.metadata || {};
                          const savedMode = meta.anatomy_mode || meta.ai_blueprint?.anatomy_mode || null;
                          const savedPath = meta.pathology || meta.ai_blueprint?.pathology || null;
                          const has3D = Boolean(meta.has_3d_model || savedMode || savedPath);
                          const isExpanded = expanded3DStudyId === st.id;
                          return (
                            <div key={st.id} style={{ padding: '0.9rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{st.title}</strong>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                                  {has3D && (
                                    <span style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.16)', padding: '0.14rem 0.48rem', borderRadius: '999px' }}>
                                      Modelo 3D
                                    </span>
                                  )}
                                  <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.12)', padding: '0.16rem 0.52rem', borderRadius: '999px' }}>
                                    {activeModalities[st.modality] || MODALITY_LABELS[st.modality] || st.modality}
                                  </span>
                                </div>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.55rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.73rem', color: '#64748B' }}>
                                  {formatDateCR(st.performed_at || st.created_at)} · {st.reports?.length || 0} reporte(s)
                                </span>
                                <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                  {has3D && (
                                    <button
                                      type="button"
                                      onClick={() => setExpanded3DStudyId(isExpanded ? null : st.id)}
                                      className="btn-ghost-light"
                                      style={{ padding: '0.3rem 0.68rem', fontSize: '0.73rem', borderRadius: '9px' }}
                                    >
                                      <Box size={12} />
                                      {isExpanded ? 'Ocultar 3D' : 'Ver Modelo 3D'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={aiBusyId === `study-${st.id}`}
                                    onClick={() => handleRunRadiologyAi(st)}
                                    className="btn-ghost-light"
                                    style={{ padding: '0.3rem 0.68rem', fontSize: '0.73rem', borderRadius: '9px' }}
                                  >
                                    <Sparkles size={12} />
                                    {aiBusyId === `study-${st.id}` ? 'Analizando...' : 'Pre-informe IA'}
                                  </button>
                                </div>
                              </div>
                              {has3D && isExpanded && (
                                <div style={{ marginTop: '0.75rem', borderRadius: '14px', overflow: 'hidden' }}>
                                  <MedicalImaging3DCanvas
                                    mode={savedMode || 'xray_thorax'}
                                    region={meta.region || meta.body_part || 'Abdomen Completo'}
                                    title={`MODELO 3D DEL PACIENTE · ${st.title}`}
                                    kvp={meta.kvp || 115}
                                    vps={meta.vps_cm_s || 52}
                                    vfd={meta.vfd_cm_s || 21}
                                    ir={meta.ir || savedPath?.ir || 0.6}
                                    referenceImageUrl={meta.image_data_url || null}
                                    referenceLabel={st.title}
                                    aiBlueprint={
                                      meta.ai_blueprint || {
                                        anatomy_mode: savedMode || 'xray_thorax',
                                        anatomy_label: st.title,
                                        pathology: savedPath,
                                      }
                                    }
                                    height={310}
                                    compact
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="higea-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
                      <ShieldCheck size={17} color="#0D9488" />
                      <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                        Reportes Clínicos ({detail.diagnosticReports?.length || 0})
                      </h3>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {(detail.diagnosticReports || []).length === 0 ? (
                        <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>Sin reportes generados todavía.</p>
                      ) : (
                        detail.diagnosticReports.map((rep) => {
                          const approved = rep.status === 'approved';
                          return (
                            <div key={rep.id} style={{ padding: '0.9rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>Reporte #{rep.id}</strong>
                                <span
                                  style={{
                                    fontSize: '0.69rem',
                                    fontWeight: 700,
                                    padding: '0.15rem 0.55rem',
                                    borderRadius: '999px',
                                    backgroundColor: approved ? 'rgba(13, 148, 136, 0.14)' : 'rgba(245, 158, 11, 0.16)',
                                    color: approved ? '#0F766E' : '#B45309',
                                  }}
                                >
                                  {approved ? 'Aprobado y firmado' : 'Pendiente de firma'}
                                </span>
                              </div>
                              {rep.findings && (
                                <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#334155', lineHeight: 1.48 }}>
                                  {rep.findings}
                                </p>
                              )}
                              {rep.conclusion && (
                                <p style={{ margin: '0.28rem 0 0', fontSize: '0.76rem', color: '#0F766E', fontWeight: 500 }}>
                                  Conclusión: {rep.conclusion}
                                </p>
                              )}
                              {!approved && onJumpToValidation && (
                                <div style={{ marginTop: '0.55rem', display: 'flex', justifyContent: 'flex-end' }}>
                                  <button type="button" onClick={onJumpToValidation} className="btn-primary" style={{ padding: '0.32rem 0.72rem', fontSize: '0.73rem', borderRadius: '9px' }}>
                                    Ir a firmar
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* PESTAÑA 3: MEDICACIÓN ACTIVA Y HORARIOS */}
              {ehrTab === 'medications' && (
                <div className="higea-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.95rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Pill size={17} color="#0D9488" />
                      <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                        Esquema Farmacológico ({detail.medications?.length || 0})
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={aiBusyId === 'interactions'}
                      onClick={handleCheckInteractions}
                      className="btn-ghost-light"
                      style={{ padding: '0.4rem 0.82rem', fontSize: '0.76rem', borderRadius: '10px' }}
                    >
                      <AlertTriangle size={13} />
                      {aiBusyId === 'interactions' ? 'Verificando...' : 'Verificar interacciones IA'}
                    </button>
                  </div>

                  {(detail.medications || []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>Sin recetas registradas en el expediente.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
                      {detail.medications.map((m) => (
                        <div key={m.id} style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.14)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                            <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>{m.name}</strong>
                            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0D9488', backgroundColor: 'rgba(13,148,136,0.1)', padding: '0.16rem 0.52rem', borderRadius: '8px' }}>
                              {m.dosage}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#64748B' }}>
                            Vía: <strong style={{ color: '#334155' }}>{m.route || 'oral'}</strong> · Inicio: {formatDateCR(m.start_date)}
                          </div>
                          {m.instructions && (
                            <p style={{ margin: 0, fontSize: '0.79rem', color: '#334155', lineHeight: 1.48 }}>{m.instructions}</p>
                          )}
                          {m.food_warnings && (
                            <div style={{ fontSize: '0.73rem', color: '#B45309', fontWeight: 600 }}>
                              Precaución: {m.food_warnings}
                            </div>
                          )}
                          {Array.isArray(m.schedules) && m.schedules.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.2rem' }}>
                              {m.schedules.map((sc) => (
                                <span key={sc.id} className="higea-tabular" style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13, 148, 136, 0.25)', color: '#0F766E' }}>
                                  <Clock size={10} style={{ marginRight: '0.25rem', verticalAlign: '-1px' }} />
                                  {sc.scheduled_time?.slice(0, 5)} · {sc.dose_amount || '1 toma'}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PESTAÑA 4: ÓRDENES CLÍNICAS E HISTORIAL DE CITAS */}
              {ehrTab === 'history' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.1rem' }}>
                  <div className="higea-card" style={{ padding: '1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem' }}>
                      <ClipboardList size={17} color="#0D9488" />
                      <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                        Órdenes Clínicas ({detail.clinicalOrders?.length || 0})
                      </h3>
                    </div>
                    {(detail.clinicalOrders || []).length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>Sin órdenes emitidas.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        {detail.clinicalOrders.map((ord) => {
                          const pr = PRIORITY_BADGE[ord.priority] || PRIORITY_BADGE.normal;
                          return (
                            <div key={ord.id} style={{ padding: '0.85rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>{ord.title}</strong>
                                <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.14rem 0.5rem', borderRadius: '999px', backgroundColor: pr.bg, color: pr.color }}>
                                  {pr.label}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.2rem' }}>
                                {activeOrderTypes[ord.order_type] || ORDER_TYPES[ord.order_type] || ord.order_type} · {formatDateCR(ord.created_at || ord.createdAt)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Calendar size={17} color="#0D9488" />
                        <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                          Registro de Citas y Asistencia ({detail.appointments?.length || 0})
                        </h3>
                      </div>
                      <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#0F766E', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.2)', padding: '0.16rem 0.55rem', borderRadius: '999px' }}>
                        Solo área {isDentist ? 'Ortodoncia / Odontología' : doctorSpecialty || 'asignada'}
                      </span>
                    </div>

                    {detail.appointment_summary && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem' }}>
                        <div style={{ padding: '0.62rem 0.7rem', borderRadius: '11px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13, 148, 136, 0.16)', textAlign: 'center' }}>
                          <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F766E' }}>
                            {detail.appointment_summary.in_person_present}
                          </div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#0F766E' }}>Presenciales · Presente</div>
                        </div>
                        <div style={{ padding: '0.62rem 0.7rem', borderRadius: '11px', backgroundColor: detail.appointment_summary.in_person_absent > 0 ? 'rgba(239, 68, 68, 0.06)' : '#F8FAFC', border: detail.appointment_summary.in_person_absent > 0 ? '1px solid rgba(239, 68, 68, 0.22)' : '1px solid rgba(15, 23, 42, 0.08)', textAlign: 'center' }}>
                          <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: detail.appointment_summary.in_person_absent > 0 ? '#B91C1C' : '#334155' }}>
                            {detail.appointment_summary.in_person_absent}
                          </div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: detail.appointment_summary.in_person_absent > 0 ? '#B91C1C' : '#64748B' }}>Presenciales · Ausente</div>
                        </div>
                        <div style={{ padding: '0.62rem 0.7rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', textAlign: 'center' }}>
                          <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
                            {detail.appointment_summary.pending_count}
                          </div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748B' }}>Pendientes</div>
                        </div>
                        <div style={{ padding: '0.62rem 0.7rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', textAlign: 'center' }}>
                          <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0D9488' }}>
                            {detail.appointment_summary.attendance_rate_pct != null ? `${detail.appointment_summary.attendance_rate_pct}%` : '—'}
                          </div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748B' }}>Asistencia</div>
                        </div>
                      </div>
                    )}

                    {(detail.appointments || []).length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>Sin citas registradas en tu área.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {[...detail.appointments]
                          .sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime())
                          .map((ap) => {
                            const att =
                              ap.attendance_status === 'present' || ap.status === 'completed'
                                ? { label: 'Presente', bg: 'rgba(13, 148, 136, 0.14)', color: '#0F766E' }
                                : ap.attendance_status === 'absent' || ap.status === 'no_show'
                                  ? { label: 'Ausente', bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C' }
                                  : ap.status === 'cancelled'
                                    ? { label: 'Cancelada', bg: '#F1F5F9', color: '#64748B' }
                                    : { label: 'Pendiente', bg: 'rgba(245, 158, 11, 0.14)', color: '#B45309' };

                            return (
                              <div key={ap.id} style={{ padding: '0.9rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: '0.85rem', color: '#0F172A' }}>{ap.reason}</strong>
                                  <span style={{ fontSize: '0.69rem', fontWeight: 700, padding: '0.16rem 0.56rem', borderRadius: '999px', backgroundColor: att.bg, color: att.color }}>
                                    {att.label}
                                  </span>
                                </div>
                                <div className="higea-tabular" style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                  <span>{formatDateCR(ap.scheduled_at, true)}</span>
                                  <span>·</span>
                                  <strong>{ap.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'}</strong>
                                  {ap.medical_area && (
                                    <>
                                      <span>·</span>
                                      <span style={{ color: '#0F766E', fontWeight: 600 }}>{ap.medical_area}</span>
                                    </>
                                  )}
                                  {ap.doctor?.full_name && (
                                    <>
                                      <span>·</span>
                                      <span>{ap.doctor.full_name}</span>
                                    </>
                                  )}
                                </div>
                                {ap.preparation_notes && (
                                  <div
                                    style={{
                                      padding: '0.55rem 0.72rem',
                                      borderRadius: '9px',
                                      backgroundColor: '#F0FDFA',
                                      border: '1px solid rgba(13, 148, 136, 0.22)',
                                      fontSize: '0.73rem',
                                      color: '#1E293B',
                                      lineHeight: 1.45,
                                      whiteSpace: 'pre-line',
                                    }}
                                  >
                                    {ap.preparation_notes}
                                  </div>
                                )}
                                {ap.status !== 'cancelled' && (
                                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleMarkAttendance(ap.id, 'present')}
                                      className={att.label === 'Presente' ? 'btn-primary' : 'btn-ghost-light'}
                                      style={{ padding: '0.28rem 0.65rem', fontSize: '0.72rem', borderRadius: '8px' }}
                                    >
                                      <CheckCircle2 size={12} /> Marcar Presente
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMarkAttendance(ap.id, 'absent')}
                                      style={{
                                        border: att.label === 'Ausente' ? '1px solid #DC2626' : '1px solid rgba(239, 68, 68, 0.3)',
                                        backgroundColor: att.label === 'Ausente' ? '#DC2626' : 'rgba(239, 68, 68, 0.07)',
                                        color: att.label === 'Ausente' ? '#FFFFFF' : '#B91C1C',
                                        borderRadius: '8px',
                                        padding: '0.28rem 0.65rem',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                      }}
                                    >
                                      <AlertTriangle size={12} /> Marcar Ausente
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <AddRegisteredPatientModal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setEditingAreaPatient(null);
        }}
        doctorSpecialty={doctorSpecialty}
        preselectedPatient={editingAreaPatient}
        onAssigned={async (data, msg) => {
          const newPatientId = data?.patient?.id;
          setFeedback({
            type: 'success',
            text:
              msg ||
              `Paciente actualizado correctamente. Áreas activas: ${(data?.assigned_areas || []).join(', ')}.`,
          });
          await onDataChanged?.();
          if (newPatientId) {
            setSelectedId(newPatientId);
            await loadDetail(newPatientId);
          }
        }}
      />
    </div>
  );
}
