# GearVault Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document across `equipment`, `bundles`, `customers`, `bookings`, `maintenance`, and `settings` belongs to a single verified `ownerId` matching `request.auth.uid`. No user may read, list, create, update, or delete another owner's records.
2. **PII Protection**: Customer records (`customers/{customerId}`) contain phone numbers, emails, addresses, and KYC ID numbers. Access (`get`, `list`, `create`, `update`, `delete`) is strictly limited to the document owner (`resource.data.ownerId == request.auth.uid`).
3. **Referential Integrity**:
   - A `booking` cannot be created unless its referenced `customerId` exists in `/customers/{customerId}` and belongs to `request.auth.uid`.
   - A `maintenance` ticket cannot be created unless its referenced `equipmentId` exists in `/equipment/{equipmentId}` and belongs to `request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be changed after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Terminal State Locking**:
   - Bookings in `returned` or `cancelled` status are locked against subsequent state mutations.
   - Maintenance tickets in `resolved` status are locked against subsequent state mutations.
6. **Bounded Strings, Numbers & Arrays**: Every string enforces a `.size()` upper bound matching `firebase-blueprint.json`, every array enforces a strict `.size() <= MAX` bound, and all financial amounts are non-negative numbers.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Missing `request.auth` attempting to read `/customers/cust_1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create `/equipment/eq_1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User `uid_A` creating `/equipment/eq_1` with `ownerId: "uid_B"` -> `PERMISSION_DENIED`.
4. **Cross-Tenant PII Theft**: User `uid_B` issuing `get` or `list` on `/customers/cust_1` owned by `uid_A` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating or updating `/equipment/eq_1` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Creating `/equipment/<200-char-invalid-id!@#>` violating `isValidId()` -> `PERMISSION_DENIED`.
7. **Orphaned Booking**: Creating `/bookings/bk_1` referencing a non-existent or foreign `customerId` -> `PERMISSION_DENIED`.
8. **Orphaned Maintenance Ticket**: Creating `/maintenance/mt_1` referencing a non-existent or foreign `equipmentId` -> `PERMISSION_DENIED`.
9. **Timestamp Forgery**: Creating a document with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Owner Tampering**: Updating `/bookings/bk_1` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Terminal State Violation**: Updating a `returned` or `cancelled` booking, or a `resolved` maintenance ticket -> `PERMISSION_DENIED`.
12. **Value & Array Poisoning**: Updating `equipment.accessories` with 25 items (`> 12`) or setting `dailyRate: -500` or 1MB `notes` string -> `PERMISSION_DENIED`.
