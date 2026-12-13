import React, { useEffect, useState } from 'react';
import type { useCreateResourceMutation } from '../../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import type { RecordedItem, TabId } from './metadata';
import { INVESTIGATION_CATEGORIES, LAB_CATEGORIES, RAD_CATEGORIES, nowFHIR } from './metadata';

interface Props {
  activeTab: TabId;
  patientId: string | undefined;
  patientName: string;
  encounterId: string | undefined;
  createResource: ReturnType<typeof useCreateResourceMutation>[0];
  setRadOrderItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
  setLabOrderItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
}

export function useOrdersStep({ activeTab, patientId, patientName, encounterId, createResource, setRadOrderItems, setLabOrderItems }: Props) {
  const [orderForm, setOrderForm] = useState({
    category: LAB_CATEGORIES[0].code,
    testName: '',
    priority: 'routine' as 'routine' | 'urgent' | 'stat',
    notes: '',
  });
  const [ordersError, setOrdersError] = useState('');

  // Reset category when switching between lab/rad steps
  useEffect(() => {
    if (activeTab === 'lab')
      setOrderForm((f) => ({ ...f, category: LAB_CATEGORIES[0].code }));
    if (activeTab === 'rad')
      setOrderForm((f) => ({ ...f, category: RAD_CATEGORIES[0].code }));
  }, [activeTab]);

  const handleSaveOrder = async () => {
    setOrdersError('');
    if (!orderForm.testName.trim()) {
      setOrdersError('Enter the test or investigation name.');
      return;
    }
    const cat = INVESTIGATION_CATEGORIES.find(
      (c) => c.code === orderForm.category,
    )!;
    const order = {
      resourceType: 'ServiceRequest' as const,
      status: 'active' as const,
      intent: 'order' as const,
      priority: orderForm.priority as any,
      category: [
        {
          coding: [
            {
              system: 'http://snomed.info/sct',
              code: cat.code,
              display: cat.display,
            },
          ],
          text: cat.display,
        },
      ],
      code: {
        concept: {
          text: orderForm.testName.trim(),
        },
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      authoredOn: nowFHIR(),
      ...(orderForm.notes ? { note: [{ text: orderForm.notes }] } : {}),
    };
    const result = await createResource({
      resourceType: 'ServiceRequest',
      resource: order as any,
    });
    if ('data' in result && result.data?.id) {
      const item = {
        id: result.data!.id!,
        display: orderForm.testName.trim(),
        note: `${cat.display} · ${orderForm.priority.toUpperCase()}`,
      };
      if (activeTab === 'rad') {
        setRadOrderItems((prev) => [...prev, item]);
      } else {
        setLabOrderItems((prev) => [...prev, item]);
      }
      setOrderForm((f) => ({ ...f, testName: '', notes: '' }));
    } else {
      setOrdersError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to place order. Please try again.',
      );
    }
  };

  // ── ASSESSMENT ────────────────────────────────────────────────────────────

  return { orderForm, setOrderForm, ordersError, handleSaveOrder };
}
