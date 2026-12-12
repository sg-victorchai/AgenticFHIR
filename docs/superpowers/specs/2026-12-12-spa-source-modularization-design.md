# SPA Source Modularization Design

**Status:** Proposed; assessment only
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

## 2. Current Structure and Constraints

### 2.1 Existing conventions

- Route-level screens live in `src/pages`, with `clinical/` and `crud/` subfolders.
- Shared UI lives in `src/components`; domain groups already exist for `care-coordinator/`, `clinician/`, and `patient-records/`.
- Hooks live in `src/hooks`; service clients and request contracts live in `src/services`.
- Redux owns auth and selected UI role state. FHIR resource operations use the existing RTK Query/client layer and `FHIRContext`; other backend workflows use feature services.
- `AgentBuilderPage` already composes clinician-specific components such as `Phase0Authoring`, `ScenarioScoringEditor`, `EvaluationCohortEditor`, `PreviousEvalData`, and `SeededResourceBrowser`.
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

| Current surface                            | Approx. size | Current responsibility cluster                                                                                       | Proposed direction                                                                                                                                    |
| ------------------------------------------ | -----------: | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/PatientRecordsPage.tsx`             |        7,783 | Shared clinician/patient records, search, harmonizer, AI and resource tabs.                                          | Split into clinician and patient page entry points; use role-specific agent personas and write permissions, then extract shared neutral record views. |
| `pages/AgentBuilderPage.tsx`               |        4,508 | Marketplace, persona lifecycle, authoring, scenario drafting, seed/evaluation, platform assets and navigation guard. | Keep as workspace coordinator; extract leaf views, authoring and evaluation owners in phases.                                                         |
| `pages/clinical/ConsultNoteDetailPage.tsx` |        4,294 | Note section forms, observation/vital mapping, persistence and detail rendering.                                     | Split pure section metadata and form/read views; protect FHIR shape and date/time behavior. Add page tests first.                                     |
| `pages/crud/EncounterCrudPage.tsx`         |        2,831 | Encounter form, reference lookups, normalization, nested updates and save/delete.                                    | Extract reference-data hooks and form sections; preserve nested update semantics.                                                                     |
| `pages/clinical/ClinicalConsultPage.tsx`   |        2,169 | Consultation steps, encounter completion, observation/note creation and clinical state.                              | Split steps into owned components/hooks; keep transition/completion coordination in the page.                                                         |

### 4.2 Priority B: feature controllers

These modules are large stateful controllers used by their parent flows. Extract along responsibility boundaries and keep existing API, navigation and lifecycle contracts stable.

| Current surface                                   | Approx. size | Current responsibilities                                                                                    | Proposed boundary                                                                                                    |
| ------------------------------------------------- | -----------: | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `components/common/ConfiguredAssetsCatalog.tsx`   |        1,955 | Catalog/detail controller for rules, triggers, sessions, onboarding, change sets and drafts.                | Separate catalog and service-detail views; keep selection/return navigation in the parent.                           |
| `components/common/ServiceChangeSetWorkspace.tsx` |        2,019 | Change-set list/detail, review/promotion, session association, discard and dirty-navigation guard.          | Separate data/actions from overview/resources/review views; avoid a mega-hook.                                       |
| `components/common/ServiceOnboarding.tsx`         |        1,801 | Session history, start/resume, streaming, transcript, phase navigation, cancellation and composer.          | Extract pure transcript/progress logic, then session/stream controller and views.                                    |
| `components/common/WorkflowDefinitionEditor.tsx`  |        2,035 | Workflow model editing, validation, serialization/save/read-back, stage/transition UI and dirty state.      | Extract pure model/validation logic, then stage/transition views. Preserve existing tests.                           |
| `components/clinician/PreviousEvalData.tsx`       |        1,716 | Seed history, eval runs, patient/resource browsing, HITL comparison/reruns, prompt refinement and teardown. | Keep composed under Agent Builder initially; consider a later focused split.                                         |
| `components/common/AgentResponseFormatter.tsx`    |        1,324 | Markdown/internal-tool cleanup and response presentation.                                                   | Extract parser/normalizer pure functions separately from React rendering, with transcript fixtures.                  |
| `components/modals/AgentConversationModal.tsx`    |        1,320 | Agent mission request, SSE/polling, voice input, HITL and response rendering.                               | Separate mission/session controller from speech and response views after auth, patient-context and HITL tests exist. |
| `components/common/SandboxTestsPanel.tsx`         |        1,156 | Sandbox test runs, list/result state, run lifecycle and rendering.                                          | Separate run state from evidence presentation; preserve sandbox headers and cancellation/status behavior.            |
| `components/common/EventTriggerManager.tsx`       |        1,099 | Trigger CRUD/preview and data-source selection.                                                             | Extract trigger editor and preview result view; leave API calls in its service.                                      |
| `components/common/BusinessRuleManager.tsx`       |          895 | Rule CRUD/validation and authoring flow.                                                                    | Separate rule editor/form from list/detail state; preserve validation and sandbox contracts.                         |

### 4.3 Priority C: page-level cleanup when touched

| Page family             | Current pages                                                                                                                        | Recommendation                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Queue/search            | `PatientQueuePage.tsx`, `PatientSearchPage.tsx`                                                                                      | Extract/test pure encounter classification/transitions and patient-result mapping. Keep request/pagination orchestration in page/hooks. |
| Clinical intake         | `clinical/VisitRegistrationPage.tsx`, `clinical/PsaTriagePage.tsx`                                                                   | Keep as distinct workflows; share only validated date/vital helpers with round-trip tests.                                              |
| CRUD                    | Patient, Observation, MedicationRequest, CarePlan CRUD pages                                                                         | Add lifecycle tests first. Share only proven generic controls; keep schemas, normalization and mutations resource-specific.             |
| Feature dashboards      | `CareCoordinatorPage.tsx`, `WorkflowApprovalsPage.tsx`, `MissionHistoryPage.tsx`, `PatientPortalPage.tsx`                            | Assess after the larger page splits; avoid refactor without a concrete behavior boundary.                                               |
| Catalog/resource detail | `DataAssetsPage.tsx`, `EncounterPage.tsx`, `ObservationPage.tsx`, `MedicationRequestPage.tsx`, `CarePlanPage.tsx`, `PatientPage.tsx` | Prefer existing composed views. Data Assets is a low-risk pilot; smaller resource pages are already cohesive.                           |
| Operational pages       | `TenantTerminologyPage.tsx`, `WebhookManagementPage.tsx`, `EventMonitorPage.tsx`                                                     | Keep unless a specific duplicated responsibility emerges.                                                                               |
| Small route surfaces    | Login, callback, launch, silent-renew, home, information and not-found pages                                                         | Not current modularization targets.                                                                                                     |

## 5. Target Structure

Keep `pages/` as route entry points and use existing domain component folders. Introduce a feature folder only when it provides a real owner for a multi-view workflow. For example:

```text
src/
  pages/
    AgentBuilderPage.tsx          # workspace coordinator
    DataAssetsPage.tsx             # catalog/tab coordinator
    PatientRecordsRoleRoute.tsx    # role/identity dispatch
    ClinicianPatientRecordsPage.tsx
    PatientSelfRecordsPage.tsx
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

Before moving code:

1. Record baseline: `npm --prefix fhirweb-spa run build`, full `npm --prefix fhirweb-spa test -- --run`, and `npm --prefix fhirweb-spa run lint`. Record current failures; do not fold unrelated repairs into extraction commits.
2. Add missing page-level tests before extracting high-risk workflows. Priority: PatientRecords and clinical consult/note flows; then onboarding and core CRUD lifecycle cases.
3. Create a behavior map for routes, auth/role guards, local/session storage keys, request payloads, query tags, polling cancellation, and unsaved-navigation confirmation for the target slice.
4. Establish extraction rule: one behavior boundary per change, with source and test moves in the same change; run focused test/build before starting the next boundary.

### Phase 1 — Low-risk pilot: Data Assets

1. Keep `DataAssetsPage` as the owner of the Resource Catalog / Service Assets tabs, selected resource, filter, and return-to-detail handoff.
2. Extract the resource-catalog listing/definition presentation from the page into a `ResourceCatalogView` (the existing `ResourceDefinitionViews` can be reused rather than duplicated).
3. Treat `ConfiguredAssetsCatalog` as a separate Service Builder domain; do not move it wholesale as part of the pilot. Its own extraction should follow the Service Builder phases below.
4. Keep current route and `onViewResource` callback contract stable.
5. Validate page tests for tabs, detail selection, filter, keyboard navigation, and return-to-configured-asset behavior.

### Phase 2 — Agent Builder

1. Move pure helpers first: scenario seed-group derivation, lifecycle labels, score/display formatting, and persona role formatting. Retain exports until tests/imports migrate.
2. Extract `PersonaDrawer` and `SystemPromptWorkbench` as presentation components with explicit props/callbacks. Keep lifecycle mutations in the coordinator initially.
3. Extract authoring state into an authoring controller/hook: session create/resume, SSE turn streaming, model switching, phase updates, transcript handling, and read-only state. Move session list and transcript/composer into separate views.
4. Extract scenario editor presentation separately from evaluation lifecycle. Keep autosave/recovery storage, navigation guard, seed job state, eval submit/poll, and duplicate-submission protection under a clear evaluation owner.
5. Keep `PreviousEvalData` as a composed feature in the first pass; split it only after its seed, browsing, comparison, rerun, refine, and teardown behavior has characterization tests.
6. Extract platform-asset UI last; keep `TenantTerminologyPage` reuse intentional rather than duplicate its route UI.
7. Validate authorization, authoring streaming/resume, model switching, route Back/forward guard, draft restore/discard, scenario create/seed retry, eval duplicate prevention, polling, review transitions, and sandbox reuse.

### Phase 3 — Patient Records

1. **Split the route entry points first.** Keep `/patient/:id/records` stable and dispatch, after identity/role resolution, to `ClinicianPatientRecordsPage` or `PatientSelfRecordsPage`. Do not keep both role experiences as branches throughout one page.
2. Select the persona once at the page boundary: clinician → `clinician-digital-twin`; patient → `digital-twin`. Pass a typed persona/audience/channel configuration into shared conversation UI rather than rechecking role in individual tabs.
3. Keep the clinician page write-capable for currently authorized create/update and consultation actions. Keep patient record browsing read-only: omit mutation controls and guard mutation callbacks. Preserve separately authorized patient-owned upload/review actions; do not disable the whole page with a fieldset.
4. For a patient identity, resolve the patient reference from OIDC/SMART identity and verify route `:id` matches. Show loading/denied state while identity is unresolved or mismatched. Keep tenant/patient headers and routes stable; backend authorization remains authoritative.
5. Add role-specific characterization tests before extraction: visible tabs/actions, clinician writes and AI persona, patient read-only behavior and patient persona, upload/review permissions, navigation/return behavior, and identity scoping.
6. Extract neutral record data/views and pure tab/filter/sort/query helpers. Extract resource tabs incrementally while preserving expansion, pagination, and parent navigation. Keep clinician search/consultation navigation with the clinician page until its URL/tab/filter/scroll contract is covered.
7. Extract harmonizer upload/review separately, preserving polling/cancellation, ETags, duplicate/disposition decisions, and approve/revise/discard. Patient-owner review is additive to clinician review; backend authorization controls ownership. Confirm caller-ID and `submittedBy` UUID normalization before any client-side visibility optimization.
8. Preserve direct-mission context: clinician missions must send selected `context.patientId` and block when missing; patient missions use identity-locked patient context. Do not add a patient ID to sandbox `$submit`: eval runs use an isolated eval tenant and bypass the direct mission patient-identity gate.

| Page                            | Treatment                                                                                                                                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AgentBuilderPage.tsx`          | Priority A phased feature extraction.                                                                                                                                                                                            |
| `PatientRecordsPage.tsx`        | Priority A: split into clinician (`clinician-digital-twin`, authorized record writes) and patient (`digital-twin`, read-only records plus allowed owner-review flow) route pages, then extract shared neutral record primitives. |
| `ConsultNoteDetailPage.tsx`     | Priority A, add characterization tests, then split by note section/form/read behavior.                                                                                                                                           |
| `EncounterCrudPage.tsx`         | Priority A/B high-risk form extraction after tests.                                                                                                                                                                              |
| `ClinicalConsultPage.tsx`       | Priority B consultation-step extraction after tests.                                                                                                                                                                             |
| `DataAssetsPage.tsx`            | Priority B low-risk pilot for tab/list/detail presentation.                                                                                                                                                                      |
| `PatientQueuePage.tsx`          | Priority B pure stage/transition logic, then section presentation.                                                                                                                                                               |
| `PatientSearchPage.tsx`         | Priority B result mapper/presentation, preserve pagination flow.                                                                                                                                                                 |
| `ConfiguredAssetsCatalog.tsx`   | Priority B Service Builder catalog/detail controller.                                                                                                                                                                            |
| `ServiceChangeSetWorkspace.tsx` | Priority B review/change-set controller.                                                                                                                                                                                         |
| `ServiceOnboarding.tsx`         | Priority B onboarding session/stream views and owner.                                                                                                                                                                            |
| `WorkflowDefinitionEditor.tsx`  | Priority B editor model/validation/stage boundaries.                                                                                                                                                                             |
| `PreviousEvalData.tsx`          | Priority C, keep as Agent Builder composed feature initially.                                                                                                                                                                    |
| `PatientCrudPage.tsx`           | Add CRUD characterization tests, then assess lifecycle-only reuse.                                                                                                                                                               |
| `ObservationCrudPage.tsx`       | Add CRUD characterization tests, then assess lifecycle-only reuse.                                                                                                                                                               |
| `MedicationRequestCrudPage.tsx` | Add CRUD characterization tests, then assess lifecycle-only reuse.                                                                                                                                                               |
| `CarePlanCrudPage.tsx`          | Add CRUD characterization tests; currently relatively cohesive.                                                                                                                                                                  |
| `CareCoordinatorPage.tsx`       | Existing care-coordinator components form a useful boundary; refactor only with concrete behavior split.                                                                                                                         |
| `WorkflowApprovalsPage.tsx`     | Review existing page tests; extract only independent approval presentation/data workflow if needed.                                                                                                                              |
| `MissionHistoryPage.tsx`        | Assess with Care Coordinator workflow; no blanket split proposed.                                                                                                                                                                |
| `PatientPortalPage.tsx`         | Keep unless patient portal state/render responsibilities grow materially.                                                                                                                                                        |
| `TenantTerminologyPage.tsx`     | Keep as route-owned page; Agent Builder may compose a shared inner view later if reuse is needed.                                                                                                                                |
| `VisitRegistrationPage.tsx`     | Keep focused workflow; only share tested time/vital helpers.                                                                                                                                                                     |
| `PsaTriagePage.tsx`             | Keep focused workflow; only share tested time/vital helpers.                                                                                                                                                                     |
| `PatientPage.tsx`               | Keep as nested patient route shell.                                                                                                                                                                                              |
| `CarePlanPage.tsx`              | Keep resource route; share existing care-plan display components.                                                                                                                                                                |
| `ObservationPage.tsx`           | Keep resource route.                                                                                                                                                                                                             |
| `MedicationRequestPage.tsx`     | Keep resource route.                                                                                                                                                                                                             |
| `EncounterPage.tsx`             | Keep resource route; avoid mixing with Encounter CRUD extraction.                                                                                                                                                                |
| `WebhookManagementPage.tsx`     | No current extraction target.                                                                                                                                                                                                    |
| `EventMonitorPage.tsx`          | No current extraction target.                                                                                                                                                                                                    |
| `RoleSelectionPage.tsx`         | Keep as compact role-selection route.                                                                                                                                                                                            |
| `LoginPage.tsx`                 | Keep as compact auth route.                                                                                                                                                                                                      |
| `AuthCallbackPage.tsx`          | Keep as compact OIDC callback route.                                                                                                                                                                                             |
| `LaunchPage.tsx`                | Keep as compact SMART launch route.                                                                                                                                                                                              |
| `SilentRenewPage.tsx`           | Keep as compact OIDC support route.                                                                                                                                                                                              |
| `HomePage.tsx`                  | Keep as compact landing route.                                                                                                                                                                                                   |
| `InformationPage.tsx`           | Keep shared `kind`-based informational route.                                                                                                                                                                                    |
| `clinical/LabReportModal.tsx`   | Keep as a focused modal; despite its location under `pages/clinical`, it is not a route page.                                                                                                                                    |
| `NotFound.tsx`                  | Keep as compact fallback route.                                                                                                                                                                                                  |

---

**Assessment basis:** local source tree, current tests, `routes.tsx`, app bootstrap, and `package.json` scripts/dependencies. This is a proposed plan; no SPA source code was changed as part of this assessment.
