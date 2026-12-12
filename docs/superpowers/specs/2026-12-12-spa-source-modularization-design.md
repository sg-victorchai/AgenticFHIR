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

### 4.1 Priority A: establish clear page/feature boundaries

| Current surface                            | Approx. size | Current responsibility cluster                                                                                                                  | Proposed direction                                                                                                                                                                         |
| ------------------------------------------ | -----------: | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pages/PatientRecordsPage.tsx`             |        7,783 | Resource tabs, FHIR queries, pagination/filtering, semantic search, imported document upload/polling/review, AI conversation, care-plan detail  | Keep as route coordinator. Extract record tab views, search/navigation orchestration, and harmonizer import/review feature incrementally. Preserve patient route state and query behavior. |
| `pages/AgentBuilderPage.tsx`               |        4,508 | Marketplace, persona drawer/lifecycle, authoring sessions/SSE, scenario authoring, seed/evaluation workflows, platform assets, navigation guard | Keep as route/workspace coordinator. Extract leaf views first, then authoring and evaluation workflow owners. Preserve route/navigation guard and cross-flow lifecycle transitions.        |
| `pages/clinical/ConsultNoteDetailPage.tsx` |        4,294 | Note section forms, observation/vital mapping, persistence and detail rendering                                                                 | Split pure section metadata and distinct form/read views; protect FHIR resource shape and date/time conversion. Add page-level tests first.                                                |
| `pages/crud/EncounterCrudPage.tsx`         |        2,831 | Encounter form, reference lookups, normalization, nested updates and save/delete                                                                | Extract reference-data hooks and cohesive form sections; do not rewrite nested update semantics in the same step.                                                                          |
| `pages/clinical/ClinicalConsultPage.tsx`   |        2,169 | Six-step consultation, encounter completion, observation/note creation, clinical state                                                          | Split steps into owned components/hooks; keep the consultation coordinator responsible for step transitions and completion.                                                                |

### 4.2 Priority B: feature controllers that should be modularized with their parent flows

| Current surface                                   | Approx. size | Proposed boundary                                                                                                                                                                                                            |
| ------------------------------------------------- | -----------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `components/common/ConfiguredAssetsCatalog.tsx`   |        1,955 | Catalog/detail controller currently routes among detail, rules, triggers, sessions, onboarding, change sets, and drafts. Separate catalog and service-detail views; keep selection/return navigation explicit in the parent. |
| `components/common/ServiceChangeSetWorkspace.tsx` |        2,019 | Change-set list/detail, review/promotion, session association, discard/dirty navigation guard. Separate data/actions from overview/resources/review sections without creating one mega-hook.                                 |
| `components/common/ServiceOnboarding.tsx`         |        1,801 | Session history, start/resume, streaming, transcript, phase navigation, cancellation and composer. Extract transcript/progress pure logic first, then session/stream controller and views.                                   |
| `components/common/WorkflowDefinitionEditor.tsx`  |        2,035 | Workflow model editing, stage/transition UI, validation, serialization/save/read-back and dirty state. Extract pure model/validation and stage/transition views first. Existing tests provide useful characterization.       |
| `components/clinician/PreviousEvalData.tsx`       |        1,716 | Seed history, eval runs, patient/resource browsing, HITL comparison/reruns, prompt refinement, teardown                                                                                                                      | Keep as a feature view initially. It is already an Agent Builder leaf, but is a future modularization target of its own.                   |
| `components/common/AgentResponseFormatter.tsx`    |        1,324 | Markdown/internal-tool cleanup and response presentation                                                                                                                                                                     | Extract parser/normalizer pure functions separately from React rendering, with transcript fixtures.                                        |
| `components/modals/AgentConversationModal.tsx`    |        1,320 | Agent mission request, SSE/polling, voice input, HITL, response rendering                                                                                                                                                    | Separate mission/session controller from speech and response presentation only after behavior tests cover auth, patient context, and HITL. |
| `components/common/SandboxTestsPanel.tsx`         |        1,156 | Sandbox test runs, list/result state, run lifecycle and rendering                                                                                                                                                            | Separate test-case/run state from test evidence presentation; preserve sandbox headers and cancellation/status behavior.                   |
| `components/common/EventTriggerManager.tsx`       |        1,099 | Trigger CRUD/preview and data-source selection                                                                                                                                                                               | Extract trigger editor and preview result view; leave API calls in its service.                                                            |
| `components/common/BusinessRuleManager.tsx`       |          895 | Rule CRUD/validation and authoring flow                                                                                                                                                                                      | Separate rule editor/form from list/detail state; preserve validation and sandbox contracts.                                               |

### 4.3 Priority C: page-level cleanup when touched or after A/B boundaries stabilize

| Page family             | Current pages                                                                                                                                                                                                                                               | Recommendation                                                                                                                                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queue/search            | `PatientQueuePage.tsx` (~1,188), `PatientSearchPage.tsx` (~741)                                                                                                                                                                                             | Extract/test pure encounter classification and transitions; extract patient result mapping and reusable result presentation. Keep request/pagination orchestration in page/hook. Queue location priority and fallback behavior must remain identical.                                              |
| Clinical intake         | `clinical/VisitRegistrationPage.tsx` (~315), `clinical/PsaTriagePage.tsx` (~402)                                                                                                                                                                            | These are moderate and focused. Extract only genuinely shared validated time/vital helpers, after round-trip tests. Keep registration and triage as separate workflow pages.                                                                                                                       |
| CRUD                    | `crud/PatientCrudPage.tsx` (~1,239), `crud/ObservationCrudPage.tsx` (~883), `crud/MedicationRequestCrudPage.tsx` (~767), `crud/CarePlanCrudPage.tsx` (~453)                                                                                                 | Add page tests, then share small lifecycle pieces only if behavior matches. Keep resource schemas, field normalization, and mutations resource-specific.                                                                                                                                           |
| Feature dashboards      | `CareCoordinatorPage.tsx` (~1,180), `WorkflowApprovalsPage.tsx` (~646), `MissionHistoryPage.tsx` (~504), `PatientPortalPage.tsx` (~322)                                                                                                                     | Assess after PatientRecords and Agent Builder. CareCoordinator already has `components/care-coordinator/`; avoid moving its established mission UI without a specific boundary.                                                                                                                    |
| Catalog/resource detail | `DataAssetsPage.tsx` (~563), `EncounterPage.tsx` (~475), `ObservationPage.tsx` (~378), `MedicationRequestPage.tsx` (~315), `CarePlanPage.tsx` (~276), `PatientPage.tsx` (~210)                                                                              | Prefer the existing composed service/resource views. `DataAssetsPage` is a good low-risk pilot: its detail/catalog are already in separate children and its main remaining concern is cross-tab state handoff. Smaller resource pages are already cohesive; do not refactor solely for uniformity. |
| Other operational pages | `TenantTerminologyPage.tsx` (~407), `WebhookManagementPage.tsx` (~394), `EventMonitorPage.tsx` (~248)                                                                                                                                                       | Keep unless a specific duplicated responsibility emerges. Use focused subviews only if the page’s actual workflow grows.                                                                                                                                                                           |
| Small route surfaces    | `RoleSelectionPage.tsx` (~295), `LoginPage.tsx` (~172), `HomePage.tsx` (~117), `AuthCallbackPage.tsx` (~106), `LaunchPage.tsx` (~59), `NotFound.tsx` (~32), `SilentRenewPage.tsx` (~14), `InformationPage.tsx` (~196), `clinical/LabReportModal.tsx` (~313) | Not current modularization targets. They are comparatively cohesive or already share a parameterized route component.                                                                                                                                                                              |

Sizes are a snapshot of the current branch and are prioritization evidence, not targets or acceptance criteria.

## 5. Target Structure

Use an incremental, hybrid structure. Preserve `pages/` as route entry points and the existing domain component folders. For a workflow that spans multiple subviews and has a genuine state owner, add a feature folder, for example:

```text
src/
  pages/
    AgentBuilderPage.tsx          # route/workspace composition
    DataAssetsPage.tsx            # route/tab coordinator
    PatientRecordsPage.tsx        # patient route coordinator
  features/
    agent-builder/
      workspace/                  # list/detail orchestration and selectors
      authoring/                  # session, transcript, model and stream flow
      personas/                   # detail drawer and lifecycle presentation
      evaluations/                # scenario, seed, eval-run orchestration
    patient-records/
      records/                    # resource tab views and pure selectors
      search/                     # semantic/FHIR search navigation
      harmonizer/                 # document upload, polling and review flow
    service-builder/
      catalog/                    # catalog/detail controllers and view models
      onboarding/                 # session/stream flow
      change-sets/                # set list, overview, review and actions
    clinical-workflow/
      consultation/               # consultation-specific components/hooks
      notes/                      # note-specific components and form state
```

This is a destination for extracted workflow ownership, not a requirement to migrate all existing `components/` files. Keep highly reusable primitives in `components/common/`; keep one-domain components in the existing domain folders until a feature boundary is justified.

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

1. **Split the route entry points first.** Keep `/patient/:id/records` stable, but have its role guard render separate `ClinicianPatientRecordsPage` and `PatientSelfRecordsPage` entry components. Do not have a single 7.8k-line page decide both role experiences throughout its render tree. The route wrapper owns role dispatch; each page owns its role-specific actions and navigation.
2. Before moving role branches, add characterization tests for clinician and patient behavior: visible tabs/actions, upload/review permissions, AI actions, current route/return behavior, and identity-scoped record access.
3. Extract shared, role-neutral record data and presentation behind a focused `PatientRecordsWorkspace` or smaller `features/patient-records/shared` components. Share only common resource display, loading/error/empty states, and verified tab primitives. Keep clinician AI consult/search/navigation and patient self-service/owner-review actions in their respective page compositions rather than passing a broad `role` flag deep through shared components.
4. Extract pure tab IDs, sort/filter rules, FHIR-to-view-model conversion, and query parameter construction. Keep existing exports temporarily if tests or other pages import helpers.
5. Extract resource-tab views one at a time. Keep shared expansion, sorting, pagination, and parent navigation explicit.
6. Move harmonizer import/review into an independently tested feature: upload, job polling/cancellation, `$review` loading, ETag updates, duplicate resolution, disposition, approve/revise/discard, and error state. Keep patient-owner review available only for the job owner, with backend authorization authoritative; clinician review behavior must remain intact.
7. Keep semantic search and route selection coordinated at the clinician page boundary until exact URL/tab/filter/scroll behavior is covered.
8. For the patient page, derive/verify the patient identity from authenticated SMART/OIDC identity and enforce that the route `:id` cannot be used to browse another patient. Preserve tenant/patient headers and patient-owner review behavior; do not rely solely on a client-selected UI role for access control.

**Suggested route composition:**

```tsx
<Route
  path="/patient/:id/records"
  element={
    <RoleGuard allowed={['clinician', 'patient']}>
      <PatientRecordsRoleRoute />
    </RoleGuard>
  }
/>
```

`PatientRecordsRoleRoute` should choose a distinct clinician or patient page from the authenticated/validated role context. It should not alter the URL or the existing nested patient routes. If identity/role is still resolving, render a loading state instead of mounting either page with an ambiguous policy.

### Phase 4 — Service Builder and workflow editors

1. Extract pure change-set selectors/view models and test status/scope/title fallbacks.
2. Separate `ServiceChangeSetWorkspace` list, overview, resources, and review views. Keep ETag-based mutations, readiness checks, promotion/review transitions, dirty-workflow navigation guards, and session association in the coordinator or a focused controller.
3. Split `ServiceOnboarding` transcript formatting/progress derivation first, then session list, transcript, composer and stream/session lifecycle. Preserve cancellation and stale-response cleanup.
4. Split `ConfiguredAssetsCatalog` catalog/detail rendering and workflow assignment from view navigation. Keep callback/navigation boundaries explicit across catalog, onboarding and change-set views.
5. Refactor `WorkflowDefinitionEditor` by extracting pure model normalization/validation/serialization, followed by stage and transition editors. Retain save/read-back checks and dirty-state semantics.
6. Use existing `ConfiguredAssetsCatalog`, `ServiceChangeSetWorkspace`, and `WorkflowDefinitionEditor` tests as regression suites, adding focused cases for any moved behavior not already covered.

### Phase 5 — Clinical workflow and CRUD

1. Extract/test pure encounter-stage classification and transition payload builders from `PatientQueuePage`. Preserve active/planned location priority over status fallback and the different desktop/mobile actions.
2. Extract/test patient search mapping and shared patient result presentation from `PatientSearchPage`. Preserve initial-query vs pagination-mutation behavior.
3. Add page tests to registration, triage, consult, note-detail, and CRUD routes before extraction. Cover FHIR resource shape, role-specific route behavior, error/empty/loading states, and create/update/delete.
4. Treat `ConsultNoteDetailPage`, `ClinicalConsultPage`, and `EncounterCrudPage` as high-risk distinct refactors. Extract leaf sections/pure calculations before orchestration; preserve FHIR writes, timezone behavior, encounter completion, and nested update semantics.
5. Share only proven generic CRUD lifecycle controls; do not generalize resource field schemas or mutation semantics to make file lengths uniform.
6. Leave small and cohesive pages alone unless a concrete duplication or maintenance issue is demonstrated.

## 7. Testing and Acceptance Criteria

For each extraction:

1. Add/adjust focused tests for the extracted module and retain page-level tests for wiring and observable behavior.
2. Run the narrowest relevant test files before proceeding to another extraction.
3. Run full frontend tests and `npm --prefix fhirweb-spa run build`; run lint and compare against a recorded baseline.
4. For route changes, verify direct navigation, role guard, redirect path, SMART launch, and `/smartapp` basename.
5. For async workflows, test pending/error/success, cancellation/unmount, stale response, and retry behavior.
6. For API-bound flows, assert URL, method, headers, body, ETag, and tenant/patient scope remain byte/semantically equivalent unless a separately approved behavior change is intended.

The modularization is acceptable when:

- Route behavior and user-visible flows remain unchanged for pure extraction commits.
- Extracted views have narrow typed inputs and callbacks, and state has an explicit owner.
- No page begins importing another page to reuse its UI.
- Feature services remain the transport boundary; no duplicate endpoint implementations are created.
- High-risk behavior has targeted tests, and moved tests no longer rely on accidental page-file exports.
- No broad formatting or unrelated behavior changes are mixed into extraction commits.

## 8. Risks and Mitigations

| Risk                                                                  | Mitigation                                                                                                                        |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Moving render and state together changes loading/empty/error ordering | Extract presentation first with the existing state passed in; test all states before moving state ownership.                      |
| PatientRecords navigation highlights wrong tab or loses query filters | Characterize query shape, sort/filter reset, pagination lookup, expansion, and scroll sequencing before moving search navigation. |
| Patient records or sandbox requests lose patient/tenant headers       | Assert exact service request headers and bodies in focused tests; preserve current client and service APIs.                       |
| Agent Builder loses unsaved draft recovery or browser Back semantics  | Keep storage keys/history guard in the workflow owner and test cancelled navigation, confirmed discard, and unmount cleanup.      |
| Session transcript, SSE, polling, or job responses update stale views | Preserve abort/run-ID guards; test stale completion and cancellation during extraction.                                           |
| Review/promotion loses ETags, scope, or status transitions            | Keep action orchestration together until each transition has test coverage.                                                       |
| “Shared” CRUD abstractions accidentally erase resource-specific rules | Share only lifecycle primitives; keep schema/normalization and mutation implementation per resource.                              |
| New folder structure creates churn without clearer ownership          | Add folders only when a cohesive workflow spans enough modules to justify an owner.                                               |

## 9. Explicit Non-Goals

- No application code is changed by this design document.
- No broad rename of `components`, `pages`, `services`, or existing domain folders.
- No route URL or auth/role-policy redesign.
- No React Query/RTK Query migration or new global state framework.
- No FHIR API/schema/payload changes.
- No visual redesign or product-copy changes.
- No attempt to reduce every page below a line-count threshold.

## 10. Page Inventory

Observed page files and current treatment. Sizes in §4 are a snapshot; this inventory classifies scope, not a mandate to split each file.

| Page                            | Treatment                                                                                                |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `AgentBuilderPage.tsx`          | Priority A phased feature extraction.                                                                    |
| `PatientRecordsPage.tsx`        | Priority A: split into clinician and patient route pages, then extract shared record primitives.         |
| `ConsultNoteDetailPage.tsx`     | Priority A, add characterization tests, then split by note section/form/read behavior.                   |
| `EncounterCrudPage.tsx`         | Priority A/B high-risk form extraction after tests.                                                      |
| `ClinicalConsultPage.tsx`       | Priority B consultation-step extraction after tests.                                                     |
| `DataAssetsPage.tsx`            | Priority B low-risk pilot for tab/list/detail presentation.                                              |
| `PatientQueuePage.tsx`          | Priority B pure stage/transition logic, then section presentation.                                       |
| `PatientSearchPage.tsx`         | Priority B result mapper/presentation, preserve pagination flow.                                         |
| `ConfiguredAssetsCatalog.tsx`   | Priority B Service Builder catalog/detail controller.                                                    |
| `ServiceChangeSetWorkspace.tsx` | Priority B review/change-set controller.                                                                 |
| `ServiceOnboarding.tsx`         | Priority B onboarding session/stream views and owner.                                                    |
| `WorkflowDefinitionEditor.tsx`  | Priority B editor model/validation/stage boundaries.                                                     |
| `PreviousEvalData.tsx`          | Priority C, keep as Agent Builder composed feature initially.                                            |
| `PatientCrudPage.tsx`           | Add CRUD characterization tests, then assess lifecycle-only reuse.                                       |
| `ObservationCrudPage.tsx`       | Add CRUD characterization tests, then assess lifecycle-only reuse.                                       |
| `MedicationRequestCrudPage.tsx` | Add CRUD characterization tests, then assess lifecycle-only reuse.                                       |
| `CarePlanCrudPage.tsx`          | Add CRUD characterization tests; currently relatively cohesive.                                          |
| `CareCoordinatorPage.tsx`       | Existing care-coordinator components form a useful boundary; refactor only with concrete behavior split. |
| `WorkflowApprovalsPage.tsx`     | Review existing page tests; extract only independent approval presentation/data workflow if needed.      |
| `MissionHistoryPage.tsx`        | Assess with Care Coordinator workflow; no blanket split proposed.                                        |
| `PatientPortalPage.tsx`         | Keep unless patient portal state/render responsibilities grow materially.                                |
| `TenantTerminologyPage.tsx`     | Keep as route-owned page; Agent Builder may compose a shared inner view later if reuse is needed.        |
| `VisitRegistrationPage.tsx`     | Keep focused workflow; only share tested time/vital helpers.                                             |
| `PsaTriagePage.tsx`             | Keep focused workflow; only share tested time/vital helpers.                                             |
| `PatientPage.tsx`               | Keep as nested patient route shell.                                                                      |
| `CarePlanPage.tsx`              | Keep resource route; share existing care-plan display components.                                        |
| `ObservationPage.tsx`           | Keep resource route.                                                                                     |
| `MedicationRequestPage.tsx`     | Keep resource route.                                                                                     |
| `EncounterPage.tsx`             | Keep resource route; avoid mixing with Encounter CRUD extraction.                                        |
| `WebhookManagementPage.tsx`     | No current extraction target.                                                                            |
| `EventMonitorPage.tsx`          | No current extraction target.                                                                            |
| `RoleSelectionPage.tsx`         | Keep as compact role-selection route.                                                                    |
| `LoginPage.tsx`                 | Keep as compact auth route.                                                                              |
| `AuthCallbackPage.tsx`          | Keep as compact OIDC callback route.                                                                     |
| `LaunchPage.tsx`                | Keep as compact SMART launch route.                                                                      |
| `SilentRenewPage.tsx`           | Keep as compact OIDC support route.                                                                      |
| `HomePage.tsx`                  | Keep as compact landing route.                                                                           |
| `InformationPage.tsx`           | Keep shared `kind`-based informational route.                                                            |
| `clinical/LabReportModal.tsx`   | Keep as a focused modal; despite its location under `pages/clinical`, it is not a route page.            |
| `NotFound.tsx`                  | Keep as compact fallback route.                                                                          |

---

**Assessment basis:** local source tree, current tests, `routes.tsx`, app bootstrap, and `package.json` scripts/dependencies. This is a proposed plan; no SPA source code was changed as part of this assessment.
