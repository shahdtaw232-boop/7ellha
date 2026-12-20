import React, { useEffect, useState } from 'react';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { PlatformCatalog } from '../types.ts';

interface ProfilePageProps {
  catalog: PlatformCatalog;
  onRequireAuth: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ catalog, onRequireAuth }) => {
  const { user, profile, isAdmin, authReady, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [systemId, setSystemId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [specId, setSpecId] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setSystemId(profile.educationSystemId || '');
      setGradeId(profile.gradeId || '');
      setSpecId(profile.specializationId || '');
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName.trim().slice(0, 120),
        educationSystemId: systemId,
        gradeId,
        specializationId: specId,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setMessage('تم حفظ بيانات الملف الشخصي بنجاح.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      } catch {
        setError('تعذّر حفظ التعديلات.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!user && authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
        <h1 className="text-2xl font-bold">الملف الشخصي</h1>
        <button
          onClick={onRequireAuth}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">الملف الشخصي</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <span>{user?.email}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            {isAdmin && <ShieldCheck className="w-3.5 h-3.5" />}
            {isAdmin ? 'مسؤول النظام (موثّق من الخادم)' : 'حساب طالب / مستخدم'}
          </span>
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        {message && (
          <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-2.5">
            {message}
          </div>
        )}
        {error && (
          <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">الاسم</label>
          <input
            type="text"
            required
            maxLength={120}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">النظام التعليمي</label>
            <select
              value={systemId}
              onChange={(e) => {
                setSystemId(e.target.value);
                setGradeId('');
                setSpecId('');
              }}
              className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="">غير محدد</option>
              {catalog.systems.map((s) => (
                <option key={s.id} value={s.id}>{s.nameAr}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">الصف</label>
            <select
              value={gradeId}
              onChange={(e) => setGradeId(e.target.value)}
              className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="">غير محدد</option>
              {catalog.grades
                .filter((g) => !systemId || g.systemId === systemId)
                .map((g) => (
                  <option key={g.id} value={g.id}>{g.nameAr}</option>
                ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">التخصص</label>
            <select
              value={specId}
              onChange={(e) => setSpecId(e.target.value)}
              className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="">غير محدد</option>
              {catalog.specializations
                .filter((s) => !systemId || s.systemId === systemId)
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.nameAr}</option>
                ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
        </button>
      </form>
    </div>
  );
};
