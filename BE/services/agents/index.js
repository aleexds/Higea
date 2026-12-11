'use strict';

const { runRadiologyPreAnalysis } = require('./radiologyPreAnalysis.agent');
const { runMedicationInteraction } = require('./medicationInteraction.agent');
const { runLabExamExplainer } = require('./labExamExplainer.agent');
const { runPatientAssistant, runPatientHydrationGoal } = require('./patientAssistant.agent');
const { runPatientCameraScanner } = require('./patientCameraScanner.agent');
const { runClinicalRag } = require('./clinicalRag.agent');
const { runTriageAutomation } = require('./triageAutomation.agent');
const { runMetricsAnalyst } = require('./metricsAnalyst.agent');
const { runComplianceGovernance } = require('./complianceGovernance.agent');
const {
  runDental3DAnalysis,
  runDentalTreatmentPlanner,
  runDentalPeriodontalRisk,
  runDentalVoiceSoap,
  runDentalPdfExtractor,
} = require('./dental.agents');
const { runMultidisciplinaryClinicalAdvisor } = require('./multidisciplinaryAdvisor.agent');
const { runImaging3DReconstruct } = require('./imaging3d.agent');
const { runImagingLongitudinalCompare, runImagingRecoverySimulator } = require('./imagingLongitudinal.agent');
const { runPhysioRehabPlanner, runPhysioSoapAssistant, runPhysioEvaDiagnosis, runPhysioVoiceEvaParser, runPhysioRecoveryPrognosis } = require('./physio.agent');
const { runNutritionMealPlanner, runNutritionPlateAnalyzer, runNutritionMetabolicPrognosis } = require('./nutrition.agent');
const {
  runGeneralMedTriageDx,
  runGeneralMedRxCheck,
  runGeneralMedVoiceSoap,
  runGeneralMedOrganCompare,
  runGeneralMedCardiometabolicSim,
  runGeneralMedAmbientConsult,
} = require('./generalMedicine.agent');

module.exports = {
  runRadiologyPreAnalysis,
  runMedicationInteraction,
  runLabExamExplainer,
  runPatientAssistant,
  runPatientHydrationGoal,
  runPatientCameraScanner,
  runClinicalRag,
  runTriageAutomation,
  runMetricsAnalyst,
  runComplianceGovernance,
  runDental3DAnalysis,
  runDentalTreatmentPlanner,
  runDentalPeriodontalRisk,
  runDentalVoiceSoap,
  runDentalPdfExtractor,
  runMultidisciplinaryClinicalAdvisor,
  runImaging3DReconstruct,
  runImagingLongitudinalCompare,
  runImagingRecoverySimulator,
  runPhysioRehabPlanner,
  runPhysioSoapAssistant,
  runPhysioEvaDiagnosis,
  runPhysioVoiceEvaParser,
  runPhysioRecoveryPrognosis,
  runNutritionMealPlanner,
  runNutritionPlateAnalyzer,
  runNutritionMetabolicPrognosis,
  runGeneralMedTriageDx,
  runGeneralMedRxCheck,
  runGeneralMedVoiceSoap,
  runGeneralMedOrganCompare,
  runGeneralMedCardiometabolicSim,
  runGeneralMedAmbientConsult,
};
