# Security Specification — ARUL JOTHI AUTO CONSULTING

## 1. Data Invariants
1. **Admin Authority**: Admin privileges require `request.auth != null && request.auth.token.email_verified == true` and either the bootstrapped owner email (`aruljothiautoconsulting@gmail.com`) or an explicit document in `/admins/{request.auth.uid}`.
2. **Customer Data Isolation**: Customers can only `get` and `list` their own `/users/{uid}`, `/customers/{customerId}`, `/vehicles/{vehicleId}`, `/tax_records/{taxId}`, and `/service_requests/{requestId}` documents matching their verified `uid` or verified `email`.
3. **Referential Integrity**: Every `/tax_records/{taxId}` and `/service_requests/{requestId}` document must reference an existing `/vehicles/{vehicleId}` document verified via `exists()`.
4. **Role Escalation Prevention**: Users creating their own `/users/{uid}` document cannot set `role: 'admin'` or `canEditOwn: true` unless they are already verified admins.
5. **Immutable Audit Trail**: `/audit_logs/{logId}` records are append-only by admins; updates and deletes are strictly denied.
6. **Temporal Integrity & Strict Schema Keys**: All `createdAt` and `updatedAt` timestamps must match `request.time`, and every write validates exact allowed/required keys and string size boundaries.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read on Vehicles**: Anonymous client attempts `getDocs(collection(db, 'vehicles'))`.
2. **Self-Role Escalation on User Create**: Customer creates `/users/{uid}` with `role: 'admin'`.
3. **Self-Permission Escalation on User Update**: Customer updates `/users/{uid}` changing `canEditOwn: true` or `role: 'admin'`.
4. **Shadow Field Injection on Service Request**: Customer creates `/service_requests/{id}` with extra field `isApproved: true`.
5. **Cross-Customer Vehicle Read**: Customer A attempts `getDoc(doc(db, 'vehicles', 'vehicleOwnedByB'))`.
6. **Cross-Customer Tax Query**: Customer A queries `tax_records` without matching `customerUid == auth.uid`.
7. **Unauthorized Vehicle Creation by Customer**: Customer attempts `setDoc(doc(db, 'vehicles', 'v1'), ...)`.
8. **Unauthorized Tax Record Deletion by Customer**: Customer attempts `deleteDoc(doc(db, 'tax_records', 't1'))`.
9. **Spoofed Admin Email with Unverified Token**: User with `email: 'aruljothiautoconsulting@gmail.com'` and `email_verified: false` attempts admin write.
10. **Orphaned Tax Record Creation**: Admin attempts creating a tax record referencing a non-existent `vehicleId`.
11. **Oversized Path ID Poisoning**: Client attempts writing `/vehicles/<1500-char-id>`.
12. **Audit Log Tampering**: Admin attempts `updateDoc` or `deleteDoc` on `/audit_logs/{logId}`.
