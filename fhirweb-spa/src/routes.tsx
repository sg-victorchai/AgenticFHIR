import React, { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from './store';
import { hasRealmRole } from './services/auth/oidc';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RoleSelectionPage = lazy(() => import('./pages/RoleSelectionPage'));
const PatientQueuePage = lazy(() => import('./pages/PatientQueuePage'));
const PatientPage = lazy(() => import('./pages/PatientPage'));
const PatientSearchPage = lazy(() => import('./pages/PatientSearchPage'));
const CarePlanPage = lazy(() => import('./pages/CarePlanPage'));
const ObservationPage = lazy(() => import('./pages/ObservationPage'));
const MedicationRequestPage = lazy(
  () => import('./pages/MedicationRequestPage'),
);
const EncounterPage = lazy(() => import('./pages/EncounterPage'));
const EventMonitorPage = lazy(() =>
  import('./pages/EventMonitorPage').then((module) => ({
    default: module.EventMonitorPage,
  })),
);
const WebhookManagementPage = lazy(() =>
  import('./pages/WebhookManagementPage').then((module) => ({
    default: module.WebhookManagementPage,
  })),
);
const VisitRegistrationPage = lazy(
  () => import('./pages/clinical/VisitRegistrationPage'),
);
const PsaTriagePage = lazy(() => import('./pages/clinical/PsaTriagePage'));
const ClinicalConsultPage = lazy(
  () => import('./pages/clinical/ClinicalConsultPage'),
);
const ConsultNoteDetailPage = lazy(
  () => import('./pages/clinical/ConsultNoteDetailPage'),
);
const PatientRecordsRoleRoute = lazy(
  () => import('./pages/PatientRecordsRoleRoute'),
);
const PatientPortalPage = lazy(() => import('./pages/PatientPortalPage'));
const CareCoordinatorPage = lazy(() => import('./pages/CareCoordinatorPage'));
const MissionHistoryPage = lazy(() => import('./pages/MissionHistoryPage'));
const CarePlanCrudPage = lazy(() => import('./pages/crud/CarePlanCrudPage'));
const ObservationCrudPage = lazy(
  () => import('./pages/crud/ObservationCrudPage'),
);
const MedicationRequestCrudPage = lazy(
  () => import('./pages/crud/MedicationRequestCrudPage'),
);
const EncounterCrudPage = lazy(() => import('./pages/crud/EncounterCrudPage'));
const PatientCrudPage = lazy(() => import('./pages/crud/PatientCrudPage'));
const NotFound = lazy(() => import('./pages/NotFound'));
const LaunchPage = lazy(() => import('./pages/LaunchPage'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage'));
const SilentRenewPage = lazy(() => import('./pages/SilentRenewPage'));
import RoleGuard from './components/common/RoleGuard';
import { isSMARTContext } from './services/fhir/smartClient';
const AgentBuilderPage = lazy(() => import('./pages/AgentBuilderPage'));
const InformationPage = lazy(() => import('./pages/InformationPage'));
const DataAssetsPage = lazy(() => import('./pages/DataAssetsPage'));
const WorkflowApprovalsPage = lazy(
  () => import('./pages/WorkflowApprovalsPage'),
);
import { useAssignedRoles } from './hooks/useAssignedRoles';

export const AgentBuilderRoute: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, token } = useSelector(
    (state: RootState) => state.auth,
  );
  return isAuthenticated && hasRealmRole(token, 'agentbuilder') ? (
    <>{children ?? <AgentBuilderPage />}</>
  ) : (
    <Navigate to="/" replace />
  );
};

export const DataAssetsRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, token } = useSelector(
    (state: RootState) => state.auth,
  );
  return isAuthenticated &&
    ['agentbuilder', 'tenant-admin', 'admin'].some((role) =>
      hasRealmRole(token, role),
    ) ? (
    <>{children}</>
  ) : (
    <Navigate to="/" replace />
  );
};

export const PatientRecordWriteRoute: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { roles, loading } = useAssignedRoles();
  if (loading) return <p role="status">Checking record write access…</p>;
  return roles.some((role) => ['clinician', 'psa'].includes(role)) ? (
    <>{children}</>
  ) : (
    <Navigate to="/queue" replace />
  );
};

const AppRoutes: React.FC = () => {
  const isAuthenticated = useSelector(
    (state: RootState) => state.auth.isAuthenticated,
  );
  const authLoading = useSelector((state: RootState) => state.auth.loading);
  // A live SMART on FHIR launch session is a separate identity from our
  // first-party OIDC login; treat it as authenticated for routing purposes.
  const allowUnauthenticated = isAuthenticated || isSMARTContext();

  return (
    <Routes>
      {/* Login page — public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/callback" element={<AuthCallbackPage />} />
      <Route path="/silent-renew" element={<SilentRenewPage />} />
      {/* SMART EHR launch entry point — public; the EHR redirects here before
          the user has a first-party OIDC session */}
      <Route path="/launch" element={<LaunchPage />} />

      {/* Redirect to login if not authenticated */}
      {!allowUnauthenticated && (
        <Route
          path="*"
          element={
            authLoading ? (
              <div className="flex min-h-[60vh] items-center justify-center text-gray-600">
                Checking sign-in…
              </div>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      )}

      {/* Protected routes */}
      {allowUnauthenticated && (
        <>
          {/* Landing — role selection */}
          <Route path="/" element={<RoleSelectionPage />} />

          {/* Shared */}
          <Route path="/queue" element={<PatientQueuePage />} />
          <Route
            path="/my-approvals"
            element={
              isAuthenticated ? (
                <WorkflowApprovalsPage />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/data-assets"
            element={
              <DataAssetsRoute>
                <DataAssetsPage />
              </DataAssetsRoute>
            }
          />
          <Route path="/agent-builder" element={<AgentBuilderRoute />} />
          <Route path="/about" element={<InformationPage kind="about" />} />
          <Route path="/privacy" element={<InformationPage kind="privacy" />} />
          <Route path="/terms" element={<InformationPage kind="terms" />} />
          <Route path="/contact" element={<InformationPage kind="contact" />} />
          <Route path="/webhooks" element={<WebhookManagementPage />} />
          <Route path="/events" element={<EventMonitorPage />} />
          <Route path="/patient-portal" element={<PatientPortalPage />} />

          {/* Care Coordinator-only routes */}
          <Route
            path="/care-coordinator/history"
            element={
              <RoleGuard allowed={['CARE_COORDINATOR']}>
                <MissionHistoryPage />
              </RoleGuard>
            }
          />
          <Route
            path="/care-coordinator"
            element={
              <RoleGuard allowed={['CARE_COORDINATOR']}>
                <CareCoordinatorPage />
              </RoleGuard>
            }
          />

          {/* PSA-only routes */}
          <Route
            path="/patients"
            element={
              <RoleGuard allowed={['psa']}>
                <PatientSearchPage />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/new"
            element={
              <RoleGuard allowed={['psa', 'patient']}>
                <PatientCrudPage />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/:id/details"
            element={
              <RoleGuard allowed={['psa']}>
                <PatientCrudPage />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/:id/visit/new"
            element={
              <RoleGuard allowed={['psa']}>
                <VisitRegistrationPage />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/:id/encounter/:encounterId/triage"
            element={
              <RoleGuard allowed={['psa']}>
                <PsaTriagePage />
              </RoleGuard>
            }
          />

          {/* Clinician-only routes */}
          <Route
            path="/patient/:id/records"
            element={
              <RoleGuard allowed={['clinician', 'patient']}>
                <PatientRecordsRoleRoute />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/:id/encounter/:encounterId/consult"
            element={
              <RoleGuard allowed={['clinician']}>
                <ClinicalConsultPage />
              </RoleGuard>
            }
          />
          <Route
            path="/patient/:id/encounter/:encounterId/notes"
            element={
              <RoleGuard allowed={['clinician']}>
                <ConsultNoteDetailPage />
              </RoleGuard>
            }
          />

          {/* Patient detail (nested) — accessible to both roles */}
          <Route path="/patient/:id" element={<PatientPage />}>
            <Route path="careplan" element={<CarePlanPage />} />
            <Route
              path="careplan/new"
              element={
                <PatientRecordWriteRoute>
                  <CarePlanCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route path="observation" element={<ObservationPage />} />
            <Route
              path="observation/new"
              element={
                <PatientRecordWriteRoute>
                  <ObservationCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route path="medication" element={<MedicationRequestPage />} />
            <Route
              path="medication/new"
              element={
                <PatientRecordWriteRoute>
                  <MedicationRequestCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route path="encounter" element={<EncounterPage />} />
            <Route
              path="encounter/new"
              element={
                <PatientRecordWriteRoute>
                  <EncounterCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="careplan/crud"
              element={
                <PatientRecordWriteRoute>
                  <CarePlanCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="careplan/crud/:resourceId"
              element={
                <PatientRecordWriteRoute>
                  <CarePlanCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="observation/crud"
              element={
                <PatientRecordWriteRoute>
                  <ObservationCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="observation/crud/:resourceId"
              element={
                <PatientRecordWriteRoute>
                  <ObservationCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="medication/crud"
              element={
                <PatientRecordWriteRoute>
                  <MedicationRequestCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="medication/crud/:resourceId"
              element={
                <PatientRecordWriteRoute>
                  <MedicationRequestCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="encounter/crud"
              element={
                <PatientRecordWriteRoute>
                  <EncounterCrudPage />
                </PatientRecordWriteRoute>
              }
            />
            <Route
              path="encounter/crud/:resourceId"
              element={
                <PatientRecordWriteRoute>
                  <EncounterCrudPage />
                </PatientRecordWriteRoute>
              }
            />
          </Route>

          {/* 404 — only show if authenticated */}
          <Route path="*" element={<NotFound />} />
        </>
      )}
    </Routes>
  );
};

export default AppRoutes;
