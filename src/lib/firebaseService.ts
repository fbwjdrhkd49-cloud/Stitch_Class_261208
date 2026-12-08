import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import type {User as FirebaseUser} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FIREBASE_PROJECT_ID,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase.ts';
import type {AuthProviderKind, ChatMessage, UserProfile} from '../types.ts';
import {createFreshWelcomeMessage, createStarterMessages} from './starterMessages.ts';
import {
  CHAT_MESSAGE_LIMITS,
  USER_PROFILE_LIMITS,
  sanitizeMessageContent,
  sanitizeName,
  sanitizePhotoUrl,
  sanitizeTimestampLabel,
} from './validation.ts';

export function resolveProviderKind(firebaseUser: FirebaseUser): AuthProviderKind {
  const hasPassword = firebaseUser.providerData.some((p) => p.providerId === 'password');
  const hasGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
  if (hasGoogle && !hasPassword) return 'google';
  if (hasPassword) return 'password';
  return 'google';
}

export function hasPasswordProvider(firebaseUser: FirebaseUser | null): boolean {
  if (!firebaseUser) return false;
  return firebaseUser.providerData.some((p) => p.providerId === 'password');
}

export function buildFallbackProfile(firebaseUser: FirebaseUser): UserProfile {
  return {
    id: firebaseUser.uid,
    name: sanitizeName(
      firebaseUser.displayName,
      firebaseUser.email ? firebaseUser.email.split('@')[0] : '학습자',
    ),
    email: firebaseUser.email ?? '',
    provider: resolveProviderKind(firebaseUser),
    emailVerified: firebaseUser.emailVerified,
    photoUrl: sanitizePhotoUrl(firebaseUser.photoURL),
    createdAt: firebaseUser.metadata.creationTime ?? new Date().toISOString(),
  };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as {code?: unknown}).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return `이메일/비밀번호 로그인이 아직 활성화되지 않았습니다. Firebase 콘솔(${FIREBASE_PROJECT_ID})의 Authentication > Sign-in method에서 '이메일/비밀번호'를 켜시거나 Google 계정을 이용해 주세요.`;
    case 'auth/popup-closed-by-user':
      return 'Google 로그인 창이 닫혔습니다. 다시 시도해 주세요.';
    case 'auth/popup-blocked':
      return '브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.';
    case 'auth/cancelled-popup-request':
      return '이미 진행 중인 로그인 창이 있습니다. 잠시 후 다시 시도해 주세요.';
    case 'auth/account-exists-with-different-credential':
      return '이미 다른 로그인 방식으로 가입된 이메일입니다. 기존 방식으로 로그인해 주세요.';
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일입니다. 로그인하거나 Google 계정을 이용해 주세요.';
    case 'auth/invalid-email':
      return '올바른 이메일 형식을 입력해 주세요.';
    case 'auth/weak-password':
      return '비밀번호는 8자 이상으로 더 안전하게 설정해 주세요.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return '이메일 또는 비밀번호가 올바르지 않습니다.';
    case 'auth/user-disabled':
      return '비활성화된 계정입니다. 관리자에게 문의해 주세요.';
    case 'auth/too-many-requests':
      return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'auth/requires-recent-login':
      return '보안을 위해 다시 로그인한 뒤 진행해 주세요.';
    case 'auth/network-request-failed':
      return '네트워크 연결이 불안정합니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    default: {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Quota exceeded')) {
        return '오늘의 데이터베이스 무료 사용량을 초과했습니다. 내일 다시 시도해 주세요.';
      }
      return msg || '인증 처리 중 오류가 발생했습니다. 다시 시도해 주세요.';
    }
  }
}

export function isQuotaError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return raw.includes('Quota exceeded');
}

export async function ensureUserProfile(firebaseUser: FirebaseUser): Promise<UserProfile> {
  if (!firebaseUser.emailVerified) {
    return buildFallbackProfile(firebaseUser);
  }

  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (existingSnap.exists()) {
    const data = existingSnap.data();
    const createdAtValue =
      data.createdAt instanceof Timestamp
        ? data.createdAt.toDate().toISOString()
        : new Date().toISOString();

    return {
      id: uid,
      name: typeof data.name === 'string' ? data.name : sanitizeName(firebaseUser.displayName),
      email: typeof data.email === 'string' ? data.email : (firebaseUser.email ?? ''),
      provider: data.provider === 'password' ? 'password' : 'google',
      emailVerified: firebaseUser.emailVerified,
      photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
      createdAt: createdAtValue,
    };
  }

  const displayName = sanitizeName(
    firebaseUser.displayName,
    firebaseUser.email ? firebaseUser.email.split('@')[0] : '학습자',
  );
  const email = (firebaseUser.email ?? '').trim().toLowerCase().slice(0, USER_PROFILE_LIMITS.EMAIL_MAX);
  const provider = resolveProviderKind(firebaseUser);
  const photoUrl = sanitizePhotoUrl(firebaseUser.photoURL);

  const profilePayload: Record<string, unknown> = {
    uid,
    name: displayName,
    email,
    provider,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoUrl) {
    profilePayload.photoUrl = photoUrl;
  }

  // Atomically create the user profile and the 3 starter counseling messages once
  const batch = writeBatch(db);
  batch.set(userRef, profilePayload);

  const starters = createStarterMessages(displayName);
  starters.forEach((msg, index) => {
    const msgRef = doc(collection(db, 'users', uid, 'messages'));
    batch.set(msgRef, {
      ownerId: uid,
      role: msg.role,
      content: sanitizeMessageContent(msg.content),
      timestamp: sanitizeTimestampLabel(msg.timestamp),
      sequence: index + 1,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  return {
    id: uid,
    name: displayName,
    email,
    provider,
    emailVerified: firebaseUser.emailVerified,
    photoUrl,
    createdAt: new Date().toISOString(),
  };
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signUpWithEmail(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{verificationSent: boolean}> {
  const trimmedName = sanitizeName(payload.name);
  const trimmedEmail = payload.email.trim().toLowerCase();

  const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, payload.password);
  await updateProfile(credential.user, {displayName: trimmedName});

  let verificationSent = false;
  try {
    await sendEmailVerification(credential.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }

  // Sign out so the user follows the clean Stitch SignUp -> Login flow
  await signOut(auth);
  return {verificationSent};
}

export async function signInWithEmail(payload: {
  email: string;
  password: string;
}): Promise<FirebaseUser> {
  const trimmedEmail = payload.email.trim().toLowerCase();
  const credential = await signInWithEmailAndPassword(auth, trimmedEmail, payload.password);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function resendVerificationEmail(firebaseUser: FirebaseUser): Promise<void> {
  await sendEmailVerification(firebaseUser);
}

export async function reloadFirebaseUser(firebaseUser: FirebaseUser): Promise<FirebaseUser> {
  await firebaseUser.reload();
  return auth.currentUser ?? firebaseUser;
}

export async function fetchUserMessages(
  uid: string,
): Promise<{messages: ChatMessage[]; maxSequence: number}> {
  const path = `users/${uid}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'messages'),
      where('ownerId', '==', uid),
      limit(CHAT_MESSAGE_LIMITS.FETCH_LIMIT),
    );
    const snapshot = await getDocs(q);
    let maxSequence = 0;
    const messages: ChatMessage[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const seq = typeof data.sequence === 'number' ? data.sequence : 0;
      if (seq > maxSequence) maxSequence = seq;
      return {
        id: docSnap.id,
        role: data.role === 'user' ? 'user' : 'model',
        content: typeof data.content === 'string' ? data.content : '',
        timestamp: typeof data.timestamp === 'string' ? data.timestamp : '00:00',
        sequence: seq,
      };
    });
    messages.sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
    return {messages, maxSequence};
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendChatTurn(
  uid: string,
  userMsg: ChatMessage,
  botMsg: ChatMessage,
  startSequence: number,
): Promise<{userMessage: ChatMessage; botMessage: ChatMessage; maxSequence: number}> {
  const path = `users/${uid}/messages`;
  const userSeq = Math.min(startSequence, CHAT_MESSAGE_LIMITS.SEQUENCE_MAX - 1);
  const botSeq = Math.min(userSeq + 1, CHAT_MESSAGE_LIMITS.SEQUENCE_MAX);

  const userDocRef = doc(collection(db, 'users', uid, 'messages'));
  const botDocRef = doc(collection(db, 'users', uid, 'messages'));

  const batch = writeBatch(db);
  batch.set(userDocRef, {
    ownerId: uid,
    role: 'user',
    content: sanitizeMessageContent(userMsg.content),
    timestamp: sanitizeTimestampLabel(userMsg.timestamp),
    sequence: userSeq,
    createdAt: serverTimestamp(),
  });
  batch.set(botDocRef, {
    ownerId: uid,
    role: 'model',
    content: sanitizeMessageContent(botMsg.content),
    timestamp: sanitizeTimestampLabel(botMsg.timestamp),
    sequence: botSeq,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    userMessage: {...userMsg, id: userDocRef.id, sequence: userSeq},
    botMessage: {...botMsg, id: botDocRef.id, sequence: botSeq},
    maxSequence: botSeq,
  };
}

async function deleteAllUserMessages(uid: string): Promise<void> {
  const path = `users/${uid}/messages`;
  try {
    while (true) {
      const q = query(
        collection(db, 'users', uid, 'messages'),
        where('ownerId', '==', uid),
        limit(100),
      );
      const snap = await getDocs(q);
      if (snap.empty) break;

      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
      if (snap.size < 100) break;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetUserMessages(
  uid: string,
  displayName: string,
): Promise<{messages: ChatMessage[]; maxSequence: number}> {
  await deleteAllUserMessages(uid);

  const path = `users/${uid}/messages`;
  const [fresh] = createFreshWelcomeMessage(displayName);
  const freshRef = doc(collection(db, 'users', uid, 'messages'));

  const batch = writeBatch(db);
  batch.set(freshRef, {
    ownerId: uid,
    role: 'model',
    content: sanitizeMessageContent(fresh.content),
    timestamp: sanitizeTimestampLabel(fresh.timestamp),
    sequence: 1,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    messages: [{...fresh, id: freshRef.id, sequence: 1}],
    maxSequence: 1,
  };
}

export async function updateUserAccount(
  firebaseUser: FirebaseUser,
  currentProfile: UserProfile,
  payload: {
    name: string;
    email: string;
    currentPassword?: string;
    newPassword?: string;
  },
): Promise<{profile: UserProfile; emailVerificationSent: boolean}> {
  const nextName = sanitizeName(payload.name, currentProfile.name);
  const nextEmail = payload.email.trim().toLowerCase();
  const isPasswordUser = hasPasswordProvider(firebaseUser);
  let emailVerificationSent = false;

  // Handle password change (only for Email/Password accounts)
  if (isPasswordUser && (payload.currentPassword || payload.newPassword)) {
    if (!payload.currentPassword) {
      throw new Error('비밀번호를 변경하려면 현재 비밀번호를 입력해 주세요.');
    }
    if (!payload.newPassword || payload.newPassword.length < USER_PROFILE_LIMITS.PASSWORD_MIN) {
      throw new Error('새 비밀번호는 8자 이상 입력해 주세요.');
    }
    if (!firebaseUser.email) {
      throw new Error('현재 계정의 이메일 정보를 확인할 수 없습니다.');
    }
    const cred = EmailAuthProvider.credential(firebaseUser.email, payload.currentPassword);
    await reauthenticateWithCredential(firebaseUser, cred);
    await updatePassword(firebaseUser, payload.newPassword);
  }

  // Handle email change for Email/Password accounts (requires email verification before update)
  if (isPasswordUser && nextEmail && nextEmail !== (firebaseUser.email ?? '').toLowerCase()) {
    await verifyBeforeUpdateEmail(firebaseUser, nextEmail);
    emailVerificationSent = true;
  }

  // Update Firebase Auth displayName if changed
  if (nextName !== (firebaseUser.displayName ?? '')) {
    await updateProfile(firebaseUser, {displayName: nextName});
  }

  // Sync targeted fields to Firestore when email is verified (skip no-op writes)
  if (firebaseUser.emailVerified && nextName !== currentProfile.name) {
    const userPath = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        name: nextName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  return {
    profile: {
      ...currentProfile,
      name: nextName,
    },
    emailVerificationSent,
  };
}

export async function deleteUserAccount(
  firebaseUser: FirebaseUser,
  currentPassword?: string,
): Promise<void> {
  const uid = firebaseUser.uid;
  const isPasswordUser = hasPasswordProvider(firebaseUser);

  // Re-authenticate proactively if password supplied
  if (isPasswordUser && currentPassword && firebaseUser.email) {
    const cred = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
    await reauthenticateWithCredential(firebaseUser, cred);
  }

  const removeFirestoreData = async () => {
    if (!firebaseUser.emailVerified) return;
    await deleteAllUserMessages(uid);
    const userPath = `users/${uid}`;
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, userPath);
    }
  };

  try {
    await removeFirestoreData();
    await deleteUser(firebaseUser);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as {code?: unknown}).code)
        : '';

    // For Google accounts needing recent login, reauthenticate cleanly via popup and retry
    if (code === 'auth/requires-recent-login' && !isPasswordUser) {
      await reauthenticateWithPopup(firebaseUser, googleProvider);
      await removeFirestoreData();
      await deleteUser(firebaseUser);
      return;
    }
    throw error;
  }
}
