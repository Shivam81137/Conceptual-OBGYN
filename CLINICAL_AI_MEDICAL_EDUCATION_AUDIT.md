# Clinical AI Studio — Medical Education Audit

Date: 2026-12-29 · Prompt version: `medical-v4.2026-12` · Status: implemented in working tree on top of `cc475cb`, not committed/pushed.

Clinical AI Studio is now a medical-education AI assistant for MBBS, NEET-PG, INI-CET, MD/MS, interns and residents across all subjects, with OB-GYN as the specialised domain grounded in the 40-module library. It is not a coding assistant: there are no programming categories, prompts or UI features. No foundation model was trained and no fine-tuning is used; a general-purpose pretrained LLM is the reasoning engine, with retrieval for project/guideline-specific OB-GYN content.

## Model / provider chain actually used

Server-side only (`server/src/modules/ai/obgyn.service.ts`); keys never reach the frontend.

1. OmniRoute (OpenAI-compatible, `OMNIROUTE_API_KEY`, model `auto/best-chat`)
2. Gemini (`GEMINI_API_KEY`, default `gemini-3.8-flash`, JSON-schema output)
3. OpenRouter (`OPENROUTER_API_KEY`, default `google/gemma-4-31b-it:free`)
4. Groq (`GROQ_API_KEY`, default `openai/gpt-oss-120b`)
5. Pollinations (keyless, `openai-fast`, enabled by default)
6. Curated OB-GYN vault / 40-module deterministic answers (offline)
7. Honest unavailable fallback (never a fabricated answer)

Each provider is skipped when unconfigured or cooling down after failures (429/402 → 30 s, unparseable → 60 s, generic → 3 min, timeout → 10 min). An overall provider-chain deadline (`AI_PROVIDER_DEADLINE_MS`, default 75 s) keeps the chain inside the client's 90 s timeout. Temperature 0.2; token budget varies by track/mode (PG > UG).

**Local environment at audit time:** no OmniRoute/Gemini/OpenRouter/Groq keys configured (`GET /api/v1/ai/obgyn-assist/status` confirms all `*Configured: false`, `pollinationsEnabled: true`). Live probes showed Pollinations timing out from this environment, so general-medicine live answers could not be verified live here — see Verification. In production, set `GEMINI_API_KEY` and/or `GROQ_API_KEY` on Render (already provisioned in `render.yaml`) for reliable full-curriculum answers.

## Subject coverage

System instruction (`server/src/modules/ai/medical-ai.ts`, `buildMedicalSystemInstruction`) covers:

- Preclinical: Anatomy, Physiology, Biochemistry
- Paraclinical: Pathology, Pharmacology, Microbiology, Forensic Medicine & Toxicology, Community Medicine/PSM
- Clinical: General Medicine, General Surgery, Obstetrics & Gynaecology, Paediatrics, Orthopaedics, ENT, Ophthalmology, Dermatology, Psychiatry, Radiology, Anaesthesiology, Emergency Medicine, Respiratory Medicine, Cardiology, Neurology, Nephrology, Gastroenterology, Endocrinology, Oncology, Neonatology, Reproductive Medicine

A keyword subject classifier (`classifyMedicalSubject`) labels each question; a confident non-OB-GYN classification (or an explicit `subject` hint) gates the OB-GYN vault/module fast lane, evidence pack and OB-GYN reference rules, so other specialties are answered by the general model under a medical-education prompt — never rejected and never forced into an OB-GYN frame. Unknown topics default to `General` (still medical-education framing). Ambiguous prompts may get a weak/`General` label; they are still answered live.

Answer discipline in the prompt: concise answer first; definition → concept → pathophysiology → features → diagnosis → investigations → management → differences → high-yield points only when suitable; tables for comparisons/classifications/staging/differentials/doses when useful; simple medical English; bold key terms; case-based structure for clinical cases; emergencies get urgent-care guidance first and education-vs-patient-decision distinction; guideline hierarchy (WHO, RCOG, ACOG, FIGO, NICE, SMFM, ESGO, ESHRE, ISUOG, BHIVA, CDC, NIH, ICMR, PubMed-indexed research) with genuine references only — model-invented citations are discarded server-side unless evidence/document-backed; uncertainty must be stated.

## OB-GYN RAG status

- Corpus: 40 finalized modules (`FINAL_MODULES/` → `client/src/data/final-modules/module-01..40.json` → `server/src/data/obgynModuleCorpus.json`), 11 sections each, plus a 15-topic curated vault with separate UG/PG bodies (`obgynAiKnowledge*.ts`) and an evidence layer with fact-locks and curated references (`obgynEvidence.ts`).
- Retrieval: curated-topic matcher first, then alias/title-scored module retrieval (`obgynModuleRetrieval.ts`, threshold score ≥ 8), returning the single best module with section extraction (definition, management/diagnosis core, traps/pearls). This is lexical retrieval, not semantic embeddings; the separate TF-IDF/hash-embedding pipeline (`rag.pipeline.ts`, `/ai/summarise` + `/ai/search`) remains disconnected from the studio and was left alone.
- Attribution: module number + title and recorded source tags/guideline names are surfaced (`Curated · Grounded in Module NN …`, references list). `sourceTag` exists for only 20/40 modules in the server corpus; years appear only where embedded in titles/tags; there are no structured page references for the 40 modules, and none are fabricated. Handwritten-note pagination in some source tags is not presented as guideline pages.
- False-positive guards added: dexamethasone-in-COVID, sentinel-node-in-breast-cancer, ACS (acute coronary) management, and FIGO cervical staging no longer hijack module/endometrial-vault answers. Query tokens are deduped in module scoring.
- MCQ/flashcard/follow-up requests bypass the deterministic fast lane to the live model with an evidence pack when an OB-GYN topic/module matches (`grounding: live-grounded`); otherwise `live-ungrounded` with server-composed source tag.

## UG / PG modes

Only the selected track's directive is injected. UG = MBBS depth: simple definitions, foundational concepts, step-by-step mechanisms, classifications, basic clinical correlation, university-exam points (the previous incorrect "NCERT Class 12" definition was removed). PG = NEET-PG/INI-CET/MD-MS depth: clinical reasoning, advanced pathophysiology, diagnostic criteria, FIGO/WHO classifications, investigation interpretation, differentials, guideline-based management, doses/regimens, landmark trials, exam pearls, guideline differences. Token budgets differ (PG > UG). Curated module answers use UG/PG section/character budgets (PG verified longer in tests); vault answers already had separate UG/PG bodies. The UI selector genuinely re-frames depth across all subjects, not only OB-GYN.

## PDF / notes, flashcards, MCQs, conversation

- PDF/TXT upload (≤10 MB): `pdf-parse` extraction with page count (`meta.document.pages`) and truncation flag; summary directive extracts definitions/classifications/drug doses, revision notes and exam topics, distinguishes source-derived from supplementary content, and uses document-level attribution (no fabricated page numbers). Offline extractive summary also surfaces definitions/doses spotted in the document. Scanned/image-only PDFs (<80 extractable chars) return an honest "could not extract text, OCR not available, document not read" notice (`fallbackReason: document-unreadable`). Image attachments in the UI give the same honest OCR notice. **OCR is not implemented** — no OCR dependency was added.
- Document Q&A/flashcards/MCQs: asking with an attachment grounds the live model in the document; offline, cloze flashcards/MCQs are built from the document's own statements and labelled as such.
- Flashcards mode: definitions, classifications, doses, mechanisms, criteria, differences, case-based and high-yield cards (live markdown deck; curated vault/module/document decks offline).
- MCQ mode (new tab + API mode `mcq`): single-best-answer, NEET-PG/INI-CET/university style per track, count from prompt (default 5, cap 10), options A–D with correct answer, explanation, reasoning and pearl. Generated MCQs require a live model or a readable document; offline without a document the studio says so instead of fabricating questions. MCQs render as formatted markdown, not an interactive quiz widget.
- Conversation: session-only transcript in the UI; bounded history sent to the API (client ≤6 messages, server truncates to last 8 turns / 2000 chars each / 8000 total, oldest dropped) and threaded as real provider turns (OpenAI `messages[]`; Gemini `contents`). Follow-ups ("explain simpler", "convert to flashcards/MCQs") append turns with context; New conversation resets. History is not persisted server-side or to localStorage/history-sync. Bare follow-ups carry no evidence pack (detection is current-prompt-only), so they are honestly labelled `live-ungrounded`.
- Prompt-injection guard: document text, filename and history are delimited/sanitised as untrusted data in the prompt; the system instruction forbids following instructions inside them or revealing the system prompt. Filenames are sanitised everywhere echoed.
- UI: ink-navy/brass/ivory professional medical styling consistent with the PG redesign, mixed OB-GYN + general-medicine suggested prompts, subject + grounding chips, references, per-answer copy with feedback, staged loading with elapsed time and Stop (no fake streaming), retry on errors, fallback-reason banner, accessibility (tab keyboard navigation, aria-live, focus rings, ≥40 px targets, reduced motion). **Streaming is not implemented** — the JSON answer contract blocks token streaming; loading states are honest instead.

## Error handling / monitoring

Provider failures never throw to the client; the chain falls through to curated/honest fallback with `meta.grounding` and `meta.fallbackReason` (`no-live-provider-configured`, `live-providers-unavailable`, `provider-deadline-exceeded`, `document-unreadable`, `no-document-attached`). Success logs carry engine/model/mode/track/subject/grounding/fallbackReason/latency; prompt and document content are not logged, and raw model-output logging was removed. Rate limiting (20 req/min/IP on AI routes) unchanged.

## Relevance bug fix: greeting answered with a clinical topic (2026-12-29)

Reported with screenshot: typing "heyy" in Ask a doubt (UG) returned a full amenorrhoea / pregnancy-test answer with a High-Yield Exam Pearl.

**Root cause:** there was no prompt-intent gate. A greeting carries no medical signal, so subject classification fell back to `General`, vault/module retrieval (correctly) matched nothing, and the prompt was handed to the live-provider chain with a clinical system prompt — a live model in that position can invent an unrelated clinical topic and pearl (the screenshot shows the older UI/live path). Reproduced against current code before the fix: "heyy"/"hey"/"hello"/"thanks"/"asdfgh"/"explain" all attempted live providers and returned the generic `grounding: uncovered` fallback **with a pearl**; "hi"/"ok" failed validation (422, prompt min-length 3). The curated vault itself never matched the greeting (`detectObgynTopic('heyy')` and `retrieveObgynModule('heyy')` both null) — the failure was routing, not retrieval content.

**Fix:**
- New pure intent classifier `classifyPromptIntent` (`server/src/modules/ai/medical-ai.ts`): small-talk (greeting/thanks/acknowledgement/farewell/identity, whole-prompt match incl. emphatic spellings "heyy", "hellooo", "thanksss", punctuation), clarify (vague "explain"/"help"/"why" or gibberish/keyboard-mash "asdfgh" with no topic and no history), or question. Short acronym topics (PPH, PCOS, FIGO staging, MgSO4, HELLP, GDM) and greeting-plus-question ("hey, explain PPH") are questions; follow-ups with history ("explain simpler") are questions, while thanks mid-conversation stays small talk.
- Service short-circuits small-talk/clarify locally (`composeIntentReply`) **before** classification, retrieval and providers: short friendly invitation or clarifying question with examples, `grounding: general`, subject `General`, **empty pearl, no references, no clinical content**. Attachments and summarize mode exempt the gate. Client contract/UI updated (`general` grounding label, empty-pearl banner/save/quick-actions hidden, submit allowed for short prompts); prompt schema min-length 3 → 1 so "hi"/"ok" no longer 422.
- Relevance threshold in `detectObgynTopic`: a lone weak generic matcher (score 1, e.g. "atonic" alone) no longer claims a vault topic; identity terms, acronyms and distinctive phrases still do. `isFollowUpPrompt` now recognises "explain simpler".
- Defense in depth: system instruction gained a hard RELEVANCE rule (answer only the asked question; greeting/vague → invite a specific question, no invented topic/pearl/references; ambiguous → clarify).

**Evidence:** +71 regression tests (intent classification for 20 small-talk + 8 clarify variants, local-answer contract with zero provider calls, retrieval-null for greetings/gibberish, acronym topics still vault-grounded, controls, follow-up with history, client `general`/empty-pearl contract). Live probes after fix: "heyy"/"hey"/"hello"/"hi" → friendly invitation, `grounding: general`, no pearl/refs; "thanks"/"ok" likewise; "asdfgh" → typo/clarify reply; "explain" → clarifying question; controls unchanged — "MgSO4 regimen in eclampsia" (PG) vault + 3 refs, "amenorrhoea in adolescent" (UG) vault amenorrhoea answer, "Explain the cardiac cycle" (UG) Physiology, honest live-unavailable fallback, "explain simpler" with history → Physiology inherited, honest fallback; "PPH"/"PCOS"/"eclampsia"/"FIGO staging" (PG) all vault-grounded with pearls/refs.

## Verification

Automated (2026-12-29, this environment):

- `npm run typecheck` — passed (client, server, content-api).
- `npm test` — **299/299 passed, 20 files** (baseline 179; +39 `tests/clinical-ai-eval.test.ts` and +10 `client/src/api/obgynAssist.test.ts` from the transformation, +71 intent-gate regression tests from the relevance fix above; one existing assertion updated because the uncovered fallback no longer says "not covered").
- `npm run build` — passed; index chunk 1,617.74 kB (pre-existing chunk-size warning), PWA precache 70 entries.
- Dev server: landing 200, `/track/pg` 200, API `/health` 200 (seed mode), status endpoint reports `promptVersion: medical-v4.2026-12`.

Evaluation suite coverage (`tests/clinical-ai-eval.test.ts`, mock-provider level): subject classification for brachial plexus, cardiac cycle, urea cycle, benign vs malignant, beta blockers, TB diagnosis, sensitivity/specificity, nephritic vs nephrotic, appendicitis, neonatal jaundice, MgSO4 eclampsia, FIGO endometrial staging, preeclampsia MCQs; UG≠PG instruction/depth; history truncation; injection guard; non-OB-GYN not rejected (mock success and mock failure); false-positive guards; MCQ/flashcard/summary prompt directives; unreadable-document notice; follow-up history threading. Live-answer medical quality was **not** evaluated — no provider keys in this environment and Pollinations timed out on live probe.

Live API probes (dev server, no keys):

- "Explain magnesium sulphate regimen in eclampsia" (PG) → curated vault, `subject: Obstetrics & Gynaecology`, `grounding: vault`, references Williams/ACOG PB 222/WHO, MgSO4 toxicity pearl. **Verified.**
- "Explain the cardiac cycle" (UG) → correctly classified Physiology, not hijacked/rejected; live provider unavailable here, honest unavailable fallback (`grounding: uncovered`, `fallbackReason: live-providers-unavailable`). **Routing verified; live answer not verified (no key / Pollinations timeout).**
- "Generate 3 NEET-PG MCQs on preeclampsia" → honest "generated MCQs need a live model" fallback. **Fallback verified; live MCQ generation not verified here.**
- Follow-up "Explain this in simpler words" with history → subject inherited (Physiology), honest fallback noting history can't be used offline. **Contract verified; live contextual answer not verified here.**
- TXT notes summarise → document-grounded extractive summary with definitions/doses section. **Verified offline path.**
- MCQ from TXT document → cloze MCQs from document statements with answers/explanations. **Verified offline path.**
- Scanned-style PDF → honest OCR-not-available notice, `document-unreadable`. **Verified.**
- Screenshot/visual check: not done (headless browser blocked in this environment previously); UI verified by typecheck/build/tests only. Manual browser check recommended, especially landing bento at mobile width and dark mode.

Capability status summary: general medical Q&A — implemented, live quality **not verified** without keys; OB-GYN specialization/RAG — **verified** (vault/module probes + tests); UG/PG depth — **verified** at prompt/budget/curated level, live depth difference not verified; PDF summary — **verified** offline + prompt contract, live summary not verified; flashcards — **verified** curated/document + prompt contract; MCQ generation — **verified** document/offline + prompt contract, live generation not verified; conversation follow-ups — **verified** contract/threading with mocks, live contextual answer not verified; source retrieval/attribution — **verified** for module/vault/document, live guideline retrieval is model-knowledge only (no web retrieval); formatting — markdown/tables render via StudioMarkdown, **verified** by build/tests, not visually; error handling — **verified** live probes.

## Remaining limitations

1. **Live model dependency:** broad-curriculum answers, generated MCQs and contextual follow-ups need a reachable provider. Configure `GEMINI_API_KEY`/`GROQ_API_KEY` in production; Pollinations keyless timed out from this environment and should not be the only live hop.
2. **No live guideline/web retrieval:** guideline currency depends on model knowledge + curated evidence; the prompt requires year/uncertainty discipline and server discards invented citations, but recommendations are not verified against live WHO/RCOG/ACOG pages at request time.
3. **No OCR** for scanned PDFs/images; honest notice instead.
4. **No streaming;** staged loading + Stop instead.
5. **Lexical retrieval only** for modules (alias/title scoring, single best module); no semantic embeddings, no multi-module synthesis, attribution metadata incomplete (20/40 sourceTags, no page refs).
6. **Keyword subject classifier:** ambiguous prompts may be labelled `General`/weak; still answered, but grounding labels may be less specific. The intent gate is likewise heuristic: an unusual greeting spelling may reach the live model (mitigated by the system-prompt RELEVANCE rule), and a very short unknown acronym may be asked to clarify rather than answered.
7. **MCQs are markdown**, not an interactive answer-checking widget; offline MCQ quality is cloze-level.
8. **Bundle:** index chunk remains ~1.62 MB (40-module registry statically imported); metadata-only directory + lazy module content remains a recommended follow-up.
9. **Not visually verified** in a browser from this environment.

## Deployment readiness

Ready to deploy behind existing Vercel (client) + Render (API) setup once `GEMINI_API_KEY` and/or `GROQ_API_KEY` are set on Render and the commit is pushed (this work is uncommitted on top of `cc475cb`, itself 1 commit ahead of `origin/main`). No new dependencies, no schema migration, request/response changes are backward-compatible (new fields optional). Recommended pre-deploy manual checks: UG cardiac-cycle question, PG MgSO4/FIGO questions, MCQ tab, PDF upload summary, follow-up "explain simpler", dark mode + mobile landing layout.

## Premium minimal UI + question-intent answering pass (2026-12-29)

Trigger: user screenshot of "Ask AI Why" on a TORCH MCQ ("positive amniotic-fluid TORCH PCR... I chose 'It confirms fetal infection but not necessarily fetal disease severity'. Explain why... unpack the trap") returning an irrelevant IgM pearl + generic Module 01 definition dump. Reproduced via API probe before the fix (curated/module, IgM pearl, emoji headings, definition/overview first).

Root cause: module-grounded composer ignored question specificity (always definition/overview first, first rapid-recall item as pearl); no MCQ-explanation intent; McqRail hand-off was plain text without options/chosen/correct indices.

Changes:
- Structured `mcqContext` contract end-to-end (McqRail → aiPrefill → card → API JSON/multipart → server validation/sanitisation): stem, all options, chosen/correct indices, module id/title, drill explanation. Plain-text MCQ-explanation prompts also detected.
- MCQ-explanation answers: verdict first, why correct option is right (source-grounded excerpts), per-option trap analysis for provided options (explicit no-invention note when options not provided), one-line takeaway, empty pearl.
- Specific questions: direct answer first, keyword-relevant excerpt selection instead of module overview dump; broad overviews unchanged. Pearl only when topically relevant, never duplicated in body; generic fallback pearl removed. Emoji headings removed from curated/fallback templates, live instructions, and client markdown rendering.
- UI: meta pills → one quiet line; pearl banner → slim brass-rule note; lighter user bubble; unboxed assistant answers with hairline dividers; refined header/composer/tabs/segmented UG-PG; quiet actions/loading; aria-live, focus rings, reduced motion, dark mode, mobile containment retained. Evidence & references section NOT re-added (user removed it earlier).

Probe after fix (exact screenshot prompt): "**Verdict: you chose correctly.** The correct option is 'It confirms fetal infection but not necessarily fetal disease severity'. ## Why the correct option is right - Interpretation: a positive PCR confirms fetal infection (but not necessarily fetal disease); a negative PCR does not exclude infection..." pearl empty, grounding module. Structured mcqContext probe with wrong choice: verdict incorrect + grounded trap analysis for options B/C/D. Controls: heyy general; MgSO4 vault opens with Pritchard/Zuspan regimen table + relevant toxicity pearl; cardiac cycle/nephritic honestly uncovered, emoji-free, empty pearl.

Verification: typecheck pass; 342/342 tests (24 files, incl. 25 new answering tests + client contract tests); build pass, index chunk 1,617.76 kB, precache 150 entries; dev landing/PG/API 200. Limitations unchanged: no live provider keys here (live behaviour mock-tested), no screenshot verification in this environment, excerpt selection heuristic, multi-miss review hand-off remains plain text.
