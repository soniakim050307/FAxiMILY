// POST /api/draw  { messages, year, who, role, notes } -> { title, caption, svg }
// 대화 내용에서 가장 선명한 장면 하나를 골라 손그림 느낌의 선화(SVG)로 그립니다.

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

function clean(svg) {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "");
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = (process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!key) return res.status(500).json({ error: "ANTHROPIC_API_KEY 가 설정되지 않았어요" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const msgs = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-24).map((m) => (m.role === "user" ? "나: " : "AI: ") + m.content.slice(0, 600));
  if (!msgs.length) return res.status(400).json({ error: "대화가 비어 있어요" });
  const w = body.who === "dad" ? "아버지" : "어머니";
  const who = body.role === "child" ? `자녀가 ${w}와 함께한 기억` : `${w}가 ${body.year || ""}년 무렵의 기억`;

  const prompt = `아래는 ${who}을(를) 나눈 대화입니다. 가장 선명한 장면 하나를 골라 손으로 그린 듯한 선 그림(SVG)으로 그려 주세요.

그림 규칙:
- viewBox="0 0 400 400", 배경은 칠하지 않습니다(투명).
- 검은 잉크 펜으로 그린 듯한 선화: stroke="#1F1F1F", stroke-width 2~3, stroke-linecap="round", stroke-linejoin="round", fill은 대부분 none.
- 선을 약간 흔들리게 그립니다(완벽한 직선·원 대신 살짝 어긋난 path).
- 포인트 색은 분홍 하나만, 작은 면 한두 곳에 연하게(예: fill="#E8567F" fill-opacity="0.35").
- 인물은 단순하게(얼굴 세부 없이), 대화에 나온 장소·사물·음식·소품을 구체적으로 넣습니다.
- 글자(text)는 넣지 않습니다. 80줄 이내의 간결한 SVG로 그립니다.
- 대화에 나오지 않은 사실은 지어내지 않습니다.

출력 형식(정확히 이 순서, 다른 말 없이):
TITLE: 장면을 담은 짧은 제목(12자 이내)
CAPTION: 그날을 한 문장으로(40자 이내, 존댓말 아님, 따뜻하게)
<svg ...>...</svg>

[대화]
${msgs.join("\n")}`;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 6000, messages: [{ role: "user", content: prompt }] }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data?.error?.message || "Claude 호출 실패" });
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    const m = text.match(/<svg[\s\S]*<\/svg>/i);
    if (!m) return res.status(502).json({ error: "그림을 만들지 못했어요 (stop=" + data.stop_reason + ")" });
    const title = (text.match(/TITLE:\s*(.+)/) || [, "오늘의 그림"])[1].trim().slice(0, 20);
    const caption = (text.match(/CAPTION:\s*(.+)/) || [, ""])[1].trim().slice(0, 80);
    return res.status(200).json({ title, caption, svg: clean(m[0]) });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
