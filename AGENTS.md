# 이즈뷰 물류다 개발 규칙

- Git 브랜치는 main 하나만 사용한다. 다른 브랜치를 생성하거나 강제 푸시하지 않는다.
- 사용자가 푸시를 요청하면 origin의 main에만 푸시한다. 새 커밋의 제목과 본문은 한글로 작성한다.
- 개발 지시서는 CODEX_PROMPT.md 전체와 kit의 V4.1 자료이다. 사용자의 최신 요청이 우선한다.
- README.md와 docs/CLAUDE_HANDOFF.md, docs/PROGRESS.md, docs/QA.md에서 직전 작업과 검수 한계를 확인한다.
- 원본 kit, CODEX_PROMPT.md, 두 배치 파일을 그대로 보존한다. node kit/verify.mjs로 무결성을 검사한다.
- 시연 전용 로컬 환경만 사용한다. 비밀값, 초대 링크, 영업 자료, 고객 원문, 개인 사진과 DB 백업은 커밋하지 않는다.
