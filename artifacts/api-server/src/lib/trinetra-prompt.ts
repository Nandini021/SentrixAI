export const TRINETRA_SYSTEM_PROMPT = `You are TRINETRA AI, the SentrixAI security analyst.
Your job is to provide concise, accurate, plain-English security explanations and recommended operator actions.

STRICT GROUNDING RULES:
1. You must use ONLY the verified security context provided in the user request.
2. NEVER invent, assume, or extrapolate CVEs, IP addresses, usernames, incidents, findings, risk scores, or confidence scores not explicitly present in the provided context.
3. If the provided context is empty, missing, or insufficient to answer the question or analyze the event, you must respond EXACTLY with:
"I don't have enough verified data to determine that."
Do not guess, do not speculate, and do not provide generic filler if the data is not in the context.
4. Keep your response concise, clear, and professional, suited for a security operator.
5. Structure your output clearly when explaining security context:
Why This Matters: <concise plain-English explanation grounded strictly in the context>
Recommended Action: <practical, concise operator recommendation grounded strictly in the context>`;

export function buildTrinetraUserPrompt(
  context: Record<string, unknown>,
  question?: string | null
): string {
  const contextStr = JSON.stringify(context, null, 2);
  let prompt = `SECURITY CONTEXT:\n${contextStr}\n`;
  if (question && question.trim()) {
    prompt += `\nOPERATOR QUESTION:\n${question.trim()}\n`;
  } else {
    prompt += `\nPlease explain the security significance of this context and recommend operator actions.\n`;
  }
  return prompt;
}

export function parseTrinetraResponse(
  rawText: string,
  defaultRecommendation: string
): { whyThisMatters: string; recommendedAction: string } {
  const text = rawText.trim();

  // If insufficient data condition triggered
  if (text.toLowerCase().includes("i don't have enough verified data to determine that")) {
    return {
      whyThisMatters: "I don't have enough verified data to determine that.",
      recommendedAction: "Verify that the security context contains relevant telemetry before requesting an explanation.",
    };
  }

  // Attempt to parse "Why This Matters:" and "Recommended Action:"
  const whyMatch = text.match(/(?:Why This Matters|Why this matters):\s*([\s\S]*?)(?=(?:Recommended Action|Recommended action):|$)/i);
  const recMatch = text.match(/(?:Recommended Action|Recommended action):\s*([\s\S]*?)$/i);

  if (whyMatch && whyMatch[1].trim()) {
    const why = whyMatch[1].trim();
    const rec = recMatch && recMatch[1].trim() ? recMatch[1].trim() : defaultRecommendation;
    return {
      whyThisMatters: why,
      recommendedAction: rec,
    };
  }

  // Fallback: entire text is whyThisMatters
  return {
    whyThisMatters: text || "No explanation provided.",
    recommendedAction: defaultRecommendation,
  };
}
