import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, Wrench } from 'lucide-react';
import { apiJson } from '../lib/api.ts';
import type { HomeRepairResponse } from '../types.ts';

interface HomeRepairPageProps {
  initialQuery?: string;
}

const SEVERITY_MAP = {
  low: { label: 'منخفضة الخطورة', cls: 'text-emerald-700 dark:text-emerald-400' },
  medium: { label: 'متوسطة الخطورة', cls: 'text-amber-700 dark:text-amber-400' },
  high: { label: 'عالية الخطورة — يرجى الحذر', cls: 'text-rose-700 dark:text-rose-400' },
};

export const HomeRepairPage: React.FC<HomeRepairPageProps> = ({ initialQuery }) => {
  const [problem, setProblem] = useState(initialQuery || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guide, setGuide] = useState<HomeRepairResponse | null>(null);

  useEffect(() => {
    if (initialQuery) setProblem(initialQuery);
  }, [initialQuery]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem.trim() || loading) return;
    setLoading(true);
    setError(null);
    setGuide(null);
    try {
      const res = await apiJson<HomeRepairResponse>('/api/ai/home-repair', {
        method: 'POST',
        body: { problem: problem.trim() },
      });
      setGuide(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحليل المشكلة المنزلية حالياً.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          مساعد المشكلات المنزلية
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          صف العطل المنزلي لتصلك خطوات فحص آمنة ومنظمة مع تحذيرات السلامة والتنبيه الصريح عند الحاجة إلى فني متخصص.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <textarea
          rows={4}
          value={problem}
          onChange={(e) => setProblem(e.target.value)}
          placeholder="مثال: تسريب مياه بسيط أسفل حوض المطبخ، أو الثلاجة لا تبرد جيداً..."
          className="w-full p-4 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-xs text-slate-500">
            {['تسريب مياه تحت الحوض', 'مفتاح الإضاءة لا يعمل', 'صوت مرتفع في الغسالة'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setProblem(s)}
                className="underline underline-offset-4 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={loading || !problem.trim()}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            تحليل المشكلة
          </button>
        </div>
      </form>

      {error && (
        <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {guide && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">خطة الفحص والمعالجة الآمنة</h2>
            <span className={`text-xs font-bold ${SEVERITY_MAP[guide.severity].cls}`}>
              درجة الخطورة: {SEVERITY_MAP[guide.severity].label}
            </span>
          </div>

          <div
            className={`rounded-xl p-4 border flex items-start gap-3 ${
              guide.requiresTechnician
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
            }`}
          >
            {guide.requiresTechnician ? (
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-xs leading-relaxed">
              <p className="font-bold">
                {guide.requiresTechnician
                  ? 'يُنصح باستدعاء فني متخصص وعدم محاولة الإصلاح الداخلي بنفسك'
                  : 'إرشادات السلامة قبل البدء'}
              </p>
              <p>{guide.safetyWarning}</p>
            </div>
          </div>

          {guide.possibleCauses.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">الأسباب المحتملة</h3>
              <ul className="list-disc pr-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                {guide.possibleCauses.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {guide.steps.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">الخطوات المقترحة</h3>
              <ol className="space-y-2.5">
                {guide.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {guide.toolsNeeded.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">الأدوات المطلوبة</h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {guide.toolsNeeded.join(' · ')}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
