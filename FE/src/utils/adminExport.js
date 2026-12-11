function escapeCsv(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return /[",\n\r]/.test(str) ? `"${str}"` : str;
}

export function downloadCsvFile(filename, headers, rows) {
  const csvLines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) => row.map(escapeCsv).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPatientsCsv(patients = []) {
  const headers = ['Expediente', 'Nombre', 'Cedula', 'Estado Clinico', 'Tipo Sangre', 'Areas Asignadas', 'Alergias', 'Condiciones Cronicas'];
  const rows = patients.map((p) => [
    p.medical_record_number || '',
    p.user?.full_name || '',
    p.user?.cedula || '',
    p.clinical_status || 'stable',
    p.blood_type || '',
    Array.isArray(p.assigned_areas) ? p.assigned_areas.join(' | ') : '',
    p.allergies || '',
    p.chronic_conditions || '',
  ]);
  downloadCsvFile(`higea_pacientes_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

export function exportAppointmentsCsv(appointments = []) {
  const headers = ['ID', 'Fecha y Hora', 'Paciente', 'Especialista', 'Area Medica', 'Modalidad', 'Estado', 'Motivo'];
  const rows = appointments.map((a) => [
    a.id,
    a.scheduled_at ? new Date(a.scheduled_at).toLocaleString('es-CR') : '',
    a.patient?.user?.full_name || '',
    a.doctor?.full_name || '',
    a.medical_area || a.doctor?.specialty || '',
    a.modality || 'in_person',
    a.status || '',
    a.reason || '',
  ]);
  downloadCsvFile(`higea_agenda_global_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

export function exportAiRunsCsv(aiRuns = []) {
  const headers = ['ID', 'Agente IA', 'Rol', 'Proveedor', 'Modelo', 'Latencia (ms)', 'Estado', 'Fecha'];
  const rows = aiRuns.map((r) => [
    r.id,
    r.agent_name || '',
    r.role_used || '',
    r.model_provider || '',
    r.model_name || '',
    r.latency_ms ?? 0,
    r.status || '',
    r.created_at ? new Date(r.created_at).toLocaleString('es-CR') : '',
  ]);
  downloadCsvFile(`higea_auditoria_ia_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

/**
 * Genera y abre un Informe Ejecutivo Corporativo imprimible en PDF para Junta Directiva.
 */
export function openExecutivePdfReport({
  user,
  dashboard,
  patients = [],
  appointments = [],
  systemHealth = null,
}) {
  const nowStr = new Date().toLocaleString('es-CR', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const sellRate = Number(dashboard?.exchange_rate?.sell_rate) || 0;
  const buyRate = Number(dashboard?.exchange_rate?.buy_rate) || 0;
  const breakdown = Array.isArray(dashboard?.specialty_breakdown) ? dashboard.specialty_breakdown : [];

  const areaRows = breakdown
    .map(
      (b) => `
      <tr>
        <td>${b.area}</td>
        <td style="text-align:right;font-weight:700;">${b.patients}</td>
      </tr>`
    )
    .join('');

  const apptRows = appointments
    .slice(0, 12)
    .map(
      (a) => `
      <tr>
        <td>${a.scheduled_at ? new Date(a.scheduled_at).toLocaleDateString('es-CR') : '—'}</td>
        <td>${a.patient?.user?.full_name || 'Paciente'}</td>
        <td>${a.doctor?.full_name || 'Especialista'}</td>
        <td>${a.medical_area || a.doctor?.specialty || 'General'}</td>
        <td>${a.status || 'scheduled'}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Informe Ejecutivo Clínica Higea</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #0F172A; margin: 0; padding: 28px 34px; background: #FFFFFF; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0D9488; padding-bottom: 14px; margin-bottom: 22px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 0.12em; color: #0F766E; }
    .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: #475569; line-height: 1.5; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 22px; }
    .kpi { border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; background: #F8FAFC; }
    .kpi-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748B; letter-spacing: 0.05em; }
    .kpi-val { font-size: 22px; font-weight: 800; color: #0F172A; margin-top: 4px; }
    .kpi-sub { font-size: 11px; color: #0F766E; margin-top: 2px; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #0F766E; margin: 20px 0 8px; border-bottom: 1px solid #E2E8F0; padding-bottom: 5px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
    th, td { padding: 7px 9px; border-bottom: 1px solid #E2E8F0; text-align: left; }
    th { background: #F0FDFA; color: #0F766E; font-weight: 700; font-size: 11px; text-transform: uppercase; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #CBD5E1; font-size: 10px; color: #64748B; display: flex; justify-content: space-between; }
    @media print { body { padding: 14px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">HIGEA CLINICAL</div>
      <div class="sub">Informe Ejecutivo de Dirección General y Operación Clínica</div>
    </div>
    <div class="meta">
      <div><strong>Generado por:</strong> ${user?.full_name || 'Gerencia General'}</div>
      <div><strong>Fecha:</strong> ${nowStr}</div>
      <div><strong>Disponibilidad SLA:</strong> ${systemHealth?.sla_pct ?? 100}%</div>
    </div>
  </div>

  <div class="grid">
    <div class="kpi">
      <div class="kpi-label">Pacientes Totales</div>
      <div class="kpi-val">${dashboard?.total_patients ?? patients.length}</div>
      <div class="kpi-sub">${dashboard?.critical_patients ?? 0} en seguimiento prioritario</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Especialistas Activos</div>
      <div class="kpi-val">${dashboard?.total_doctors ?? 0}</div>
      <div class="kpi-sub">${dashboard?.active_users ?? 0} cuentas activas</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Agenda Global</div>
      <div class="kpi-val">${dashboard?.total_appointments ?? appointments.length}</div>
      <div class="kpi-sub">${dashboard?.upcoming_appointments ?? 0} próximas · ${dashboard?.completed_appointments ?? 0} completadas</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Estudios y Reportes</div>
      <div class="kpi-val">${dashboard?.studies_processed ?? 0}</div>
      <div class="kpi-sub">${dashboard?.approved_reports ?? 0} aprobados · ${dashboard?.pending_reports ?? 0} pendientes</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Ejecuciones IA Auditadas</div>
      <div class="kpi-val">${dashboard?.ai_agent_runs ?? 0}</div>
      <div class="kpi-sub">Cumplimiento Ley N.º 8968</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Tipo de Cambio (${dashboard?.exchange_rate?.source || 'Hacienda CR'})</div>
      <div class="kpi-val">${sellRate ? `₡${sellRate.toFixed(2)}` : '—'}</div>
      <div class="kpi-sub">${buyRate ? `Compra ₡${buyRate.toFixed(2)} · USD/CRC` : 'Oficial CR'}</div>
    </div>
  </div>

  <h2>Distribución de Pacientes por Especialidad</h2>
  <table>
    <thead><tr><th>Área Médica</th><th style="text-align:right;">Pacientes Asignados</th></tr></thead>
    <tbody>${areaRows || '<tr><td colspan="2">Sin registros por especialidad.</td></tr>'}</tbody>
  </table>

  <h2>Resumen de Agenda Clínica Reciente</h2>
  <table>
    <thead><tr><th>Fecha</th><th>Paciente</th><th>Especialista</th><th>Área</th><th>Estado</th></tr></thead>
    <tbody>${apptRows || '<tr><td colspan="5">Sin citas registradas.</td></tr>'}</tbody>
  </table>

  <div class="footer">
    <span>Higea Clinical SaaS · Documento Confidencial de Gerencia General</span>
    <span>Protección de Datos Ley N.º 8968 (Costa Rica)</span>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=760');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
