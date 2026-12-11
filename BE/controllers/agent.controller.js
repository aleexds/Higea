'use strict';

const agents = require('../services/agents');
const { synthesizeTelesSpeech } = require('../services/agents/telesTts.service');

async function radiologyPreAnalysis(req, res, next) {
  try {
    const result = await agents.runRadiologyPreAnalysis({
      user: req.user,
      studyId: req.body.study_id,
      clinicalNotes: req.body.clinical_notes,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function medicationInteraction(req, res, next) {
  try {
    const result = await agents.runMedicationInteraction({
      user: req.user,
      patientId: req.body.patient_id,
      additionalSubstances: req.body.additional_substances || [],
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function labExamExplainer(req, res, next) {
  try {
    const result = await agents.runLabExamExplainer({
      user: req.user,
      reportId: req.body.report_id,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function patientAssistant(req, res, next) {
  try {
    const result = await agents.runPatientAssistant({
      user: req.user,
      message: req.body.message,
      channel: req.body.channel || 'text',
      history: Array.isArray(req.body.history) ? req.body.history : [],
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function clinicalRag(req, res, next) {
  try {
    const result = await agents.runClinicalRag({
      user: req.user,
      query: req.body.query,
      category: req.body.category || null,
      patientId: req.body.patient_id || null,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function triageAutomation(req, res, next) {
  try {
    const result = await agents.runTriageAutomation({
      user: req.user,
      patientId: req.body.patient_id || null,
      taskType: req.body.task_type || 'triage_orders',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function metricsAnalyst(req, res, next) {
  try {
    const result = await agents.runMetricsAnalyst({
      user: req.user,
      focus: req.body.focus || 'executive_summary',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function complianceGovernance(req, res, next) {
  try {
    const result = await agents.runComplianceGovernance({
      user: req.user,
      scope: req.body.scope || 'full_audit',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function dental3DAnalysis(req, res, next) {
  try {
    const result = await agents.runDental3DAnalysis({
      user: req.user,
      patientId: req.body.patient_id,
      images: req.body.images || [],
      clinicalNotes: req.body.clinical_notes || '',
      visionAnalysis: req.body.vision_analysis || null,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function dentalTreatmentPlanner(req, res, next) {
  try {
    const result = await agents.runDentalTreatmentPlanner({
      user: req.user,
      patientId: req.body.patient_id,
      teethFindings: req.body.teeth_findings || [],
      budgetMode: req.body.budget_mode || 'phased',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function dentalPeriodontalRisk(req, res, next) {
  try {
    const result = await agents.runDentalPeriodontalRisk({
      user: req.user,
      patientId: req.body.patient_id,
      plannedProcedure: req.body.planned_procedure || 'Procedimiento odontológico',
      probingNotes: req.body.probing_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function dentalVoiceSoap(req, res, next) {
  try {
    const result = await agents.runDentalVoiceSoap({
      user: req.user,
      patientId: req.body.patient_id || null,
      dictationText: req.body.dictation_text,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function dentalPdfExtractor(req, res, next) {
  try {
    const result = await agents.runDentalPdfExtractor({
      user: req.user,
      patientId: req.body.patient_id,
      pdfName: req.body.pdf_name || 'escaneo-dental.pdf',
      pdfSizeKb: Number(req.body.pdf_size_kb) || 0,
      pageCount: Number(req.body.page_count) || 1,
      extractedText: req.body.extracted_text || '',
      extractedPages: Array.isArray(req.body.extracted_pages) ? req.body.extracted_pages : [],
      clinicalNotes: req.body.clinical_notes || '',
      visionAnalysis: req.body.vision_analysis || null,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function multidisciplinaryAdvisor(req, res, next) {
  try {
    const result = await agents.runMultidisciplinaryClinicalAdvisor({
      user: req.user,
      patientId: req.body.patient_id,
      specialtyFocus: req.body.specialty_focus || 'Medicina Integral Multidisciplinaria',
      clinicalQuestion: req.body.clinical_question || '',
      teethFindings: Array.isArray(req.body.teeth_findings) ? req.body.teeth_findings : [],
      plannedProcedures: Array.isArray(req.body.planned_procedures) ? req.body.planned_procedures : [],
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function imaging3DReconstruct(req, res, next) {
  try {
    const result = await agents.runImaging3DReconstruct({
      user: req.user,
      patientId: req.body.patient_id || null,
      filename: req.body.filename || '',
      extractedText: req.body.extracted_text || '',
      modalityHint: req.body.modality_hint || '',
      imageStats: req.body.image_stats || {},
      imageDataUrl: req.body.image_data_url || null,
      visionAnalysis: req.body.vision_analysis || null,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function imagingLongitudinalCompare(req, res, next) {
  try {
    const result = await agents.runImagingLongitudinalCompare({
      user: req.user,
      baselineStudyId: Number(req.body.baseline_study_id),
      followupStudyId: Number(req.body.followup_study_id),
      clinicalNotes: req.body.clinical_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function imagingRecoverySimulator(req, res, next) {
  try {
    const result = await agents.runImagingRecoverySimulator({
      user: req.user,
      studyId: Number(req.body.study_id),
      clinicalNotes: req.body.clinical_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function physioRehabPlanner(req, res, next) {
  try {
    const result = await agents.runPhysioRehabPlanner({
      user: req.user,
      patientId: Number(req.body.patient_id),
      diagnosis: req.body.diagnosis || '',
      affectedSide: req.body.affected_side || 'Derecho',
      evaRest: req.body.eva_rest ?? 0,
      evaLoad: req.body.eva_load ?? 0,
      romRecords: Array.isArray(req.body.rom_records) ? req.body.rom_records : [],
      painZones: Array.isArray(req.body.pain_zones) ? req.body.pain_zones : [],
      clinicalNotes: req.body.clinical_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function physioSoapAssistant(req, res, next) {
  try {
    const result = await agents.runPhysioSoapAssistant({
      user: req.user,
      patientId: Number(req.body.patient_id),
      diagnosis: req.body.diagnosis || '',
      evaRest: req.body.eva_rest ?? 0,
      evaLoad: req.body.eva_load ?? 0,
      latestRom: req.body.latest_rom || null,
      modalities: Array.isArray(req.body.modalities) ? req.body.modalities : [],
      hepAdherence: Number(req.body.hep_adherence) || 80,
      therapistNotes: req.body.therapist_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function physioEvaDiagnosis(req, res, next) {
  try {
    const result = await agents.runPhysioEvaDiagnosis({
      user: req.user,
      patientId: Number(req.body.patient_id),
      painZones: Array.isArray(req.body.pain_zones) ? req.body.pain_zones : [],
      evaRest: req.body.eva_rest ?? 0,
      evaLoad: req.body.eva_load ?? 0,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function physioVoiceEva(req, res, next) {
  try {
    const result = await agents.runPhysioVoiceEvaParser({
      user: req.user,
      patientId: Number(req.body.patient_id),
      dictationText: req.body.dictation_text || '',
      existingPainZones: Array.isArray(req.body.existing_pain_zones) ? req.body.existing_pain_zones : [],
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function physioRecoveryPrognosis(req, res, next) {
  try {
    const result = await agents.runPhysioRecoveryPrognosis({
      user: req.user,
      patientId: Number(req.body.patient_id),
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function nutritionMealPlanner(req, res, next) {
  try {
    const result = await agents.runNutritionMealPlanner({
      user: req.user,
      patientId: Number(req.body.patient_id),
      primaryGoal: req.body.primary_goal || '',
      dietaryPattern: req.body.dietary_pattern || 'Mediterránea balanceada',
      kcalTarget: Number(req.body.kcal_target) || 1900,
      proteinG: Number(req.body.protein_g) || 120,
      carbsG: Number(req.body.carbs_g) || 195,
      fatG: Number(req.body.fat_g) || 65,
      fiberG: Number(req.body.fiber_g) || 30,
      waterMlTarget: Number(req.body.water_ml_target) || 2400,
      allergiesIntolerances: req.body.allergies_intolerances || '',
      clinicalNotes: req.body.clinical_notes || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function nutritionPlateAnalyzer(req, res, next) {
  try {
    const result = await agents.runNutritionPlateAnalyzer({
      user: req.user,
      patientId: Number(req.body.patient_id),
      mealDescription: req.body.meal_description || '',
      mealSlot: req.body.meal_slot || 'Almuerzo',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function nutritionMetabolicPrognosis(req, res, next) {
  try {
    const result = await agents.runNutritionMetabolicPrognosis({
      user: req.user,
      patientId: Number(req.body.patient_id),
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedTriageDx(req, res, next) {
  try {
    const result = await agents.runGeneralMedTriageDx({
      user: req.user,
      patientId: Number(req.body.patient_id),
      chiefComplaint: req.body.chief_complaint || '',
      vitals: req.body.vitals || {},
      systemFindings: req.body.system_findings || {},
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedRxCheck(req, res, next) {
  try {
    const result = await agents.runGeneralMedRxCheck({
      user: req.user,
      patientId: Number(req.body.patient_id),
      medicationName: req.body.medication_name || '',
      dosage: req.body.dosage || '',
      frequency: req.body.frequency || '',
      duration: req.body.duration || '',
      indication: req.body.indication || '',
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedVoiceSoap(req, res, next) {
  try {
    const result = await agents.runGeneralMedVoiceSoap({
      user: req.user,
      patientId: Number(req.body.patient_id),
      dictationText: req.body.dictation_text || '',
      vitals: req.body.vitals || {},
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedOrganCompare(req, res, next) {
  try {
    const result = await agents.runGeneralMedOrganCompare({
      user: req.user,
      patientId: Number(req.body.patient_id),
      organKey: req.body.organ_key || 'cardiovascular',
      vitals: req.body.vitals || {},
      systemFindings: req.body.system_findings || {},
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedCardiometabolicSim(req, res, next) {
  try {
    const result = await agents.runGeneralMedCardiometabolicSim({
      user: req.user,
      patientId: Number(req.body.patient_id),
      vitals: req.body.vitals || {},
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function generalMedAmbientConsult(req, res, next) {
  try {
    const result = await agents.runGeneralMedAmbientConsult({
      user: req.user,
      patientId: Number(req.body.patient_id),
      dictationText: req.body.dictation_text || '',
      vitals: req.body.vitals || {},
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function patientHydrationGoal(req, res, next) {
  try {
    const result = await agents.runPatientHydrationGoal({ user: req.user });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

async function telesTts(req, res, next) {
  try {
    const { buffer, contentType, provider } = await synthesizeTelesSpeech(req.body.text);
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Teles-Tts-Provider', provider);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

async function patientCameraScanner(req, res, next) {
  try {
    const result = await agents.runPatientCameraScanner({
      user: req.user,
      mode: req.body.mode || 'meal',
      imageDataUrl: req.body.image_data_url || null,
      description: req.body.description || '',
      visualContext: req.body.visual_context || null,
    });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  radiologyPreAnalysis,
  medicationInteraction,
  labExamExplainer,
  patientAssistant,
  patientHydrationGoal,
  telesTts,
  patientCameraScanner,
  clinicalRag,
  triageAutomation,
  metricsAnalyst,
  complianceGovernance,
  dental3DAnalysis,
  dentalTreatmentPlanner,
  dentalPeriodontalRisk,
  dentalVoiceSoap,
  dentalPdfExtractor,
  multidisciplinaryAdvisor,
  imaging3DReconstruct,
  imagingLongitudinalCompare,
  imagingRecoverySimulator,
  physioRehabPlanner,
  physioSoapAssistant,
  physioEvaDiagnosis,
  physioVoiceEva,
  physioRecoveryPrognosis,
  nutritionMealPlanner,
  nutritionPlateAnalyzer,
  nutritionMetabolicPrognosis,
  generalMedTriageDx,
  generalMedRxCheck,
  generalMedVoiceSoap,
  generalMedOrganCompare,
  generalMedCardiometabolicSim,
  generalMedAmbientConsult,
};
