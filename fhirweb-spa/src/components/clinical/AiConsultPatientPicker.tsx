import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import type { Patient } from 'fhir/r5';
import {
  createFHIRClient,
  useSearchPatientsQuery,
} from '../../services/fhir/client';
import { RootState } from '../../store';
import { setRole } from '../../store/slices/uiSlice';
import { getOperationOutcomeMessage } from '../../utils/fhirError';
import {
  createRecentPatientScope,
  getRecentPatientIds,
} from '../../utils/recentPatients';

const patientDisplayName = (patient: Patient) => {
  const name = patient.name?.[0];
  return (
    name?.text ||
    [name?.given?.join(' '), name?.family].filter(Boolean).join(' ') ||
    'Unknown patient'
  );
};

export const AiConsultPatientPicker: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const recentPatientScope = createRecentPatientScope(userId);
  const [term, setTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [recentPatients, setRecentPatients] = useState<
    Array<Patient & { id: string }>
  >([]);
  const [recentPatientsScope, setRecentPatientsScope] = useState<string | null>(
    null,
  );
  const [isLoadingRecentPatients, setIsLoadingRecentPatients] = useState(false);
  const [mobileTop, setMobileTop] = useState<number | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    pointerY: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedTerm(term.trim()), 350);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) setMobileTop(null);
  }, [isOpen]);

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      window.innerWidth >= 640 ||
      event.button > 0 ||
      (event.target as HTMLElement).closest('button')
    ) {
      return;
    }

    const top = pickerRef.current?.getBoundingClientRect().top;
    dragStartRef.current = {
      pointerId: event.pointerId,
      pointerY: event.clientY,
      top: top ?? window.innerHeight / 3,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const dragStart = dragStartRef.current;
    if (!dragStart || dragStart.pointerId !== event.pointerId) return;

    const maxTop = Math.max(8, window.innerHeight - 160);
    setMobileTop(
      Math.max(
        8,
        Math.min(maxTop, dragStart.top + event.clientY - dragStart.pointerY),
      ),
    );
  };

  const handleDragEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current?.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  // Digits suggest an MRN/identifier; otherwise search by name.
  const searchParams: Record<string, string> = /\d/.test(debouncedTerm)
    ? { identifier: debouncedTerm }
    : { 'name:contains': debouncedTerm };
  const { data, isFetching, error } = useSearchPatientsQuery(searchParams, {
    skip: !isOpen || debouncedTerm.length < 2,
  });
  const results = (data?.entry ?? [])
    .map((entry) => entry.resource as Patient)
    .filter((patient) => patient?.id);

  useEffect(() => {
    if (!isOpen || debouncedTerm.length >= 2) {
      setRecentPatients([]);
      setRecentPatientsScope(null);
      setIsLoadingRecentPatients(false);
      return;
    }

    let active = true;
    const patientIds = getRecentPatientIds(recentPatientScope);
    setRecentPatients([]);
    setRecentPatientsScope(null);

    if (patientIds.length === 0) {
      setIsLoadingRecentPatients(false);
      setRecentPatientsScope(recentPatientScope);
      return () => {
        active = false;
      };
    }

    setIsLoadingRecentPatients(true);
    const loadRecentPatients = async () => {
      try {
        const client = await createFHIRClient();
        const patients = await Promise.all(
          patientIds.map(async (id) => {
            try {
              return (await client.read({
                resourceType: 'Patient',
                id,
              })) as Patient;
            } catch {
              return null;
            }
          }),
        );
        if (active) {
          setRecentPatients(
            patients.filter(
              (patient): patient is Patient & { id: string } =>
                typeof patient?.id === 'string' && patient.id.length > 0,
            ),
          );
          setRecentPatientsScope(recentPatientScope);
        }
      } catch {
        if (active) {
          setRecentPatients([]);
          setRecentPatientsScope(recentPatientScope);
        }
      } finally {
        if (active) setIsLoadingRecentPatients(false);
      }
    };

    void loadRecentPatients();
    return () => {
      active = false;
    };
  }, [isOpen, debouncedTerm, recentPatientScope]);

  if (!isOpen) return null;

  const openConsult = (patientId: string) => {
    dispatch(setRole('clinician'));
    onClose();
    navigate(`/patient/${patientId}/records?consult=1`);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/45 sm:p-4 sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-consult-picker-title"
      onClick={onClose}
    >
      <div
        ref={pickerRef}
        data-testid="ai-consult-picker-panel"
        className="absolute left-0 right-0 top-[33.333dvh] flex max-h-[calc(66.667dvh-0.75rem)] w-full max-w-lg flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:static sm:max-h-[85dvh] sm:rounded-xl"
        style={
          mobileTop === null
            ? undefined
            : {
                top: mobileTop,
                maxHeight: `calc(100dvh - ${mobileTop}px - 0.75rem)`,
              }
        }
        onClick={(event) => event.stopPropagation()}
      >
        <div
          data-testid="ai-consult-drag-handle"
          className="touch-none cursor-grab border-b border-gray-200 px-5 pb-4 pt-2 active:cursor-grabbing sm:cursor-default sm:pt-4"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="ai-consult-picker-title"
                className="text-base font-semibold text-gray-900"
              >
                Start AI Consult
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Choose a patient. Their records open with the AI Consult panel
                ready.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-2xl text-gray-500 hover:bg-gray-100"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        <div className="border-b border-gray-100 px-5 py-3">
          <input
            type="search"
            autoFocus
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search by patient name or MRN…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {debouncedTerm.length >= 2 ? (
            isFetching ? (
              <p className="px-3 py-4 text-sm text-gray-500">Searching…</p>
            ) : error ? (
              <p className="mx-3 my-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {getOperationOutcomeMessage(error) ||
                  'Unable to search patients.'}
              </p>
            ) : results.length === 0 ? (
              <p className="px-3 py-4 text-sm text-gray-500">
                No patients match “{debouncedTerm}”.
              </p>
            ) : (
              results.map((patient) => (
                <button
                  key={patient.id}
                  type="button"
                  onClick={() => openConsult(patient.id!)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-indigo-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">
                      {patientDisplayName(patient)}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {[
                        patient.identifier?.[0]?.value,
                        patient.gender,
                        patient.birthDate,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-indigo-600">
                    Consult →
                  </span>
                </button>
              ))
            )
          ) : isLoadingRecentPatients ||
            recentPatientsScope !== recentPatientScope ? (
            <p className="px-3 py-4 text-sm text-gray-500">
              Loading recent patients…
            </p>
          ) : recentPatients.length > 0 ? (
            <>
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                Recent patients
              </p>
              {recentPatients.map((patient) => (
                <button
                  key={patient.id}
                  type="button"
                  onClick={() => openConsult(patient.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-indigo-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">
                      {patientDisplayName(patient)}
                    </span>
                    {patient.identifier?.[0]?.value && (
                      <span className="block text-xs text-gray-500">
                        {patient.identifier[0].value}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-indigo-600">
                    Consult →
                  </span>
                </button>
              ))}
            </>
          ) : (
            <p className="px-3 py-4 text-sm text-gray-500">
              Type at least 2 characters to search. Patients you open will
              appear here for quick access.
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default AiConsultPatientPicker;
