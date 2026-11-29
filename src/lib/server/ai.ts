import "server-only";

// The original site uses DeepSeek for its "AI growth report" and AI tools
// (named in its privacy policy). DeepSeek exposes an OpenAI-compatible API.
const BASE = process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";

export const aiEnabled = () => Boolean(process.env.DEEPSEEK_API_KEY);

export async function complete(system: string, user: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.7,
      max_tokens: 900,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`AI HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("AI returned no content");
  return text;
}
