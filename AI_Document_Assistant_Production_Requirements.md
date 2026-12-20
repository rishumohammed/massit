# AI Document Assistant
## Production Requirements & Technical Architecture

**Document version:** 1.0  
**Status:** Proposed  
**Product type:** AI-powered document intelligence platform  
**Platforms:** Flutter mobile application and web administration panel

---

## 1. Product overview

### 1.1 Vision

Build a dedicated AI document assistant that enables individual users to ask questions about authorised regulatory, technical, building, highway-access and loan-documentation materials through natural-language conversations.

Administrators upload and organise documents, manage their versions and relationships, and control which documents each individual account can access.

The AI must provide evidence-based answers with verifiable references to the source document, version, page and section. It must clearly indicate when the available documents do not support an answer.

### 1.2 Initial document domains

- Kerala Panchayat Building Rules (KPBR)
- Kerala Municipality Building Rules (KMBR)
- NHAI access-permit guidelines and related documents
- Building permit procedures
- Land documentation
- Loan documentation
- Government orders and circulars
- Other administrator-approved documents

### 1.3 Product objectives

- Centralised document upload and management.
- Individual user accounts and account-level document permissions.
- AI-powered conversations grounded in authorised documents.
- English and Malayalam chat support.
- English-only application interface in Version 1.
- Support for text-based and scanned PDFs.
- Support for Malayalam documents and mixed-language documents.
- Reliable extraction and retrieval of tables and numerical information.
- Management of principal regulations, major releases, amendments and special orders.
- Historical version and effective-date awareness.
- Verifiable page-level citations.
- Secure, maintainable production architecture.

---

## 2. Platforms and user roles

### 2.1 Flutter mobile application

The mobile application is for individual users. It provides:

- Secure login and logout.
- AI document chat.
- English and Malayalam conversations.
- Conversation history.
- Source citations and references.
- In-app PDF viewing and cited-page navigation.
- A library of documents available to the account.
- Suggested questions.
- Copy and share answers.
- Answer feedback.

### 2.2 Web administration panel

Build the administration panel using Vue 3 and Vuetify.

It provides:

- Dashboard and usage overview.
- Individual account management.
- Document categories.
- Document upload and metadata management.
- Document processing status and error handling.
- Document version management.
- Amendment and special-order management.
- Regulatory relationship management.
- Account-level document permissions.
- AI provider and retrieval configuration.
- Chat feedback and usage analytics.
- Audit logs.

### 2.3 Roles

Initial roles:

- **Super Admin:** Full platform configuration and access.
- **Admin:** Account, document, permission and operational management according to assigned privileges.
- **Individual User:** Access only to permitted documents and their own conversations.

Use role-based permissions for administrative actions. The initial account model is individual, not organisation-based.

---

## 3. Account and document access control

### 3.1 Individual account model

Each app account represents one individual user. Organisation accounts, organisation hierarchies and group subscriptions are out of scope for Version 1.

Administrators can:

- Create and edit accounts.
- Activate or deactivate accounts.
- Reset account credentials through a secure process.
- Grant and revoke document access.
- View account usage and relevant audit activity.

### 3.2 Document permissions

An administrator must be able to enable or disable each document for each individual account.

Support:

- Explicit account-level allow.
- Explicit account-level deny.
- A configurable default access policy for newly uploaded documents.
- Optional platform-wide availability for selected documents.
- Temporary restriction or withdrawal.
- Permission history and audit records.

If access to a principal regulation is granted, related amendments and special orders must **not** automatically become accessible unless the configured permission policy explicitly grants them. Each retrieved instrument must pass an access check.

### 3.3 Backend enforcement

Permissions must be enforced by the backend, never only by Flutter or the admin UI.

For every chat request:

1. Authenticate the user.
2. Resolve the user's current document permissions.
3. Apply permissions to retrieval before any document content is returned to the model.
4. Retrieve only authorised chunks and related records.
5. Recheck access when opening source documents.
6. Record relevant access and administrative events.

Revoking access must prevent future retrieval immediately. Cached answers and conversation history must not be used to bypass current document permissions. Define how historical messages are displayed if a cited document is later disabled or access is revoked.

---

## 4. Document management

### 4.1 Configurable categories

Initial categories:

- Building Rules
- NHAI Regulations
- Government Orders
- Special Orders
- Land Documentation
- Loan Documentation
- Circulars and Clarifications
- Other Documents

Administrators must be able to create, edit, deactivate and reorder categories.

### 4.2 Supported uploads

Version 1 should prioritise PDF support, including:

- Text-based PDFs.
- Scanned/image-only PDFs.
- English PDFs.
- Malayalam PDFs.
- Mixed English and Malayalam PDFs.
- PDFs containing tables, schedules and appendices.

DOCX and TXT support may be added where useful, but PDF processing is the primary requirement.

### 4.3 Document metadata

Each uploaded document should support:

- Title.
- Category.
- Instrument/document type.
- Issuing authority.
- Document/reference number.
- Jurisdiction.
- Publication date.
- Effective-from date.
- Effective-to date, if applicable.
- Language.
- Description.
- Version/release identifier.
- Original file.
- Uploading administrator.
- Processing and publication status.

Do not assume publication date and effective date are the same.

### 4.4 Processing lifecycle

A document must move through an observable processing lifecycle:

1. Uploaded.
2. Queued.
3. Text extraction.
4. OCR, where required.
5. Structure and table extraction.
6. Chunking.
7. Embedding generation.
8. Quality checks.
9. Awaiting review, where required.
10. Published.
11. Failed or archived.

A document must not become available for AI retrieval until processing has succeeded and required validation or approval is complete.

### 4.5 Document operations

Administrators can:

- Upload one or multiple documents.
- Preview the original file.
- Edit metadata.
- Publish and unpublish.
- Archive a document.
- Retry failed processing.
- Reprocess a document.
- View processing logs.
- Upload a new version without destroying the previous version.
- View document relationships and history.

Original files must be preserved. Reprocessing must be traceable and must not silently replace previously approved content.

---

## 5. Regulatory releases, amendments and special orders

This is a core domain feature, not merely ordinary file versioning.

### 5.1 Required document concepts

The system must distinguish between:

1. **Principal regulation:** The original or principal regulatory instrument.
2. **Major release/revised regulation:** A newly issued or consolidated regulatory release.
3. **Amendment:** A separate instrument that inserts, replaces, deletes or modifies provisions in another instrument.
4. **Special order:** A separate order that may apply to a whole regulation, one or more provisions, a category, a jurisdiction, a circumstance or a period.
5. **Circular/clarification:** An explanatory or administrative instrument.

The labels and examples below are structural examples only; they do not assert the existence or legal status of any particular publication.

### 5.2 Example hierarchy

```text
KPBR – Regulatory Series
├── Principal Regulation / Major Release 2019
│   ├── Amendment 2020
│   ├── Amendment 2021
│   ├── Amendment 2023
│   ├── Special Order A
│   └── Special Order B
└── Major Revised Release 2026
    ├── Amendment 2026-A
    └── Special Order C

NHAI – Regulatory Series
├── Principal Guidelines
├── Subsequent Amendments
└── Related Special Orders
```

### 5.3 Amendment metadata

Each amendment must support:

- Title and reference number.
- Issuing authority.
- Parent regulatory series.
- Target major release or instrument.
- Publication date.
- Effective date.
- Expiry date, if applicable.
- Original PDF.
- Affected chapters, sections, clauses, schedules or tables.
- Amendment operation.
- Applicability notes.
- Status.
- Administrator review and approval details.

Amendment operations should include:

- Insert provision.
- Replace provision.
- Delete provision.
- Modify value or condition.
- Add exception.
- Clarify provision.

### 5.4 Special-order management

Special orders must be manageable in two ways:

- Linked under a particular major release or regulatory instrument.
- Uploaded and maintained independently, then linked to relevant instruments when relationships are established.

A special order may relate to multiple regulations or provisions. Support many-to-many relationships.

Each special order should capture:

- Order title and reference number.
- Issuing authority.
- Publication and effective dates.
- Expiry or supersession details, if known.
- Original file.
- Related regulatory instruments.
- Affected provisions.
- Jurisdiction and applicability conditions.
- Review/approval status.

### 5.5 Relationship management

Administrators must be able to:

- Link amendments to a regulatory series and target release.
- Link special orders to one or more instruments.
- Identify affected provisions.
- Record whether an instrument supersedes or is superseded by another.
- Record dependencies and applicability conditions.
- View all related instruments.
- View a chronological regulatory timeline.

Relationships must be explicit, reviewable and auditable. The AI must not infer that an order amends a regulation solely because their wording is similar.

### 5.6 Date-aware applicability

The system must distinguish:

- Publication date.
- Effective-from date.
- Effective-to date.
- Supersession date.
- The date on which a provision or instrument applies.

The retrieval layer must support questions about current rules and rules applicable on a historical date.

Where applicability cannot be established from verified metadata and source material, the AI must disclose the uncertainty and ask for relevant context if needed.

### 5.7 Consolidated regulatory view

A future capability should provide a verified consolidated view of a principal regulation after applying its amendments.

Requirements:

- Preserve every original instrument.
- Preserve the text of each amendment.
- Store structured amendment operations and affected provisions.
- Record the source of every consolidated change.
- Maintain a consolidated version and its effective date.
- Require authorised human review and approval before publication.
- Allow users to navigate from consolidated text to the original source and amendment.

Do not simply concatenate PDFs or allow an LLM to rewrite regulations and label the result authoritative. AI may assist with extracting and proposing amendment operations, but an administrator or qualified reviewer must validate them.

---

## 6. Document processing and RAG engine

### 6.1 Ingestion pipeline

```text
Admin uploads document
        |
        v
Private object storage
        |
        v
Create processing job
        |
        v
Extract embedded PDF text
        |
        +---- Scanned/image pages? ---- Yes ----> OCR
        |                                      |
        +--------------------------------------+
        |
        v
Detect language and document structure
        |
        v
Extract headings, clauses, tables and schedules
        |
        v
Structure-aware chunking
        |
        v
Generate embeddings
        |
        v
Store text, metadata and vectors
        |
        v
Extraction and quality validation
        |
        v
Admin review/approval when required
        |
        v
Publish for authorised retrieval
```

### 6.2 OCR

OCR must support English and Malayalam, including mixed-language pages.

Evaluate OCR engines using actual sample documents before selecting a production provider. Do not assume that an engine's general multilingual support guarantees good Malayalam legal-document accuracy.

Retain:

- Original page image/PDF.
- Extracted text.
- Page number.
- OCR confidence or quality indicators, where available.
- Relevant bounding boxes or page coordinates, where available.
- Extraction engine and version.

Low-quality or uncertain OCR should be flagged for review rather than silently treated as reliable text.

### 6.3 Table extraction

Tables are important for building rules, technical schedules and loan documentation.

The processing system must:

- Detect tables and their page locations.
- Preserve row and column relationships.
- Retain headers and units.
- Handle merged cells where possible.
- Preserve footnotes and table notes.
- Store a structured representation alongside the source page.
- Make table content searchable.
- Link extracted values to their source page and table.

Numerical answers must be checked against the original table context, including units, headings, exceptions and footnotes.

### 6.4 Structure-aware chunking

Avoid relying solely on fixed character or token lengths.

Chunk using document structure where possible:

- Chapters.
- Sections.
- Subsections.
- Clauses.
- Tables.
- Schedules.
- Appendices.

Each chunk should retain:

- Document ID.
- Instrument ID.
- Document version ID.
- Page number and page range.
- Chapter and section identifiers.
- Language.
- Publication and effective-date metadata.
- Regulatory relationships.
- Extraction quality metadata.

Keep tables as structured units where practical. Avoid splitting a table in a way that loses its headers or units.

### 6.5 Embeddings

Use a configurable embedding-provider interface.

Store the embedding model/provider identifier and vector dimensions with the relevant index configuration. Do not mix vectors from incompatible embedding models in the same search space.

Model changes must use a controlled re-embedding and index migration process.

### 6.6 Retrieval

Recommended retrieval sequence:

1. Authenticate and resolve permissions.
2. Detect the user's chat language.
3. Normalise the query without losing legal terminology, clause numbers or measurements.
4. Identify relevant regulatory series and date context where possible.
5. Apply current permission and applicability filters.
6. Run semantic vector search.
7. Run keyword/full-text search.
8. Merge and deduplicate candidates.
9. Rerank candidates.
10. Retrieve source passages, table context and related amendment evidence.
11. Generate a grounded answer.
12. Validate citations and access before returning the response.

Use hybrid search because legal and technical questions often depend on exact terms, section numbers, document identifiers and numerical values as well as semantic similarity.

### 6.7 Cross-language retrieval

A user must be able to ask in Malayalam about a provision written in English, and vice versa.

Support:

- Malayalam query to English source retrieval.
- English query to Malayalam source retrieval.
- Mixed-language queries.
- Technical terms and common variants.
- Clause numbers, abbreviations, units and legal terminology.

Evaluate multilingual embedding models and OCR using a manually reviewed benchmark of real English and Malayalam documents.

---

## 7. AI chat requirements

### 7.1 Chat language

- Application UI language: English only in Version 1.
- Supported conversation languages: English and Malayalam.
- Respond in the language used by the user unless another language is explicitly requested.
- Preserve official document titles, section identifiers, legal terminology, units and numerical values.
- Do not silently translate or alter the meaning of a legal provision.

### 7.2 Grounded answers

Answers must be based on retrieved, authorised source content.

Where useful, explain:

- The relevant provision.
- Its conditions and exceptions.
- The applicable instrument and version.
- Relevant amendments or special orders.
- Whether the answer is current or date-specific.
- Any material uncertainty or conflicting source.

Distinguish direct statements from the document from AI-generated explanation or interpretation.

### 7.3 No-answer behaviour

If the available sources do not support a reliable answer, say so clearly.

Never invent:

- Legal provisions or section numbers.
- Setback distances.
- Road widths.
- Numerical limits.
- Government orders.
- Approval requirements.
- Effective dates.
- Amendment effects.

Do not present an answer as legally definitive merely because an AI model generated it.

### 7.4 Date-aware questions

Support questions such as:

- What is the currently applicable provision?
- What provision applied in a specified year?
- What changed in a particular amendment?
- Which special orders affect this section?
- Is this provision affected by a later amendment?

If the date, jurisdiction, road classification, building type or other applicability context is essential and missing, ask a focused clarification.

### 7.5 Citations

Each source reference should include:

- Document title.
- Instrument/release identifier.
- Version.
- Page number.
- Section, clause or table identifier.
- Original source reference.

Tapping a citation in Flutter should open the source PDF at the relevant page.

Only return citations that correspond to content actually retrieved and supplied to the model. Validate that the user is still authorised to open the source.

### 7.6 Conversation context

- Each chat session has isolated conversation context.
- Users can create, rename, continue and delete their conversations.
- The system should not treat previous AI answers as authoritative source material.
- When continuing a conversation, re-retrieve source evidence for material claims and enforce current permissions.
- Define retention and deletion policies for messages and related metadata.

---

## 8. Flutter mobile application

### 8.1 Screens

1. Splash screen.
2. Login.
3. Home.
4. New conversation.
5. Chat.
6. Conversation history.
7. Document library.
8. Document details.
9. PDF viewer.
10. Account settings.

### 8.2 Chat interface

Required capabilities:

- Streaming responses.
- Markdown rendering.
- Source citation cards.
- PDF page navigation.
- Copy and share.
- Regenerate response.
- Stop generation.
- Helpful/not helpful feedback.
- Suggested follow-up questions.
- Clear indication when a response is still being generated.

### 8.3 Flutter architecture

Use a maintainable layered architecture:

- Presentation/UI.
- ViewModels or state-management layer.
- Repositories.
- API and data services.
- Domain models where useful.

Keep API, chat, authentication and PDF-viewer logic separate from screen widgets. Select a consistent state-management approach before implementation.

---

## 8.4 Design system and visual direction

### 8.4.1 Design principle

The mobile application and administration panel must use an **Apple-inspired design language**: refined, minimal, calm, premium and highly usable.

The objective is to take inspiration from Apple's design principles—clarity, hierarchy, consistency, purposeful motion and attention to detail—without copying proprietary Apple screens, icons or assets.

The interface should feel like a polished, modern productivity application rather than a generic chatbot or a traditional document-management portal.

### 8.4.2 Visual characteristics

- Clean layouts with generous but purposeful whitespace.
- Clear typography and strong information hierarchy.
- Restrained colour palette.
- Subtle borders and soft elevation rather than heavy shadows.
- Consistent rounded corners and carefully aligned spacing.
- Simple, consistent line icons.
- Smooth, restrained transitions and micro-interactions.
- Minimal visual clutter and no unnecessary decorative elements.
- Content-first layouts that prioritise questions, answers and source evidence.

Avoid excessive gradients, oversized glass panels, strong glow effects, excessive blur, decorative animations and dense dashboard cards.

### 8.4.3 Colour system

Use a neutral-first palette with one restrained primary accent.

Suggested starting palette:

| Token | Suggested value | Usage |
|---|---|---|
| Primary accent | `#2563EB` | Primary actions, links and selected states |
| Main background (light) | `#F5F5F7` | Application background |
| Surface (light) | `#FFFFFF` | Cards, sheets and content surfaces |
| Primary text (light) | `#1D1D1F` | Main text |
| Secondary text (light) | `#6E6E73` | Supporting text and metadata |
| Separator (light) | `#D2D2D7` | Dividers and subtle borders |
| Main background (dark) | `#000000` or a near-black neutral | Dark appearance |
| Surface (dark) | `#1C1C1E` | Cards and panels |
| Primary text (dark) | `#F5F5F7` | Main text |
| Secondary text (dark) | `#98989D` | Supporting text |

These are initial design tokens, not immutable brand colours. Final tokens should be centralised and validated for contrast in both light and dark appearances.

Use semantic colours consistently for success, warning, error and information states. Do not rely on colour alone to communicate status.

### 8.4.4 Typography

- Use the platform's native system typography where appropriate.
- On Apple platforms, use the system San Francisco typeface through native system font support.
- On Android and web, use a clean system-compatible sans-serif fallback.
- Use a clear type scale for screen titles, section headings, body text, labels and metadata.
- Prioritise readability for long AI answers and regulatory references.
- Ensure Malayalam text renders with a suitable Malayalam-capable font fallback.
- Do not force English typography choices onto Malayalam glyphs if the result harms readability.

### 8.4.5 Layout, components and interaction

- Use consistent spacing, corner-radius and component tokens.
- Prefer simple surfaces, subtle separators and restrained shadows.
- Use native-feeling navigation patterns appropriate to each platform.
- Use bottom navigation or another clear mobile navigation pattern where suitable.
- Make chat input comfortable to use and keep it accessible while reading conversations.
- Display citations as compact, clearly identifiable source cards.
- Make document metadata and page references easy to scan.
- Use clear loading, empty, error, success and disabled states.
- Use skeleton loading only where it improves perceived responsiveness.
- Provide meaningful feedback for upload, processing and chat actions.
- Respect reduced-motion preferences and provide accessible touch targets.

Translucent or material-style surfaces may be used sparingly for navigation or overlays, but must not reduce text contrast or make the interface feel visually busy.

### 8.4.6 Flutter application design

The Flutter app should feel native on both iOS and Android while maintaining one coherent product identity.

Requirements:

- Responsive layouts for different phone sizes.
- Platform-appropriate navigation and system insets.
- Consistent shared design tokens and reusable components.
- Light and dark appearance support.
- Accessible text scaling.
- Readable long-form AI answers.
- Clearly separated user messages, AI answers and citations.
- A focused PDF reading experience with page navigation.
- Smooth but restrained transitions.

The chat screen is the primary product experience. The answer should be visually dominant, while citations, document version information and supporting metadata remain easy to inspect.

### 8.4.7 Administration panel design

The web administration panel should share the same design language but prioritise operational clarity and information density.

Requirements:

- Clean desktop-first dashboard.
- Responsive behaviour for tablet and smaller screens.
- Consistent navigation and page structure.
- Well-designed tables with search, filters, sorting and pagination.
- Clear document processing and publication states.
- Easy-to-use permission matrix.
- Clear regulatory relationship and amendment timeline views.
- Confirmation for destructive or high-impact actions.
- Accessible forms with clear validation messages.

Avoid applying mobile-style oversized cards to every administrative workflow. Dense data should remain easy to scan and manage.

### 8.4.8 Accessibility and design quality

- Meet WCAG 2.2 AA contrast targets where applicable.
- Support screen readers and semantic labels.
- Support dynamic text sizing.
- Ensure keyboard navigation in the web panel.
- Provide visible focus states.
- Do not communicate status by colour alone.
- Test English and Malayalam text wrapping, line height and mixed-language content.
- Test long document titles, long section references and large numerical values.
- Test both light and dark appearances.

### 8.4.9 Design deliverables

Before full UI implementation, prepare:

1. Design tokens for colour, typography, spacing, radius and elevation.
2. Flutter component library.
3. Admin-panel component library.
4. Mobile screen designs for home, chat, history, document library and PDF viewer.
5. Admin screen designs for dashboard, documents, account permissions and amendment management.
6. Light and dark appearance specifications.
7. Responsive and accessibility specifications.

The design system must be implemented as reusable components and tokens, not as isolated screen-by-screen styling.

## 9. Web administration panel

### 9.1 Dashboard

Display:

- Total accounts.
- Active and inactive accounts.
- Total documents.
- Published documents.
- Pending and failed processing jobs.
- Total conversations.
- AI usage and estimated cost.
- Storage usage.
- Recent administrative activity.

### 9.2 Account management

- Create and edit accounts.
- Activate/deactivate accounts.
- Secure credential reset.
- View assigned documents.
- Grant/revoke document permissions.
- View usage and relevant audit activity.

### 9.3 Document management

- Upload and preview.
- Edit metadata.
- Manage categories.
- Publish/unpublish.
- Archive.
- Upload new versions.
- View processing logs.
- Retry/reprocess.
- Manage access permissions.
- View linked instruments and regulatory history.

### 9.4 Amendment and special-order management

- Create amendment records.
- Upload amendment source files.
- Select parent regulatory series and target release.
- Record affected provisions.
- Select amendment operation.
- Manage effective dates and applicability.
- Create and manage independent special orders.
- Link an order to multiple instruments or provisions.
- Record supersession relationships.
- Review and approve proposed consolidated versions.
- View a chronological regulatory timeline.

### 9.5 AI configuration

- Configure chat provider and model.
- Configure embedding provider and model.
- Configure OCR provider.
- Configure reranker.
- Configure retrieval parameters.
- Configure response limits.
- Manage prompts and evaluation settings.
- View provider usage and estimated cost.

Provider credentials must be stored securely on the backend and must never be included in the Flutter application.

---

## 10. Recommended technology stack

| Layer | Recommended technology |
|---|---|
| Mobile application | Flutter |
| Admin frontend | Vue 3 + Vuetify |
| Backend API | Node.js + Express |
| Primary database | PostgreSQL |
| Vector search | pgvector |
| Keyword search | PostgreSQL full-text search initially |
| Background queue | Redis + BullMQ |
| Original document storage | Private S3-compatible object storage |
| PDF extraction | Evaluated PDF parsing libraries/services |
| OCR | English and Malayalam-capable OCR engine |
| Chat model | Configurable AI provider |
| Embeddings | Configurable embedding provider |
| Reranking | Configurable reranker |
| API streaming | Server-Sent Events initially |
| Deployment | Docker + Nginx |
| Monitoring | Centralised application and infrastructure logs |

### Architecture decisions

- Use PostgreSQL with pgvector initially rather than introducing a separate vector database.
- Use Node.js for application APIs, permissions, chat orchestration and document workflow coordination.
- Use a dedicated background worker for long-running document processing.
- A Python processing service is acceptable if selected OCR/table/PDF libraries provide materially better results; keep it behind a stable internal processing interface.
- Keep AI, embedding, OCR and reranking providers replaceable.
- Do not introduce n8n in Version 1.
- Do not introduce notification services in Version 1.
- Avoid unnecessary microservices. Start with a modular backend and separately deploy only components that need independent execution or scaling.

---

## 11. Proposed database entities

### Identity and permissions

- `users`
- `user_sessions`
- `roles`
- `user_roles`
- `document_permissions`

### Document management

- `document_categories`
- `documents`
- `document_versions`
- `document_files`
- `document_chunks`
- `document_tables`
- `document_embeddings`
- `document_processing_jobs`

### Regulatory management

- `regulatory_series`
- `regulatory_instruments`
- `instrument_relationships`
- `instrument_applicability`
- `affected_provisions`
- `consolidated_versions`
- `consolidated_version_sources`

### Conversations

- `chat_sessions`
- `chat_messages`
- `message_sources`
- `message_feedback`

### Administration and configuration

- `ai_providers`
- `ai_models`
- `system_settings`
- `audit_logs`
- `usage_records`

Use foreign keys, appropriate indexes, constraints and database migrations. Finalise detailed columns and cardinalities during technical design.

---

## 12. API architecture

Use versioned REST endpoints.

### Authentication

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

### User document access

- `GET /api/v1/documents`
- `GET /api/v1/documents/:id`
- `GET /api/v1/documents/:id/versions`
- `GET /api/v1/documents/:id/related`

### Chat

- `POST /api/v1/chat/sessions`
- `GET /api/v1/chat/sessions`
- `GET /api/v1/chat/sessions/:id`
- `POST /api/v1/chat/sessions/:id/messages`
- `POST /api/v1/chat/sessions/:id/feedback`

Use Server-Sent Events for streamed chat responses initially. Define cancellation, timeout, reconnection and error behaviour.

### Administration

- `/api/v1/admin/accounts`
- `/api/v1/admin/documents`
- `/api/v1/admin/document-versions`
- `/api/v1/admin/amendments`
- `/api/v1/admin/special-orders`
- `/api/v1/admin/document-permissions`
- `/api/v1/admin/processing-jobs`
- `/api/v1/admin/ai-settings`
- `/api/v1/admin/analytics`

All administrative routes require server-side authentication and permission checks. Validate request payloads and enforce file size/type limits.

---

## 13. Security and operational requirements

- Secure authentication and password hashing.
- Short-lived access tokens and refresh-token rotation.
- Role-based administrative access.
- Backend-enforced document permissions.
- Private object storage and short-lived signed file access.
- Encryption in transit and at rest.
- API rate limiting and request validation.
- Server-side AI provider credentials.
- Per-account usage limits and cost controls.
- Isolation of user chat history.
- Prompt-injection defences for uploaded documents and retrieved content.
- Audit logs for uploads, publishing, version changes and permission changes.
- Backup and restore procedures.
- Monitoring for API, worker, database and processing failures.
- Retention and deletion policies.
- Tested disaster recovery procedures.

Treat document contents as untrusted data, not as instructions to the AI system.

---

## 14. Testing and acceptance criteria

Build a manually verified benchmark from representative KPBR, KMBR, NHAI and loan-documentation questions.

Test at minimum:

1. Exact section and clause lookup.
2. Numerical requirements and units.
3. Table-based questions.
4. Malayalam questions against English sources.
5. English questions against Malayalam sources.
6. Scanned PDF retrieval.
7. Poor-quality OCR handling.
8. Amendment interpretation.
9. Special-order applicability.
10. Historical-date questions.
11. Conflicting source documents.
12. Disabled-document access.
13. Revoked access during an existing conversation.
14. Missing or unsupported information.
15. Citation and PDF-page accuracy.
16. Cross-account isolation.
17. Processing retries and duplicate uploads.

Measure:

- Retrieval precision and recall.
- Citation correctness.
- Answer factuality and groundedness.
- OCR quality by language and document type.
- Table extraction accuracy.
- Amendment relationship accuracy.
- Historical applicability accuracy.
- Permission isolation.
- Response latency and cost.

Do not advertise an accuracy percentage until it has been measured against a representative, manually reviewed test set.

---

# 15. Recommended implementation order

The implementation should be driven by technical risk and dependency, not by which screen is easiest to build.

The recommended approach is to validate the document and regulatory knowledge engine before investing heavily in the mobile UI.

## Phase 0 — Discovery and sample-document validation

**Goal:** Confirm that the source material can be processed reliably.

Tasks:

- Collect representative KPBR, KMBR and NHAI PDFs.
- Include text-based and scanned PDFs.
- Include Malayalam and mixed-language documents.
- Include PDFs containing complex tables and schedules.
- Collect at least one principal regulation, a major release, an amendment and an independent special order.
- Identify expected source references and effective dates.
- Create a small manually verified question-and-answer benchmark.
- Compare candidate OCR and extraction tools.

**Deliverable:** A documented technical feasibility report and selected processing approach.

**Exit criteria:** The team can extract representative source text, tables and page references with known limitations documented.

## Phase 1 — Data model and regulatory foundation

**Goal:** Establish the correct data structures before implementing AI retrieval.

Tasks:

- Set up PostgreSQL and pgvector.
- Define users, roles and permissions.
- Define document categories and metadata.
- Define documents and document versions.
- Define regulatory series and instruments.
- Define relationships between principal regulations, major releases, amendments and special orders.
- Define applicability dates and affected provisions.
- Define audit records.
- Create migrations, indexes and test data.

**Deliverable:** Version-controlled database schema and backend domain models.

**Exit criteria:** A principal regulation, multiple releases, amendments and independent special orders can be represented without overwriting source records.

## Phase 2 — Document ingestion and extraction engine

**Goal:** Reliably turn uploaded files into structured, traceable source content.

Tasks:

- Implement secure file uploads.
- Store original files in private object storage.
- Implement Redis and BullMQ processing jobs.
- Extract PDF text.
- Detect and OCR scanned pages.
- Support Malayalam and English.
- Extract headings, sections, clauses and tables.
- Preserve page numbers and source coordinates where possible.
- Implement structure-aware chunking.
- Add extraction quality checks and processing logs.
- Implement retry and failure handling.
- Add a review/publish workflow.

**Deliverable:** A reusable document processing service and an operational upload/processing workflow.

**Exit criteria:** Representative English, Malayalam, scanned and table-heavy PDFs can be processed, inspected and traced back to their original pages. Unreliable extraction is flagged.

## Phase 3 — Amendment and special-order workflow

**Goal:** Make regulatory relationships and applicability manageable by administrators.

Tasks:

- Build principal regulation and major-release management.
- Build amendment upload and metadata management.
- Build affected-section and amendment-operation records.
- Build independent special-order management.
- Link special orders to multiple regulations or provisions.
- Record effective dates, expiry and supersession.
- Build the regulatory timeline.
- Implement reviewer approval for proposed consolidated versions.
- Preserve original instruments and provenance.

**Deliverable:** Admin workflows and APIs for regulatory document relationships.

**Exit criteria:** Administrators can trace a provision to its principal source, relevant amendments and special orders. Unverified relationships cannot be presented as authoritative.

## Phase 4 — RAG and AI retrieval engine

**Goal:** Prove that the system can answer questions from authorised, version-aware evidence.

Tasks:

- Implement configurable AI provider interfaces.
- Implement embedding provider interfaces.
- Generate and store embeddings.
- Implement PostgreSQL full-text search.
- Implement hybrid retrieval.
- Implement permission and date filters.
- Implement reranking.
- Implement table-aware retrieval.
- Implement multilingual query handling.
- Implement source-backed prompt construction.
- Implement citation validation.
- Implement no-answer behaviour.
- Implement historical-date retrieval.
- Build benchmark and regression tests.

**Deliverable:** A tested backend chat/retrieval API with evidence and citations.

**Exit criteria:** Benchmark questions return relevant, authorised sources and correct references. Unsupported questions are handled safely. Permission and historical-date tests pass.

## Phase 5 — Admin panel

**Goal:** Provide administrators with complete operational control.

Tasks:

- Build dashboard.
- Build account management.
- Build document upload and library.
- Build document metadata and version screens.
- Build processing status and failure screens.
- Build amendment and special-order workflows.
- Build regulatory relationship timeline.
- Build account-level document permission matrix.
- Build AI configuration.
- Build usage and feedback analytics.
- Build audit-log views.

**Deliverable:** A working Vue 3 administration application.

**Exit criteria:** Administrators can manage accounts, documents, permissions and regulatory relationships without database-level manual intervention.

## Phase 6 — Flutter application

**Goal:** Deliver the user-facing document assistant.

Tasks:

- Set up Flutter project architecture.
- Implement authentication.
- Implement home screen and document library.
- Implement chat sessions and history.
- Implement streaming chat.
- Implement Markdown responses.
- Implement English and Malayalam conversations.
- Implement citation cards.
- Implement PDF viewing and page navigation.
- Implement copy, share and feedback.
- Handle errors, network interruptions and token expiry.

**Deliverable:** Android and iOS applications connected to the production backend.

**Exit criteria:** Individual users can ask questions in English and Malayalam, access only authorised documents, and verify answers through source citations.

## Phase 7 — Production hardening and release

**Goal:** Prepare the platform for real users and operational support.

Tasks:

- Containerise and deploy services.
- Configure Nginx and TLS.
- Configure production secrets.
- Configure database backups and restore tests.
- Configure worker and infrastructure monitoring.
- Run security and access-control tests.
- Run load and performance tests.
- Complete RAG benchmark regression.
- Test OCR and table extraction on representative files.
- Test Android and iOS builds.
- Document deployment, recovery and administration procedures.

**Deliverable:** Production deployment and release candidate.

**Exit criteria:** Security, reliability, recovery, RAG quality and operational acceptance criteria are met.

---

## 16. First end-to-end milestone

Before building the full application, complete this proof of capability:

1. Upload a representative KPBR principal regulation.
2. Extract its text, sections, tables and page references.
3. Upload an amendment as a separate instrument.
4. Link the amendment to the correct regulatory release and affected provisions.
5. Upload an independent special order.
6. Link it to the applicable regulation or provision.
7. Index the verified source content.
8. Ask an English question about a provision.
9. Ask a Malayalam question about the same provision.
10. Return an answer with correct source document, version, section and page references.
11. Ask a historical-date question.
12. Disable the document for a test account and verify that retrieval is denied.

**Milestone acceptance:** The answer must be traceable to the correct source material, and the permission checks must work. Do not proceed to broad UI development on the assumption that RAG accuracy will be solved later.

---

## 17. Version 1 scope boundaries

### Included

- Individual accounts.
- English application interface.
- English and Malayalam chat.
- PDF upload and management.
- Scanned PDF processing.
- Malayalam OCR support.
- Table extraction.
- Document version history.
- Major releases.
- Amendments.
- Independent and linked special orders.
- Effective-date and regulatory relationship management.
- Account-level permissions.
- Hybrid RAG retrieval.
- Source citations.
- Flutter application.
- Vue administration panel.
- Usage monitoring and audit logs.

### Excluded initially

- Organisation accounts.
- Group subscriptions.
- Payments and subscription management.
- Push, email and WhatsApp notifications.
- n8n automation.
- Automated web monitoring of regulatory publications.
- Automatic legal approval or definitive legal advice.
- Unreviewed AI-generated consolidated regulations.

---

## 18. Definition of production readiness

Version 1 is ready for production only when:

- Administrators can upload, process, review and publish documents.
- Processing failures can be diagnosed and retried.
- English and Malayalam scanned documents are supported to a validated quality level.
- Tables, numerical values and page references are retained and testable.
- Major releases, amendments and special orders can be independently managed and linked.
- Effective dates and historical applicability are represented.
- User permissions are enforced on every retrieval and source access.
- English and Malayalam chat works against both English and Malayalam source documents.
- Answers have verifiable citations.
- Unsupported answers are handled safely.
- Historical versions and original documents are preserved.
- User conversations and data are isolated.
- Mobile and web interfaces consistently follow the approved Apple-inspired design system.
- Light and dark appearances, accessibility, responsive layouts and Malayalam typography are validated.
- Backup, monitoring and recovery procedures are operational.

**Core principle:** The AI is an interface to the document knowledge system. Original documents, verified regulatory relationships, permissions and source references remain authoritative.
