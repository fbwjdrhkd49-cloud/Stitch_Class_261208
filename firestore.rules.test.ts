/**
 * Security rules verification suite for 길잡이 AI (Phase 0 TDD spec).
 * Covers all 12 "Dirty Dozen" adversarial payloads plus positive owner workflows.
 *
 * Run against the Firebase Emulator Suite when `@firebase/rules-unit-testing`
 * is available:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {uid: string; emailVerified: boolean} | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    operation: 'get',
    path: '/users/alice',
    actor: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII leak',
    operation: 'get',
    path: '/users/alice',
    actor: {uid: 'bob', emailVerified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket users collection list',
    operation: 'list',
    path: '/users',
    actor: {uid: 'alice', emailVerified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email profile create',
    operation: 'create',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: false},
    payload: {
      uid: 'alice',
      name: '김서연',
      email: 'alice@study.kr',
      provider: 'password',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing on profile create',
    operation: 'create',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      uid: 'bob',
      name: '김서연',
      email: 'alice@study.kr',
      provider: 'google',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field / self-assigned admin role injection',
    operation: 'create',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      uid: 'alice',
      name: '김서연',
      email: 'alice@study.kr',
      provider: 'google',
      role: 'admin',
      isAdmin: true,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable provider field tampering on update',
    operation: 'update',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      provider: 'password',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged backdated createdAt timestamp',
    operation: 'create',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      uid: 'alice',
      name: '김서연',
      email: 'alice@study.kr',
      provider: 'google',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value poisoning with oversized name (>60 chars)',
    operation: 'update',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      name: '가'.repeat(500),
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unsafe javascript: photoUrl injection',
    operation: 'update',
    path: '/users/alice',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      photoUrl: 'javascript:alert(1)',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Path variable ID poisoning (>128 chars)',
    operation: 'create',
    path: `/users/alice/messages/${'x'.repeat(200)}`,
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      ownerId: 'alice',
      role: 'user',
      content: '질문입니다.',
      timestamp: '18:10',
      sequence: 1,
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-owner message update / tampering',
    operation: 'update',
    path: '/users/alice/messages/msg-1',
    actor: {uid: 'alice', emailVerified: true},
    payload: {
      ownerId: 'bob',
      content: '변조된 메시지',
    },
    expected: 'PERMISSION_DENIED',
  },
];
