import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AgencySettingsRecord,
  AuditLogRecord,
  CustomerRecord,
  QuarterCode,
  ServiceRequestRecord,
  ServiceStatus,
  ServiceType,
  TaxRecord,
  UserProfile,
  VehicleRecord,
} from '../types/rto';
import {
  getCurrentFinancialYear,
  getDefaultQuarterInDate,
  getTodayISO,
  normalizeVehicleNumber,
  QUARTER_LABELS,
} from '../utils/rtoDates';

export const BOOTSTRAP_ADMIN_EMAIL = 'aruljothiautoconsulting@gmail.com';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function logAdminAction(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  const logId = makeSafeId('log');
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: params.action.slice(0, 60),
      entityType: params.entityType.slice(0, 40),
      entityId: params.entityId.slice(0, 128),
      summary: params.summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureUserProfile(
  firebaseUser: User,
  preferredName?: string
): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const isBootstrapAdmin =
    email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;

  const userRef = doc(db, 'users', uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let isAdminDoc = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    isAdminDoc = adminSnap.exists();
  } catch {
    isAdminDoc = false;
  }

  // Link any pre-created customer profile matching verified email
  if (!isBootstrapAdmin && !isAdminDoc && email && firebaseUser.emailVerified) {
    try {
      const custQ = query(
        collection(db, 'customers'),
        where('email', '==', email),
        limit(5)
      );
      const custSnap = await getDocs(custQ);
      for (const cDoc of custSnap.docs) {
        const cData = cDoc.data();
        if (!cData.linkedUid) {
          await updateDoc(doc(db, 'customers', cDoc.id), {
            linkedUid: uid,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // Safe fallback if customer record isn't created yet
    }
  }

  if (userSnap.exists()) {
    const data = userSnap.data() as UserProfile;
    if (isBootstrapAdmin && data.role !== 'admin') {
      try {
        await updateDoc(userRef, {
          role: 'admin',
          canEditOwn: true,
          updatedAt: serverTimestamp(),
        });
        return { ...data, role: 'admin', canEditOwn: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    }
    return data;
  }

  const displayName =
    preferredName?.trim() ||
    firebaseUser.displayName?.trim() ||
    (email ? email.split('@')[0] : 'User');
  const username = (email.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 40);

  const newProfile: UserProfile = {
    uid,
    email,
    name: displayName.slice(0, 100),
    phone: firebaseUser.phoneNumber || '',
    username: username || 'user',
    role: isBootstrapAdmin || isAdminDoc ? 'admin' : 'customer',
    canEditOwn: isBootstrapAdmin || isAdminDoc,
    status: 'active',
  };

  try {
    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }

  return newProfile;
}

export async function updateOwnProfile(
  uid: string,
  payload: { name: string; phone: string; username: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: payload.name.trim().slice(0, 100),
      phone: payload.phone.trim().slice(0, 20),
      username: payload.username.trim().slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------
export async function fetchAllVehicles(): Promise<VehicleRecord[]> {
  try {
    const q = query(
      collection(db, 'vehicles'),
      orderBy('vehicleNumber', 'asc'),
      limit(2500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehicleRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vehicles');
  }
}

export async function fetchCustomerVehicles(
  uid: string,
  email: string
): Promise<VehicleRecord[]> {
  const normalizedEmail = email.trim().toLowerCase();
  const map = new Map<string, VehicleRecord>();

  try {
    const qByUid = query(
      collection(db, 'vehicles'),
      where('customerUid', '==', uid),
      limit(200)
    );
    const snapUid = await getDocs(qByUid);
    snapUid.docs.forEach((d) =>
      map.set(d.id, { id: d.id, ...(d.data() as Omit<VehicleRecord, 'id'>) })
    );

    if (normalizedEmail) {
      const qByEmail = query(
        collection(db, 'vehicles'),
        where('customerEmail', '==', normalizedEmail),
        limit(200)
      );
      const snapEmail = await getDocs(qByEmail);
      snapEmail.docs.forEach((d) =>
        map.set(d.id, { id: d.id, ...(d.data() as Omit<VehicleRecord, 'id'>) })
      );
    }

    return Array.from(map.values()).sort((a, b) =>
      a.vehicleNumber.localeCompare(b.vehicleNumber)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vehicles');
  }
}

export async function createVehicle(
  input: Omit<VehicleRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email: string }
): Promise<VehicleRecord> {
  const normalizedNumber = normalizeVehicleNumber(input.vehicleNumber);
  if (normalizedNumber.length < 4) {
    throw new Error('Vehicle Number must be at least 4 alphanumeric characters.');
  }

  const vehicleId = makeSafeId('veh');
  const vehicleRef = doc(db, 'vehicles', vehicleId);
  const numberIndexRef = doc(db, 'vehicle_numbers', normalizedNumber);
  const ledgerRef = doc(db, 'vehicle_ledgers', vehicleId);

  const payload = {
    vehicleNumber: normalizedNumber,
    ownerName: input.ownerName.trim(),
    phoneNumber: input.phoneNumber.trim(),
    customerId: input.customerId.trim(),
    customerUid: input.customerUid.trim(),
    customerEmail: input.customerEmail.trim().toLowerCase(),
    vehicleType: input.vehicleType.trim() || 'Goods Carrier',
    fcDate: input.fcDate.trim(),
    insuranceDate: input.insuranceDate.trim(),
    permitDate: input.permitDate.trim(),
    nationalPermitDate: input.nationalPermitDate.trim(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const existingNumberSnap = await tx.get(numberIndexRef);
      if (existingNumberSnap.exists()) {
        throw new Error(`DUPLICATE_VEHICLE:${normalizedNumber}`);
      }
      tx.set(vehicleRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(numberIndexRef, {
        vehicleId,
        vehicleNumber: normalizedNumber,
        createdAt: serverTimestamp(),
      });
      tx.set(ledgerRef, {
        vehicleId,
        vehicleNumber: normalizedNumber,
        taxIds: [],
        serviceRequestIds: [],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_VEHICLE:')) {
      throw new Error(`Vehicle number ${normalizedNumber} already exists in the system.`);
    }
    handleFirestoreError(error, OperationType.CREATE, `vehicles/${vehicleId}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'CREATE_VEHICLE',
    entityType: 'vehicle',
    entityId: vehicleId,
    summary: `Added vehicle ${normalizedNumber} for ${payload.ownerName}`,
  });

  return { id: vehicleId, ...payload };
}

export async function updateVehicle(
  vehicleId: string,
  previousNumber: string,
  input: Omit<VehicleRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email: string },
  isAdminActor: boolean
): Promise<void> {
  const normalizedNumber = normalizeVehicleNumber(input.vehicleNumber);
  const prevNorm = normalizeVehicleNumber(previousNumber);
  const vehicleRef = doc(db, 'vehicles', vehicleId);

  try {
    if (!isAdminActor) {
      await updateDoc(vehicleRef, {
        ownerName: input.ownerName.trim(),
        phoneNumber: input.phoneNumber.trim(),
        vehicleType: input.vehicleType.trim() || 'Goods Carrier',
        fcDate: input.fcDate.trim(),
        insuranceDate: input.insuranceDate.trim(),
        permitDate: input.permitDate.trim(),
        nationalPermitDate: input.nationalPermitDate.trim(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await runTransaction(db, async (tx) => {
      const ledgerRef = doc(db, 'vehicle_ledgers', vehicleId);
      const ledgerSnap = await tx.get(ledgerRef);

      if (normalizedNumber !== prevNorm) {
        const newNumRef = doc(db, 'vehicle_numbers', normalizedNumber);
        const oldNumRef = doc(db, 'vehicle_numbers', prevNorm);
        const newSnap = await tx.get(newNumRef);
        if (newSnap.exists()) {
          throw new Error(`DUPLICATE_VEHICLE:${normalizedNumber}`);
        }
        tx.delete(oldNumRef);
        tx.set(newNumRef, {
          vehicleId,
          vehicleNumber: normalizedNumber,
          createdAt: serverTimestamp(),
        });
        if (ledgerSnap.exists()) {
          tx.update(ledgerRef, {
            vehicleNumber: normalizedNumber,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(vehicleRef, {
        vehicleNumber: normalizedNumber,
        ownerName: input.ownerName.trim(),
        phoneNumber: input.phoneNumber.trim(),
        customerId: input.customerId.trim(),
        customerUid: input.customerUid.trim(),
        customerEmail: input.customerEmail.trim().toLowerCase(),
        vehicleType: input.vehicleType.trim() || 'Goods Carrier',
        fcDate: input.fcDate.trim(),
        insuranceDate: input.insuranceDate.trim(),
        permitDate: input.permitDate.trim(),
        nationalPermitDate: input.nationalPermitDate.trim(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_VEHICLE:')) {
      throw new Error(`Vehicle number ${normalizedNumber} already exists in the system.`);
    }
    handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicleId}`);
  }

  if (isAdminActor) {
    await logAdminAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'UPDATE_VEHICLE',
      entityType: 'vehicle',
      entityId: vehicleId,
      summary: `Updated vehicle ${normalizedNumber}`,
    });
  }
}

export async function deleteVehicle(
  vehicle: VehicleRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const norm = normalizeVehicleNumber(vehicle.vehicleNumber);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'vehicles', vehicle.id));
    batch.delete(doc(db, 'vehicle_numbers', norm));
    batch.delete(doc(db, 'vehicle_ledgers', vehicle.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicle.id}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'DELETE_VEHICLE',
    entityType: 'vehicle',
    entityId: vehicle.id,
    summary: `Deleted vehicle ${norm} (${vehicle.ownerName})`,
  });
}

export interface BulkVehicleImportInput {
  vehicleNumber: string;
  ownerName: string;
  phoneNumber: string;
  customerId?: string;
  customerUid?: string;
  customerEmail?: string;
  vehicleType?: string;
  fcDate?: string;
  insuranceDate?: string;
  permitDate?: string;
  nationalPermitDate?: string;
}

export async function importFleetVehiclesBatch(
  entries: BulkVehicleImportInput[],
  existingVehicles: VehicleRecord[],
  actor: { uid: string; email: string },
  sourceSummary = 'Bulk fleet import'
): Promise<{ addedCount: number; skippedCount: number }> {
  const existingSet = new Set(
    existingVehicles.map((v) => normalizeVehicleNumber(v.vehicleNumber))
  );
  const seenInBatch = new Set<string>();
  const candidates: Array<{
    normNumber: string;
    ownerName: string;
    phoneNumber: string;
    customerId: string;
    customerUid: string;
    customerEmail: string;
    vehicleType: string;
    fcDate: string;
    insuranceDate: string;
    permitDate: string;
    nationalPermitDate: string;
  }> = [];

  let skippedCount = 0;

  for (const item of entries) {
    const normNumber = normalizeVehicleNumber(item.vehicleNumber);
    const ownerName = item.ownerName.trim().slice(0, 100);
    const phoneNumber = item.phoneNumber.trim().slice(0, 20);
    if (
      normNumber.length < 4 ||
      normNumber.length > 20 ||
      !/^[A-Z0-9\-]+$/.test(normNumber) ||
      !ownerName ||
      phoneNumber.length < 7
    ) {
      skippedCount++;
      continue;
    }
    if (existingSet.has(normNumber) || seenInBatch.has(normNumber)) {
      skippedCount++;
      continue;
    }
    seenInBatch.add(normNumber);
    candidates.push({
      normNumber,
      ownerName,
      phoneNumber,
      customerId: (item.customerId || '').trim().slice(0, 128),
      customerUid: (item.customerUid || '').trim().slice(0, 128),
      customerEmail: (item.customerEmail || '').trim().toLowerCase().slice(0, 150),
      vehicleType: (item.vehicleType || 'Goods Carrier').trim().slice(0, 60) || 'Goods Carrier',
      fcDate: (item.fcDate || '').trim().slice(0, 10),
      insuranceDate: (item.insuranceDate || '').trim().slice(0, 10),
      permitDate: (item.permitDate || '').trim().slice(0, 10),
      nationalPermitDate: (item.nationalPermitDate || '').trim().slice(0, 10),
    });
  }

  if (candidates.length === 0) {
    return { addedCount: 0, skippedCount };
  }

  // Verify against vehicle_numbers index docs in parallel chunks to stay idempotent
  const toInsert: typeof candidates = [];
  const CHECK_CHUNK = 100;
  for (let i = 0; i < candidates.length; i += CHECK_CHUNK) {
    const slice = candidates.slice(i, i + CHECK_CHUNK);
    const snaps = await Promise.all(
      slice.map((c) => getDoc(doc(db, 'vehicle_numbers', c.normNumber)))
    );
    slice.forEach((c, idx) => {
      if (snaps[idx].exists()) {
        skippedCount++;
      } else {
        toInsert.push(c);
      }
    });
  }

  if (toInsert.length === 0) {
    return { addedCount: 0, skippedCount };
  }

  // Commit 3 documents per vehicle (vehicles, vehicle_numbers, vehicle_ledgers) -> 120 vehicles = 360 ops (< 500 batch limit)
  const WRITE_CHUNK = 120;
  let addedCount = 0;
  const nowStamp = Date.now();

  for (let i = 0; i < toInsert.length; i += WRITE_CHUNK) {
    const slice = toInsert.slice(i, i + WRITE_CHUNK);
    const batch = writeBatch(db);

    slice.forEach((c, localIdx) => {
      const rand = Math.random().toString(36).slice(2, 7);
      const vehicleId = `veh_${nowStamp}_${i + localIdx}_${rand}`;
      batch.set(doc(db, 'vehicles', vehicleId), {
        vehicleNumber: c.normNumber,
        ownerName: c.ownerName,
        phoneNumber: c.phoneNumber,
        customerId: c.customerId,
        customerUid: c.customerUid,
        customerEmail: c.customerEmail,
        vehicleType: c.vehicleType,
        fcDate: c.fcDate,
        insuranceDate: c.insuranceDate,
        permitDate: c.permitDate,
        nationalPermitDate: c.nationalPermitDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'vehicle_numbers', c.normNumber), {
        vehicleId,
        vehicleNumber: c.normNumber,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'vehicle_ledgers', vehicleId), {
        vehicleId,
        vehicleNumber: c.normNumber,
        taxIds: [],
        serviceRequestIds: [],
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
      addedCount += slice.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'vehicles_bulk_import');
    }
  }

  if (addedCount > 0) {
    await logAdminAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'BULK_IMPORT_VEHICLES',
      entityType: 'vehicle',
      entityId: 'bulk_batch',
      summary: `${sourceSummary}: added ${addedCount} vehicle(s), skipped ${skippedCount}`,
    });
  }

  return { addedCount, skippedCount };
}

// ---------------------------------------------------------------------------
// Tax Records
// ---------------------------------------------------------------------------
export async function fetchAllTaxRecords(): Promise<TaxRecord[]> {
  try {
    const q = query(collection(db, 'tax_records'), limit(1500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaxRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tax_records');
  }
}

export async function fetchCustomerTaxRecords(
  uid: string,
  email: string
): Promise<TaxRecord[]> {
  const normalizedEmail = email.trim().toLowerCase();
  const map = new Map<string, TaxRecord>();

  try {
    const qUid = query(
      collection(db, 'tax_records'),
      where('customerUid', '==', uid),
      limit(500)
    );
    const snapUid = await getDocs(qUid);
    snapUid.docs.forEach((d) =>
      map.set(d.id, { id: d.id, ...(d.data() as Omit<TaxRecord, 'id'>) })
    );

    if (normalizedEmail) {
      const qEmail = query(
        collection(db, 'tax_records'),
        where('customerEmail', '==', normalizedEmail),
        limit(500)
      );
      const snapEmail = await getDocs(qEmail);
      snapEmail.docs.forEach((d) =>
        map.set(d.id, { id: d.id, ...(d.data() as Omit<TaxRecord, 'id'>) })
      );
    }

    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tax_records');
  }
}

export interface CreateTaxEntryInput {
  vehicle: VehicleRecord;
  financialYear: string;
  quarter: QuarterCode;
  taxAmount: number;
  gtAmount: number;
  inDate: string;
  paidDate: string;
}

export async function createTaxRecordsBatch(
  entries: CreateTaxEntryInput[],
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const ids: string[] = [];
    const addedByVehicle = new Map<string, { vehicleNumber: string; ids: string[] }>();

    for (const entry of entries) {
      const taxId = makeSafeId('tax');
      ids.push(taxId);
      const paidDate = entry.paidDate.trim();
      batch.set(doc(db, 'tax_records', taxId), {
        vehicleId: entry.vehicle.id,
        vehicleNumber: entry.vehicle.vehicleNumber,
        customerUid: entry.vehicle.customerUid || '',
        customerEmail: entry.vehicle.customerEmail || '',
        financialYear: entry.financialYear,
        quarter: entry.quarter,
        taxTypeLabel: QUARTER_LABELS[entry.quarter],
        taxAmount: Number(Number(entry.taxAmount).toFixed(2)),
        gtAmount: Number(Number(entry.gtAmount).toFixed(2)),
        inDate: entry.inDate.trim(),
        paidDate,
        paymentStatus: paidDate ? 'Paid' : 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const bucket = addedByVehicle.get(entry.vehicle.id) || {
        vehicleNumber: entry.vehicle.vehicleNumber,
        ids: [],
      };
      bucket.ids.push(taxId);
      addedByVehicle.set(entry.vehicle.id, bucket);
    }

    const vehicleEntries = Array.from(addedByVehicle.entries());
    const ledgerSnaps = await Promise.all(
      vehicleEntries.map(([vId]) => getDoc(doc(db, 'vehicle_ledgers', vId)))
    );

    vehicleEntries.forEach(([vId, info], idx) => {
      const snap = ledgerSnaps[idx];
      const ledgerRef = doc(db, 'vehicle_ledgers', vId);
      if (snap.exists()) {
        const existingTaxIds = Array.isArray(snap.data().taxIds)
          ? (snap.data().taxIds as string[])
          : [];
        const merged = Array.from(new Set([...existingTaxIds, ...info.ids])).slice(
          0,
          100
        );
        batch.update(ledgerRef, {
          taxIds: merged,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ledgerRef, {
          vehicleId: vId,
          vehicleNumber: info.vehicleNumber,
          taxIds: info.ids.slice(0, 100),
          serviceRequestIds: [],
          updatedAt: serverTimestamp(),
        });
      }
    });

    await batch.commit();

    await logAdminAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'CREATE_TAX',
      entityType: 'tax_record',
      entityId: ids[0] || 'batch',
      summary: `Created ${entries.length} tax record(s) for ${entries[0]?.vehicle.vehicleNumber} (${entries[0]?.financialYear})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'tax_records');
  }
}

export async function updateTaxRecord(
  taxId: string,
  payload: {
    financialYear: string;
    quarter: QuarterCode;
    taxAmount: number;
    gtAmount: number;
    inDate: string;
    paidDate: string;
  },
  vehicleNumber: string,
  actor: { uid: string; email: string }
): Promise<void> {
  const paidDate = payload.paidDate.trim();
  try {
    await updateDoc(doc(db, 'tax_records', taxId), {
      financialYear: payload.financialYear,
      quarter: payload.quarter,
      taxTypeLabel: QUARTER_LABELS[payload.quarter],
      taxAmount: Number(Number(payload.taxAmount).toFixed(2)),
      gtAmount: Number(Number(payload.gtAmount).toFixed(2)),
      inDate: payload.inDate.trim(),
      paidDate,
      paymentStatus: paidDate ? 'Paid' : 'Pending',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tax_records/${taxId}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'UPDATE_TAX',
    entityType: 'tax_record',
    entityId: taxId,
    summary: `Updated ${payload.quarter} (${payload.financialYear}) tax for ${vehicleNumber}`,
  });
}

export async function deleteTaxRecord(
  tax: TaxRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tax_records', tax.id));
    const ledgerRef = doc(db, 'vehicle_ledgers', tax.vehicleId);
    const ledgerSnap = await getDoc(ledgerRef);
    if (ledgerSnap.exists()) {
      const current = Array.isArray(ledgerSnap.data().taxIds)
        ? (ledgerSnap.data().taxIds as string[])
        : [];
      const next = current.filter((id) => id !== tax.id);
      if (next.length !== current.length) {
        await updateDoc(ledgerRef, {
          taxIds: next,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tax_records/${tax.id}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'DELETE_TAX',
    entityType: 'tax_record',
    entityId: tax.id,
    summary: `Deleted ${tax.quarter} (${tax.financialYear}) tax for ${tax.vehicleNumber}`,
  });
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------
export async function fetchAllCustomers(): Promise<CustomerRecord[]> {
  try {
    const q = query(collection(db, 'customers'), orderBy('name', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers');
  }
}

export async function createCustomer(
  input: Omit<CustomerRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email: string }
): Promise<CustomerRecord> {
  const customerId = makeSafeId('cust');
  const payload = {
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim().toLowerCase(),
    username: input.username.trim().toLowerCase(),
    linkedUid: input.linkedUid.trim(),
    address: input.address.trim(),
    canEditRecords: Boolean(input.canEditRecords),
  };
  try {
    await setDoc(doc(db, 'customers', customerId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${customerId}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'CREATE_CUSTOMER',
    entityType: 'customer',
    entityId: customerId,
    summary: `Registered customer ${payload.name} (${payload.phone})`,
  });

  return { id: customerId, ...payload };
}

export async function updateCustomer(
  customerId: string,
  input: Omit<CustomerRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; email: string }
): Promise<void> {
  const payload = {
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim().toLowerCase(),
    username: input.username.trim().toLowerCase(),
    linkedUid: input.linkedUid.trim(),
    address: input.address.trim(),
    canEditRecords: Boolean(input.canEditRecords),
  };
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    if (payload.linkedUid) {
      const userDoc = await getDoc(doc(db, 'users', payload.linkedUid));
      if (userDoc.exists()) {
        await updateDoc(doc(db, 'users', payload.linkedUid), {
          canEditOwn: payload.canEditRecords,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${customerId}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'UPDATE_CUSTOMER',
    entityType: 'customer',
    entityId: customerId,
    summary: `Updated customer ${payload.name}`,
  });
}

export async function deleteCustomer(
  customer: CustomerRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customers', customer.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${customer.id}`);
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'DELETE_CUSTOMER',
    entityType: 'customer',
    entityId: customer.id,
    summary: `Deleted customer ${customer.name}`,
  });
}

// ---------------------------------------------------------------------------
// Service Requests
// ---------------------------------------------------------------------------
export async function fetchAllServiceRequests(): Promise<ServiceRequestRecord[]> {
  try {
    const q = query(
      collection(db, 'service_requests'),
      orderBy('requestDate', 'desc'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ServiceRequestRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'service_requests');
  }
}

export async function fetchCustomerServiceRequests(
  uid: string
): Promise<ServiceRequestRecord[]> {
  try {
    const q = query(
      collection(db, 'service_requests'),
      where('customerUid', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ServiceRequestRecord, 'id'>),
      }))
      .sort((a, b) => b.requestDate.localeCompare(a.requestDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'service_requests');
  }
}

export async function createServiceRequest(input: {
  customerId: string;
  customerUid: string;
  customerName: string;
  vehicle: VehicleRecord;
  serviceType: ServiceType;
  description: string;
  requestDate: string;
  contactNumber: string;
}): Promise<ServiceRequestRecord> {
  const reqId = makeSafeId('req');
  const payload: Omit<ServiceRequestRecord, 'id' | 'createdAt' | 'updatedAt'> = {
    customerId: input.customerId,
    customerUid: input.customerUid,
    customerName: input.customerName.trim().slice(0, 100),
    vehicleId: input.vehicle.id,
    vehicleNumber: input.vehicle.vehicleNumber,
    serviceType: input.serviceType,
    description: input.description.trim().slice(0, 1000),
    requestDate: input.requestDate,
    contactNumber: input.contactNumber.trim().slice(0, 20),
    status: 'Pending',
    adminNotes: '',
  };

  try {
    await setDoc(doc(db, 'service_requests', reqId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      const storageKey = `aj_veh_reqs_${input.vehicle.id}`;
      const raw = window.localStorage.getItem(storageKey);
      const saved: string[] = raw ? JSON.parse(raw) : [];
      if (!saved.includes(reqId)) {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify([...saved, reqId].slice(-50))
        );
      }
    } catch {
      // Ignore storage fallback errors
    }

    try {
      const ledgerRef = doc(db, 'vehicle_ledgers', input.vehicle.id);
      const ledgerSnap = await getDoc(ledgerRef);
      if (ledgerSnap.exists()) {
        const existingReqs = Array.isArray(ledgerSnap.data().serviceRequestIds)
          ? (ledgerSnap.data().serviceRequestIds as string[])
          : [];
        if (!existingReqs.includes(reqId) && existingReqs.length < 100) {
          await updateDoc(ledgerRef, {
            serviceRequestIds: [...existingReqs, reqId],
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // Admin syncMissingVehicleLedgers will reconcile if ledger doc wasn't initialized yet
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `service_requests/${reqId}`);
  }

  return { id: reqId, ...payload };
}

export async function updateServiceRequestStatus(
  request: ServiceRequestRecord,
  status: ServiceStatus,
  adminNotes: string,
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'service_requests', request.id), {
      status,
      adminNotes: adminNotes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `service_requests/${request.id}`
    );
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'UPDATE_SERVICE_REQUEST',
    entityType: 'service_request',
    entityId: request.id,
    summary: `Marked ${request.serviceType} for ${request.vehicleNumber} as ${status}`,
  });
}

// ---------------------------------------------------------------------------
// Audit Logs & Agency Settings
// ---------------------------------------------------------------------------
export async function fetchAuditLogs(): Promise<AuditLogRecord[]> {
  try {
    const q = query(
      collection(db, 'audit_logs'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLogRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export const DEFAULT_SETTINGS: AgencySettingsRecord = {
  businessName: 'ARUL JOTHI AUTO CONSULTING',
  subtitle: 'RTO SERVICES & VEHICLE MANAGEMENT',
  defaultFinancialYear: getCurrentFinancialYear(),
  expiryWarningDays: 30,
  officePhone: '+91 98422 00108',
  officeEmail: BOOTSTRAP_ADMIN_EMAIL,
  officeAddress: 'RTO Office Road, Coimbatore, Tamil Nadu',
};

export async function fetchAgencySettings(): Promise<AgencySettingsRecord> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'agency'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return snap.data() as AgencySettingsRecord;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveAgencySettings(
  settings: AgencySettingsRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'agency'), {
      businessName: settings.businessName.trim(),
      subtitle: settings.subtitle.trim(),
      defaultFinancialYear: settings.defaultFinancialYear,
      expiryWarningDays: Number(settings.expiryWarningDays) || 30,
      officePhone: settings.officePhone.trim(),
      officeEmail: settings.officeEmail.trim(),
      officeAddress: settings.officeAddress.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/agency');
  }

  await logAdminAction({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'UPDATE_SETTINGS',
    entityType: 'settings',
    entityId: 'agency',
    summary: `Updated agency settings (FY ${settings.defaultFinancialYear})`,
  });
}

// ---------------------------------------------------------------------------
// Optional Realistic Demo Data Seeder (Triggered explicitly by Admin)
// ---------------------------------------------------------------------------
function offsetDateISO(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function seedDemoRtoData(actor: {
  uid: string;
  email: string;
}): Promise<{ vehiclesAdded: number; taxAdded: number }> {
  const fy = getCurrentFinancialYear();
  const demoCustomers = [
    {
      id: 'cust_demo_murugan',
      name: 'Murugan Transport Logistics',
      phone: '9842211201',
      email: 'murugan.logistics@example.com',
      username: 'muruganfleet',
      address: '14 Avinashi Road, Peelamedu, Coimbatore',
      canEditRecords: false,
    },
    {
      id: 'cust_demo_kaveri',
      name: 'Kaveri Travels & Fleet',
      phone: '9842211202',
      email: 'kaveri.travels@example.com',
      username: 'kaveritravels',
      address: '82 Mettupalayam Road, RS Puram, Coimbatore',
      canEditRecords: false,
    },
    {
      id: 'cust_demo_selvam',
      name: 'Selvam Earthmovers',
      phone: '9842211203',
      email: 'selvam.movers@example.com',
      username: 'selvammovers',
      address: '45 Pollachi Main Road, Sundarapuram, Coimbatore',
      canEditRecords: false,
    },
  ];

  const demoVehicles = [
    {
      id: 'veh_demo_1',
      vehicleNumber: 'TN38CR4501',
      ownerName: 'Murugan Transport Logistics',
      phoneNumber: '9842211201',
      customerId: 'cust_demo_murugan',
      customerUid: '',
      customerEmail: 'murugan.logistics@example.com',
      vehicleType: 'Truck',
      fcDate: offsetDateISO(0), // Due Today
      insuranceDate: offsetDateISO(18), // Within 30 days
      permitDate: offsetDateISO(120),
      nationalPermitDate: offsetDateISO(6), // Within 7 days
    },
    {
      id: 'veh_demo_2',
      vehicleNumber: 'TN38BZ8824',
      ownerName: 'Murugan Transport Logistics',
      phoneNumber: '9842211201',
      customerId: 'cust_demo_murugan',
      customerUid: '',
      customerEmail: 'murugan.logistics@example.com',
      vehicleType: 'Goods Carrier',
      fcDate: offsetDateISO(1), // Tomorrow / 1 day before
      insuranceDate: offsetDateISO(-4), // Expired
      permitDate: offsetDateISO(24), // Within 30 days
      nationalPermitDate: offsetDateISO(210),
    },
    {
      id: 'veh_demo_3',
      vehicleNumber: 'TN37DJ1905',
      ownerName: 'Kaveri Travels & Fleet',
      phoneNumber: '9842211202',
      customerId: 'cust_demo_kaveri',
      customerUid: '',
      customerEmail: 'kaveri.travels@example.com',
      vehicleType: 'Bus',
      fcDate: offsetDateISO(5), // Within 7 days
      insuranceDate: offsetDateISO(1), // Tomorrow
      permitDate: offsetDateISO(0), // Due Today
      nationalPermitDate: offsetDateISO(95),
    },
    {
      id: 'veh_demo_4',
      vehicleNumber: 'TN66AK7732',
      ownerName: 'Kaveri Travels & Fleet',
      phoneNumber: '9842211202',
      customerId: 'cust_demo_kaveri',
      customerUid: '',
      customerEmail: 'kaveri.travels@example.com',
      vehicleType: 'Cab / Taxi',
      fcDate: offsetDateISO(25), // Within 30 days
      insuranceDate: offsetDateISO(64),
      permitDate: offsetDateISO(140),
      nationalPermitDate: '',
    },
    {
      id: 'veh_demo_5',
      vehicleNumber: 'TN99ET3120',
      ownerName: 'Selvam Earthmovers',
      phoneNumber: '9842211203',
      customerId: 'cust_demo_selvam',
      customerUid: '',
      customerEmail: 'selvam.movers@example.com',
      vehicleType: 'Tractor / Trailer',
      fcDate: offsetDateISO(88),
      insuranceDate: offsetDateISO(4), // Within 7 days
      permitDate: offsetDateISO(15), // Within 30 days
      nationalPermitDate: offsetDateISO(-2), // Expired
    },
  ];

  const demoTaxes: Array<{
    id: string;
    vehicle: (typeof demoVehicles)[number];
    quarter: QuarterCode;
    taxAmount: number;
    gtAmount: number;
    paidDate: string;
  }> = [
    { id: 'tax_demo_1', vehicle: demoVehicles[0], quarter: 'Q1', taxAmount: 14500, gtAmount: 1200, paidDate: getDefaultQuarterInDate(fy, 'Q1') },
    { id: 'tax_demo_2', vehicle: demoVehicles[0], quarter: 'Q2', taxAmount: 14500, gtAmount: 1200, paidDate: getDefaultQuarterInDate(fy, 'Q2') },
    { id: 'tax_demo_3', vehicle: demoVehicles[0], quarter: 'Q3', taxAmount: 14500, gtAmount: 1200, paidDate: '' },
    { id: 'tax_demo_4', vehicle: demoVehicles[1], quarter: 'Q1', taxAmount: 9800, gtAmount: 850, paidDate: getDefaultQuarterInDate(fy, 'Q1') },
    { id: 'tax_demo_5', vehicle: demoVehicles[2], quarter: 'Q2', taxAmount: 22400, gtAmount: 1800, paidDate: getDefaultQuarterInDate(fy, 'Q2') },
    { id: 'tax_demo_6', vehicle: demoVehicles[2], quarter: 'Q3', taxAmount: 22400, gtAmount: 1800, paidDate: getTodayISO() },
    { id: 'tax_demo_7', vehicle: demoVehicles[3], quarter: 'Q4', taxAmount: 5400, gtAmount: 450, paidDate: '' },
    { id: 'tax_demo_8', vehicle: demoVehicles[4], quarter: 'Q1', taxAmount: 11200, gtAmount: 900, paidDate: getDefaultQuarterInDate(fy, 'Q1') },
  ];

  const [custSnaps, vehSnaps, numSnaps, ledgerSnaps, taxSnaps] = await Promise.all([
    Promise.all(demoCustomers.map((c) => getDoc(doc(db, 'customers', c.id)))),
    Promise.all(demoVehicles.map((v) => getDoc(doc(db, 'vehicles', v.id)))),
    Promise.all(
      demoVehicles.map((v) => getDoc(doc(db, 'vehicle_numbers', v.vehicleNumber)))
    ),
    Promise.all(demoVehicles.map((v) => getDoc(doc(db, 'vehicle_ledgers', v.id)))),
    Promise.all(demoTaxes.map((t) => getDoc(doc(db, 'tax_records', t.id)))),
  ]);

  const masterBatch = writeBatch(db);
  let masterOps = 0;
  let vehiclesAdded = 0;
  const availableVehicleIds = new Set<string>();

  demoCustomers.forEach((c, idx) => {
    if (!custSnaps[idx].exists()) {
      masterBatch.set(doc(db, 'customers', c.id), {
        name: c.name,
        phone: c.phone,
        email: c.email,
        username: c.username,
        linkedUid: '',
        address: c.address,
        canEditRecords: c.canEditRecords,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      masterOps++;
    }
  });

  demoVehicles.forEach((v, idx) => {
    const vehExists = vehSnaps[idx].exists();
    const numExists = numSnaps[idx].exists();
    const ledgerExists = ledgerSnaps[idx].exists();

    if (vehExists) {
      availableVehicleIds.add(v.id);
      if (!ledgerExists) {
        masterBatch.set(doc(db, 'vehicle_ledgers', v.id), {
          vehicleId: v.id,
          vehicleNumber: v.vehicleNumber,
          taxIds: [],
          serviceRequestIds: [],
          updatedAt: serverTimestamp(),
        });
        masterOps++;
      }
      return;
    }

    if (!numExists) {
      masterBatch.set(doc(db, 'vehicles', v.id), {
        vehicleNumber: v.vehicleNumber,
        ownerName: v.ownerName,
        phoneNumber: v.phoneNumber,
        customerId: v.customerId,
        customerUid: v.customerUid,
        customerEmail: v.customerEmail,
        vehicleType: v.vehicleType,
        fcDate: v.fcDate,
        insuranceDate: v.insuranceDate,
        permitDate: v.permitDate,
        nationalPermitDate: v.nationalPermitDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      masterBatch.set(doc(db, 'vehicle_numbers', v.vehicleNumber), {
        vehicleId: v.id,
        vehicleNumber: v.vehicleNumber,
        createdAt: serverTimestamp(),
      });
      masterBatch.set(doc(db, 'vehicle_ledgers', v.id), {
        vehicleId: v.id,
        vehicleNumber: v.vehicleNumber,
        taxIds: [],
        serviceRequestIds: [],
        updatedAt: serverTimestamp(),
      });
      masterOps += 3;
      vehiclesAdded++;
      availableVehicleIds.add(v.id);
    }
  });

  if (masterOps > 0) {
    try {
      await masterBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'vehicles');
    }
  }

  const taxBatch = writeBatch(db);
  let taxAdded = 0;
  const taxIdsByVehicle = new Map<string, string[]>();

  demoTaxes.forEach((t, idx) => {
    if (!availableVehicleIds.has(t.vehicle.id)) return;
    const list = taxIdsByVehicle.get(t.vehicle.id) || [];
    list.push(t.id);
    taxIdsByVehicle.set(t.vehicle.id, list);

    if (taxSnaps[idx]?.exists()) return;

    taxBatch.set(doc(db, 'tax_records', t.id), {
      vehicleId: t.vehicle.id,
      vehicleNumber: t.vehicle.vehicleNumber,
      customerUid: '',
      customerEmail: t.vehicle.customerEmail,
      financialYear: fy,
      quarter: t.quarter,
      taxTypeLabel: QUARTER_LABELS[t.quarter],
      taxAmount: t.taxAmount,
      gtAmount: t.gtAmount,
      inDate: getDefaultQuarterInDate(fy, t.quarter),
      paidDate: t.paidDate,
      paymentStatus: t.paidDate ? 'Paid' : 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    taxAdded++;
  });

  demoVehicles.forEach((v, idx) => {
    if (!availableVehicleIds.has(v.id)) return;
    const targetTaxIds = taxIdsByVehicle.get(v.id) || [];
    const existingLedger = ledgerSnaps[idx];
    const currentTaxIds = existingLedger.exists()
      ? (existingLedger.data().taxIds as string[] | undefined) || []
      : [];
    const mergedTaxIds = Array.from(new Set([...currentTaxIds, ...targetTaxIds])).slice(
      0,
      100
    );
    if (
      taxAdded > 0 ||
      !existingLedger.exists() ||
      mergedTaxIds.length !== currentTaxIds.length
    ) {
      taxBatch.update(doc(db, 'vehicle_ledgers', v.id), {
        taxIds: mergedTaxIds,
        updatedAt: serverTimestamp(),
      });
    }
  });

  if (taxAdded > 0) {
    try {
      await taxBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'tax_records');
    }
  }

  if (vehiclesAdded > 0 || taxAdded > 0) {
    await logAdminAction({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'SEED_DEMO_DATA',
      entityType: 'system',
      entityId: 'demo',
      summary: `Loaded ${vehiclesAdded} sample vehicles and ${taxAdded} quarterly tax records`,
    });
  }

  return { vehiclesAdded, taxAdded };
}

// ---------------------------------------------------------------------------
// Customer Vehicle-Number Portal Login & Sync Helpers
// ---------------------------------------------------------------------------
export async function loginCustomerByVehicleNumber(
  rawVehicleNumber: string
): Promise<VehicleRecord> {
  const normalized = normalizeVehicleNumber(rawVehicleNumber);
  if (normalized.length < 4 || !/^[A-Z0-9\-]+$/.test(normalized)) {
    throw new Error(
      'Enter a valid vehicle registration number (e.g. TN38CR4501).'
    );
  }

  const numRef = doc(db, 'vehicle_numbers', normalized);
  let numSnap;
  try {
    numSnap = await getDoc(numRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `vehicle_numbers/${normalized}`);
  }

  if (!numSnap.exists()) {
    throw new Error(
      `Vehicle number ${normalized} is not registered in our RTO database. Contact Sundararajan M (7373531010) for assistance.`
    );
  }

  const vehicleId = String(numSnap.data().vehicleId || '');
  if (!vehicleId) {
    throw new Error(`Vehicle index for ${normalized} is incomplete.`);
  }

  let vehSnap;
  try {
    vehSnap = await getDoc(doc(db, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `vehicles/${vehicleId}`);
  }

  if (!vehSnap.exists()) {
    throw new Error(`Vehicle record for ${normalized} could not be found.`);
  }

  return {
    id: vehSnap.id,
    ...(vehSnap.data() as Omit<VehicleRecord, 'id'>),
  };
}

export async function fetchVehiclePortalData(vehicleId: string): Promise<{
  vehicles: VehicleRecord[];
  taxes: TaxRecord[];
  serviceRequests: ServiceRequestRecord[];
}> {
  let vehSnap;
  try {
    vehSnap = await getDoc(doc(db, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `vehicles/${vehicleId}`);
  }

  if (!vehSnap.exists()) {
    return { vehicles: [], taxes: [], serviceRequests: [] };
  }

  const vehicle: VehicleRecord = {
    id: vehSnap.id,
    ...(vehSnap.data() as Omit<VehicleRecord, 'id'>),
  };

  let taxIds: string[] = [];
  let serviceRequestIds: string[] = [];

  try {
    const ledgerSnap = await getDoc(doc(db, 'vehicle_ledgers', vehicleId));
    if (ledgerSnap.exists()) {
      const data = ledgerSnap.data();
      if (Array.isArray(data.taxIds)) {
        taxIds = data.taxIds.filter((x): x is string => typeof x === 'string');
      }
      if (Array.isArray(data.serviceRequestIds)) {
        serviceRequestIds = data.serviceRequestIds.filter(
          (x): x is string => typeof x === 'string'
        );
      }
    }
  } catch {
    // Fallback if ledger doc isn't created yet
  }

  try {
    const rawLocal = window.localStorage.getItem(`aj_veh_reqs_${vehicleId}`);
    if (rawLocal) {
      const parsed = JSON.parse(rawLocal);
      if (Array.isArray(parsed)) {
        serviceRequestIds = Array.from(
          new Set([
            ...serviceRequestIds,
            ...parsed.filter((x): x is string => typeof x === 'string'),
          ])
        );
      }
    }
  } catch {
    // Ignore storage read failures
  }

  const [taxSnaps, reqSnaps] = await Promise.all([
    Promise.all(
      taxIds.slice(0, 100).map((id) =>
        getDoc(doc(db, 'tax_records', id)).catch(() => null)
      )
    ),
    Promise.all(
      serviceRequestIds.slice(0, 100).map((id) =>
        getDoc(doc(db, 'service_requests', id)).catch(() => null)
      )
    ),
  ]);

  const taxes: TaxRecord[] = [];
  taxSnaps.forEach((snap) => {
    if (snap && snap.exists()) {
      taxes.push({ id: snap.id, ...(snap.data() as Omit<TaxRecord, 'id'>) });
    }
  });

  const serviceRequests: ServiceRequestRecord[] = [];
  reqSnaps.forEach((snap) => {
    if (snap && snap.exists()) {
      serviceRequests.push({
        id: snap.id,
        ...(snap.data() as Omit<ServiceRequestRecord, 'id'>),
      });
    }
  });
  serviceRequests.sort((a, b) => b.requestDate.localeCompare(a.requestDate));

  return { vehicles: [vehicle], taxes, serviceRequests };
}

export async function syncMissingVehicleLedgers(
  vehicles: VehicleRecord[],
  taxRecords: TaxRecord[],
  serviceRequests: ServiceRequestRecord[]
): Promise<void> {
  if (vehicles.length === 0) return;

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'vehicle_ledgers'), limit(2500))
    );
    const ledgerMap = new Map(
      existingSnap.docs.map((d) => [d.id, d.data()])
    );

    const taxByVehicle = new Map<string, string[]>();
    taxRecords.forEach((t) => {
      const arr = taxByVehicle.get(t.vehicleId) || [];
      arr.push(t.id);
      taxByVehicle.set(t.vehicleId, arr);
    });

    const reqByVehicle = new Map<string, string[]>();
    serviceRequests.forEach((r) => {
      const arr = reqByVehicle.get(r.vehicleId) || [];
      arr.push(r.id);
      reqByVehicle.set(r.vehicleId, arr);
    });

    let batch = writeBatch(db);
    let ops = 0;

    for (const v of vehicles) {
      if (ops >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
      const desiredTaxIds = (taxByVehicle.get(v.id) || []).slice(0, 100);
      const desiredReqIds = (reqByVehicle.get(v.id) || []).slice(0, 100);
      const existing = ledgerMap.get(v.id);

      if (!existing) {
        batch.set(doc(db, 'vehicle_ledgers', v.id), {
          vehicleId: v.id,
          vehicleNumber: v.vehicleNumber,
          taxIds: desiredTaxIds,
          serviceRequestIds: desiredReqIds,
          updatedAt: serverTimestamp(),
        });
        ops++;
        continue;
      }

      const curTax = Array.isArray(existing.taxIds) ? existing.taxIds : [];
      const curReq = Array.isArray(existing.serviceRequestIds)
        ? existing.serviceRequestIds
        : [];
      const sameTax =
        curTax.length === desiredTaxIds.length &&
        desiredTaxIds.every((id) => curTax.includes(id));
      const sameReq =
        curReq.length === desiredReqIds.length &&
        desiredReqIds.every((id) => curReq.includes(id));

      if (!sameTax || !sameReq || existing.vehicleNumber !== v.vehicleNumber) {
        batch.update(doc(db, 'vehicle_ledgers', v.id), {
          vehicleNumber: v.vehicleNumber,
          taxIds: desiredTaxIds,
          serviceRequestIds: desiredReqIds,
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
  } catch {
    // Non-blocking background sync for admin dashboard
  }
}
