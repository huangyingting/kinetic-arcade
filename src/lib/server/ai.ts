import "server-only";

// Any OpenAI-compatible Chat Completions endpoint works: DeepSeek (the default, which the
// original site uses), OpenAI, OpenRouter, Groq, Together, or a local Ollama / LM Studio /
// vLLM server. Set AI_BASE_URL + AI_MODEL + AI_API_KEY. The older DEEPSEEK_* names still work.
const env = (k: string) => process.env[`AI_${k}`] || process.env[`DEEPSEEK_${k}`];
const BASE = (env("BASE_URL") ?? "https://api.deepseek.com").replace(/\/+$/, "");
const MODEL = env("MODEL") ?? "deepseek-chat";
const KEY = env("API_KEY");

// Local servers (Ollama etc.) usually need no key; a custom base URL alone enables the coach.
export const aiEnabled = () => Boolean(KEY || env("BASE_URL"));

export async function complete(system: string, user: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", ...(KEY ? { authorization: `Bearer ${KEY}` } : {}) },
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
