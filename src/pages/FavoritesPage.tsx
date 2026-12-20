import React, { useEffect, useState } from 'react';
import { Bookmark, Lock, Trash2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { FavoriteRecord } from '../types.ts';

interface FavoritesPageProps {
  onRequireAuth: () => void;
  onOpenLibrary: () => void;
}

export const FavoritesPage: React.FC<FavoritesPageProps> = ({ onRequireAuth, onOpenLibrary }) => {
  const { user, authReady } = useAuth();
  const [items, setItems] = useState<FavoriteRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authReady || !user) return;
    setLoading(true);
    const q = query(collection(db, 'favorites'), where('userId', '==', user.uid), limit(100));
    getDocs(q)
      .then((snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FavoriteRecord, 'id'>) })));
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => setLoading(false));
  }, [authReady, user]);

  const removeFav = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'favorites', id));
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `favorites/${id}`);
    }
  };

  if (!user && authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
        <h1 className="text-2xl font-bold">المفضلة المحفوظة</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">سجّل الدخول لعرض الموارد التعليمية التي قمت بحفظها.</p>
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
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">المفضلة</h1>
        <button
          onClick={onOpenLibrary}
          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 underline underline-offset-4 cursor-pointer"
        >
          تصفح المكتبة
        </button>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">جاري تحميل المفضلة...</div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <Bookmark className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">لم تقم بحفظ أي موارد في المفضلة بعد.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex items-center justify-between gap-4"
            >
              <button
                onClick={onOpenLibrary}
                className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-700 text-right cursor-pointer"
              >
                {item.resourceTitle}
              </button>
              <button
                onClick={() => removeFav(item.id)}
                aria-label="إزالة"
                className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
