# Product

<!-- impeccable:product-schema 1 -->

> Provenance: written 2026-09-24 during an unattended redesign run. No interview was possible (no question channel); the owner's standing instruction was to proceed "as recommended". Facts marked **[inferred]** come from the repository, README, `.specify/memory/constitution.md`, and the live site, not from a confirmed answer. Confirm or correct them on the next attended session.

## Platform

web

## Users

- **[inferred]** Korean-speaking adults facing an everyday legal problem (jeonse deposit not returned, unfair dismissal, traffic-accident settlement, refund refusal, noise disputes) who cannot or do not yet want to pay a lawyer. They arrive anxious, often on a phone, and want to know which law applies and what to do next.
- **[inferred]** Secondary: people who need a first draft of a routine legal document (lease, employment contract, certified demand letter, power of attorney, NDA) or want a contract they received checked for risky clauses.
- **[inferred]** Portfolio reviewers evaluating the project as an engineering demonstration.

## Product Purpose

Answer Korean legal questions in plain Korean, grounded in real statutes, precedents, and administrative rules fetched live from the National Law Information Center (law.go.kr), and make every cited source checkable against the official text. Success: the user leaves knowing which provisions apply, what their options are, and where to get human help, and can verify each citation themselves.

## Positioning

The model does not answer from memory: it autonomously calls legal-search tools (up to 8 rounds, against the law.go.kr Open API) and streams an answer whose citations open the official article text inline, with a verified/pending marker and a law.go.kr deeplink. A generic chatbot cannot truthfully copy "every citation is clickable and traceable to the government source."

## Operating Context

- Two screens. 질문하기 (`/`): suggested questions grouped as 법률 질문 / 문서 작성, entry to 기한 계산, free-text composer, document upload (PDF, DOCX, TXT, up to 4.5MB), streaming answer with visible tool-call progress (법령 검색, 판례 검색, ...), sources footer, inline citation cards.
- 기한 계산 (`/deadlines`): pick one of 17 statutory periods, enter a date, get the last day with the counting steps, the quoted article and a calendar file. No model involved; the date stays in the browser.
- For four topics where a wrong step costs a right (보증금, 퇴직금, 임금, 해고) a note checked against the official text appears before the model answers.
- Statutes and hotline numbers written anywhere in an answer can be tapped (article text, phone call).
- Answers can be copied, saved as text with their sources, or printed.
- Conversation history lives only in the browser (localStorage, max 50), reachable from a slide-over list.
- Adjustable reading size (A- / A+) persisted locally.
- Emergency hotlines (132, 112, 1366, 109) shown deterministically on the empty state.

## Capabilities and Constraints

- Next.js 14 App Router, React 18, Tailwind 3, Vercel serverless. LLM: Z.ai GLM with function calling; legal data: law.go.kr Open API called directly from server routes (see docs/adr/0001-direct-law-api-instead-of-mcp.md).
- No accounts, no server-side storage of conversations.
- Constitution (binding): evidence-based answers only, no fabricated sources; the three-layer legal disclaimer (UI banner, system prompt, docs) must never be removed or weakened; emergency hotlines must be shown; government text displayed without semantic change.
- Terminology: 법령 (statute), 판례 (precedent), 행정규칙 (administrative rule), 조문 (article), 내용증명 (certified demand letter).

## Brand Commitments

- Name shown to users: 법률 정보 AI (owner decision, 2026-12). Do not use 상담 for what the product does.
- Disclaimer copy: "본 서비스는 AI 기반 법률 정보 제공이며, 정식 법률 자문이 아닙니다. 문서 분석 결과는 참고용이며, 법적 효력이 없습니다." Keep verbatim.
- **[inferred]** Voice: calm, precise, polite Korean (합쇼체/해요체 mix already in use), never salesy.

## Evidence on Hand

- Real: the live product, suggested questions, template list, hotline numbers, tool labels.
- Absent, must not be fabricated: user counts, accuracy rates, testimonials, lawyer endorsements, partnerships with courts or law firms.

## Product Principles

1. Every claim points to a source the user can open.
2. Human help is always one tap away; the product never pretends to be a lawyer.
3. The anxious user on a phone comes first: the question box and the next step are always reachable.
4. Nothing leaves the browser except the question itself; history is the user's to keep or erase.

## Accessibility & Inclusion

- **[inferred]** Older and stressed readers: long Korean legal prose must stay readable; user-controlled text size is a committed feature and pinch-zoom must not be blocked.
- Keyboard and screen-reader access for upload, citations, history, and hotlines (existing tests assert aria labels).
