import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { apiJson } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  aiConfigured: boolean;
  googleOAuthConfigured: boolean;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(true);

  const ensureUserProfile = useCallback(async (firebaseUser: User, explicitName?: string) => {
    const ref = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const displayName =
          (explicitName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'مستخدم').slice(0, 120);
        const email = (firebaseUser.email || '').slice(0, 200);
        if (!email) return;
        const newProfile = {
          uid: firebaseUser.uid,
          email,
          displayName,
          role: 'student' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, newProfile);
        setProfile({
          uid: firebaseUser.uid,
          email,
          displayName,
          role: 'student',
        });
      }
    } catch (err) {
      // Do not crash auth boot on profile permission edge cases; log structured error
      console.error('Profile sync error:', err);
    }
  }, []);

  const checkServerAdmin = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setIsAdmin(false);
      return;
    }
    try {
      const data = await apiJson<{ isAdmin: boolean }>('/api/admin/check');
      setIsAdmin(Boolean(data.isAdmin));
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    apiJson<{ aiConfigured: boolean; googleOAuthConfigured: boolean }>('/api/config/status')
      .then((cfg) => {
        setAiConfigured(cfg.aiConfigured);
        setGoogleOAuthConfigured(cfg.googleOAuthConfigured);
      })
      .catch(() => {
        // leave defaults
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await Promise.all([ensureUserProfile(firebaseUser), checkServerAdmin(firebaseUser)]);
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, [ensureUserProfile, checkServerAdmin]);

  const signInEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await Promise.all([ensureUserProfile(cred.user), checkServerAdmin(cred.user)]);
  }, [ensureUserProfile, checkServerAdmin]);

  const signUpEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Non-fatal if verification email fails to send
    }
    await ensureUserProfile(cred.user, displayName.trim());
    await checkServerAdmin(cred.user);
  }, [ensureUserProfile, checkServerAdmin]);

  const signInGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await Promise.all([ensureUserProfile(cred.user), checkServerAdmin(cred.user)]);
  }, [ensureUserProfile, checkServerAdmin]);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${auth.currentUser.uid}`);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        authReady,
        aiConfigured,
        googleOAuthConfigured,
        signInEmail,
        signUpEmail,
        signInGoogle,
        resetPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
