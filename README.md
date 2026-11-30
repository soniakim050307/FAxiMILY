# FAxiMILY

지금 내 나이였던 부모님께 보내는 팩스 — 대화형 기억 수집 서버 (프로토타입).

- `public/index.html` : 부모 대화 화면
- `api/chat.js` : Claude 호출 (서버리스 함수). 키는 서버 환경 변수에만 둡니다.

## 배포 (Vercel)
1. Vercel에서 이 저장소를 Import
2. Settings > Environment Variables 에 `ANTHROPIC_API_KEY` 추가
3. Deploy

## 비용 가드
- Anthropic 콘솔에서 월 사용 한도 설정
- 서버에서 대화 24턴 / 메시지 600자 / 응답 300토큰으로 제한
