import "server-only";

export type ReplyTag = "hot" | "interested" | "not_interested" | "ooo" | "unsubscribe" | "bounce";

export type ReplyClassification = {
  tag: ReplyTag;
  reason: string;
};

const VALID_TAGS = new Set<ReplyTag>(["hot", "interested", "not_interested", "ooo", "unsubscribe", "bounce"]);

async function callOpenAiCompat(
  url: string,
  apiKey: string,
  model: string,
  prompt: string,
  jsonMode = false,
): Promise<string> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Empty LLM response");
  return content;
}

async function callGemini(apiKey: string, prompt: string, jsonMode = false): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        ...(jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!content) throw new Error("Empty Gemini response");
  return content;
}

/**
 * Free multi-provider LLM router with automatic fallback:
 * 1) Groq  2) OpenRouter (openrouter/free)  3) Google AI Studio (Gemini Flash)
 */
export async function generateText(prompt: string, jsonMode = false): Promise<string | null> {
  const providers: (() => Promise<string>)[] = [];

  if (process.env.GROQ_API_KEY) {
    providers.push(() =>
      callOpenAiCompat(
        "https://api.groq.com/openai/v1/chat/completions",
        process.env.GROQ_API_KEY!,
        process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        prompt,
        jsonMode,
      ),
    );
  }
  if (process.env.OPENROUTER_API_KEY) {
    providers.push(() =>
      callOpenAiCompat(
        "https://openrouter.ai/api/v1/chat/completions",
        process.env.OPENROUTER_API_KEY!,
        process.env.OPENROUTER_MODEL || "openrouter/free",
        prompt,
        jsonMode,
      ),
    );
  }
  if (process.env.GEMINI_API_KEY) {
    providers.push(() => callGemini(process.env.GEMINI_API_KEY!, prompt, jsonMode));
  }

  for (const run of providers) {
    try {
      return await run();
    } catch (err) {
      console.warn("LLM provider fallback:", err instanceof Error ? err.message : "error");
    }
  }
  return null;
}

/** Replaces simple {{variable}} tokens in subject/body templates. */
export function renderTemplate(template: string, vars: Record<string, string | null | undefined>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = vars[key];
    return val ? val.trim() : "";
  });
}

/** Generates a concise plain-text personalized email using free LLMs, falling back to the raw template. */
export async function personalizeEmail(input: {
  subjectTemplate: string;
  bodyTemplate: string;
  instructions: string;
  firstName?: string | null;
  companyName?: string | null;
  jobTitle?: string | null;
  siteSnippet?: string | null;
  stepNumber: number;
  useAi: boolean;
}): Promise<{ subject: string; body: string }> {
  const vars = {
    first_name: input.firstName || "there",
    company: input.companyName || "your team",
    job_title: input.jobTitle || "",
  };
  const fallbackSubject = renderTemplate(input.subjectTemplate, vars).trim() || `Quick question for ${vars.company}`;
  const fallbackBody = renderTemplate(input.bodyTemplate, vars).trim();

  if (!input.useAi) {
    return { subject: fallbackSubject, body: fallbackBody };
  }

  const prompt = [
    "You write short, natural, plain-text B2B cold emails (no HTML, no emojis, no buzzwords, under 100 words).",
    "Return ONLY valid JSON: {\"subject\":\"...\",\"body\":\"...\"}.",
    `Step number: ${input.stepNumber} (${input.stepNumber === 1 ? "first touch" : "polite brief follow-up"}).`,
    `Campaign instructions: ${input.instructions || "Be helpful and ask a low-friction question."}`,
    `Prospect: ${input.firstName || "Unknown"} | Title: ${input.jobTitle || "Unknown"} | Company: ${input.companyName || "Unknown"}`,
    input.siteSnippet ? `Company website snippet: ${input.siteSnippet.slice(0, 500)}` : "",
    `Subject draft: ${fallbackSubject}`,
    `Body draft: ${fallbackBody}`,
  ]
    .filter(Boolean)
    .join("\n");

  const raw = await generateText(prompt, true);
  if (!raw) return { subject: fallbackSubject, body: fallbackBody };
  try {
    const parsed = JSON.parse(raw) as { subject?: string; body?: string };
    const subject = parsed.subject?.trim() || fallbackSubject;
    const body = parsed.body?.trim() || fallbackBody;
    return { subject, body };
  } catch {
    return { subject: fallbackSubject, body: fallbackBody };
  }
}

/** Strict rule-based fallback so unsubscribe/OOO/bounce are caught even with no LLM key. */
export function heuristicClassifyReply(subject: string, bodyText: string): ReplyClassification {
  const text = `${subject}\n${bodyText}`.toLowerCase();
  if (/\b(unsubscribed?|remove me|stop emailing|take me off|do not contact|opt out)\b/.test(text)) {
    return { tag: "unsubscribe", reason: "Explicit opt-out phrase" };
  }
  if (/(out of office|automatic reply|auto-reply|on vacation|away from (my )?(desk|email))/.test(text)) {
    return { tag: "ooo", reason: "Automated out-of-office reply" };
  }
  if (/(not interested|no thanks|no thank you|pass for now|wrong person)/.test(text)) {
    return { tag: "not_interested", reason: "Declined interest" };
  }
  if (/(let'?s (talk|chat|meet|hop on a call)|send (me )?(more info|pricing|details)|book a (call|demo)|interested|sounds good)/.test(text)) {
    return { tag: "hot", reason: "Positive buying or meeting intent" };
  }
  return { tag: "interested", reason: "Manual review recommended" };
}

/** Classifies an inbound reply using free LLMs with strict JSON, falling back to heuristics. */
export async function classifyReply(subject: string, bodyText: string): Promise<ReplyClassification> {
  const heuristic = heuristicClassifyReply(subject, bodyText);
  if (heuristic.tag === "unsubscribe" || heuristic.tag === "ooo") return heuristic;

  const prompt = [
    "Classify this B2B cold-email reply into strictly one tag:",
    "- hot: explicitly wants a call, demo, pricing, or wants to move forward now.",
    "- interested: curious or asks a question, not ready to book yet.",
    "- not_interested: polite no, wrong fit, or already has a solution.",
    "- ooo: out-of-office or vacation auto-reply.",
    "- unsubscribe: asks to stop emailing or be removed.",
    "- bounce: delivery failure notification.",
    'Return ONLY JSON: {"tag":"...","reason":"short 1-sentence reason"}.',
    `Subject: ${subject}`,
    `Body: ${bodyText.slice(0, 1500)}`,
  ].join("\n");

  const raw = await generateText(prompt, true);
  if (!raw) return heuristic;
  try {
    const parsed = JSON.parse(raw) as { tag?: string; reason?: string };
    const tag = parsed.tag?.trim().toLowerCase() as ReplyTag;
    if (!VALID_TAGS.has(tag)) return heuristic;
    return { tag, reason: (parsed.reason ?? "").trim().slice(0, 200) || heuristic.reason };
  } catch {
    return heuristic;
  }
}
