/**
 * Puente limpio hacia funciones nativas del sistema operativo Android (MainActivity.java)
 * con respaldos seguros en navegador web.
 */

function getBridge() {
  if (typeof window === 'undefined') return null;
  return window.HigeaNativeAndroid || null;
}

export function isNativeAndroidBridgeAvailable() {
  return Boolean(getBridge()?.isAvailable?.());
}

export function triggerHaptic(durationMs = 35) {
  const bridge = getBridge();
  if (bridge?.vibrate) {
    try {
      bridge.vibrate(durationMs);
      return;
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // ignore
    }
  }
}

export function showNativeNotification({ title, body, id = 0 }) {
  const bridge = getBridge();
  if (bridge?.showNotification) {
    try {
      if (!bridge.hasNotificationPermission?.()) {
        bridge.requestNotificationPermission?.();
      }
      return Boolean(bridge.showNotification(String(title || 'Higea Clínica'), String(body || ''), Number(id) || 0));
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(title || 'Higea Clínica', { body: body || '' });
      return true;
    }
    if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') new Notification(title || 'Higea Clínica', { body: body || '' });
      });
    }
  }
  return false;
}

export function scheduleNativeReminder({ title, body, triggerAtMs, requestCode = 0 }) {
  const bridge = getBridge();
  const safeTrigger = Math.max(Date.now() + 4000, Number(triggerAtMs) || Date.now() + 5000);
  if (bridge?.scheduleReminder) {
    try {
      if (!bridge.hasNotificationPermission?.()) {
        bridge.requestNotificationPermission?.();
      }
      const ok = Boolean(
        bridge.scheduleReminder(
          String(title || 'Recordatorio Higea'),
          String(body || ''),
          Math.floor(safeTrigger),
          Number(requestCode) || 0
        )
      );
      if (ok) triggerHaptic(30);
      return ok;
    } catch {
      return false;
    }
  }

  // Respaldo en navegador si no corre dentro del APK
  const delay = Math.max(3000, Math.min(safeTrigger - Date.now(), 60000));
  window.setTimeout(() => {
    showNativeNotification({ title, body, id: requestCode });
  }, delay);
  return true;
}

function formatIcsUtc(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function addAppointmentToNativeCalendar(appt) {
  if (!appt) return false;
  const start = new Date(appt.scheduled_at);
  if (Number.isNaN(start.getTime())) return false;
  const durationMin = Number(appt.duration_minutes) || 30;
  const end = new Date(start.getTime() + durationMin * 60 * 1000);

  const area = appt.medical_area || appt.doctor?.specialty || 'Consulta Médica';
  const doctorName = appt.doctor?.full_name || 'Especialista Higea';
  const title = `Cita Higea · ${area}`;
  const location = appt.modality === 'telehealth' ? 'Teleconsulta Higea (Virtual)' : 'Clínica Higea · Presencial';
  const description = [
    `Especialista: ${doctorName}`,
    `Área: ${area}`,
    `Modalidad: ${appt.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'}`,
    appt.reason ? `Motivo: ${appt.reason}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  triggerHaptic(30);

  const bridge = getBridge();
  if (bridge?.addToCalendar) {
    try {
      return Boolean(bridge.addToCalendar(title, description, location, start.getTime(), end.getTime()));
    } catch {
      return false;
    }
  }

  // Respaldo web: descargar archivo .ics estándar compatible con Google/Apple Calendar
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Higea Clinical//ES',
    'BEGIN:VEVENT',
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${title}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cita-higea-${appt.id || Date.now()}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export async function shareClinicalText({ title = 'Información Clínica Higea', text = '' }) {
  if (!text) return false;
  triggerHaptic(25);

  const bridge = getBridge();
  if (bridge?.shareText) {
    try {
      return Boolean(bridge.shareText(String(title), String(text)));
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function dialEmergencyNumber(phone = '911') {
  const cleaned = String(phone || '911').replace(/[^\d+*#]/g, '') || '911';
  triggerHaptic(45);

  const bridge = getBridge();
  if (bridge?.dialEmergency) {
    try {
      return Boolean(bridge.dialEmergency(cleaned));
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined') {
    window.location.href = `tel:${cleaned}`;
    return true;
  }
  return false;
}

const MED_ALARMS_KEY = 'higea_tracked_med_alarms_v1';

function readTrackedMedAlarms() {
  try {
    const raw = window.localStorage.getItem(MED_ALARMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTrackedMedAlarms(list) {
  try {
    window.localStorage.setItem(MED_ALARMS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getTrackedMedAlarmMap() {
  const map = {};
  readTrackedMedAlarms().forEach((item) => {
    if (item?.medId) map[item.medId] = item;
  });
  return map;
}

export function setMedicationClockAlarm({ medId, name, dosage = '', hour = 8, minute = 0, daily = true, endDateIso = null }) {
  const label = `Higea · ${name}${dosage ? ` ${dosage}` : ''}`.trim();
  const requestCode = 30000 + (Math.abs(String(medId || label).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 50000);
  triggerHaptic(35);

  const bridge = getBridge();
  let clockSet = false;
  if (bridge?.setClockAlarm) {
    try {
      clockSet = Boolean(bridge.setClockAlarm(label, Number(hour) || 8, Number(minute) || 0, Boolean(daily)));
    } catch {
      clockSet = false;
    }
  }

  // También programar notificación de respaldo en Higea
  const nextTrigger = new Date();
  nextTrigger.setHours(Number(hour) || 8, Number(minute) || 0, 0, 0);
  if (nextTrigger.getTime() <= Date.now()) {
    nextTrigger.setDate(nextTrigger.getDate() + 1);
  }
  scheduleNativeReminder({
    title: `Hora de tu medicamento · ${name}`,
    body: `${dosage ? `${dosage} · ` : ''}Toma tu dosis según la receta médica en Higea.`,
    triggerAtMs: nextTrigger.getTime(),
    requestCode,
  });

  const existing = readTrackedMedAlarms().filter((item) => item.medId !== medId);
  existing.push({
    medId,
    name,
    label,
    hour: Number(hour) || 8,
    minute: Number(minute) || 0,
    endDateIso: endDateIso || null,
    requestCode,
    createdAt: new Date().toISOString(),
  });
  writeTrackedMedAlarms(existing);

  return { clockSet, label, requestCode };
}

export function cancelMedicationClockAlarm(medId) {
  const all = readTrackedMedAlarms();
  const target = all.find((item) => item.medId === medId);
  if (!target) return false;

  const bridge = getBridge();
  try {
    bridge?.cancelReminder?.(Number(target.requestCode) || 0);
    bridge?.dismissClockAlarm?.(target.label);
  } catch {
    // ignore
  }

  writeTrackedMedAlarms(all.filter((item) => item.medId !== medId));
  return true;
}

/**
 * Sincroniza las alarmas creadas en el reloj con las recetas vigentes del doctor.
 * Si una receta terminó (pasó su fecha fin) o fue retirada por el médico,
 * cancela y desactiva automáticamente la alarma y notifica al paciente.
 */
export function syncAndCleanupExpiredMedicationAlarms(activeMedications = []) {
  const tracked = readTrackedMedAlarms();
  if (tracked.length === 0) return [];

  const activeIds = new Set(activeMedications.map((m) => m.id));
  const activeEndMap = new Map(activeMedications.map((m) => [m.id, m.endDateIso || null]));
  const nowMs = Date.now();
  const bridge = getBridge();

  const stillActive = [];
  const removed = [];

  tracked.forEach((alarm) => {
    const stillInList = activeIds.has(alarm.medId);
    const effectiveEnd = activeEndMap.get(alarm.medId) || alarm.endDateIso;
    const endMs = effectiveEnd ? new Date(effectiveEnd).getTime() : null;
    const isExpired = Boolean(endMs && !Number.isNaN(endMs) && endMs < nowMs);

    if (!stillInList || isExpired) {
      try {
        bridge?.cancelReminder?.(Number(alarm.requestCode) || 0);
        bridge?.dismissClockAlarm?.(alarm.label);
      } catch {
        // ignore
      }
      removed.push(alarm);
    } else {
      stillActive.push(alarm);
    }
  });

  if (removed.length > 0) {
    writeTrackedMedAlarms(stillActive);
    removed.forEach((alarm, idx) => {
      showNativeNotification({
        title: 'Receta finalizada · Alarma desactivada',
        body: `Tu tratamiento de ${alarm.name} terminó y desactivamos automáticamente su alarma en tu dispositivo.`,
        id: 8500 + idx,
      });
    });
  }

  return removed;
}
