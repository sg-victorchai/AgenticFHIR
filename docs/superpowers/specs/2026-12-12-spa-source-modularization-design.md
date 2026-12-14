# SPA Source Modularization Design

**Status:** In progress
**Date:** 2026-12-12
**Scope:** `fhirweb-spa/src`
**Branch context:** `feat/spa-page-modularization`

## 1. Summary

The SPA has approximately 34.8k lines under `src/pages` and 36.1k lines under `src/components`, `src/hooks`, and `src/services` (source `.ts`/`.tsx` files only; test files excluded from these counts). A small number of route pages and feature controllers account for a large fraction of that code. Several large modules already delegate to feature components; the right goal is to make ownership and workflow boundaries explicit, not to move code solely to reduce line counts.

The main targets are:

1. `PatientRecordsPage.tsx` (about 7.8k lines): one route page serves both clinician and patient roles and combines records, search, scanned-document import/review, AI conversation, and many resource tabs. The design now calls for separate clinician and patient page entry points.
2. `AgentBuilderPage.tsx` (about 4.5k lines): marketplace, persona details/lifecycle, authoring, scenario drafting, seed/evaluation, and platform assets.
3. The Service Builder controller cluster: `ConfiguredAssetsCatalog.tsx`, `ServiceChangeSetWorkspace.tsx`, and `ServiceOnboarding.tsx` (about 2.0k, 2.0k, and 1.8k lines respectively).
4. Large focused editors and workflows: `WorkflowDefinitionEditor.tsx` (about 2.0k), `PreviousEvalData.tsx` (about 1.7k), `ConsultNoteDetailPage.tsx` (about 4.3k), `ClinicalConsultPage.tsx` (about 2.2k), and `EncounterCrudPage.tsx` (about 2.8k).

Refactor incrementally by extracting one behaviorally cohesive unit at a time. Preserve URL contracts, role guards, FHIR queries/mutations, cache invalidation, storage keys, service payloads, and visible workflow behavior. Add characterization coverage before moving high-risk stateful flows.

### 1.1 Implementation Status (2026-12-13)

Completed first-pass refactors:

- **Patient Records:** clinician/patient route entry points, backend-role dispatch, patient identity scoping, page-owned persona/action configuration, neutral record tabs and controls, search/navigation, and the harmonizer workflow are implemented under `components/patient-records/` with characterization coverage.
- **Agent Builder:** feature-owned workspace, terminology view, components, hooks, helpers, and tests are under `components/agent-builder/`; `pages/AgentBuilderPage.tsx` remains a thin route wrapper. `AiConsultPatientPicker` remains shared under `components/clinician/`.
- **Data Assets:** the resource catalog presentation has been extracted to `ResourceCatalogView`; tab and selection ownership remains in `DataAssetsPage`.
- **Clinical workflows:** consultation steps, consult-note section/read views and metadata, and Encounter CRUD sections/reference lookup have initial feature-owned modules under `components/clinical/`.
- **Queue and search:** encounter stage classification/transitions are isolated in `components/patient-queue/queueModel.ts`; FHIR Patient bundle mapping is isolated in `components/patient-search/patientSearchModel.ts`, with focused tests. Query, pagination, route, and presentation ownership remains in the pages.
- **CRUD characterization:** Patient, Observation, MedicationRequest, and CarePlan create/update lifecycles now have focused page tests. This is characterization coverage, not a shared CRUD abstraction.
- **CRUD regression fixes:** nested Patient, Observation, MedicationRequest, CarePlan, and Encounter pages now consume the actual `{ patient, patientId }` Outlet context. Patient display uses `HumanName.text` when available. Encounter CRUD now invokes its existing create/update mutations before navigating; characterization tests cover the save payload.
- **Agent response formatting:** pure FHIR display normalization, Markdown parsing/rendering, read-only resource summary, editable resource record dialog, and linked-resource selection state are extracted and tested. The parent formatter retains response dispatch and link-to-dialog composition.
- **Agent response formatting:** pure FHIR display normalization, response-type detection/rendering, Markdown parsing/rendering, read-only resource summary, editable resource record dialog, and linked-resource selection state are extracted and tested. The parent formatter retains response dispatch and link-to-dialog composition.
- **Agent conversation response handling:** mission payload normalization, authenticated mission request context, voice send-command parsing, browser speech-recognition/provider lifecycle, transcript rendering, mission execution/SSE/poll lifecycle, intervention decision submission, HITL panel presentation, and write-triggered record invalidation are extracted into tested utilities/components/hooks. The modal retains patient-context orchestration and HITL state/submission integration.
- **Shared controller presentation:** FHIR write preview, cross-resource rule checks, sandbox test result details, and agent conversation transcript rendering are extracted into typed components with focused tests. Their parent controllers continue to own service calls and stateful lifecycles.
- **Service Builder:** pure-model and view boundaries are extracted for catalog workflow derivation, change-set display metadata, workflow fields, onboarding transcript/phase/session handling, and catalog/change-set/sandbox presentation. Onboarding session lifecycle, workflow save/read-back, workflow assignment state/actions, review actions, stage marking, item removal/scope, discard preparation/execution, configured-asset loading/disable, and Data Assets catalog loading have focused hooks.
- **Focused Priority C/D follow-ups:** Data Assets catalog loading, Agent response content and HITL panel presentation, and configured-asset workflow assignment behavior are extracted into tested hooks/components. Their parent pages/controllers retain navigation, orchestration, and mutation ownership.
- **Production bundle size:** `routes.tsx` now uses `React.lazy` for route-level pages, reusing the existing `Suspense` boundary in `App.tsx`. This keeps infrequently used screens out of the initial application entry and loads them when their routes are visited. `vite.config.ts` groups shared React, router, Redux, FHIR-client, and TanStack Query dependencies into named vendor chunks so no emitted chunk exceeds Vite's 500 kB advisory threshold. The build output changed from one 1,714.58 kB JavaScript entry chunk to a 123.19 kB entry chunk (31.61 kB gzip); the largest route chunk is Data Assets at 338.46 kB (85.32 kB gzip). Vendor chunks are also below the threshold (largest: React at 142.98 kB). This is chunk-level splitting; shared vendor dependencies required by the app shell remain shared runtime dependencies.

In progress:

- **Stateful controller ownership:** `ConfiguredAssetsCatalog` retains tab/view navigation and workflow assignment dialog presentation. `ServiceChangeSetWorkspace` retains readiness validation, discard confirmation presentation, selection, and reload coordination. `AgentConversationModal` retains patient-context orchestration and HITL state/submission integration.
- **Formatter composition:** `AgentResponseFormatter` retains response dispatch and linked-resource-to-dialog composition; extracted components own response-type rendering and resource fetch/edit/save and permission presentation.
- **Lint setup:** Outstanding. `npm run lint` fails because the workspace ESLint configuration extends `airbnb`, but `eslint-config-airbnb` is not installed or declared in the SPA package.
- **Validation:** latest full SPA test run passed 829 tests with no failures. `npm run build` succeeds without the large-chunk advisory; no emitted JavaScript chunk exceeds 500 kB.

Pending from the inventory:

- Review CRUD characterization results and extract additional shared behavior only if a real, stable lifecycle boundary is demonstrated; do not introduce a generic CRUD abstraction without evidence.
- Treat Priority C dashboard, operational, and already-cohesive resource pages as opportunistic only; do not split them without a concrete behavior boundary.
- Restore a working ESLint setup by declaring/installing the intended Airbnb config (and any required peer configs), or deliberately replace the inherited preset; then run lint and address resulting diagnostics.

## 2. Current Structure and Constraints

### 2.1 Existing conventions

- Route-level screens live in `src/pages`, with `clinical/` and `crud/` subfolders.
- Shared UI lives in `src/components`; domain groups already exist for `care-coordinator/`, `clinician/`, and `patient-records/`.
- Hooks live in `src/hooks`; service clients and request contracts live in `src/services`.
- Redux owns auth and selected UI role state. FHIR resource operations use the existing RTK Query/client layer and `FHIRContext`; other backend workflows use feature services.
- `pages/AgentBuilderPage.tsx` is the route entry wrapper for the Agent Builder workspace. The feature implementation and its owned components live under `components/agent-builder/`; `AiConsultPatientPicker` remains under `components/clinician/` because queue and role-selection flows also use it.
- `PatientRecordsPage` already uses `components/patient-records/` for some care-plan presentation.
- `routes.tsx` is the authoritative route table and owns authentication/role guards and nested route relationships.
- React Query is configured at application startup, but the inspected source does not use its query/mutation hooks. Do not introduce a data-fetching-library migration as part of this design.

### 2.2 Important behavior contracts

The refactor must not change:

- Routes, SMART launch handling, role guards, OIDC behavior, or `/smartapp` deployment base path.
- FHIR API payloads, query construction, RTK Query tags/cache behavior, tenant and patient headers, or mutation ownership.
- Onboarding conversation streaming, session resume, stage transitions, or change-set association.
- Agent Builder unsaved scenario recovery, Back/forward navigation protection, seed/evaluation state transitions, or HITL behavior.
- Patient record tab selection, filter/sort/pagination state, semantic search navigation, expansion/highlight behavior, upload polling/cancellation, or ETag-based review writes.
- Workflow serialization, validation, read-back verification, draft handling, or transition ordering.

## 3. Refactoring Principles

1. **Extract by responsibility, not file size.** A cohesive 600-line page can remain a page; a 300-line state owner can merit a hook if it has a clear contract.
2. **Keep route pages as composition roots.** Pages should own route parameters and coordinate feature-level views, not absorb all their rendering and business state.
3. **Keep state with the workflow that owns it.** Avoid a global hook containing setters for several unrelated screens.
4. **Keep transport in existing service/API layers.** UI extraction must not duplicate `fetch`, FHIR clients, auth headers, or cache invalidation.
5. **Use domain-local modules.** Prefer existing `components/patient-records/`, `components/clinician/`, and `components/care-coordinator/` conventions. Add `features/` only where it provides an actual owner for a multi-view workflow; do not mass-move all files.
6. **Separate pure logic first.** Extract/test parsers, selectors, state derivation, normalization, and payload builders before stateful React orchestration.
7. **Preserve APIs during migration.** Keep exports or temporary re-exports where page tests and other modules import helpers directly; remove compatibility exports only in a deliberate follow-up.
8. **No speculative abstractions.** Reuse a component only when its semantics and behavior are genuinely shared.

## 4. Page and Feature Inventory

The inventory prioritizes cohesive ownership boundaries, not line-count targets. §10 contains the complete page list.

### 4.1 Priority A: establish clear page/feature boundaries

| Current surface                            | Approx. size | Current responsibility cluster                                                                                                           | Proposed direction                                                                                                                                                                   |
| ------------------------------------------ | -----------: | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pages/PatientRecordsPage.tsx`             |        7,783 | Shared clinician/patient records, search, harmonizer, AI and resource tabs.                                                              | First pass complete: role-specific entry points/configuration and shared neutral record, search, navigation, and harmonizer modules. Further work only for identified behavior gaps. |
| `pages/AgentBuilderPage.tsx`               |        4,508 | Route entry for the marketplace, persona lifecycle, authoring, scenario drafting, seed/evaluation, platform assets and navigation guard. | Keep a thin route wrapper; own the workspace and feature-specific views, hooks, helpers, and tests in `components/agent-builder/`.                                                   |
| `pages/clinical/ConsultNoteDetailPage.tsx` |        4,294 | Note section forms, observation/vital mapping, persistence and detail rendering.                                                         | First pass complete: section metadata, forms, and read views extracted; preserve FHIR/date behavior in follow-up tests.                                                              |
| `pages/crud/EncounterCrudPage.tsx`         |        2,831 | Encounter form, reference lookups, normalization, nested updates and save/delete.                                                        | First pass complete: reference hook and form/view sections extracted; preserve nested update semantics in follow-up tests.                                                           |
| `pages/clinical/ClinicalConsultPage.tsx`   |        2,169 | Consultation steps, encounter completion, observation/note creation and clinical state.                                                  | First pass complete: consultation steps and hooks extracted; keep transition/completion coordination in the page.                                                                    |

### 4.2 Priority B: feature controllers

These modules are large stateful controllers used by their parent flows. Extract along responsibility boundaries and keep existing API, navigation and lifecycle contracts stable.

| Current surface                                   | Approx. size | Current responsibilities                                                                                    | Proposed boundary                                                                                                                                                                                                      |
| ------------------------------------------------- | -----------: | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/common/ConfiguredAssetsCatalog.tsx`   |        1,955 | Catalog/detail controller for rules, triggers, sessions, onboarding, change sets and drafts.                | First pass: catalog data and disable lifecycle, list/detail views, controls, workflow assignment state/actions, and pure derivation extracted; controller retains tabs/navigation and dialog presentation.             |
| `components/common/ServiceChangeSetWorkspace.tsx` |        2,019 | Change-set list/detail, review/promotion, session association, discard and dirty-navigation guard.          | First pass: views/model and review, stage/item/scope, and discard lifecycle hooks extracted; controller retains readiness validation, confirmation presentation, selection, and reload coordination.                   |
| `components/common/ServiceOnboarding.tsx`         |        1,801 | Session history, start/resume, streaming, transcript, phase navigation, cancellation and composer.          | First pass: lifecycle hook plus session/model, transcript, phase, composer, and turn/connection modules extracted; component retains stream/UI coordination.                                                           |
| `components/common/WorkflowDefinitionEditor.tsx`  |        2,035 | Workflow model editing, validation, serialization/save/read-back, stage/transition UI and dirty state.      | First pass: model/field views and save/read-back hook extracted; component retains draft editing and navigation guard.                                                                                                 |
| `components/agent-builder/PreviousEvalData.tsx`   |        1,716 | Seed history, eval runs, patient/resource browsing, HITL comparison/reruns, prompt refinement and teardown. | Keep composed under the Agent Builder workspace initially; consider a later focused split.                                                                                                                             |
| `components/common/AgentResponseFormatter.tsx`    |        1,324 | Markdown/internal-tool cleanup and response presentation.                                                   | First pass: value model, response-type renderer, Markdown renderer, read-only summary, editable resource dialog, and link selection state extracted; parent keeps response dispatch and composition.                   |
| `components/modals/AgentConversationModal.tsx`    |        1,320 | Agent mission request, SSE/polling, voice input, HITL and response rendering.                               | First pass: transcript, mission request/lifecycle, intervention decision/panel, browser voice/provider, cache invalidation, and normalization modules extracted; modal retains patient-context and HITL orchestration. |
| `components/common/SandboxTestsPanel.tsx`         |        1,156 | Sandbox test runs, list/result state, run lifecycle and rendering.                                          | First pass: result/evidence presentation extracted; panel retains run state, headers, cancellation, and lifecycle.                                                                                                     |
| `components/common/EventTriggerManager.tsx`       |        1,099 | Trigger CRUD/preview and data-source selection.                                                             | First pass: trigger preview extracted; manager retains form state, validation, and API calls.                                                                                                                          |
| `components/common/BusinessRuleManager.tsx`       |          895 | Rule CRUD/validation and authoring flow.                                                                    | First pass: cross-resource prerequisite editor extracted; manager retains validation, sandbox, and save flow.                                                                                                          |

### 4.3 Priority C: page-level cleanup when touched

| Page family             | Current pages                                                                                                                        | Recommendation                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Queue/search            | `PatientQueuePage.tsx`, `PatientSearchPage.tsx`                                                                                      | Extract/test pure encounter classification/transitions and patient-result mapping. Keep request/pagination orchestration in page/hooks. |
| Clinical intake         | `clinical/VisitRegistrationPage.tsx`, `clinical/PsaTriagePage.tsx`                                                                   | Keep as distinct workflows; share only validated date/vital helpers with round-trip tests.                                              |
| CRUD                    | Patient, Observation, MedicationRequest, CarePlan CRUD pages                                                                         | Add lifecycle tests first. Share only proven generic controls; keep schemas, normalization and mutations resource-specific.             |
| Feature dashboards      | `CareCoordinatorPage.tsx`, `WorkflowApprovalsPage.tsx`, `MissionHistoryPage.tsx`, `PatientPortalPage.tsx`                            | Assess after the larger page splits; avoid refactor without a concrete behavior boundary.                                               |
| Catalog/resource detail | `DataAssetsPage.tsx`, `EncounterPage.tsx`, `ObservationPage.tsx`, `MedicationRequestPage.tsx`, `CarePlanPage.tsx`, `PatientPage.tsx` | Prefer existing composed views. Data Assets is a low-risk pilot; smaller resource pages are already cohesive.                           |
| Operational pages       | `WebhookManagementPage.tsx`, `EventMonitorPage.tsx`                                                                                  | Keep unless a specific duplicated responsibility emerges.                                                                               |
| Small route surfaces    | Login, callback, launch, silent-renew, home, information and not-found pages                                                         | Not current modularization targets.                                                                                                     |

## 5. Target Structure

Keep `pages/` as route entry points and use existing domain component folders. Introduce a feature folder only when it provides a real owner for a multi-view workflow. For example:

```text
src/
  pages/
    AgentBuilderPage.tsx          # route wrapper
    DataAssetsPage.tsx             # catalog/tab coordinator
    PatientRecordsRoleRoute.tsx    # role/identity dispatch
    ClinicianPatientRecordsPage.tsx
    PatientSelfRecordsPage.tsx
  components/
    agent-builder/
      AgentBuilderWorkspace.tsx   # feature workspace coordinator
      TenantTerminologyPage.tsx   # terminology view and QuickAdd form
      ...                         # feature-owned views, hooks, helpers and tests
  features/
    patient-records/
      shared/                      # neutral record views and selectors
      clinician/                   # clinician-only search, writes and twin config
      patient/                     # own-record read view and patient twin config
      harmonizer/                  # upload and owner/clinician review flow
```

The patient and clinician pages may compose shared read components, but own distinct actions and persona configuration. Do not create a generic role-switched page under a new name. This is a target shape, not a requirement to move all current components.

### State and data boundaries

- Route params, navigation/return intent, and role guard remain at page/router boundary.
- A feature controller owns only its own async state and transitions. Child views receive typed data and intent callbacks rather than broad collections of `setState` functions.
- FHIR reads/writes remain in the current FHIR client/RTK Query API until separately proven safe to move. Preserve tag invalidation, loading/error states, and cache ownership.
- Agent Builder, onboarding, mission and review HTTP/SSE contracts remain in their current service adapters. Hooks orchestrate UI state and call services; they do not duplicate transport.
- Do not migrate RTK Query to TanStack Query as part of modularization. TanStack Query is configured but not currently used by source hooks; changing data ownership is a separate architecture decision.
- Keep existing auth and UI Redux slices as current sources of identity and selected role. Do not persist new duplicate identity state in a feature.

## 6. Refactor Plan

### Phase 0 — Baseline and characterization

**Status: Baseline recorded; characterization continues per slice.**

Before moving code:

1. Record baseline: `npm --prefix fhirweb-spa run build`, full `npm --prefix fhirweb-spa test -- --run`, and `npm --prefix fhirweb-spa run lint`. Record current failures; do not fold unrelated repairs into extraction commits.
2. Add missing page-level tests before extracting high-risk workflows. Priority: PatientRecords and clinical consult/note flows; then onboarding and core CRUD lifecycle cases.
3. Create a behavior map for routes, auth/role guards, local/session storage keys, request payloads, query tags, polling cancellation, and unsaved-navigation confirmation for the target slice.
4. Establish extraction rule: one behavior boundary per change, with source and test moves in the same change; run focused test/build before starting the next boundary.

### Phase 1 — Low-risk pilot: Data Assets

**Status: First pass complete.**

1. Keep `DataAssetsPage` as the owner of the Resource Catalog / Service Assets tabs, selected resource, filter, and return-to-detail handoff.
2. Extract the resource-catalog listing/definition presentation from the page into a `ResourceCatalogView` (the existing `ResourceDefinitionViews` can be reused rather than duplicated).
3. Treat `ConfiguredAssetsCatalog` as a separate Service Builder domain; do not move it wholesale as part of the pilot. Its own extraction should follow the Service Builder phases below.
4. Keep current route and `onViewResource` callback contract stable.
5. Validate page tests for tabs, detail selection, filter, keyboard navigation, and return-to-configured-asset behavior.

### Phase 2 — Agent Builder

**Status: Initial feature-boundary refactor complete.** The workspace implementation and feature-owned modules have moved to `components/agent-builder/`; additional decomposition of `PreviousEvalData` remains optional follow-up after selector tests are stabilized.

1. Move pure helpers first: scenario seed-group derivation, lifecycle labels, score/display formatting, and persona role formatting. Retain exports until tests/imports migrate.
2. Extract `PersonaDrawer` and `SystemPromptWorkbench` as presentation components with explicit props/callbacks. Keep lifecycle mutations in the coordinator initially.
3. Extract authoring state into an authoring controller/hook: session create/resume, SSE turn streaming, model switching, phase updates, transcript handling, and read-only state. Move session list and transcript/composer into separate views.
4. Extract scenario editor presentation separately from evaluation lifecycle. Keep autosave/recovery storage, navigation guard, seed job state, eval submit/poll, and duplicate-submission protection under a clear evaluation owner.
5. Keep `PreviousEvalData` as a composed feature in the first pass; split it only after its seed, browsing, comparison, rerun, refine, and teardown behavior has characterization tests.
6. Keep Agent Builder implementation modules, tests, and its embedded `TenantTerminologyPage` terminology view under `components/agent-builder/`. `pages/AgentBuilderPage.tsx` remains a thin route entry wrapper. Keep `AiConsultPatientPicker` under `components/clinician/` because it is shared by non-Agent Builder routes.
7. Validate authorization, authoring streaming/resume, model switching, route Back/forward guard, draft restore/discard, scenario create/seed retry, eval duplicate prevention, polling, review transitions, and sandbox reuse.

### Phase 3 — Patient Records

**Status: First pass complete.** Follow-up is driven by concrete uncovered behavior rather than further moves for size alone.

1. **Split the route entry points first.** Keep `/patient/:id/records` stable and dispatch, after identity/role resolution, to `ClinicianPatientRecordsPage` or `PatientSelfRecordsPage`. Do not keep both role experiences as branches throughout one page.
2. Select the persona once at the page boundary: clinician → `clinician-digital-twin`; patient → `digital-twin`. Pass a typed persona/audience/channel configuration into shared conversation UI rather than rechecking role in individual tabs.
3. Keep the clinician page write-capable for currently authorized create/update and consultation actions. Keep patient record browsing read-only: omit mutation controls and guard mutation callbacks. Preserve separately authorized patient-owned upload/review actions; do not disable the whole page with a fieldset.
4. For a patient identity, resolve the patient reference from OIDC/SMART identity and verify route `:id` matches. Show loading/denied state while identity is unresolved or mismatched. Keep tenant/patient headers and routes stable; backend authorization remains authoritative.
5. Add role-specific characterization tests before extraction: visible tabs/actions, clinician writes and AI persona, patient read-only behavior and patient persona, upload/review permissions, navigation/return behavior, and identity scoping.
6. Extract neutral record data/views and pure tab/filter/sort/query helpers. Extract resource tabs incrementally while preserving expansion, pagination, and parent navigation. Keep clinician search/consultation navigation with the clinician page until its URL/tab/filter/scroll contract is covered.
7. Extract harmonizer upload/review separately, preserving polling/cancellation, ETags, duplicate/disposition decisions, and approve/revise/discard. Patient-owner review is additive to clinician review; backend authorization controls ownership. Confirm caller-ID and `submittedBy` UUID normalization before any client-side visibility optimization.
8. Preserve direct-mission context: clinician missions must send selected `context.patientId` and block when missing; patient missions use identity-locked patient context. Do not add a patient ID to sandbox `$submit`: eval runs use an isolated eval tenant and bypass the direct mission patient-identity gate.

| Page                                                 | Treatment                                                                                                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AgentBuilderPage.tsx`                               | Keep as a thin route wrapper; Agent Builder workspace and feature-owned modules live in `components/agent-builder/`.                                                                                      |
| `PatientRecordsPage.tsx`                             | First pass complete: role-specific route pages/personas, patient identity scope, read-only record surface, shared record primitives, and harmonizer workflow extraction. Follow up only on behavior gaps. |
| `ConsultNoteDetailPage.tsx`                          | First pass complete: section metadata, forms, and read views extracted; add or extend lifecycle coverage when changing the workflow.                                                                      |
| `EncounterCrudPage.tsx`                              | First pass complete: reference hook and form/view boundaries extracted; extend lifecycle coverage for nested update/save behavior.                                                                        |
| `ClinicalConsultPage.tsx`                            | First pass complete: consultation steps and hooks extracted; keep coordination and transition behavior covered.                                                                                           |
| `DataAssetsPage.tsx`                                 | First pass complete: catalog presentation extracted to `ResourceCatalogView`; page retains tab and selection ownership.                                                                                   |
| `PatientQueuePage.tsx`                               | First pass complete: pure location-stage classification and encounter transitions extracted/tested; page retains queue presentation, routing, and mutations.                                              |
| `PatientSearchPage.tsx`                              | First pass complete: FHIR Patient result mapping extracted/tested; page retains query, pagination, route, and presentation ownership.                                                                     |
| `ConfiguredAssetsCatalog.tsx`                        | In progress: catalog/detail views extracted; continue tightening controller ownership and navigation handoffs.                                                                                            |
| `ServiceChangeSetWorkspace.tsx`                      | In progress: change-set models and list/detail/review/sandbox views extracted; validate the remaining stateful transitions.                                                                               |
| `ServiceOnboarding.tsx`                              | In progress: session, transcript, phase, and turn/connection modules extracted; validate resume/stream/cancellation lifecycle.                                                                            |
| `WorkflowDefinitionEditor.tsx`                       | In progress: workflow model and field views extracted; validate serialization, save/read-back, and dirty state lifecycle.                                                                                 |
| `components/agent-builder/PreviousEvalData.tsx`      | Priority C, keep as Agent Builder composed feature initially.                                                                                                                                             |
| `PatientCrudPage.tsx`                                | Create/update lifecycle characterization tests added; assess lifecycle-only reuse only if a stable shared boundary emerges.                                                                               |
| `ObservationCrudPage.tsx`                            | Create/update lifecycle characterization tests added; preserve resource-specific value-type handling.                                                                                                     |
| `MedicationRequestCrudPage.tsx`                      | Create/update lifecycle characterization tests added; preserve resource-specific dosage and medication payloads.                                                                                          |
| `CarePlanCrudPage.tsx`                               | Create/update lifecycle characterization tests added; keep resource-specific implementation unless reuse is demonstrated.                                                                                 |
| `CareCoordinatorPage.tsx`                            | Existing care-coordinator components form a useful boundary; refactor only with concrete behavior split.                                                                                                  |
| `WorkflowApprovalsPage.tsx`                          | Review existing page tests; extract only independent approval presentation/data workflow if needed.                                                                                                       |
| `MissionHistoryPage.tsx`                             | Assess with Care Coordinator workflow; no blanket split proposed.                                                                                                                                         |
| `PatientPortalPage.tsx`                              | Keep unless patient portal state/render responsibilities grow materially.                                                                                                                                 |
| `components/agent-builder/TenantTerminologyPage.tsx` | Agent Builder-owned terminology view and `QuickAddTenantTerminology`; not independently registered as a route.                                                                                            |
| `VisitRegistrationPage.tsx`                          | Keep focused workflow; only share tested time/vital helpers.                                                                                                                                              |
| `PsaTriagePage.tsx`                                  | Keep focused workflow; only share tested time/vital helpers.                                                                                                                                              |
| `PatientPage.tsx`                                    | Keep as nested patient route shell.                                                                                                                                                                       |
| `CarePlanPage.tsx`                                   | Keep resource route; share existing care-plan display components.                                                                                                                                         |
| `ObservationPage.tsx`                                | Keep resource route.                                                                                                                                                                                      |
| `MedicationRequestPage.tsx`                          | Keep resource route.                                                                                                                                                                                      |
| `EncounterPage.tsx`                                  | Keep resource route; avoid mixing with Encounter CRUD extraction.                                                                                                                                         |
| `WebhookManagementPage.tsx`                          | No current extraction target.                                                                                                                                                                             |
| `EventMonitorPage.tsx`                               | No current extraction target.                                                                                                                                                                             |
| `RoleSelectionPage.tsx`                              | Keep as compact role-selection route.                                                                                                                                                                     |
| `LoginPage.tsx`                                      | Keep as compact auth route.                                                                                                                                                                               |
| `AuthCallbackPage.tsx`                               | Keep as compact OIDC callback route.                                                                                                                                                                      |
| `LaunchPage.tsx`                                     | Keep as compact SMART launch route.                                                                                                                                                                       |
| `SilentRenewPage.tsx`                                | Keep as compact OIDC support route.                                                                                                                                                                       |
| `HomePage.tsx`                                       | Keep as compact landing route.                                                                                                                                                                            |
| `InformationPage.tsx`                                | Keep shared `kind`-based informational route.                                                                                                                                                             |
| `clinical/LabReportModal.tsx`                        | Keep as a focused modal; despite its location under `pages/clinical`, it is not a route page.                                                                                                             |
| `NotFound.tsx`                                       | Keep as compact fallback route.                                                                                                                                                                           |

---

**Assessment basis:** local source tree, current tests, `routes.tsx`, app bootstrap, and `package.json` scripts/dependencies. Agent Builder ownership was updated on 2026-12-13 to reflect the implemented `components/agent-builder/` layout and thin route wrapper; other recommendations remain phased guidance.
