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

  const example = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" fill="none" stroke="#1F1F1F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
  <path d="M96 238 C84 196 112 168 160 172 C214 168 244 198 232 246 C206 262 130 264 96 238 Z" fill="#F6A6BE" fill-opacity=".7" stroke="none"/>
  <circle cx="150" cy="120" r="30"/>
  <path d="M122 112 C126 84 170 82 180 110"/>
  <path d="M142 126 v.5 M160 126 v.5 M146 138 q6 6 12 0"/>
  <path d="M122 156 C112 196 114 236 120 262 L186 262 C190 232 188 192 178 156 C162 150 138 150 122 156 Z"/>
  <path d="M122 170 C102 190 96 216 100 236 M178 170 C196 188 206 206 214 222"/>
  <path d="M214 222 l34 -16 l4 22 l-34 14 Z"/>
  <path d="M256 214 c4 -10 14 -10 18 0 M266 196 v8"/>
  <path d="M128 262 v38 M168 262 v38 M118 300 h22 M158 300 h22"/>
  <path d="M40 304 C120 298 200 310 270 302 S350 298 364 304"/>
  <path d="M286 150 c10 -14 22 6 32 -8 M300 176 c10 -14 22 6 32 -8" stroke-width="2.4"/>
</svg>`;
  const prompt = `아래는 ${who}을(를) 나눈 대화입니다. 가장 선명한 장면 하나를 골라, 동화책 속 손그림 같은 선 그림(SVG)으로 그려 주세요.

스타일(매우 중요):
- 단순하고 귀엽게. 한 장면에 큰 요소 3~5개만 크게, 가운데에 배치하고 여백을 넉넉히 둡니다. 잔 디테일은 넣지 않습니다.
- 사람은 동그란 머리, 점으로 찍은 눈, 작은 입, 둥근 몸통, 선으로 된 팔다리로 단순하게 그립니다. 아래 예시와 같은 느낌입니다.
- 사물(카세트, 냄비, 버스, 가방 등)은 알아볼 수 있는 가장 단순한 모양으로 그리고, 크기 비율을 자연스럽게 맞춥니다.
- 요소가 서로 겹쳐 엉키지 않게 위치를 먼저 정하고, 바닥선 하나를 그어 땅에 놓이게 합니다.
- 검은 선(#1F1F1F, 굵기 3)만 쓰고, 분홍 크레용 칠을 한두 군데 선 뒤로 살짝 어긋나게 깔아 줍니다(fill="#F6A6BE", fill-opacity=".7", stroke="none"). 배경은 칠하지 않습니다(투명).
- 선은 약간 흔들리게(곡선 위주). 글자(text)는 넣지 않습니다. viewBox="0 0 400 400".
- 대화에 나오지 않은 사실은 지어내지 않습니다.

스타일 예시(내용은 참고하지 말고 스타일만 따릅니다):
${example}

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
