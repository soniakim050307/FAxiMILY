// 자연스러운 음성(선택). Vercel 환경변수 OPENAI_API_KEY 가 있을 때만 동작하고,
// 없으면 501을 돌려줘서 앱이 브라우저 기본 음성으로 자동 대체한다.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (!key) return res.status(501).json({ error: "no tts key" });
  try {
    const text = String((req.body && req.body.text) || "").slice(0, 900);
    if (!text) return res.status(400).json({ error: "empty" });
    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.TTS_MODEL || "gpt-4o-mini-tts",
        voice: process.env.TTS_VOICE || "coral",
        input: text,
        instructions: "따뜻하고 차분한 한국어 여성 목소리. 다정하게, 천천히, 이야기를 들어 주는 말투로.",
        response_format: "mp3"
      })
    });
    if (!r.ok) return res.status(502).json({ error: "tts " + r.status });
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("content-type", "audio/mpeg");
    res.setHeader("cache-control", "no-store");
    return res.status(200).send(buf);
  } catch (e) { return res.status(500).json({ error: "tts fail" }); }
}
