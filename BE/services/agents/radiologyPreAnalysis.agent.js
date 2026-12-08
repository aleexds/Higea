'use strict';

const db = require('../../models');
const { callLLM, parseJsonFromLLM } = require('./llm.client');
const { executeAuditedAgent } = require('./baseAgent');
const { AppError } = require('../../middlewares/error.middleware');

const RIB_ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
];

function formatBoneSpanish(boneName = '') {
  const b = String(boneName || '').toLowerCase();
  const isLeft = b.startsWith('left-');
  const isRight = b.startsWith('right-');
  const sideM = isLeft ? ' Izquierdo' : isRight ? ' Derecho' : '';
  const sideF = isLeft ? ' Izquierda' : isRight ? ' Derecha' : '';

  const ribIdx = RIB_ORDINALS.findIndex((ord) => b.endsWith(`-${ord}-rib`));
  if (ribIdx >= 0) return `${ribIdx + 1}.ª costilla${sideF.toLowerCase()}`;
  if (b.includes('tibia')) return `tibia${sideF.toLowerCase()}`;
  if (b.includes('fibula')) return `peroné${sideM.toLowerCase()}`;
  if (b.includes('radius')) return `radio${sideM.toLowerCase()}`;
  if (b.includes('ulna')) return `cúbito${sideM.toLowerCase()}`;
  if (b.includes('humerus')) return `húmero${sideM.toLowerCase()}`;
  if (b.includes('clavicle')) return `clavícula${sideF.toLowerCase()}`;
  if (b.includes('femur')) return `fémur${sideM.toLowerCase()}`;
  if (b.includes('patella')) return `rótula${sideF.toLowerCase()}`;
  if (b.includes('zygomatic')) return `hueso cigomático${sideM.toLowerCase()}`;
  if (b.includes('maxilla')) return `maxilar superior${sideM.toLowerCase()}`;
  if (b.includes('nasal')) return `hueso nasal${sideM.toLowerCase()}`;
  if (b.includes('mandible')) return 'mandíbula';
  if (b.includes('hip-bone')) return `hueso coxal${sideM.toLowerCase()}`;
  return boneName;
}

function formatBoneList(bones = []) {
  const items = Array.from(new Set(bones.map(formatBoneSpanish).filter(Boolean)));
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} y ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function buildStructuredClinicalPreReport({ study, meta, patient, clinicalNotes }) {
  const bp = meta.ai_blueprint || {};
  const pathology = meta.pathology || bp.pathology || null;
  const mode = meta.anatomy_mode || bp.anatomy_mode || '';
  const hasPath = Boolean(pathology?.has_pathology);
  const pType = pathology?.pathology_type || 'normal';
  const sideLabel =
    meta.laterality ||
    bp.laterality ||
    (pathology?.side === 'left' ? 'Izquierda' : pathology?.side === 'right' ? 'Derecha' : 'Bilateral / No aplica');

  const modalityNames = {
    xray: 'Radiografía Digital (RX)',
    ultrasound: 'Ultrasonografía Diagnóstica (US)',
    ct: 'Tomografía Axial Computarizada (TAC)',
    mri: 'Resonancia Magnética (RM)',
    lab_panel: 'Panel de Laboratorio Clínico',
  };
  const modalityLabel = modalityNames[study.modality] || String(study.modality || 'Imagen Médica').toUpperCase();

  // 1. Descripción técnica
  const techParts = [`Modalidad: ${modalityLabel}.`];
  if (meta.region || meta.body_part) techParts.push(`Región anatómica: ${meta.region || meta.body_part}.`);
  if (meta.projection) techParts.push(`Proyección: ${meta.projection}.`);
  if (sideLabel) techParts.push(`Lateralidad: ${sideLabel}.`);
  if (meta.kvp || meta.mas) {
    techParts.push(`Parámetros de exposición: ${meta.kvp || 'N/D'} kVp / ${meta.mas || 'N/D'} mAs.`);
  }
  if (meta.vps_cm_s || meta.vfd_cm_s || meta.ir) {
    techParts.push(
      `Flujometría Doppler: VPS ${meta.vps_cm_s ?? 'N/D'} cm/s · VFD ${meta.vfd_cm_s ?? 'N/D'} cm/s · IR ${meta.ir ?? 'N/D'}${meta.ip ? ` · IP ${meta.ip}` : ''}${meta.sd_ratio ? ` · S/D ${meta.sd_ratio}` : ''}.`
    );
  }
  if (meta.contrast) {
    techParts.push('Estudio adquirido con medio de contraste intravenoso.');
  }
  if (mode) {
    techParts.push('Sincronizado con reconstrucción anatómica 3D volumétrica persistida en expediente.');
  }
  const technique = techParts.join(' ');

  // 2. Hallazgos sistemáticos, impresión diagnóstica, prioridad y recomendaciones por escenario clínico
  const findings = [];
  const impressions = [];
  const recommendations = [];
  const criticalAlerts = [];
  const differentialDiagnoses = [];
  const redFlags = [];
  let classification = 'No aplica / Sin clasificación específica';
  let suggestedPriority = 'normal';

  if (mode === 'xray_forearm' && hasPath && pType === 'fracture') {
    const bonesStr = formatBoneList(pathology.target_bones || ['right-radius', 'right-ulna']);
    const yPct = Math.round((Number(pathology.fracture_y_norm) || 0.5) * 100);
    const zone = yPct > 66 ? 'tercio proximal' : yPct < 34 ? 'tercio distal' : 'tercio medio diafisario';
    classification = 'AO/OTA 22-A3 (Fractura diafisaria simple de ambos huesos del antebrazo)';
    findings.push(`Solución de continuidad cortical completa en ${bonesStr} a nivel del ${zone} (altura estimada al ${yPct}% del eje diafisario).`);
    findings.push('Se documentan fragmentos óseos desplazados con cabalgamiento parcial y angulación cortical correlacionada en proyecciones AP y lateral.');
    findings.push('Sin evidencia radiográfica de conminución severa ni fragmentos libres intraarticulares.');
    findings.push('Articulación del codo proximal (cabeza radial y olécranon) y macizo carpiano / muñeca distal congruentes, sin signos de luxación radio-cubital asociada.');
    findings.push('Densidad mineral ósea conservada para la edad; partes blandas con edema local sin cuerpos extraños radiopacos.');
    impressions.push(`Fractura diafisaria desplazada de ${bonesStr} (${zone}), sin compromiso intraarticular evidente.`);
    differentialDiagnoses.push('Lesión ligamentaria de la membrana interósea asociada.', 'Fractura-luxación de Monteggia o Galeazzi (descartada por congruencia articular, mantener correlación clínica).');
    recommendations.push('Valoración prioritaria por Ortopedia y Traumatología para definir reducción anatómica y osteosíntesis con placas de compresión dinámica.');
    recommendations.push('Inmovilización provisional con férula braquipalmar y analgesia multimodal ajustada a antecedentes y alergias del paciente.');
    recommendations.push('Control radiográfico AP y lateral post-reducción para verificar restauración del eje, longitud y arco radial.');
    redFlags.push('Dolor desproporcionado a la analgesia o tensión compartimental del antebrazo (descartar síndrome compartimental agudo).', 'Disminución de pulso radial, llenado capilar > 2 s o parestesias en territorio mediano/cubital/radial.');
    suggestedPriority = 'high';
  } else if (mode === 'xray_leg' && hasPath && pType === 'fracture') {
    const bones = pathology.target_bones || ['right-tibia'];
    const bonesStr = formatBoneList(bones);
    const fibulaIntact = !bones.some((b) => String(b).includes('fibula'));
    classification = 'AO/OTA 42-A2 (Fractura diafisaria oblicua de tibia)';
    findings.push(`Trazo de fractura diafisaria oblicua en ${bonesStr} a nivel del tercio medio con desplazamiento cortical lateral y posterior.`);
    if (fibulaIntact) {
      findings.push('Peroné lateral continuo e íntegro en toda su extensión, sin trazos de fractura ni pérdida de continuidad.');
    }
    findings.push('Meseta tibial proximal (rodilla) y mortaja tibioperonea distal (tobillo) congruentes y alineadas, sin extensión intraarticular.');
    findings.push('Densidad mineral ósea conservada y aumento discreto de volumen en partes blandas perilesionales.');
    impressions.push(`Fractura diafisaria oblicua desplazada de ${bonesStr}${fibulaIntact ? ' con indemnidad del peroné' : ''}.`);
    differentialDiagnoses.push('Lesión sindesmal distal oculta o fractura oculta del maléolo posterior (evaluar si existe dolor en tobillo).');
    recommendations.push('Interconsulta prioritaria con Traumatología para inmovilización inicial y planificación de enclavado intramedular acerrojado o placa.');
    recommendations.push('Elevación de la extremidad, crioterapia local y evaluación de riesgo tromboembólico según protocolo hospitalario.');
    recommendations.push('Radiografías de control de pierna completa incluyendo rodilla y tobillo post-estabilización.');
    redFlags.push('Edema tenso en compartimentos anteriores/posteriores de la pierna o dolor a la dorsiflexión pasiva (síndrome compartimental).', 'Alteración de pulsos pedio/tibial posterior o frialdad distal.');
    suggestedPriority = 'high';
  } else if (mode === 'xray_spine' && hasPath) {
    const level = pathology.vertebra_level || 'L2';
    const pct = Number(pathology.compression_pct) || 45;
    const kyph = Number(pathology.kyphosis_deg) || Math.round(pct * 0.35);
    const regEs = pathology.spine_region === 'cervical' ? 'cervical' : pathology.spine_region === 'thoracic' ? 'torácica' : 'lumbar';
    classification = `AO Spine Tipo A1 (Fractura por compresión en cuña anterior · pérdida de altura ~${pct}%)`;
    findings.push(`Pérdida de altura del muro anterior del cuerpo vertebral ${level} estimada en ~${pct}% con morfología en cuña anterior y cifosis segmentaria focal (~${kyph}°).`);
    findings.push('Muro posterior vertebral conservado y alineado, sin evidencia radiográfica directa de retropulsión ósea hacia el canal raquídeo.');
    findings.push(`Resto de cuerpos vertebrales de columna ${regEs} y espacios intervertebrales adyacentes de altura y alineación preservadas.`);
    findings.push('Pedículos simétricos en proyección AP sin ensanchamiento interpedicular evidente.');
    impressions.push(`Fractura por compresión / acuñamiento anterior del cuerpo vertebral ${level} (~${pct}%) con cifosis focal (~${kyph}°).`);
    differentialDiagnoses.push('Fractura por estallido incompleta (AO Spine A3) con compromiso oculto del muro posterior.', 'Fractura patológica o por insuficiencia osteoporótica según mecanismo del trauma.');
    recommendations.push('Realizar TC de columna con reconstrucción sagital y coronal (y RM si existe déficit neurológico) para confirmar integridad del muro posterior y complejo ligamentario posterior.');
    recommendations.push('Valoración por Ortopedia de Columna / Neurocirugía para definir manejo ortopédico (corsé TLSO) vs. cifoplastía/estabilización.');
    recommendations.push('Estudio de densidad mineral ósea (DEXA) si el mecanismo fue de baja energía.');
    redFlags.push('Debilidad en extremidades inferiores, parestesias en silla de montar o pérdida de control de esfínteres (síndrome de cauda equina).', 'Dolor radicular progresivo refractario a analgesia.');
    suggestedPriority = pct >= 40 ? 'urgent' : 'high';
    if (pct >= 40) criticalAlerts.push(`Acuñamiento vertebral ${level} ≥ 40%: descartar inestabilidad segmentaria y compromiso del canal raquídeo mediante TC.`);
  } else if (mode === 'xray_sinus' && hasPath) {
    const bonesStr = formatBoneList(pathology.target_bones || []);
    const sState = pathology.sinus_state || {};
    const hemoRight = sState.right_maxillary && sState.right_maxillary !== 'clear';
    const hemoLeft = sState.left_maxillary && sState.left_maxillary !== 'clear';
    classification = 'Fractura del complejo cigomático-maxilar (trípode malar) con hemosinus asociado';
    if (bonesStr) {
      findings.push(`Escalón cortical y hundimiento focal en ${bonesStr}, con afectación del reborde orbitario inferior y pared lateral del antro maxilar.`);
    }
    if (hemoRight || hemoLeft) {
      const hemoSide = hemoRight && hemoLeft ? 'bilateral' : hemoRight ? 'derecho' : 'izquierdo';
      const clearSide = hemoRight && !hemoLeft ? 'Seno maxilar izquierdo' : hemoLeft && !hemoRight ? 'Seno maxilar derecho' : null;
      findings.push(`Opacificación completa del seno maxilar ${hemoSide} compatible con ocupación hemática (hemosinus).`);
      if (clearSide) findings.push(`${clearSide} y senos frontales adecuadamente neumatizados y simétricos.`);
    }
    findings.push('Hemicara contralateral y bóveda craneal frontal sin trazos de fractura evidentes.');
    impressions.push(pathology.title || 'Fractura del complejo cigomático-maxilar con hemosinus maxilar asociado.');
    differentialDiagnoses.push('Fractura aislada del piso orbitario (blow-out) con posible herniación de grasa orbitaria.', 'Sinusitis maxilar crónica previa superpuesta.');
    recommendations.push('Solicitar TC de macizo facial con reconstrucción 3D y cortes finos para delimitar piso orbitario, arco cigomático y descartar atrapamiento muscular.');
    recommendations.push('Evaluación por Cirugía Maxilofacial y Oftalmología (motilidad ocular, diplopía, agudeza visual y sensibilidad del nervio infraorbitario).');
    redFlags.push('Diplopía, restricción de la mirada superior o enoftalmos progresivo.', 'Disminución súbita de la agudeza visual o hematoma retrobulbar.');
    suggestedPriority = 'high';
  } else if (mode === 'xray_thorax' && hasPath) {
    const bonesStr = formatBoneList(pathology.target_bones || []);
    classification = (pathology.target_bones?.length || 0) >= 3
      ? 'Trauma torácico con fracturas costales múltiples (≥ 3 arcos) — alto riesgo de contusión pulmonar'
      : 'Fractura costal traumática simple';
    if (bonesStr) {
      findings.push(`Fracturas segmentarias con solución de continuidad cortical oblicua en ${bonesStr}${pathology.inward_displacement ? ', con desplazamiento focal hacia el interior intratorácico' : ''}.`);
    }
    const ls = pathology.lung_state || {};
    if (!ls.pneumothorax_side && !ls.right_effusion && !ls.left_effusion && !ls.consolidation_side) {
      findings.push('Campos pulmonares adecuadamente aireados y expandidos, sin neumotórax apical masivo ni derrame pleural significativo.');
    } else {
      if (ls.pneumothorax_side) findings.push(`Signos compatibles con neumotórax (${ls.pneumothorax_side}).`);
      if (ls.right_effusion || ls.left_effusion) findings.push('Borramiento del ángulo costofrénico sugestivo de derrame pleural basal.');
      if (ls.consolidation_side) findings.push(`Opacidad parenquimatosa en campo pulmonar (${ls.consolidation_side}).`);
    }
    findings.push('Silueta cardiomediastínica de tamaño y morfología conservados; hemitórax contralateral sin lesiones óseas.');
    impressions.push(pathology.title || 'Fracturas costales segmentarias con parénquima pulmonar conservado.');
    differentialDiagnoses.push('Contusión pulmonar incipiente o hemotórax diferido en las primeras 24 horas.', 'Neumotórax oculto no visible en proyección simple.');
    recommendations.push('Vigilancia clínica respiratoria y saturación de oxígeno; repetir radiografía de tórax en 6–12 h o TC torácica si aparece disnea o dolor pleurítico progresivo.');
    recommendations.push('Analgesia multimodal eficaz y fisioterapia respiratoria incentivada para prevenir atelectasias y neumonía secundaria.');
    redFlags.push('Disnea súbita, desaturación de oxígeno (< 92%) o taquipnea progresiva (descartar neumotórax a tensión o hemotórax).', 'Enfisema subcutáneo en pared torácica o respiración paradójica.');
    suggestedPriority = (pathology.target_bones?.length || 0) >= 3 || ls.pneumothorax_side ? 'urgent' : 'high';
    if ((pathology.target_bones?.length || 0) >= 3) {
      criticalAlerts.push('Múltiples arcos costales fracturados con desplazamiento interno: vigilar neumotórax diferido o contusión pulmonar.');
    }
  } else if (mode === 'xray_abdomen' && hasPath && pType === 'ileus') {
    classification = 'Patrón obstructivo de intestino delgado / Íleo con niveles hidroaéreos escalonados';
    findings.push('Dilatación luminal marcada de asas de intestino delgado en compartimento abdominal central (> 3 cm) con pliegues conniventes visibles en pila de monedas.');
    findings.push('Múltiples niveles hidroaéreos horizontales escalonados en bipedestación con segmentación líquido-gas intraluminal.');
    findings.push('Escasez relativa de gas distal en marco cólico y pelvis menor; cúpulas diafragmáticas íntegras sin neumoperitoneo libre.');
    impressions.push('Hallazgos radiográficos altamente sugestivos de obstrucción intestinal mecánica / íleo con niveles hidroaéreos escalonados.');
    differentialDiagnoses.push('Obstrucción mecánica por bridas/adherencias o hernia incarcerada.', 'Íleo paralítico metabólico o inflamatorio.');
    recommendations.push('Valoración urgente por Cirugía General, reposición hidroelectrolítica y consideración de descompresión nasogástrica.');
    recommendations.push('TC de abdomen y pelvis con contraste (si función renal lo permite) para identificar punto de transición y descartar estrangulación.');
    redFlags.push('Dolor abdominal constante intenso, fiebre, taquicardia o signos de irritación peritoneal (descartar isquemia/perforación intestinal).');
    suggestedPriority = 'urgent';
    criticalAlerts.push('Patrón obstructivo intestinal en bipedestación: requiere evaluación quirúrgica inmediata.');
  } else if (mode === 'ultrasound_general' && hasPath && pType === 'cholelithiasis') {
    const mm = Number(pathology.stone_mm) || 18;
    classification = 'Colelitiasis sintomática / Lito único impactado en cuello vesicular';
    findings.push(`Vesícula biliar moderadamente distendida con pared ligeramente engrosada e imagen hiperecogénica intraluminal única de ~${mm} mm impactada en cuello/bacinete.`);
    findings.push('El cálculo genera sombra acústica posterior nítida y limpia, sin evidencia de colecciones perivesiculares.');
    findings.push('Parénquima hepático de ecoestructura homogénea conservada, sin dilatación de la vía biliar intra ni extrahepática.');
    impressions.push(`Colelitiasis con lito vesicular único (~${mm} mm) impactado en cuello/bacinete.`);
    differentialDiagnoses.push('Colecistitis aguda litiásica incipiente (correlacionar con Murphy ecográfico y leucocitosis).', 'Coledocolitiasis distal (descartar si hay elevación de bilirrubina directa o fosfatasa alcalina).');
    recommendations.push('Correlacionar con signo de Murphy ecográfico, biometría hemática y perfil hepático (bilirrubinas, fosfatasa alcalina, transaminasas).');
    recommendations.push('Referencia a Cirugía General para programación de colecistectomía laparoscópica y manejo sintomático.');
    redFlags.push('Fiebre, ictericia o dolor continuo en hipocondrio derecho > 6 horas (descartar colecistitis aguda o colangitis).');
    suggestedPriority = 'high';
  } else if (mode === 'ultrasound_doppler' && hasPath && pType === 'doppler_high_resistance') {
    const irVal = pathology.ir || meta.ir || 0.88;
    classification = `Doppler Vascular de Alta Resistencia (IR ${irVal} · Patrón AEDF/REDF)`;
    findings.push(`Evaluación Doppler color y espectral de ${meta.vessel || 'Arteria Umbilical'} con índice de resistencia marcadamente elevado (IR = ${irVal}).`);
    findings.push('Se evidencia vasoconstricción luminal focal con mosaico turbulento de alta velocidad y flujo telediastólico ausente/reverso (AEDF/REDF).');
    findings.push('Aumento crítico de la impedancia vascular distal con inversión del componente diastólico por debajo de la línea base.');
    impressions.push(`Alteración hemodinámica Doppler de alta resistencia vascular (IR ${irVal}) con flujo diastólico ausente/reverso (AEDF/REDF).`);
    differentialDiagnoses.push('Insuficiencia vascular severa o estenosis crítica distal.', 'Vasoespasmo segmentario agudo.');
    recommendations.push('Notificación clínica inmediata al médico tratante para vigilancia hemodinámica estrecha y protocolo de manejo prioritario.');
    recommendations.push('Control Doppler seriado de seguimiento según protocolo institucional.');
    redFlags.push('Deterioro hemodinámico progresivo o ausencia completa de flujo anterógrado diastólico.');
    suggestedPriority = 'urgent';
    criticalAlerts.push(`IR = ${irVal} con patrón AEDF/REDF: alerta hemodinámica de prioridad URGENTE.`);
  } else if ((mode === 'ct_abdomen' || study.modality === 'ct') && hasPath && pType === 'cysts') {
    const cysts = Array.isArray(pathology.cysts) ? pathology.cysts : [];
    classification = 'Quistes renales Bosniak I (simples benignos) + Quiste hepático simple';
    findings.push('Hígado: lesión redondeada hipodensa de bordes bien definidos y contenido homogéneo líquido sin realce interno en segmento anterior del lóbulo derecho (quiste hepático simple).');
    findings.push('Riñones: quiste cortical exofítico posterior en riñón derecho y dos formaciones quísticas intraparenquimatosas bien delimitadas en riñón izquierdo (Bosniak I).');
    findings.push('Bazo, páncreas, aorta abdominal, eje vascular y cuerpos vertebrales sin alteraciones tomográficas agudas.');
    impressions.push(`Lesiones quísticas hepatorrenales simples (${cysts.length || 4} quistes delimitados, Bosniak I) sin signos de complicación aguda.`);
    differentialDiagnoses.push('Enfermedad poliquística hepatorrenal leve (correlacionar con antecedentes familiares y creatinina basal).');
    recommendations.push('Correlacionar con función renal basal (creatinina/TFG) y antecedentes familiares.');
    recommendations.push('Seguimiento ecográfico de control en 6–12 meses; no requiere intervención aguda en ausencia de síntomas.');
    redFlags.push('Dolor en flanco súbito, hematuria macroscópica o fiebre (descartar hemorragia o infección intraquística).');
    suggestedPriority = 'normal';
  } else {
    if (pathology?.clinical_summary) findings.push(pathology.clinical_summary);
    if (Array.isArray(meta.checklist) && meta.checklist.length > 0) {
      findings.push(`Verificación sistemática: ${meta.checklist.join('; ')}.`);
    }
    if (meta.organs && typeof meta.organs === 'object') {
      const organLines = Object.entries(meta.organs).map(([k, v]) => `${k}: ${v}`);
      if (organLines.length) findings.push(`Evaluación por órganos: ${organLines.join(' · ')}.`);
    }
    if (clinicalNotes) findings.push(`Notas clínicas de adquisición: ${clinicalNotes}`);
    if (!findings.length) {
      findings.push(`Estudio ${modalityLabel} (${study.title}) con morfología y densidades anatómicas dentro de límites habituales.`);
    }
    impressions.push(
      hasPath
        ? pathology.title || `Hallazgos patológicos documentados en ${study.title}.`
        : `${study.title}: sin alteraciones estructurales agudas evidentes.`
    );
    recommendations.push('Correlacionar hallazgos imagenológicos con cuadro clínico y evolución del paciente.');
    suggestedPriority = pathology?.severity === 'high' ? 'high' : 'normal';
  }

  // Alertas preventivas del expediente del paciente (alergias / función renal / contraste)
  if (meta.contrast && meta.egfr && Number(meta.egfr) < 45) {
    criticalAlerts.push(`TFG estimada disminuida (${meta.egfr} mL/min/1.73m²) con uso de contraste: aplicar protocolo de nefroprotección.`);
    if (suggestedPriority === 'normal') suggestedPriority = 'high';
  }
  if (patient?.allergies && meta.contrast && /yod|contrast/i.test(patient.allergies)) {
    criticalAlerts.push(`Antecedente de alergia registrada (${patient.allergies}): extremar vigilancia post-contraste.`);
  }

  const clinicalContext = [
    patient?.gender ? `Sexo: ${patient.gender}` : null,
    patient?.allergies ? `Alergias registradas: ${patient.allergies}` : 'Sin alergias medicamentosas registradas',
    patient?.chronic_conditions ? `Antecedentes: ${patient.chronic_conditions}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const findingsBlock = findings.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const impressionBlock = impressions.map((imp, idx) => `${idx + 1}. ${imp}`).join('\n');
  const diffBlock = differentialDiagnoses.length ? `\nDIAGNÓSTICOS DIFERENCIALES / A DESCARTAR:\n${differentialDiagnoses.map((d) => `• ${d}`).join('\n')}` : '';
  const recBlock = recommendations.map((r) => `• ${r}`).join('\n');
  const redFlagsBlock = redFlags.length ? `\nSIGNOS DE ALARMA CLÍNICA:\n${redFlags.map((rf) => `• ${rf}`).join('\n')}` : '';
  const alertBlock = criticalAlerts.length ? `\nALERTAS CRÍTICAS:\n${criticalAlerts.map((a) => `⚠ ${a}`).join('\n')}` : '';

  const draftText = [
    `TÉCNICA Y PROTOCOLO:\n${technique}`,
    clinicalContext ? `CONTEXTO CLÍNICO:\n${clinicalContext}` : null,
    `HALLAZGOS SISTEMÁTICOS:\n${findingsBlock}`,
    `CLASIFICACIÓN CLÍNICA:\n${classification}`,
    `IMPRESIÓN DIAGNÓSTICA:\n${impressionBlock}`,
    diffBlock || null,
    `PLAN Y RECOMENDACIONES:\n${recBlock}`,
    redFlagsBlock || null,
    alertBlock || null,
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    technique,
    clinical_context: clinicalContext,
    structured_findings: findings,
    classification,
    differential_diagnoses: differentialDiagnoses,
    impression: impressionBlock,
    recommendations,
    red_flags: redFlags,
    critical_alerts: criticalAlerts,
    suggested_priority: suggestedPriority,
    draft_text: draftText,
    medical_supervision_notice:
      'BORRADOR PENDIENTE DE VALIDACIÓN MÉDICA: Este pre-informe estructurado no es visible para el paciente hasta ser revisado y firmado formalmente por un médico.',
  };
}

/**
 * Convierte la metadata 3D/CV a un resumen clínico limpio en español (sin exponer nombres de variables JSON).
 */
function buildCleanTechnicalSummary(meta = {}, pathology = null) {
  const lines = [];
  if (meta.region || meta.body_part) lines.push(`Región anatómica: ${meta.region || meta.body_part}`);
  if (meta.projection) lines.push(`Proyección: ${meta.projection}`);
  if (meta.laterality) lines.push(`Lateralidad: ${meta.laterality}`);
  if (meta.kvp || meta.mas) lines.push(`Exposición: ${meta.kvp || 'N/D'} kVp / ${meta.mas || 'N/D'} mAs`);
  if (meta.contrast) lines.push('Medio de contraste: Sí');
  if (meta.vps_cm_s || meta.vfd_cm_s || meta.ir) {
    lines.push(`Doppler: VPS ${meta.vps_cm_s ?? 'N/D'} cm/s, VFD ${meta.vfd_cm_s ?? 'N/D'} cm/s, IR ${meta.ir ?? 'N/D'}`);
  }
  if (Array.isArray(meta.checklist) && meta.checklist.length) {
    lines.push(`Verificación sistemática del médico: ${meta.checklist.join('; ')}`);
  }
  if (pathology && typeof pathology === 'object') {
    if (pathology.fracture_y_norm !== undefined) {
      const pct = Math.round(Number(pathology.fracture_y_norm) * 100);
      const third = pct > 66 ? 'tercio proximal' : pct < 34 ? 'tercio distal' : 'tercio medio diafisario';
      lines.push(`Ubicación en el eje óseo: ${third} (al ${pct}% de la longitud)`);
    }
    if (pathology.displacement_x !== undefined) {
      const mmX = Math.max(1, Math.round(Math.abs(Number(pathology.displacement_x)) * 120 * 10) / 10);
      lines.push(`Desplazamiento lateral estimado: ~${mmX} mm`);
    }
    if (pathology.displacement_z !== undefined && Math.abs(Number(pathology.displacement_z)) > 0.004) {
      const mmZ = Math.max(1, Math.round(Math.abs(Number(pathology.displacement_z)) * 120 * 10) / 10);
      lines.push(`Desplazamiento anteroposterior estimado: ~${mmZ} mm`);
    }
    if (pathology.angulation_deg !== undefined && Math.abs(Number(pathology.angulation_deg)) > 0) {
      lines.push(`Angulación cortical medida: ${Math.abs(Math.round(Number(pathology.angulation_deg)))}°`);
    }
    if (pathology.has_splinters !== undefined) {
      lines.push(pathology.has_splinters ? 'Conminución: presencia de fragmentos óseos sueltos' : 'Conminución: sin fragmentos sueltos ni conminución');
    }
    if (pathology.vertebra_level) {
      lines.push(`Nivel vertebral comprometido: ${pathology.vertebra_level} (pérdida de altura ~${pathology.compression_pct || 45}%, cifosis focal ~${pathology.kyphosis_deg || 14}°)`);
    }
    if (pathology.stone_mm) lines.push(`Tamaño de cálculo vesicular: ~${pathology.stone_mm} mm`);
    if (pathology.ir) lines.push(`Índice de resistencia Doppler: ${pathology.ir}`);
    if (Array.isArray(pathology.cysts) && pathology.cysts.length) {
      lines.push(`Número de quistes delimitados: ${pathology.cysts.length}`);
    }
    if (pathology.bone_fractures && typeof pathology.bone_fractures === 'object') {
      const perBone = Object.entries(pathology.bone_fractures).map(([bone, info]) => {
        const ang = info?.angulation_deg ? `${Math.abs(Math.round(Number(info.angulation_deg)))}° de angulación` : '';
        const dx = info?.displacement_x ? `~${Math.max(1, Math.round(Math.abs(Number(info.displacement_x)) * 120 * 10) / 10)} mm de desplazamiento lateral` : '';
        return `${formatBoneSpanish(bone)}: ${[ang, dx].filter(Boolean).join(', ') || 'trazo diafisario'}`;
      });
      if (perBone.length) lines.push(`Detalle por hueso: ${perBone.join(' | ')}`);
    }
  }
  return lines.join('\n') || 'Estudio estándar de imagenología médica.';
}

/**
 * Agente 1: Pre-Análisis de Radiología e Imágenes (Rol: Médico)
 * Genera un pre-informe clínico estructurado (Técnica, Hallazgos, Impresión, Recomendaciones)
 * correlacionado con la reconstrucción 3D guardada en el estudio del paciente.
 * Nunca publica directo al paciente; siempre crea borrador en estado pending_validation.
 */
async function runRadiologyPreAnalysis({ user, studyId, clinicalNotes }) {
  const study = await db.DiagnosticStudy.findByPk(studyId, {
    include: [
      {
        model: db.Patient,
        as: 'patient',
        include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
      },
    ],
  });
  if (!study) {
    throw new AppError('Estudio diagnóstico no encontrado.', 404, 'STUDY_NOT_FOUND');
  }

  return executeAuditedAgent({
    agentName: 'radiology_pre_analysis',
    user,
    patientId: study.patient_id,
    inputPayload: {
      study_id: study.id,
      modality: study.modality,
      title: study.title,
      anatomy_mode: study.metadata?.anatomy_mode || null,
      clinicalNotes: clinicalNotes || null,
    },
    handler: async () => {
      const meta = study.metadata || {};
      const bp = meta.ai_blueprint || {};
      const pathology = meta.pathology || bp.pathology || null;
      const mode = meta.anatomy_mode || bp.anatomy_mode || '';

      // Extraer imagen médica si existe para análisis multimodal (Gemini / OpenAI) y limpiar dataURL del prompt de texto
      const images =
        typeof meta.image_data_url === 'string' && meta.image_data_url.startsWith('data:image/')
          ? [{ view_type: study.modality || 'radiology', data_url: meta.image_data_url }]
          : [];
      const promptMeta = { ...meta };
      delete promptMeta.image_data_url;

      const deterministicFallback = buildStructuredClinicalPreReport({
        study,
        meta,
        patient: study.patient,
        clinicalNotes,
      });

      const patientAge = study.patient?.date_of_birth
        ? `${Math.max(0, Math.floor((Date.now() - new Date(study.patient.date_of_birth).getTime()) / (365.25 * 24 * 3600 * 1000)))} años`
        : 'no especificada';
      const targetBonesEs = Array.isArray(pathology?.target_bones) && pathology.target_bones.length
        ? formatBoneList(pathology.target_bones)
        : 'ninguno especificado';

      const cleanTechSummary = buildCleanTechnicalSummary(meta, pathology);

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista Senior en Radiología e Imágenes Médicas de Higea Costa Rica (estándar hospitalario ACR/RSNA/RIS).
Tu tarea es redactar un pre-informe radiológico, ecográfico o tomográfico PROFUNDO, EXHAUSTIVO y de nivel hospitalario para el médico especialista, basado estrictamente en la fractura, lesión o patología detectada en este estudio y en los datos clínicos reales del paciente.

REGLAS CLÍNICAS OBLIGATORIAS:
1. Redacta 100% en español médico profesional de hospital. PROHIBIDO usar nombres de variables, JSON o inglés técnico como "displacement_x", "displacement_z", "has_splinters", "fracture_y_norm", "right-tibia" o "left-fifth-rib".
2. Profundidad sistemática (5 a 7 hallazgos numerados en "structured_findings"):
   - Describe la lesión principal con precisión anatómica (hueso u órgano, tercio/nivel/segmento, morfología del trazo, desplazamiento en mm, angulación en grados, acortamiento/cabalgamiento o porcentaje de pérdida de altura).
   - Si hay hueso secundario o pareja anatómica, descríbelo explícitamente (comprometido o íntegro).
   - Evalúa siempre las articulaciones proximal y distal, congruencia articular, densidad mineral ósea / ecoestructura parenquimatosa y partes blandas perilesionales.
3. Incluye una "classification" clínica estandarizada cuando aplique (ej. AO/OTA para fracturas de extremidades, AO Spine para columna, Bosniak para quistes renales, grado Doppler para flujo vascular).
4. Incluye "differential_diagnoses" (1 a 3 lesiones asociadas o diferenciales pertinentes a descartar clínicamente).
5. Personaliza "recommendations" (3 a 5 acciones concretas: especialidad interconsultante, inmovilización o manejo inicial, estudios complementarios como TC/RM si proceden, precauciones farmacológicas REALES basadas en alergias y comorbilidades del paciente, y criterio de control radiológico). NUNCA inventes alergias ni antecedentes.
6. Incluye "red_flags" (2 a 4 signos de alarma específicos que el clínico debe vigilar: ej. síndrome compartimental, compromiso neurovascular distal, neumotórax diferido, irritación peritoneal).
7. Calibra "suggested_priority":
   - "urgent": AEDF/REDF Doppler, obstrucción intestinal/íleo, acuñamiento vertebral >=40%, múltiples fracturas costales desplazadas, fracturas abiertas o con angulación severa (>20°).
   - "high": fracturas diafisarias desplazadas, fractura cigomático-maxilar con hemosinus, colelitiasis impactada.
   - "normal": quistes simples no complicados o estudio sin patología aguda.
8. Nunca te dirijas al paciente ni emitas un diagnóstico definitivo sin supervisión médica.
9. Responde EXCLUSIVAMENTE con JSON válido con esta estructura exacta:
{
  "technique": "Protocolo técnico detallado (modalidad, proyecciones, parámetros de exposición o Doppler, lateralidad, correlación 3D)",
  "clinical_context": "Resumen breve del contexto clínico del paciente relevante para este estudio (edad, sexo, alergias y comorbilidades reales)",
  "structured_findings": [
    "Hallazgo 1 exhaustivo de la lesión principal",
    "Hallazgo 2 de hueso/estructura secundaria o compromiso asociado",
    "Hallazgo 3 de articulaciones proximales y distales / estructuras adyacentes",
    "Hallazgo 4 de calidad ósea / parénquima",
    "Hallazgo 5 de partes blandas / espacios vecinos"
  ],
  "classification": "Clasificación clínica estándar aplicable (ej. AO/OTA, AO Spine, Bosniak, etc.)",
  "differential_diagnoses": ["Diagnóstico diferencial o lesión asociada 1", "Diagnóstico diferencial 2"],
  "impression": "Impresión diagnóstica principal numerada, clara y precisa",
  "recommendations": ["Recomendación 1", "Recomendación 2", "Recomendación 3"],
  "red_flags": ["Signo de alarma 1", "Signo de alarma 2"],
  "critical_alerts": ["Alerta crítica de notificación inmediata si aplica; [] si no hay"],
  "suggested_priority": "low|normal|high|urgent",
  "draft_text": "Pre-informe narrativo hospitalario completo"
}`,
        userPrompt: `PACIENTE: ${study.patient?.user?.full_name || 'Paciente'} · Sexo: ${study.patient?.gender || 'N/D'} · Edad: ${patientAge} · Alergias: ${study.patient?.allergies || 'Ninguna registrada'} · Comorbilidades: ${study.patient?.chronic_conditions || 'Ninguna registrada'}.
ESTUDIO: ${study.title} (Modalidad: ${study.modality}).
PATOLOGÍA / FRACTURA DETECTADA EN RECONSTRUCCIÓN 3D:
- Título clínico: ${pathology?.title || 'Sin patología aguda especificada'}
- Tipo de hallazgo: ${pathology?.pathology_type || 'normal'} · Severidad: ${pathology?.severity || 'normal'} · Lateralidad: ${meta.laterality || pathology?.side || 'N/D'}
- Estructuras óseas comprometidas: ${targetBonesEs}
- Resumen clínico 3D: ${pathology?.clinical_summary || 'Ninguno'}
PARÁMETROS TÉCNICOS Y MEDICIONES CUANTITATIVAS:
${cleanTechSummary}
NOTAS CLÍNICAS DEL MÉDICO: ${clinicalNotes || 'Ninguna'}.`,
        images,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 2400,
        timeoutMs: 40000,
        fallbackBuilder: () => deterministicFallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && Array.isArray(llm.content.structured_findings)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || deterministicFallback;

      const findingsList = Array.isArray(parsed.structured_findings) && parsed.structured_findings.length
        ? parsed.structured_findings
        : deterministicFallback.structured_findings;
      const recommendationsList = Array.isArray(parsed.recommendations) && parsed.recommendations.length
        ? parsed.recommendations
        : deterministicFallback.recommendations;
      const differentialList = Array.isArray(parsed.differential_diagnoses) && parsed.differential_diagnoses.length
        ? parsed.differential_diagnoses
        : deterministicFallback.differential_diagnoses;
      const redFlagsList = Array.isArray(parsed.red_flags) && parsed.red_flags.length
        ? parsed.red_flags
        : deterministicFallback.red_flags;
      const criticalAlertsList = Array.isArray(parsed.critical_alerts)
        ? parsed.critical_alerts
        : deterministicFallback.critical_alerts;
      const classificationText = parsed.classification || deterministicFallback.classification;
      const clinicalContextText = parsed.clinical_context || deterministicFallback.clinical_context;
      const impressionText = parsed.impression || deterministicFallback.impression;
      const draftText = parsed.draft_text || deterministicFallback.draft_text;
      const validPriorities = new Set(['low', 'normal', 'high', 'urgent']);
      const priority = validPriorities.has(parsed.suggested_priority)
        ? parsed.suggested_priority
        : deterministicFallback.suggested_priority;

      const formattedFindings = [
        parsed.technique ? `TÉCNICA Y PROTOCOLO:\n${parsed.technique}` : null,
        clinicalContextText ? `CONTEXTO CLÍNICO:\n${clinicalContextText}` : null,
        `HALLAZGOS SISTEMÁTICOS:\n${findingsList.map((f, i) => `${i + 1}. ${f}`).join('\n')}`,
        classificationText ? `CLASIFICACIÓN CLÍNICA:\n${classificationText}` : null,
      ]
        .filter(Boolean)
        .join('\n\n');

      const formattedConclusion = [
        `IMPRESIÓN DIAGNÓSTICA:\n${impressionText}`,
        differentialList.length
          ? `DIAGNÓSTICOS DIFERENCIALES / A DESCARTAR:\n${differentialList.map((d) => `• ${d}`).join('\n')}`
          : null,
        recommendationsList.length
          ? `PLAN Y RECOMENDACIONES:\n${recommendationsList.map((r) => `• ${r}`).join('\n')}`
          : null,
        redFlagsList.length
          ? `SIGNOS DE ALARMA CLÍNICA:\n${redFlagsList.map((rf) => `• ${rf}`).join('\n')}`
          : null,
        criticalAlertsList.length
          ? `ALERTAS CRÍTICAS:\n${criticalAlertsList.map((a) => `⚠ ${a}`).join('\n')}`
          : null,
      ]
        .filter(Boolean)
        .join('\n\n');

      // Si ya existe un borrador pendiente para este mismo estudio y médico, actualizarlo en vez de duplicar filas
      const existingDraft = await db.DiagnosticReport.findOne({
        where: {
          study_id: study.id,
          doctor_id: user.id,
          status: ['pending_validation', 'draft'],
        },
        order: [['created_at', 'DESC']],
      });

      let report;
      if (existingDraft) {
        await existingDraft.update({
          ai_draft: draftText,
          findings: formattedFindings,
          conclusion: formattedConclusion,
          priority,
          status: 'pending_validation',
        });
        report = existingDraft;
      } else {
        report = await db.DiagnosticReport.create({
          study_id: study.id,
          patient_id: study.patient_id,
          doctor_id: user.id,
          ai_draft: draftText,
          findings: formattedFindings,
          conclusion: formattedConclusion,
          priority,
          status: 'pending_validation',
        });
      }

      await study.update({ status: 'pre_analyzed' });

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          report_id: report.id,
          report_status: report.status,
          priority: report.priority,
          findings: report.findings,
          conclusion: report.conclusion,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
          ai_warning: llm.warning || null,
          analysis: {
            ...deterministicFallback,
            ...parsed,
            clinical_context: clinicalContextText,
            classification: classificationText,
            structured_findings: findingsList,
            differential_diagnoses: differentialList,
            recommendations: recommendationsList,
            red_flags: redFlagsList,
            critical_alerts: criticalAlertsList,
            impression: impressionText,
            draft_text: draftText,
            suggested_priority: priority,
          },
        },
      };
    },
  });
}

module.exports = { runRadiologyPreAnalysis, buildStructuredClinicalPreReport };
