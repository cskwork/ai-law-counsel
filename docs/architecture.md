# Architecture

AI Law Counsel (shown to users as 법률 정보 AI) is a single Next.js 14 App Router application deployed to Vercel. The browser renders the chat UI and keeps conversation history; three server route handlers hold the API keys, talk to the LLM and to the National Law Information Center (law.go.kr), and stream results back.

## Components

| Component | Path | Responsibility |
|-----------|------|----------------|
| App shell | `app/page.tsx`, `app/components/chat/ChatApp.tsx`, `app/components/common/SiteHeader.tsx` | Header and navigation, conversation drawer, `/?q=` prefilled question |
| Chat UI | `app/components/chat/ChatContainer.tsx` | One conversation: send, stop (`AbortController`), retry, attached document, when to save |
| Thread rules | `lib/chat/thread.ts` | Pure functions over the event list: append a stream event, pair tool calls with results, detect an unfinished answer, rewind for retry |
| Stream client | `lib/chat/stream-client.ts` | `POST /api/chat` as an async generator of SSE events; Korean messages for offline and cut-off streams |
| Deadline calculator | `app/deadlines/page.tsx`, `app/components/deadline/` | Rule picker, date input, notice with steps, statute quote and `.ics` export |
| Deadline rules | `lib/deadline/rules.ts`, `calculate.ts`, `ics.ts` | 17 statutory periods as data; period counting; calendar file |
| Answer rendering | `app/components/chat/MessageBubble.tsx`, `CitationCard.tsx`, `SourcesFooter.tsx` | Markdown with `cite:` links, citation cards, the "참조 출처" list, links to matching deadlines |
| Answer export | `lib/chat/answer-text.ts`, `app/components/chat/AnswerActions.tsx` | Plain text with sources and disclaimer for copy, download; print |
| History | `lib/chat/conversation-store.ts`, `app/hooks/useConversationHistory.ts` | `localStorage` key `law-counsel-conversations`, up to 50 conversations; re-reads before every write so tabs do not overwrite each other |
| Context window | `lib/chat/context-window.ts` | Newest suffix of the conversation within 50 messages / 20,000 characters |
| `POST /api/chat` | `app/api/chat/route.ts` | Validates input, attaches uploaded document text, runs the orchestrator, streams SSE (`maxDuration = 300`) |
| Request validation | `lib/chat/request-validation.ts`, `lib/constants.ts` | Message count and per-role length limits, document context checks |
| Orchestrator | `lib/chat/orchestrator.ts` | Tool-calling loop, planning nudge, forced final synthesis, repetition and length guards |
| Answer guard | `lib/chat/answer-guard.ts` | `isPlanningMessage`, `isDegenerateRepetition` |
| System prompt | `lib/chat/system-prompt.ts` | Today's date (Asia/Seoul), tool usage rules, answer sections, `cite:` format, document-analysis and template modes, disclaimer |
| Legal tools | `lib/law/tools.ts` | 6 tool schemas and `executeLawToolCall` dispatch |
| law.go.kr client | `lib/law/client.ts` and `lib/law/search-*.ts`, `get-*.ts` | DRF `lawSearch.do` / `lawService.do` URLs, XML parsing (`fast-xml-parser`), search fallbacks |
| Public-page fallback | `lib/law/get-public-law-article.ts` | Reads an article from the public law.go.kr page when the DRF API fails or finds no exact law |
| Precedent matching | `lib/law/case-number.ts` | Accepts a precedent only when its case number equals the cited one |
| Source ledger | `lib/chat/sources.ts` | Records what tools returned; selects the sources the answer cites |
| Checked topics | `lib/chat/topics.ts` | Four topics with a note shown at once, the articles to read first, and the facts the model must not contradict |
| Answer rendering | `lib/chat/answer-markdown.ts` | Turns plain-text statutes and hotline numbers into links and repairs bold markers; display only, stored text is unchanged |
| Citation URLs | `lib/citation/builder.ts` | law.go.kr deeplinks for statutes, precedents, rules |
| `GET /api/citation` | `app/api/citation/route.ts` | Full text for a clicked citation (`maxDuration = 15`, region `icn1`) |
| `POST /api/upload` | `app/api/upload/route.ts`, `lib/document/` | Type/size validation and text extraction with `pdf-parse` (`lib/document/pdf-reader.ts`; Korean character maps come from `pdfjs-dist/cmaps`, traced into the function by `next.config.mjs`) and `mammoth` |
| LLM client | `lib/zai/client.ts`, `lib/utils/zai-stream.ts` | Z.ai `glm-5.2` chat completions, streaming and non-streaming, SSE chunk parsing |
| Unused MCP client | `lib/mcp/` | Session-scoped korean-law-mcp client; not imported by any route since ADR 0001 |

## Data flow: one question

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as /api/chat
  participant O as orchestrateChat
  participant Z as Z.ai GLM
  participant L as law.go.kr DRF
  B->>C: POST messages (+ documentContext)
  C->>C: validateChatRequest
  C-->>B: SSE stream opened
  opt question matches a checked topic (lib/chat/topics.ts)
    B->>B: show the checked note at once
    O->>L: read the topic's fixed articles
  end
  loop up to 8 rounds, 60 s tool budget
    O->>Z: messages + 7 tools (stream)
    Z-->>O: content and/or tool calls
    O-->>B: tool_call
    O->>L: executeLawToolCall
    L-->>O: XML → JSON result
    O->>O: recordToolResult (ledger)
    O-->>B: tool_result summary
  end
  alt no finished answer yet
    O->>Z: tool-free final synthesis turn
  end
  O-->>B: content tokens
  O->>O: selectCitedSources(answer, ledger)
  O-->>B: done + sources
```

Details of the loop (`lib/chat/orchestrator.ts`):

- Each turn is streamed. Text is buffered until it reaches 280 characters with no tool call and does not look like a planning sentence; only then is it streamed live. Short preambles before tool calls are never shown.
- A turn with no tool calls and planning-only text gets one nudge (`MAX_PLANNING_NUDGES = 1`). If the loop ends without a finished answer (rounds, time budget or a second planning reply), a final turn without tools is forced with an instruction to use only what the tools returned.
- `clarify_situation` ends the request and shows the model's follow-up question to the user.
- Answer text passes through `lib/chat/answer-filter.ts` before it is sent: it corrects the claim that a labour-office complaint stops the limitation period (wage and severance questions only) and removes precedents that were listed but not read.
- Requests use `reasoning_effort: 'high'`; the API default `max` made even tool-choosing turns slow.
- At most 6 tool calls run per round, in parallel. The final answer is cut at 16,000 characters or when the last 600 characters collapse to 3 or fewer distinct tokens.

## External dependencies

| Service | Used by | Auth |
|---------|---------|------|
| Z.ai chat completions (`api.z.ai`, model `glm-5.2`) | `lib/zai/client.ts` | `ZAI_API_KEY` as Bearer token, server only |
| law.go.kr DRF Open API (`/DRF/lawSearch.do`, `/DRF/lawService.do`) | `lib/law/client.ts` | `LAW_API_KEY` as `OC` query parameter, server only |
| law.go.kr public pages | `lib/law/get-public-law-article.ts` | none |

No database. Conversation history stays in the user's browser.

## Failure handling

| Failure | Behaviour | Where |
|---------|-----------|-------|
| `ZAI_API_KEY` missing | HTTP 500 with a plain Korean message; the variable name goes to the server log only | `app/api/chat/route.ts` |
| Browser disconnects mid-answer | The orchestrator stops at the next write (`ClientDisconnectedError`) | `lib/utils/sse.ts` |
| Stream ends without `done`, or offline | The partial answer is kept and a retry is offered (3 in a row at most) | `lib/chat/stream-client.ts`, `ChatContainer.tsx` |
| Page closed or reloaded mid-answer | Partial answer saved on `pagehide`; retry offered on return | `ChatContainer.tsx` |
| PDF has no text layer, or the PDF/DOCX is corrupt or encrypted | HTTP 422 with an explanation | `app/api/upload/route.ts` |
| Citation lookup: no exact law or case match | `verified: false` with a link; a similar law is never shown as the cited one | `app/api/citation/route.ts`, `lib/law/search-law.ts` |
| Invalid request body | HTTP 400 JSON with a Korean message | `app/api/chat/route.ts`, `lib/chat/request-validation.ts` |
| law.go.kr network error, timeout, 5xx | Retried once after 300 ms; 10 s timeout per attempt; 4xx not retried | `lib/law/client.ts` |
| Tool throws | The error text becomes the tool result so the model can continue; summary shows "조회 실패" | `lib/chat/tool-executor.ts`, `lib/chat/orchestrator.ts` |
| Empty LLM response | SSE `error` then `done` | `lib/chat/orchestrator.ts` |
| Orchestrator throws mid-stream | SSE `error`, stream closed | `app/api/chat/route.ts` |
| Model never writes a final answer | Forced synthesis turn; if still empty, a fixed "please retry" notice | `lib/chat/orchestrator.ts` |
| Degenerate repetition / over-long answer | Stream cut with a notice | `lib/chat/orchestrator.ts`, `lib/chat/answer-guard.ts` |
| Citation lookup: DRF unreachable | Public-page fallback for statute articles; otherwise 200 with `verified: false` and a law.go.kr link | `app/api/citation/route.ts` |
| Citation lookup: `LAW_API_KEY` missing | 503 for statutes and precedents; administrative rules still return their link | `app/api/citation/route.ts` |
| `localStorage` full | Keeps the newest 80 % and tries again until it fits. If not even one conversation fits, the stored history stays as it was and the drawer says the current one is not saved | `lib/chat/conversation-store.ts` |
| `localStorage` unreadable | Readable conversations load; the raw original is kept under a separate key | `lib/chat/conversation-store.ts` |

## Tests

Vitest covers `lib/` and the route handlers with mocked HTTP (`tests/lib`, `tests/app`); Playwright covers validation, upload, the citation no-key paths, the home page and the deadline calculator (`tests/e2e`). CI: `.github/workflows/ci.yml`. Counts are in the README.

## Decisions

- [ADR 0001: Call law.go.kr directly instead of through the MCP server](adr/0001-direct-law-api-instead-of-mcp.md)
- [ADR 0002: Ground the source list in tool results](adr/0002-ground-citations-in-tool-results.md)
- [ADR 0003: Always end with a forced final synthesis turn](adr/0003-forced-final-synthesis-turn.md)
