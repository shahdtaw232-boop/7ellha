import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  FileText,
  Loader2,
  Send,
  ShoppingBag,
  Wallet,
  Wrench,
  MessageSquareText,
} from 'lucide-react';
import { apiJson } from '../lib/api.ts';
import type { CentralRouterResponse, EducationSystem, PageId } from '../types.ts';

interface HomePageProps {
  systems: EducationSystem[];
  publishedCount: number;
  onNavigate: (page: PageId, options?: { systemId?: string; prefill?: string }) => void;
}

const TRACK_CARDS = [
  {
    code: 'general-secondary',
    title: 'الثانوية العامة',
    subtitle: 'علمي علوم · علمي رياضة · أدبي',
    image: '/src/assets/images/edu_general_secondary_1797795835976.jpg',
  },
  {
    code: 'industrial-tech',
    title: 'الثانوي الفني الصناعي',
    subtitle: 'كهرباء · ميكانيكا · إلكترونيات',
    image: '/src/assets/images/edu_technical_industrial_1797795835900.jpg',
  },
  {
    code: 'commercial-tech',
    title: 'الثانوي الفني التجاري',
    subtitle: 'محاسبة · تسويق · إدارة وتأمينات',
    image: '/src/assets/images/edu_commercial_finance_1797795838668.jpg',
  },
  {
    code: 'agricultural-tech',
    title: 'الزراعي والتطبيقي',
    subtitle: 'إنتاج نباتي وحيواني · تكنولوجيا تطبيقية',
    image: '/src/assets/images/edu_agricultural_applied_1797795836829.jpg',
  },
];

const EVERYDAY_SERVICES: Array<{
  id: PageId;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'ai-edu',
    title: 'المساعد التعليمي الموثّق',
    description: 'اسأل بالعربية واحصل على إجابات مستخرجة من الكتب والملفات المرفوعة فقط مع ذكر الصفحة والمصدر.',
    icon: MessageSquareText,
  },
  {
    id: 'finance',
    title: 'إدارة المالية الشخصية',
    description: 'سجّل الدخل والمصروفات، صنّف عملياتك، وتابع ملخصك الشهري بالرسوم البيانية لحسابك الخاص.',
    icon: Wallet,
  },
  {
    id: 'shopping',
    title: 'مساعد التسوق والأسعار',
    description: 'قارن أسعار المنتجات عبر نتائج بحث فعلية وموثقة بروابط المصادر وتاريخ الاسترجاع.',
    icon: ShoppingBag,
  },
  {
    id: 'home-repair',
    title: 'مساعد الأعطال المنزلية',
    description: 'صف العطل المنزلي لتصلك خطوات فحص آمنة وتحذير واضح متى يلزم استدعاء فني متخصص.',
    icon: Wrench,
  },
  {
    id: 'documents',
    title: 'مساعد المستندات (OCR)',
    description: 'ارفع صور المستندات أو ملفات PDF الخاصة لاستخراج النص وتلخيصه وحفظه بشكل محمي لحسابك.',
    icon: FileText,
  },
  {
    id: 'organizer',
    title: 'المنظم اليومي للمهام',
    description: 'خطّط يومك وجدول المذاكرة مع أولويات ومواعيد استحقاق ومتابعة الإنجاز.',
    icon: CalendarCheck,
  },
];

const QUICK_PROMPTS = [
  'أحتاج كتاب أساسيات الكهرباء للمدرسة الصناعية',
  'أريد تنظيم مصاريفي الشهرية',
  'عندي عطل تسريب مياه تحت الحوض',
  'أحتاج استخراج النص من صورة مستند',
];

export const HomePage: React.FC<HomePageProps> = ({ systems, publishedCount, onNavigate }) => {
  const [problem, setProblem] = useState('');
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeResult, setRouteResult] = useState<CentralRouterResponse | null>(null);

  const handleRouteSubmit = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const queryText = (customText ?? problem).trim();
    if (!queryText) return;
    if (customText) setProblem(customText);
    setRouting(true);
    setRouteError(null);
    setRouteResult(null);
    try {
      const data = await apiJson<CentralRouterResponse>('/api/ai/central-router', {
        method: 'POST',
        body: { problem: queryText },
      });
      setRouteResult(data);
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : 'تعذّر تحليل الطلب حالياً.');
    } finally {
      setRouting(false);
    }
  };

  const resolveSystemIdByCode = (code: string): string | undefined => {
    return systems.find((s) => s.code === code)?.id;
  };

  return (
    <div className="space-y-20 pb-8">
      {/* Editorial Split Hero */}
      <section className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Text & Central AI Router Column */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  منصة الحلول اليومية · المكتبة التعليمية المصرية
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.2] text-slate-900 dark:text-slate-100">
                  كل حلولك الدراسية واليومية في مكان واحد موثّق
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  منصة عربية متكاملة تساعد طلاب الثانوية العامة والفنية في مصر على الوصول للمصادر التعليمية المرفوعة، وتوفر أدوات عملية لإدارة الميزانية والمهام والمستندات والأعطال المنزلية.
                </p>
              </div>

              {/* Central AI Problem Router */}
              <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    اوصف ما تحتاجه وسنوجّهك للأداة المناسبة
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    اكتب طلبك بالعربية باللغة الطبيعية، مثل البحث عن كتاب أو تنظيم مصروفاتك.
                  </p>
                </div>

                <form onSubmit={handleRouteSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={problem}
                    onChange={(e) => setProblem(e.target.value)}
                    placeholder="مثال: أحتاج ملخص فيزياء أو أريد مقارنة سعر لابتوب..."
                    className="flex-1 min-h-[44px] px-4 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={routing || !problem.trim()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {routing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    وجّهني
                  </button>
                </form>

                {/* Quick clickable examples */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                  {QUICK_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => handleRouteSubmit(undefined, sample)}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-4 decoration-slate-300 dark:decoration-slate-700 transition-colors cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                {routeError && (
                  <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3.5 py-2.5">
                    {routeError}
                  </p>
                )}

                {routeResult && (
                  <div className="bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-900 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        القسم المقترح: {routeResult.targetLabel}
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {routeResult.explanation}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        onNavigate(routeResult.targetPage, {
                          prefill: routeResult.suggestedQuery || problem,
                        })
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      فتح القسم
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Quiet Key Facts Strip */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">
                  {systems.length > 0 ? systems.length : 5} أنظمة تعليمية مصرية
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{publishedCount} مورد تعليمي منشور حالياً</span>
                <span aria-hidden="true">·</span>
                <span>إجابات موثقة بالمصادر فقط</span>
              </div>
            </div>

            {/* Hero Visual Column */}
            <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-[460px] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
              <img
                src="/src/assets/images/hero_egyptian_study_1797795835405.jpg"
                alt="مكتب دراسة حديث في القاهرة يطل على عمارة تاريخية"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent flex items-end p-6 sm:p-8">
                <div className="text-white space-y-2 max-w-md">
                  <p className="text-xs font-medium text-emerald-300">
                    أولوية خاصة لطلاب التعليم العام والفني
                  </p>
                  <p className="text-lg font-semibold leading-snug">
                    تصفح حسب النظام والصف والشعبة، عاين ملفات PDF، واسأل المساعد الذكي داخل المناهج المرفوعة.
                  </p>
                  <button
                    onClick={() => onNavigate('library')}
                    className="inline-flex items-center gap-2 mt-2 text-sm font-semibold text-white underline underline-offset-4 hover:text-emerald-300 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    تصفح المكتبة التعليمية
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Education Tracks Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              01. المكتبة التعليمية المصرية
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
              هيكل منظم يغطي التعليم الثانوي العام والصناعي والتجاري والزراعي والتطبيقي والمهني حسب الصف والشعبة والعام الدراسي والترم.
            </p>
          </div>
          <button
            onClick={() => onNavigate('library')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            عرض كل الموارد
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {TRACK_CARDS.map((card) => (
            <button
              key={card.code}
              onClick={() =>
                onNavigate('library', { systemId: resolveSystemIdByCode(card.code) })
              }
              className="group text-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-emerald-500/60 transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <img
                  src={card.image}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {card.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {card.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Everyday Services Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            02. خدمات الحياة اليومية
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
            أدوات عملية متكاملة تعمل ببيانات حقيقية محفوظة لكل مستخدم بشكل منفصل ومؤمّن.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {EVERYDAY_SERVICES.map((service) => {
            const Icon = service.icon;
            return (
              <button
                key={service.id}
                onClick={() => onNavigate(service.id)}
                className="group text-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 hover:border-emerald-500/60 transition-colors cursor-pointer flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {service.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {service.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  فتح الأداة
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
