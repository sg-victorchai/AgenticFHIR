import { Encounter } from 'fhir/r5';

export type QueueStage =
  | 'awaiting-triage'
  | 'awaiting-clinician'
  | 'waiting-patient'
  | 'in-consultation'
  | 'awaiting-medication'
  | 'awaiting-billing'
  | 'completed'
  | 'cancelled';

const getLocId = (loc: any): string =>
  loc?.location?.identifier?.value ||
  (loc?.location?.reference
    ? ((loc.location.reference as string).split('/').pop() ?? '')
    : '') ||
  '';

const getCurrentLocation = (enc: Encounter): any => {
  const locs = (enc.location || []) as any[];
  const active = locs.find((location) => location.status === 'active');
  if (active) return active;
  for (let index = locs.length - 1; index >= 0; index--) {
    if (locs[index].status === 'planned') return locs[index];
  }
  return locs[locs.length - 1] ?? null;
};

export const classifyEncounter = (enc: Encounter): QueueStage => {
  if (enc.status === 'cancelled') return 'cancelled';

  const locations = (enc.location || []) as any[];
  if (locations.length > 0) {
    const location = getCurrentLocation(enc);
    if (location) {
      const id = getLocId(location);
      if (id === 'triage')
        return location.status === 'completed'
          ? 'awaiting-clinician'
          : 'awaiting-triage';
      if (id === 'waiting-room') return 'awaiting-clinician';
      if (id === 'in-consultation')
        return location.status === 'active'
          ? 'in-consultation'
          : 'waiting-patient';
      if (id === 'medication') return 'awaiting-medication';
      if (id === 'billing')
        return location.status === 'completed'
          ? 'completed'
          : 'awaiting-billing';
    }
  }

  if (['completed', 'finished', 'discharged'].includes(enc.status as string))
    return 'completed';
  return enc.status === 'in-progress'
    ? 'awaiting-clinician'
    : 'awaiting-triage';
};

const nowISO = () => new Date().toISOString();

export const applyCallPatient = (enc: Encounter): Encounter => {
  const locations = [...((enc.location || []) as any[])];
  const index = locations.reduceRight(
    (found, location, currentIndex) =>
      found === -1 &&
      getLocId(location) === 'waiting-room' &&
      location.status === 'active'
        ? currentIndex
        : found,
    -1,
  );
  if (index >= 0) {
    locations[index] = {
      ...locations[index],
      status: 'completed',
      period: { start: nowISO(), end: nowISO() },
    };
  }
  locations.push({
    location: { identifier: { value: 'in-consultation' } },
    status: 'planned',
  });
  return { ...enc, location: locations as any };
};

export const applyStartConsult = (enc: Encounter): Encounter => {
  const locations = [...((enc.location || []) as any[])];
  const index = locations.reduceRight(
    (found, location, currentIndex) =>
      found === -1 &&
      getLocId(location) === 'in-consultation' &&
      location.status === 'planned'
        ? currentIndex
        : found,
    -1,
  );
  if (index >= 0) {
    locations[index] = {
      ...locations[index],
      status: 'active',
      period: { start: nowISO() },
    };
  }
  return { ...enc, location: locations as any };
};

export const applyMedicationDispense = (enc: Encounter): Encounter => {
  const locations = [...((enc.location || []) as any[])];
  const index = locations.reduceRight(
    (found, location, currentIndex) =>
      found === -1 &&
      getLocId(location) === 'medication' &&
      location.status === 'planned'
        ? currentIndex
        : found,
    -1,
  );
  if (index >= 0) {
    locations[index] = {
      ...locations[index],
      status: 'completed',
      period: { start: nowISO(), end: nowISO() },
    };
  }
  locations.push({
    location: { identifier: { value: 'billing' } },
    status: 'planned',
  });
  return {
    ...enc,
    status: 'in-progress',
    location: locations as any,
  } as Encounter;
};

export const applyCollectPayment = (enc: Encounter): Encounter => {
  const locations = [...((enc.location || []) as any[])];
  const index = locations.reduceRight(
    (found, location, currentIndex) =>
      found === -1 &&
      getLocId(location) === 'billing' &&
      location.status === 'planned'
        ? currentIndex
        : found,
    -1,
  );
  if (index >= 0) {
    locations[index] = {
      ...locations[index],
      status: 'completed',
      period: { start: nowISO(), end: nowISO() },
    };
  }
  return {
    ...enc,
    status: 'completed',
    location: locations as any,
  } as Encounter;
};
