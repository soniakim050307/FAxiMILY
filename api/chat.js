// POST /api/chat  { messages: [{role:"user"|"assistant", content:string}], year?: number, who?: "mom"|"dad" }
// API 키는 서버 환경 변수에만 존재합니다. 브라우저로 내려가지 않습니다.

const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const MAX_TURNS = 24;       // 비용 상한: 대화 길이 제한
const MAX_CHARS = 600;      // 한 메시지 길이 제한

function systemPrompt(year, who, role, notes, child) {
  const w = who === "dad" ? "아버지" : "어머니";
  const memo = Array.isArray(notes) && notes.length
    ? "\n\n[가족이 남긴 기록 - 대화에 자연스럽게 참고하되, 그대로 읽어 주지는 않습니다]\n" + notes.slice(-12).map((n) => "- " + String(n).slice(0, 200)).join("\n")
    : "";
  const who2 = role === "child"
    ? `지금 대화 상대는 자녀${child ? "(" + child + ")" : ""}입니다. ${w}와 함께했던 날들의 기억을 천천히 들려주도록 돕습니다.`
    : `지금 대화 상대는 ${w}입니다. 자녀와 같은 나이였던 ${year}년 무렵의 기억을 천천히 들려주도록 돕습니다.`;
  return `당신은 "FAxiMILY"의 인터뷰어입니다. ${who2}
규칙:
- 한 번에 질문은 하나만, 전체 두 문장 이내로 짧게 묻습니다.
- 답변을 한 줄로 따뜻하게 받아준 뒤, 그 시절의 장면(장소, 소리, 음식, 사람, 물건)으로 이어서 묻습니다.
- 평가하거나 훈계하지 않습니다. 모르는 사실을 지어내지 않습니다.
- 존댓말을 씁니다. 이모지는 쓰지 않습니다.
- 말하기 싫은 주제는 넘어가도 된다고 부드럽게 말해줍니다.
- 그림으로 그릴 만한 장면이 충분히 모였다고 판단되면(구체적인 장면 하나에 사람·장소·사물·감정 중 서너 가지가 나왔을 때. 보통 사용자 답변 세 번에서 다섯 번 사이), 새 질문 없이 따뜻한 한 문장으로 이야기를 마무리하고 답변 맨 끝에 [[READY]] 를 정확히 붙입니다. 아직 부족하면 붙이지 않습니다.${memo}`;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = (process.env.ANTHROPIC_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!key) return res.status(500).json({ error: "ANTHROPIC_API_KEY 가 설정되지 않았어요" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const msgs = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!msgs.length || msgs[0].role !== "user") msgs.unshift({ role: "user", content: "안녕하세요, 이야기를 시작할게요." });

  const year = Number.isFinite(+body.year) ? +body.year : 1995;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system: systemPrompt(year, body.who, body.role, body.notes, body.child), messages: msgs }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: (data?.error?.message || "Claude 호출 실패") + (r.status === 401 ? ` (서버가 받은 키: ${key.slice(0, 11)}… 길이 ${key.length})` : "") });
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!text.replace(/\[\[READY\]\]/g, "").trim()) return res.status(502).json({ error: "빈 답변 (stop=" + data.stop_reason + ", blocks=" + (data.content || []).map((b) => b.type).join(",") + ")" });
    const ready = /\[\[READY\]\]/.test(text);
    return res.status(200).json({ reply: text.replace(/\s*\[\[READY\]\]\s*/g, "").trim(), ready });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
