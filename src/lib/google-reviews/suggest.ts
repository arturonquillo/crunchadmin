import { getOpenAIClient, isOpenAIConfigured } from "@/lib/openai";
import { MOCK_DRAFT_BANK } from "@/lib/google-reviews/mock-data";

export type SuggestInput = {
  reviewerName: string | null;
  starRating: number;
  comment: string | null;
  locationTitle?: string | null;
  count?: number;
};

function fallbackDrafts(input: SuggestInput): string[] {
  const stars = Math.min(5, Math.max(1, input.starRating || 3));
  const bank = MOCK_DRAFT_BANK[stars] || MOCK_DRAFT_BANK[3];
  const name = input.reviewerName?.split(" ")[0];
  return bank.map((d) => {
    if (name && stars >= 4 && !d.includes(name)) {
      return `${name}, ${d.charAt(0).toLowerCase()}${d.slice(1)}`;
    }
    return d;
  });
}

/**
 * Several humanized reply drafts in Portuguese (business content language).
 * Falls back to varied templates when OpenAI is unavailable.
 */
export async function suggestReviewReplies(input: SuggestInput): Promise<string[]> {
  const count = Math.min(5, Math.max(2, input.count ?? 3));
  if (!isOpenAIConfigured()) {
    return fallbackDrafts(input).slice(0, count);
  }

  const client = getOpenAIClient();
  if (!client) return fallbackDrafts(input).slice(0, count);

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const system = `Você escreve respostas curtas e humanas a avaliações do Google Maps/Business Profile para um restaurante.
Regras:
- Sempre em português do Brasil.
- Tom natural, sem parecer template spam; varie abertura e fechamento.
- Sem emojis excessivos (no máximo 1 se couber).
- Sem inventar promoções, descontos ou fatos que a avaliação não menciona.
- Para 1–2 estrelas: peça desculpas com empatia e ofereça contato, sem ser defensivo.
- Para 4–5: agradeça de forma específica ao comentário quando houver.
- 1–3 frases por rascunho.
Responda APENAS com um JSON: {"drafts":["...","...","..."]}`;

  const user = JSON.stringify({
    local: input.locationTitle || "restaurante",
    autor: input.reviewerName,
    estrelas: input.starRating,
    comentario: input.comment || "(sem texto)",
    quantidade: count,
  });

  try {
    const res = await client.chat.completions.create({
      model,
      temperature: 0.9,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
    const raw = res.choices[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw) as { drafts?: unknown };
    const drafts = Array.isArray(parsed.drafts)
      ? parsed.drafts.filter((d): d is string => typeof d === "string" && d.trim().length > 0)
      : [];
    if (drafts.length >= 2) return drafts.slice(0, count);
  } catch {
    /* fall through */
  }
  return fallbackDrafts(input).slice(0, count);
}

/** Single auto-reply draft with high variety (for end-of-day job). */
export async function suggestAutoReply(input: SuggestInput): Promise<string> {
  const drafts = await suggestReviewReplies({ ...input, count: 3 });
  const pick = drafts[Math.floor(Math.random() * drafts.length)] || drafts[0];
  return pick;
}
