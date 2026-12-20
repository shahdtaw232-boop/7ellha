import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Search, ShoppingBag } from 'lucide-react';
import { apiJson } from '../lib/api.ts';
import { isValidSafeUrl } from '../lib/firebase.ts';
import type { ShoppingSource } from '../types.ts';

interface ShoppingPageProps {
  initialQuery?: string;
}

export const ShoppingPage: React.FC<ShoppingPageProps> = ({ initialQuery }) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    summary: string;
    sources: ShoppingSource[];
    searchedAt: string;
  } | null>(null);

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiJson<{
        summary: string;
        sources: ShoppingSource[];
        searchedAt: string;
      }>('/api/ai/shopping', {
        method: 'POST',
        body: { query: query.trim() },
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر البحث عن الأسعار حالياً.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          مساعد التسوق ومقارنة الأسعار
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          يعتمد هذا المساعد على بحث مباشر في المصادر المتاحة على الإنترنت مع إرفاق روابط المصادر وتاريخ الاسترجاع. لن يختلق النظام أي أسعار غير موثقة.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="مثال: آلة حاسبة علمية Casio fx-991AR X في مصر"
            className="w-full min-h-[44px] pr-10 pl-4 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
          قارن الأسعار
        </button>
      </form>

      {error && (
        <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              نتائج المقارنة الموثقة
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              تاريخ الاسترجاع: {new Date(result.searchedAt).toLocaleString('ar-EG')}
            </span>
          </div>

          <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
            {result.summary}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              المصادر وروابط المتاجر ({result.sources.length})
            </h3>
            {result.sources.length === 0 ? (
              <p className="text-xs text-slate-500">
                لم يرجع البحث المباشر روابط خارجية إضافية لهذا الاستعلام. يُنصح بالتحقق من الأسعار مباشرة داخل المتاجر الرسمية قبل الشراء.
              </p>
            ) : (
              <ul className="space-y-2">
                {result.sources
                  .filter((s) => isValidSafeUrl(s.url))
                  .map((source, idx) => (
                    <li key={idx}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-600 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        <span className="truncate font-medium">{source.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      </a>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
