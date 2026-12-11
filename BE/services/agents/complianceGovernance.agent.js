'use strict';

const db = require('../../models');
const { callLLM, parseJsonFromLLM } = require('./llm.client');
const { executeAuditedAgent } = require('./baseAgent');

function cleanPlain(str = '') {
  return String(str || '')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Agente 8: Asistente de Cumplimiento y Gobernanza (Rol: Admin / Auditor)
 * Verifica consentimientos vigentes, políticas activas y anonimización frente a la Ley N.º 8968.
 */
async function runComplianceGovernance({ user, scope = 'full_audit' }) {
  const [
    totalActiveUsers,
    anonymizedUsers,
    activeLegalDocs,
    totalConsents,
    deletionRequests,
    blockedGuardrailRuns,
  ] = await Promise.all([
    db.User.count({ where: { status: 'active' } }),
    db.User.count({ where: { status: 'anonymized' } }),
    db.LegalDocument.findAll({ where: { is_active: true }, attributes: ['id', 'doc_type', 'version', 'effective_date'] }),
    db.UserConsent.count({ where: { accepted: true } }),
    db.DataDeletionRequest.findAll({ attributes: ['id', 'status', 'identity_confirmed', 'processed_at'] }),
    db.AiAgentRun.count({ where: { status: 'blocked_guardrail' } }),
  ]);

  const hasPrivacy = activeLegalDocs.some((d) => d.doc_type === 'privacy_policy');
  const hasTerms = activeLegalDocs.some((d) => d.doc_type === 'terms_of_service');
  const pendingDeletions = deletionRequests.filter((r) => r.status === 'pending' || r.status === 'processing').length;

  const snapshot = {
    active_users: totalActiveUsers,
    anonymized_users: anonymizedUsers,
    privacy_policy_active: hasPrivacy,
    terms_of_service_active: hasTerms,
    accepted_consents_count: totalConsents,
    deletion_requests_total: deletionRequests.length,
    deletion_requests_pending: pendingDeletions,
    guardrail_blocks_logged: blockedGuardrailRuns,
  };

  return executeAuditedAgent({
    agentName: 'compliance_governance_assistant',
    user,
    inputPayload: { scope, snapshot },
    handler: async () => {
      const complianceScore =
        (hasPrivacy ? 30 : 0) +
        (hasTerms ? 30 : 0) +
        (totalConsents >= totalActiveUsers ? 25 : 10) +
        (pendingDeletions === 0 ? 15 : 5);

      const fallback = {
        scope,
        ley_8968_compliance_score: complianceScore,
        compliance_status: complianceScore >= 85 ? 'Cumplimiento óptimo Ley 8968' : 'Requiere atención preventiva',
        status: complianceScore >= 85 ? 'compliant' : 'attention_required',
        snapshot,
        executive_summary: `Auditoría de gobernanza completada con un puntaje de ${complianceScore}/100 frente a la Ley N.º 8968 de Protección de Datos. Se verifican ${totalActiveUsers} usuarios activos, ${totalConsents} consentimientos registrados y ${pendingDeletions} solicitud(es) ARCO pendiente(s).`,
        findings: [
          hasPrivacy && hasTerms
            ? 'Política de Privacidad y Términos y Condiciones activos y versionados en base de datos.'
            : 'Falta activar documentos legales obligatorios.',
          `Se registran ${totalConsents} constancias de consentimiento informado y ${blockedGuardrailRuns} bloqueo(s) preventivo(s) por guardrails clínicos.`,
          pendingDeletions === 0
            ? 'No hay solicitudes de supresión/anonimización pendientes de atención.'
            : `Existen ${pendingDeletions} solicitud(es) de eliminación pendientes.`,
        ],
      };

      const llm = await callLLM({
        systemPrompt:
          'Eres un auditor asistente de cumplimiento de la Ley N.º 8968 de Costa Rica para Higea. Responde UNICAMENTE en JSON válido en español, sin markdown ni emojis, con las llaves exactas: { "compliance_status": string, "executive_summary": string, "findings": string[] }.',
        userPrompt: `Alcance: ${scope}. Estado real de gobernanza: ${JSON.stringify(snapshot)}. Puntaje calculado: ${complianceScore}/100.`,
        responseJson: true,
        fallbackBuilder: () => fallback,
      });

      const parsed = parseJsonFromLLM(llm.content);
      const output = parsed
        ? {
            scope,
            ley_8968_compliance_score: complianceScore,
            status: fallback.status,
            snapshot,
            compliance_status: cleanPlain(parsed.compliance_status || fallback.compliance_status),
            executive_summary: cleanPlain(parsed.executive_summary || parsed.summary || parsed.text || fallback.executive_summary),
            findings:
              Array.isArray(parsed.findings) && parsed.findings.length
                ? parsed.findings.map((f) => cleanPlain(typeof f === 'string' ? f : f.detail || f.title || ''))
                : fallback.findings,
          }
        : {
            ...fallback,
            executive_summary: cleanPlain(llm.content?.text || fallback.executive_summary),
          };

      return {
        provider: llm.provider,
        model: llm.model,
        output,
      };
    },
  });
}

module.exports = { runComplianceGovernance };
