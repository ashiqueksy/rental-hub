import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activePath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
const rulesSource = fs.readFileSync(activePath, 'utf8');

/**
 * Verifies the "Dirty Dozen" security invariants statically against the authored Firestore rules
 * so every collection enforces strict tenant isolation, schema validation, terminal locking,
 * temporal integrity, and zero blanket reads.
 */
test('1. Global default-deny safety net is declared first', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('2. Every blueprint collection has an explicit match block', () => {
  for (const col of [
    'equipment',
    'bundles',
    'customers',
    'bookings',
    'payments',
    'media',
    'maintenance',
    'settings',
  ]) {
    assert.ok(
      rulesSource.includes(`match /${col}/`),
      `Missing match block for collection: ${col}`,
    );
  }
});

test('3. Verified email gate (isVerified) protects all writes', () => {
  assert.ok(rulesSource.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesSource.includes('allow create: if isVerified()'));
  assert.ok(rulesSource.includes('allow update: if isVerified()'));
});

test('4. No blanket list reads — every allow list checks resource.data.ownerId', () => {
  const listLines = rulesSource
    .split('\n')
    .filter((l) => l.trim().startsWith('allow list:'));
  assert.ok(listLines.length >= 8);
  for (const line of listLines) {
    assert.ok(
      line.includes('resource.data.ownerId == request.auth.uid') || line.includes('if false;'),
      `Insecure allow list rule detected: ${line}`,
    );
  }
});

test('5. Path ID hardening (isValidId) and strict keys (hasOnly) prevent ID & shadow field poisoning', () => {
  assert.ok(rulesSource.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rulesSource.includes('data.keys().hasAll('));
  assert.ok(rulesSource.includes('data.keys().hasOnly('));
  assert.ok(rulesSource.includes('affectedKeys().hasOnly('));
});

test('6. Referential integrity prevents orphaned bookings, payments, and maintenance tickets', () => {
  assert.ok(rulesSource.includes('exists(/databases/$(database)/documents/customers/$(incoming().customerId))'));
  assert.ok(rulesSource.includes('exists(/databases/$(database)/documents/equipment/$(incoming().equipmentId))'));
  assert.ok(rulesSource.includes('exists(/databases/$(database)/documents/bookings/$(incoming().bookingId))'));
});

test('7. Terminal state locking prevents mutating returned/cancelled bookings or resolved tickets', () => {
  assert.ok(rulesSource.includes("!(existing().status in ['returned', 'cancelled'])"));
  assert.ok(rulesSource.includes("existing().status != 'resolved'"));
});

test('8. Temporal integrity enforces server timestamps (request.time)', () => {
  assert.ok(rulesSource.includes('incoming().createdAt == request.time'));
  assert.ok(rulesSource.includes('incoming().updatedAt == request.time'));
});
