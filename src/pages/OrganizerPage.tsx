import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Lock, Plus, Trash2 } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { TaskItem } from '../types.ts';

interface OrganizerPageProps {
  onRequireAuth: () => void;
}

const PRIORITY_LABELS = {
  low: { label: 'منخفضة', cls: 'text-slate-500 dark:text-slate-400' },
  medium: { label: 'متوسطة', cls: 'text-amber-700 dark:text-amber-400' },
  high: { label: 'عالية', cls: 'text-rose-700 dark:text-rose-400' },
};

export const OrganizerPage: React.FC<OrganizerPageProps> = ({ onRequireAuth }) => {
  const { user, authReady } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [category, setCategory] = useState('مذاكرة');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const q = query(collection(db, 'tasks'), where('userId', '==', user.uid), limit(150));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) }));
      list.sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      setTasks(list);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'tasks');
      } catch {
        setError('تعذّر تحميل المهام اليومية.');
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) loadTasks();
  }, [authReady, user, loadTasks]);

  const visibleTasks = useMemo(() => {
    if (filter === 'pending') return tasks.filter((t) => !t.completed);
    if (filter === 'completed') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, filter]);

  const stats = useMemo(
    () => ({
      total: tasks.length,
      completed: tasks.filter((t) => t.completed).length,
      pending: tasks.filter((t) => !t.completed).length,
    }),
    [tasks]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await addDoc(collection(db, 'tasks'), {
        userId: user.uid,
        title: title.trim().slice(0, 180),
        notes: notes.trim().slice(0, 600),
        dueDate: dueDate.slice(0, 20),
        priority,
        completed: false,
        category: category.slice(0, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setNotes('');
      setDueDate('');
      await loadTasks();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'tasks');
      } catch {
        setError('تعذّر إضافة المهمة.');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (task: TaskItem) => {
    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        completed: !task.completed,
        updatedAt: serverTimestamp(),
      });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t))
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `tasks/${task.id}`);
      } catch {
        setError('تعذّر تحديث حالة المهمة.');
      }
    }
  };

  const deleteTask = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tasks', id));
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
      } catch {
        setError('تعذّر حذف المهمة.');
      }
    }
  };

  if (!user && authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">المنظم اليومي</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          مهامك ومواعيدك محفوظة بشكل خاص لحسابك. سجّل الدخول لإنشاء خطة يومك ومذاكرتك.
        </p>
        <button
          onClick={onRequireAuth}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">المنظم اليومي للمهام</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            الإجمالي: {stats.total} · قيد التنفيذ: {stats.pending} · مكتملة: {stats.completed}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg w-fit">
          {[
            { id: 'all' as const, label: 'الكل' },
            { id: 'pending' as const, label: 'قيد التنفيذ' },
            { id: 'completed' as const, label: 'مكتملة' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">إضافة مهمة أو تذكير</h2>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">عنوان المهمة</label>
            <input
              type="text"
              required
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: مراجعة الفصل الثاني فيزياء"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">تفاصيل (اختياري)</label>
            <textarea
              rows={2}
              maxLength={600}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">الموعد النهائي</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">الأولوية</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="low">منخفضة</option>
                <option value="medium">متوسطة</option>
                <option value="high">عالية</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">التصنيف</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="مذاكرة">مذاكرة</option>
              <option value="عمل">عمل</option>
              <option value="منزل">منزل</option>
              <option value="شخصي">شخصي</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'جاري الحفظ...' : 'إضافة المهمة'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-3">
          {loading ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              جاري تحميل مهامك...
            </div>
          ) : visibleTasks.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500">
              لا توجد مهام في هذه القائمة حالياً.
            </div>
          ) : (
            visibleTasks.map((task) => (
              <div
                key={task.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start justify-between gap-4"
              >
                <button
                  onClick={() => toggleTask(task)}
                  className="flex items-start gap-3 text-right flex-1 min-w-0 cursor-pointer"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        task.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {task.notes}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <span>{task.category || 'عام'}</span>
                      <span aria-hidden="true">·</span>
                      <span className={PRIORITY_LABELS[task.priority].cls}>
                        أولوية {PRIORITY_LABELS[task.priority].label}
                      </span>
                      {task.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3 h-3" />
                            {task.dueDate}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => deleteTask(task.id)}
                  aria-label="حذف"
                  className="p-2 text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
