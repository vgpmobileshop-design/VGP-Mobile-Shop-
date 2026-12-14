import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { isOwnerEmail, syncAuthenticatedUser } from '../services/posAuthService';
import type {
  AdminRecord,
  AuditLogRecord,
  SystemOwnerRecord,
  UserAccountRecord,
} from '../types/pos';

export interface PosAuthState {
  authReady: boolean;
  syncingProfile: boolean;
  profileError: string | null;
  firebaseUser: User | null;
  systemOwner: SystemOwnerRecord | null;
  systemLoaded: boolean;
  userProfile: UserAccountRecord | null;
  userLoaded: boolean;
  adminRecord: AdminRecord | null;
  adminLoaded: boolean;
  allUsers: UserAccountRecord[];
  allAdmins: AdminRecord[];
  auditLogs: AuditLogRecord[];
  isOwner: boolean;
  isOwnerInitialized: boolean;
  isApprovedAdmin: boolean;
  hasDashboardAccess: boolean;
}

export function usePosAuth(): PosAuthState {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [systemOwner, setSystemOwner] = useState<SystemOwnerRecord | null>(null);
  const [systemLoaded, setSystemLoaded] = useState(false);

  const [userProfile, setUserProfile] = useState<UserAccountRecord | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);

  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [adminLoaded, setAdminLoaded] = useState(false);

  const [allUsers, setAllUsers] = useState<UserAccountRecord[]>([]);
  const [allAdmins, setAllAdmins] = useState<AdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // 1. Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setProfileError(null);

      if (!user) {
        setSystemOwner(null);
        setSystemLoaded(false);
        setUserProfile(null);
        setUserLoaded(false);
        setAdminRecord(null);
        setAdminLoaded(false);
        setAllUsers([]);
        setAllAdmins([]);
        setAuditLogs([]);
        setSyncingProfile(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(true);
      setSyncingProfile(true);
      try {
        await syncAuthenticatedUser(user);
      } catch (err) {
        setProfileError(
          err instanceof Error ? err.message : 'Unable to synchronize user profile.'
        );
      } finally {
        setSyncingProfile(false);
      }
    });

    return unsubscribe;
  }, []);

  const uid = firebaseUser?.uid ?? null;
  const isOwner = isOwnerEmail(firebaseUser);
  const isVerified = Boolean(firebaseUser?.emailVerified);

  // 2. Subscribe to /system/owner, /users/{uid}, and /admins/{uid}
  useEffect(() => {
    if (!authReady || !uid || !isVerified) return;

    const systemPath = 'system/owner';
    const unsubSystem = onSnapshot(
      doc(db, 'system', 'owner'),
      (snap) => {
        setSystemOwner(snap.exists() ? (snap.data() as SystemOwnerRecord) : null);
        setSystemLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, systemPath);
      }
    );

    const userPath = `users/${uid}`;
    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        setUserProfile(snap.exists() ? (snap.data() as UserAccountRecord) : null);
        setUserLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );

    const adminPath = `admins/${uid}`;
    const unsubAdmin = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => {
        setAdminRecord(snap.exists() ? (snap.data() as AdminRecord) : null);
        setAdminLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, adminPath);
      }
    );

    return () => {
      unsubSystem();
      unsubUser();
      unsubAdmin();
    };
  }, [authReady, uid, isVerified]);

  const isOwnerInitialized = Boolean(systemOwner?.initialized);

  // 3. Owner-only collection listeners (/users, /admins, /auditLogs)
  useEffect(() => {
    if (!authReady || !uid || !isOwner || !isOwnerInitialized) {
      setAllUsers([]);
      setAllAdmins([]);
      setAuditLogs([]);
      return;
    }

    const usersQuery = query(collection(db, 'users'), limit(50));
    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserAccountRecord);
        list.sort((a, b) => {
          const order = { pending: 0, approved: 1, revoked: 2, rejected: 3 };
          return (order[a.approvalStatus] ?? 9) - (order[b.approvalStatus] ?? 9);
        });
        setAllUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    const adminsQuery = query(collection(db, 'admins'), limit(50));
    const unsubAdmins = onSnapshot(
      adminsQuery,
      (snap) => {
        setAllAdmins(snap.docs.map((d) => d.data() as AdminRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      }
    );

    const logsQuery = query(
      collection(db, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AuditLogRecord, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'auditLogs');
      }
    );

    return () => {
      unsubUsers();
      unsubAdmins();
      unsubLogs();
    };
  }, [authReady, uid, isOwner, isOwnerInitialized]);

  const isApprovedAdmin = !isOwner && adminRecord?.status === 'approved';
  const hasDashboardAccess =
    isOwnerInitialized && (isOwner || isApprovedAdmin);

  return {
    authReady,
    syncingProfile,
    profileError,
    firebaseUser,
    systemOwner,
    systemLoaded,
    userProfile,
    userLoaded,
    adminRecord,
    adminLoaded,
    allUsers,
    allAdmins,
    auditLogs,
    isOwner,
    isOwnerInitialized,
    isApprovedAdmin,
    hasDashboardAccess,
  };
}
