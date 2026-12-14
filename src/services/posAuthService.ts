import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  type AdminPermissions,
  type AdminRecord,
  ALL_BRANCHES_ID,
  type AuditAction,
  MAX_DISPLAY_NAME_LEN,
  MAX_EMAIL_LEN,
  MAX_PHOTO_URL_LEN,
  MAX_SHOP_NAME_LEN,
  MAX_SUMMARY_LEN,
  OWNER_EMAIL,
  SHOP_NAME,
  type UserAccountRecord,
  VALID_ID_REGEX,
} from '../types/pos';

function clampString(value: string | null | undefined, maxLen: number, fallback: string): string {
  const trimmed = (value ?? '').trim();
  const resolved = trimmed.length > 0 ? trimmed : fallback;
  return resolved.slice(0, maxLen);
}

function assertValidId(id: string, label: string): void {
  if (!id || id.length > 128 || !VALID_ID_REGEX.test(id)) {
    throw new Error(`Invalid ${label} identifier.`);
  }
}

function createAuditLogPayload(
  actor: User,
  action: AuditAction,
  targetUid: string,
  targetEmail: string,
  summary: string
) {
  return {
    actorUid: actor.uid,
    actorEmail: clampString(actor.email, MAX_EMAIL_LEN, OWNER_EMAIL),
    action,
    targetUid,
    targetEmail: clampString(targetEmail, MAX_EMAIL_LEN, 'unknown@example.com'),
    summary: clampString(summary, MAX_SUMMARY_LEN, action),
    createdAt: serverTimestamp(),
  };
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function isOwnerEmail(user: User | null): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified && user.email === OWNER_EMAIL);
}

export async function syncAuthenticatedUser(user: User): Promise<void> {
  assertValidId(user.uid, 'user UID');
  if (!user.email || !user.emailVerified) {
    throw new Error('A verified Google email address is required.');
  }

  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const email = clampString(user.email, MAX_EMAIL_LEN, '');
  const fallbackName = email.split('@')[0] || 'POS User';
  const displayName = clampString(user.displayName, MAX_DISPLAY_NAME_LEN, fallbackName);
  const photoURL = (user.photoURL ?? '').trim().slice(0, MAX_PHOTO_URL_LEN);
  const ownerAccount = isOwnerEmail(user);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        role: ownerAccount ? 'owner' : 'staff',
        approvalStatus: ownerAccount ? 'approved' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return;
  }

  const existing = snap.data() as UserAccountRecord;
  const profileChanged = existing.displayName !== displayName || existing.photoURL !== photoURL;
  const ownerMismatch =
    ownerAccount && (existing.role !== 'owner' || existing.approvalStatus !== 'approved');

  if (!profileChanged && !ownerMismatch) {
    return;
  }

  try {
    if (ownerAccount) {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        role: 'owner',
        approvalStatus: 'approved',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function initializeOwnerAccount(
  user: User,
  shopNameInput: string = SHOP_NAME
): Promise<void> {
  if (!isOwnerEmail(user)) {
    throw new Error('Only the designated verified Owner account can initialize VGP MOBILE SHOP POS.');
  }
  assertValidId(user.uid, 'owner UID');

  const shopName = clampString(shopNameInput, MAX_SHOP_NAME_LEN, SHOP_NAME);
  const email = clampString(user.email, MAX_EMAIL_LEN, OWNER_EMAIL);
  const displayName = clampString(user.displayName, MAX_DISPLAY_NAME_LEN, 'Shop Owner');
  const photoURL = (user.photoURL ?? '').trim().slice(0, MAX_PHOTO_URL_LEN);

  const systemRef = doc(db, 'system', 'owner');
  const userRef = doc(db, 'users', user.uid);
  const logRef = doc(collection(db, 'auditLogs'));

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  const batch = writeBatch(db);

  batch.set(systemRef, {
    initialized: true,
    ownerUid: user.uid,
    shopName,
    initializedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!userSnap.exists()) {
    batch.set(userRef, {
      uid: user.uid,
      email,
      displayName,
      photoURL,
      role: 'owner',
      approvalStatus: 'approved',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(userRef, {
      displayName,
      photoURL,
      role: 'owner',
      approvalStatus: 'approved',
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    logRef,
    createAuditLogPayload(
      user,
      'OWNER_INITIALIZED',
      user.uid,
      email,
      `Initialized ${shopName} Owner account (${email}).`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/owner');
  }
}

export async function approveAdminAccount(
  ownerUser: User,
  targetUser: UserAccountRecord,
  permissions: AdminPermissions,
  existingAdminExists: boolean,
  branchId: string = ALL_BRANCHES_ID
): Promise<void> {
  if (!isOwnerEmail(ownerUser)) {
    throw new Error('Only the Owner can approve admin accounts.');
  }
  assertValidId(targetUser.uid, 'target user UID');
  const resolvedBranchId = clampString(branchId, 128, ALL_BRANCHES_ID);
  assertValidId(resolvedBranchId, 'branch ID');
  if (targetUser.uid === ownerUser.uid) {
    throw new Error('Owner account already holds full access.');
  }

  const adminRef = doc(db, 'admins', targetUser.uid);
  const userRef = doc(db, 'users', targetUser.uid);
  const logRef = doc(collection(db, 'auditLogs'));

  const batch = writeBatch(db);

  if (existingAdminExists) {
    batch.update(adminRef, {
      status: 'approved',
      permissions,
      branchId: resolvedBranchId,
      displayName: clampString(targetUser.displayName, MAX_DISPLAY_NAME_LEN, 'Admin User'),
      approvedBy: ownerUser.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(adminRef, {
      uid: targetUser.uid,
      email: clampString(targetUser.email, MAX_EMAIL_LEN, ''),
      displayName: clampString(targetUser.displayName, MAX_DISPLAY_NAME_LEN, 'Admin User'),
      status: 'approved',
      permissions,
      branchId: resolvedBranchId,
      approvedBy: ownerUser.uid,
      approvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(userRef, {
    role: 'admin',
    approvalStatus: 'approved',
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    createAuditLogPayload(
      ownerUser,
      'ADMIN_APPROVED',
      targetUser.uid,
      targetUser.email,
      `Approved admin access for ${targetUser.displayName} (${targetUser.email}).`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUser.uid}`);
  }
}

export async function rejectAdminAccount(
  ownerUser: User,
  targetUser: UserAccountRecord
): Promise<void> {
  if (!isOwnerEmail(ownerUser)) {
    throw new Error('Only the Owner can reject access requests.');
  }
  assertValidId(targetUser.uid, 'target user UID');

  const userRef = doc(db, 'users', targetUser.uid);
  const logRef = doc(collection(db, 'auditLogs'));

  const batch = writeBatch(db);

  batch.update(userRef, {
    role: 'staff',
    approvalStatus: 'rejected',
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    createAuditLogPayload(
      ownerUser,
      'ADMIN_REJECTED',
      targetUser.uid,
      targetUser.email,
      `Rejected admin access request for ${targetUser.displayName} (${targetUser.email}).`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function revokeAdminAccount(
  ownerUser: User,
  targetUser: UserAccountRecord,
  existingAdminExists: boolean
): Promise<void> {
  if (!isOwnerEmail(ownerUser)) {
    throw new Error('Only the Owner can revoke admin accounts.');
  }
  assertValidId(targetUser.uid, 'target user UID');

  const adminRef = doc(db, 'admins', targetUser.uid);
  const userRef = doc(db, 'users', targetUser.uid);
  const logRef = doc(collection(db, 'auditLogs'));

  const batch = writeBatch(db);

  if (existingAdminExists) {
    batch.update(adminRef, {
      status: 'revoked',
      approvedBy: ownerUser.uid,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(userRef, {
    role: 'staff',
    approvalStatus: 'revoked',
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    createAuditLogPayload(
      ownerUser,
      'ADMIN_REVOKED',
      targetUser.uid,
      targetUser.email,
      `Revoked admin access for ${targetUser.displayName} (${targetUser.email}).`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUser.uid}`);
  }
}

export async function updateAdminPermissions(
  ownerUser: User,
  admin: AdminRecord,
  permissions: AdminPermissions,
  branchId?: string
): Promise<void> {
  if (!isOwnerEmail(ownerUser)) {
    throw new Error('Only the Owner can update admin permissions.');
  }
  assertValidId(admin.uid, 'admin UID');
  const resolvedBranchId = clampString(branchId ?? admin.branchId, 128, ALL_BRANCHES_ID);
  assertValidId(resolvedBranchId, 'branch ID');

  const adminRef = doc(db, 'admins', admin.uid);
  const logRef = doc(collection(db, 'auditLogs'));

  const batch = writeBatch(db);

  batch.update(adminRef, {
    permissions,
    branchId: resolvedBranchId,
    approvedBy: ownerUser.uid,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    createAuditLogPayload(
      ownerUser,
      'PERMISSIONS_UPDATED',
      admin.uid,
      admin.email,
      `Updated permissions & branch (${resolvedBranchId}) for ${admin.displayName} (${admin.email}).`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${admin.uid}`);
  }
}

export async function requestReviewAgain(user: User): Promise<void> {
  assertValidId(user.uid, 'user UID');
  const userRef = doc(db, 'users', user.uid);
  try {
    await updateDoc(userRef, {
      role: 'staff',
      approvalStatus: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}
