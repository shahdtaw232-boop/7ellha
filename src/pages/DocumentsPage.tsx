import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Loader2, Lock, Send, Trash2, Upload } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiJson, apiUploadWithProgress } from '../lib/api.ts';
import { db, formatFileSize, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { PrivateDocument } from '../types.ts';

interface DocumentsPageProps {
  onRequireAuth: () => void;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({ onRequireAuth }) => {
  const { user, authReady } = useAuth();
  const [docs, setDocs] = useState<PrivateDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<PrivateDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const loadDocs = useCallback(async () => {
    if (!user) return;
    try {
      const q = query(collection(db, 'documents'), where('userId', '==', user.uid), limit(50));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrivateDocument, 'id'>) }));
      setDocs(list);
      if (list.length > 0 && !activeDoc) setActiveDoc(list[0]);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'documents');
      } catch {
        setError('تعذّر تحميل مستنداتك الخاصة.');
      }
    }
  }, [user, activeDoc]);

  useEffect(() => {
    if (authReady && user) loadDocs();
  }, [authReady, user, loadDocs]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setUploading(true);
    setProgress(0);
    setError(null);
    setQaAnswer(null);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiUploadWithProgress<{
        fileId: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        extractedText: string;
        summary: string;
        keyPoints: string[];
      }>('/api/user/documents/ocr', fd, setProgress);

      const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const payload = {
        userId: user.uid,
        fileId: res.fileId,
        fileName: res.fileName.slice(0, 255),
        mimeType: res.mimeType.slice(0, 120),
        sizeBytes: res.sizeBytes,
        extractedText: res.extractedText.slice(0, 20000),
        summary: res.summary.slice(0, 4000),
        keyPoints: (res.keyPoints || []).join('\n').slice(0, 4000),
        createdAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'documents', docId), payload);
      const saved: PrivateDocument = { id: docId, ...payload };
      setDocs((prev) => [saved, ...prev]);
      setActiveDoc(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل تحليل المستند.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item: PrivateDocument) => {
    try {
      await apiJson(`/api/user/documents/${item.fileId}`, { method: 'DELETE' }).catch(() => {});
      await deleteDoc(doc(db, 'documents', item.id));
      setDocs((prev) => prev.filter((d) => d.id !== item.id));
      if (activeDoc?.id === item.id) {
        setActiveDoc(null);
        setQaAnswer(null);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `documents/${item.id}`);
      } catch {
        setError('تعذّر حذف المستند.');
      }
    }
  };

  const handleAskDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !question.trim() || asking) return;
    setAsking(true);
    setError(null);
    try {
      const res = await apiJson<{ answer: string }>('/api/ai/documents/chat', {
        method: 'POST',
        body: {
          question: question.trim(),
          extractedText: activeDoc.extractedText,
          fileName: activeDoc.fileName,
        },
      });
      setQaAnswer(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحليل السؤال على المستند.');
    } finally {
      setAsking(false);
    }
  };

  if (!user && authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">مساعد المستندات (OCR)</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          مستنداتك الشخصية محمية ولا يمكن لأي مستخدم آخر الوصول إليها. سجّل الدخول لرفع ملفاتك واستخراج النصوص وتلخيصها.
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
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">مساعد المستندات (OCR)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ارفع صورة أو ملف PDF لاستخراج النص العربي/الإنجليزي وتلخيصه وتنظيم أهم النقاط مع حماية خصوصية مستنداتك.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? `جاري الرفع والتحليل ${progress}%` : 'رفع مستند للتحليل'}
          <input
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp,text/plain"
            onChange={handleUpload}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>

      {error && (
        <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Saved Documents List */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              مستنداتي الخاصة ({docs.length})
            </h2>
          </div>
          {docs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لم ترفع أي مستند بعد. ارفع صورة أو PDF لاستخراج النص وتلخيصه.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {docs.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors ${
                    activeDoc?.id === item.id ? 'bg-emerald-50/70 dark:bg-emerald-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    onClick={() => {
                      setActiveDoc(item);
                      setQaAnswer(null);
                    }}
                    className="flex-1 text-right min-w-0 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {formatFileSize(item.sizeBytes)}
                    </p>
                  </button>
                  <button
                    onClick={() => handleDelete(item)}
                    aria-label="حذف"
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Active Document Details */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          {!activeDoc ? (
            <div className="py-20 text-center space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-500">اختر مستنداً من القائمة أو ارفع ملفاً جديداً لعرض النص والملخص.</p>
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeDoc.fileName}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums mt-1">
                  مستند خاص محمي لحسابك · {activeDoc.mimeType}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">الملخص المنظم</h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {activeDoc.summary}
                </p>
              </div>

              {activeDoc.keyPoints && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">أهم النقاط والمواعيد</h3>
                  <ul className="list-disc pr-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                    {activeDoc.keyPoints
                      .split('\n')
                      .filter(Boolean)
                      .map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">النص المستخرج (OCR)</h3>
                <pre className="max-h-64 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">
                  {activeDoc.extractedText}
                </pre>
              </div>

              <form onSubmit={handleAskDoc} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  اسأل سؤالاً عن هذا المستند
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="مثال: ما هو الموعد النهائي أو المبلغ المذكور؟"
                    className="flex-1 min-h-[42px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center gap-1.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    سؤال
                  </button>
                </div>
                {qaAnswer && (
                  <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {qaAnswer}
                  </div>
                )}
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
