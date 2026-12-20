import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { FinanceTransaction } from '../types.ts';

interface FinancePageProps {
  onRequireAuth: () => void;
}

const EXPENSE_CATEGORIES = ['مواصلات', 'طعام ومشروبات', 'كتب ودروس', 'فواتير واتصالات', 'منزل', 'صحة', 'أخرى'];
const INCOME_CATEGORIES = ['مصروف شهري', 'راتب', 'عمل حر', 'مكافأة', 'دخل إضافي'];
const PIE_COLORS = ['#047857', '#0ea5e9', '#d97706', '#6366f1', '#e11d48', '#14b8a6', '#64748b'];

export const FinancePage: React.FC<FinancePageProps> = ({ onRequireAuth }) => {
  const { user, authReady } = useAuth();
  const [items, setItems] = useState<FinanceTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const loadTransactions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const q = query(collection(db, 'transactions'), where('userId', '==', user.uid), limit(200));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceTransaction, 'id'>) }))
        .sort((a, b) => b.date.localeCompare(a.date));
      setItems(list);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'transactions');
      } catch {
        setError('تعذّر تحميل سجلاتك المالية حالياً.');
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) loadTransactions();
  }, [authReady, user, loadTransactions]);

  const monthItems = useMemo(
    () => items.filter((item) => item.date.startsWith(selectedMonth)),
    [items, selectedMonth]
  );

  const totals = useMemo(() => {
    const income = monthItems.filter((i) => i.type === 'income').reduce((a, b) => a + b.amount, 0);
    const expense = monthItems.filter((i) => i.type === 'expense').reduce((a, b) => a + b.amount, 0);
    return { income, expense, balance: income - expense };
  }, [monthItems]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of monthItems) {
      if (item.type !== 'expense') continue;
      map.set(item.category, (map.get(item.category) || 0) + item.amount);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [monthItems]);

  const barData = useMemo(
    () => [
      { name: 'الدخل', value: totals.income },
      { name: 'المصروفات', value: totals.expense },
    ],
    [totals]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('صيغة التاريخ غير صحيحة.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        type,
        amount: Math.round(num * 100) / 100,
        category: category.slice(0, 80),
        description: description.trim().slice(0, 300),
        date,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAmount('');
      setDescription('');
      await loadTransactions();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'transactions');
      } catch {
        setError('تعذّر حفظ المعاملة المالية.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'transactions', id));
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `transactions/${id}`);
      } catch {
        setError('تعذّر حذف المعاملة.');
      }
    }
  };

  if (!user && authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">المالية الشخصية</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          بيانات دخلك ومصروفاتك محفوظة بشكل خاص ومؤمّن لحسابك فقط. سجّل الدخول للبدء في تتبع ميزانيتك الشهرية.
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">المالية الشخصية</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            تتبع دخلك ومصروفاتك الشهرية وتصنيفها مع حفظ خاص ومؤمّن لكل حساب.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">الشهر:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="min-h-[38px] px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg tabular-nums"
          />
        </div>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            إجمالي الدخل
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {totals.income.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <TrendingDown className="w-4 h-4 text-rose-600" />
            إجمالي المصروفات
          </p>
          <p className="text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {totals.expense.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            الصافي الشهري
          </p>
          <p className={`text-2xl font-bold tabular-nums ${totals.balance >= 0 ? 'text-slate-900 dark:text-slate-100' : 'text-rose-700 dark:text-rose-400'}`}>
            {totals.balance.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Transaction Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">تسجيل عملية جديدة</h2>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                setCategory(EXPENSE_CATEGORIES[0]);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'expense' ? 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              مصروف
            </button>
            <button
              type="button"
              onClick={() => {
                setType('income');
                setCategory(INCOME_CATEGORIES[0]);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'income' ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              دخل
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">المبلغ (ج.م)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">التصنيف</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {(type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">التاريخ</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">ملاحظة (اختياري)</label>
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="وصف مختصر للعملية..."
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'جاري الحفظ...' : 'إضافة العملية'}
          </button>
        </form>

        {/* Charts & Table */}
        <div className="lg:col-span-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">مقارنة الدخل والمصروفات</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      <Cell fill="#047857" />
                      <Cell fill="#e11d48" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">توزيع المصروفات</h3>
              {expenseByCategory.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs text-slate-500">
                  سجّل أول مصروف لهذا الشهر لعرض التوزيع البياني.
                </div>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={expenseByCategory}
                        dataKey="value"
                        nameKey="name"
                        outerRadius={72}
                        label={({ name }) => name}
                      >
                        {expenseByCategory.map((_entry, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                سجل العمليات ({monthItems.length})
              </h3>
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">جاري تحميل البيانات...</div>
            ) : monthItems.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                لا توجد عمليات مسجلة في شهر {selectedMonth}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-right font-semibold px-5 py-3">التاريخ</th>
                      <th className="text-right font-semibold px-5 py-3">النوع</th>
                      <th className="text-right font-semibold px-5 py-3">التصنيف</th>
                      <th className="text-right font-semibold px-5 py-3">الوصف</th>
                      <th className="text-left font-semibold px-5 py-3">المبلغ</th>
                      <th className="px-3 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {monthItems.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className={`px-5 py-3 text-xs font-semibold whitespace-nowrap ${tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {tx.type === 'income' ? 'دخل' : 'مصروف'}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                          {tx.description || '—'}
                        </td>
                        <td className={`px-5 py-3 text-xs font-bold tabular-nums text-left whitespace-nowrap ${tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {tx.type === 'income' ? '+' : '-'}{tx.amount.toLocaleString('ar-EG')} ج.م
                        </td>
                        <td className="px-3 py-3 text-center">
                          <button
                            onClick={() => handleDelete(tx.id)}
                            aria-label="حذف"
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
