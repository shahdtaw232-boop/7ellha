import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, Loader2, Send } from 'lucide-react';
import { addDoc, collection, doc, serverTimestamp, setDoc, updateDoc, increment } from 'firebase/firestore';
import { apiJson } from '../lib/api.ts';
import { db } from '../lib/firebase.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import type { EducationalResource, PlatformCatalog, RAGCitation } from '../types.ts';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: RAGCitation[];
  foundInDocuments?: boolean;
  followUpSuggestions?: string[];
}

interface AIEduPageProps {
  catalog: PlatformCatalog;
  resources: EducationalResource[];
  initialResourceId?: string;
  initialQuery?: string;
}

export const AIEduPage: React.FC<AIEduPageProps> = ({
  catalog,
  resources,
  initialResourceId,
  initialQuery,
}) => {
  const { user } = useAuth();
  const [selectedResourceId, setSelectedResourceId] = useState(initialResourceId || '');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [question, setQuestion] = useState(initialQuery || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const indexedResources = resources.filter((r) => r.published && (r.indexedChunks || 0) > 0);

  useEffect(() => {
    if (initialResourceId) setSelectedResourceId(initialResourceId);
  }, [initialResourceId]);

  useEffect(() => {
    if (initialQuery) setQuestion(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const persistTurn = async (q: string, reply: string, citations: RAGCitation[]) => {
    if (!user) return;
    try {
      let convId = conversationId;
      if (!convId) {
        convId = `edu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'conversations', convId), {
          userId: user.uid,
          assistantType: 'edu',
          title: q.slice(0, 80),
          resourceId: selectedResourceId || '',
          messageCount: 0,
          lastMessage: q.slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setConversationId(convId);
      }

      const msgsRef = collection(db, 'conversations', convId, 'messages');
      await addDoc(msgsRef, {
        role: 'user',
        content: q.slice(0, 12000),
        createdAt: serverTimestamp(),
      });
      await addDoc(msgsRef, {
        role: 'assistant',
        content: reply.slice(0, 12000),
        sourcesText: citations.map((c) => `${c.title} (ص ${c.pageNumber})`).join(' · ').slice(0, 4000),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'conversations', convId), {
        messageCount: increment(2),
        lastMessage: reply.slice(0, 250),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking conversation persistence
    }
  };

  const askQuestion = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const q = (overrideText ?? question).trim();
    if (!q || loading) return;

    setError(null);
    setQuestion('');
    const nextHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setLoading(true);

    try {
      const res = await apiJson<{
        answer: string;
        foundInDocuments: boolean;
        citations: RAGCitation[];
        followUpSuggestions?: string[];
      }>('/api/ai/edu-assistant', {
        method: 'POST',
        body: {
          question: q,
          resourceId: selectedResourceId || undefined,
          subjectId: selectedSubjectId || undefined,
          history: nextHistory,
        },
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          citations: res.citations,
          foundInDocuments: res.foundInDocuments,
          followUpSuggestions: res.followUpSuggestions,
        },
      ]);
      await persistTurn(q, res.answer, res.citations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر معالجة السؤال حالياً.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Filter / Scope Sidebar */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              المساعد التعليمي الموثّق
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              يبحث هذا المساعد فعلياً داخل الكتب والملفات المفهرسة المرفوعة من الإدارة فقط، ويعرض اسم الكتاب ورقم الصفحة دون اختلاق معلومات.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                تحديد كتاب أو ملف محدد (اختياري)
              </label>
              <select
                value={selectedResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">البحث في جميع الملفات المنشورة المفهرسة</option>
                {indexedResources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.indexedChunks} مقطع)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                تصفية حسب المادة (اختياري)
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="">كل المواد</option>
                {catalog.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.nameAr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              الملفات المفهرسة المتاحة ({indexedResources.length})
            </p>
            {indexedResources.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                لا توجد ملفات مفهرسة بعد. عند رفع ملف PDF أو نصي من لوحة تحكم المسؤول ستظهر هنا تلقائياً.
              </p>
            ) : (
              <ul className="space-y-2 max-h-56 overflow-y-auto">
                {indexedResources.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => setSelectedResourceId(r.id)}
                      className={`w-full text-right text-xs px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        selectedResourceId === r.id
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-semibold block truncate">{r.title}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {r.pageCount || 1} صفحة · {r.indexedChunks || 0} مقطع مفهرس
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Chat Area */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[600px] max-h-[78vh]">
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-3">
                <FileText className="w-10 h-10 text-emerald-700 dark:text-emerald-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  اسأل أي سؤال من الكتب المرفوعة
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                  يعتمد النظام على استرجاع المقاطع النصية الفعلية من الملفات المنشورة، ولن يخترع إجابات من خارج المصادر المرفوعة.
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`space-y-3 ${
                    msg.role === 'user' ? 'flex flex-col items-start' : ''
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        المصادر المسترجعة:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {msg.citations.map((cit, cIdx) => (
                          <div
                            key={cIdx}
                            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1"
                          >
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {cit.title}
                            </p>
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {cit.subjectName} · صفحة {cit.pageNumber} · {cit.sectionTitle}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {cit.snippet}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.followUpSuggestions && msg.followUpSuggestions.length > 0 && idx === messages.length - 1 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.followUpSuggestions.map((s) => (
                        <button
                          key={s}
                          onClick={() => askQuestion(undefined, s)}
                          className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                جاري البحث في الملفات المرفوعة وتوليد الإجابة الموثّقة...
              </div>
            )}

            {error && (
              <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
                {error}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={askQuestion}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="اكتب سؤالك الدراسي باللغة العربية..."
              className="flex-1 min-h-[44px] px-4 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              إرسال
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
