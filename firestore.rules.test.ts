/**
 * Security Rules Verification Spec — Dirty Dozen Test Matrix
 * Run with @firebase/rules-unit-testing when local emulator is active.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Satker create',
    collectionPath: 'satker/satker-spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ownerId: "victim-uid", code: "410999", ... } by attacker-uid',
  },
  {
    id: 2,
    name: 'Self-Assigned Admin Role escalation',
    collectionPath: 'users/attacker-uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ uid: "attacker-uid", roleLabel: "admin", ... } by non-admin',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Ticket create',
    collectionPath: 'tickets/ticket-shadow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ...validTicket, isVerified: true }',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Ticket update',
    collectionPath: 'tickets/ticket-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ status: "diproses", internalBypass: true }',
  },
  {
    id: 5,
    name: 'Unverified Email Admin Spoofing',
    collectionPath: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'auth.token.email == "deekee.ms@gmail.com" with email_verified: false',
  },
  {
    id: 6,
    name: 'Cross-Tenant List Scraping on Tickets',
    collectionPath: 'tickets',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Unfiltered list query by operator without ownerId == auth.uid',
  },
  {
    id: 7,
    name: 'Orphaned Ticket referencing missing Satker',
    collectionPath: 'tickets/ticket-orphan',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ satkerId: "does-not-exist", ... }',
  },
  {
    id: 8,
    name: 'Orphaned Message inside another users Ticket',
    collectionPath: 'tickets/victim-ticket/messages/msg-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'attacker writes message into victim-ticket subcollection',
  },
  {
    id: 9,
    name: 'Resource Poisoning via oversized ID',
    collectionPath: `officers/${'a'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Document ID exceeds 128 chars',
  },
  {
    id: 10,
    name: 'Value Poisoning on WhatsApp number regex',
    collectionPath: 'satker/satker-badwa',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ picWhatsapp: "invalid-phone-number-abc" }',
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery on Ticket create',
    collectionPath: 'tickets/ticket-time',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ createdAt: new Date("2020-01-01") } instead of request.time',
  },
  {
    id: 12,
    name: 'Terminal State Bypass on Completed Ticket',
    collectionPath: 'tickets/ticket-done',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Non-admin changes status from "selesai" back to "diproses"',
  },
];
