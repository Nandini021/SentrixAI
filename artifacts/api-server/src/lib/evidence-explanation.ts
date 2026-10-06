import { EvidenceModel } from "@workspace/db";
import { generateChatCompletion } from "./ollama-client";
import { TRINETRA_SYSTEM_PROMPT, buildTrinetraUserPrompt, parseTrinetraResponse } from "./trinetra-prompt";

export type ExplanationAnalysis = {
  riskScore: number;
  riskLevel: string;
  summary: string;
  findings: Array<{ title: string; detail: string }>;
  indicators: Array<{ type: string; value: string }>;
  recommendedActions: string[];
};

export function fallbackEvidenceExplanation(
  evidenceId: string,
  filename: string,
  analysis: ExplanationAnalysis,
): string {
  const findingTitles = analysis.findings.map((f) => f.title).join(", ") || "No abnormal findings";
  return `Evidence ${filename} (${evidenceId}) was analyzed with risk score ${analysis.riskScore}/100 (${analysis.riskLevel}). Findings: ${findingTitles}.`;
}

/**
 * Generates the TRINETRA explanation ONCE and caches it on the evidence record
 * so page views never re-run inference. Grounding/fallback rules are identical
 * to every other TRINETRA call: only real findings/indicators reach the local
 * model, and the deterministic fallback is cached when Ollama is unreachable.
 */
export async function generateAndCacheEvidenceExplanation(
  evidence: { id: string; originalFilename: string },
  analysis: ExplanationAnalysis,
): Promise<void> {
  const defaultRecommendation =
    analysis.recommendedActions[0] ?? "Maintain monitoring and review access controls.";
  try {
    const prompt = buildTrinetraUserPrompt(
      {
        evidenceId: evidence.id,
        filename: evidence.originalFilename,
        riskScore: analysis.riskScore,
        riskLevel: analysis.riskLevel,
        findings: analysis.findings,
        indicators: analysis.indicators,
        summary: analysis.summary,
      },
      "Explain these static analysis findings and recommend containment or next actions."
    );
    const aiRes = await generateChatCompletion([
      { role: "system", content: TRINETRA_SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ], { timeoutMs: 5000 });
    if (aiRes.text) {
      const parsed = parseTrinetraResponse(aiRes.text, defaultRecommendation);
      await EvidenceModel.updateOne(
        { id: evidence.id },
        {
          aiExplanationCache: {
            whyThisMatters: parsed.whyThisMatters,
            recommendedAction: parsed.recommendedAction,
            responseSource: "local-ai",
            model: aiRes.model,
            generatedAt: new Date().toISOString(),
          },
        },
      );
      return;
    }
    await EvidenceModel.updateOne(
      { id: evidence.id },
      {
        aiExplanationCache: {
          whyThisMatters: fallbackEvidenceExplanation(evidence.id, evidence.originalFilename, analysis),
          recommendedAction: defaultRecommendation,
          responseSource: "rule-based-fallback",
          model: null,
          generatedAt: new Date().toISOString(),
        },
      },
    );
  } catch {
    await EvidenceModel.updateOne(
      { id: evidence.id },
      {
        aiExplanationCache: {
          whyThisMatters: fallbackEvidenceExplanation(evidence.id, evidence.originalFilename, analysis),
          recommendedAction: defaultRecommendation,
          responseSource: "rule-based-fallback",
          model: null,
          generatedAt: new Date().toISOString(),
        },
      },
    );
  }
}
