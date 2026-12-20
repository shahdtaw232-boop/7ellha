import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  MessageSquareText,
  Search,
  X,
} from 'lucide-react';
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
import { fetchProtectedBlobUrl } from '../lib/api.ts';
import { db, formatFileSize, handleFirestoreError, isValidSafeUrl, OperationType } from '../lib/firebase.ts';
import type { EducationalResource, PlatformCatalog, ResourceTerm } from '../types.ts';

interface LibraryPageProps {
  catalog: PlatformCatalog;
  resources: EducationalResource[];
  loading: boolean;
  error: string | null;
  initialSystemId?: string;
  initialQuery?: string;
  onAskAI: (resourceId: string) => void;
  onRequireAuth: () => void;
  onOpenAdmin?: () => void;
}

const TERM_LABELS: Record<ResourceTerm, string> = {
  first: 'الترم الأول',
  second: 'الترم الثاني',
  full: 'العام كامل',
};

export const LibraryPage: React.FC<LibraryPageProps> = ({
  catalog,
  resources,
  loading,
  error,
  initialSystemId,
  initialQuery,
  onAskAI,
  onRequireAuth,
  onOpenAdmin,
}) => {
  const { user, isAdmin } = useAuth();
  const [search, setSearch] = useState(initialQuery || '');
  const [systemId, setSystemId] = useState(initialSystemId || '');
  const [gradeId, setGradeId] = useState('');
  const [specId, setSpecId] = useState('');
  const [yearId, setYearId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [term, setTerm] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [previewResource, setPreviewResource] = useState<EducationalResource | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    setPreviewError(null);
    if (!previewResource?.fileId) {
      setPreviewBlobUrl(null);
      return;
    }
    if (previewResource.published) {
      setPreviewBlobUrl(`/api/files/${previewResource.fileId}/view`);
      return;
    }
    setPreviewBlobUrl(null);
    fetchProtectedBlobUrl(`/api/files/${previewResource.fileId}/view`)
      .then((url) => {
        activeUrl = url;
        setPreviewBlobUrl(url);
      })
      .catch((err) => {
        setPreviewError(err instanceof Error ? err.message : 'تعذّر فتح معاينة المسودة.');
      });
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [previewResource]);

  useEffect(() => {
    if (initialSystemId !== undefined) setSystemId(initialSystemId);
  }, [initialSystemId]);

  useEffect(() => {
    if (initialQuery) setSearch(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!user) {
      setFavoriteIds(new Set());
      return;
    }
    const q = query(collection(db, 'favorites'), where('userId', '==', user.uid), limit(100));
    getDocs(q)
      .then((snap) => {
        setFavoriteIds(new Set(snap.docs.map((d) => String(d.data().resourceId))));
      })
      .catch(() => {
        // silent fallback
      });
  }, [user]);

  const filteredGrades = useMemo(
    () => (systemId ? catalog.grades.filter((g) => g.systemId === systemId) : catalog.grades),
    [catalog.grades, systemId]
  );

  const filteredSpecs = useMemo(
    () => (systemId ? catalog.specializations.filter((s) => s.systemId === systemId) : catalog.specializations),
    [catalog.specializations, systemId]
  );

  const filteredSubjects = useMemo(
    () => (systemId ? catalog.subjects.filter((s) => s.systemId === systemId) : catalog.subjects),
    [catalog.subjects, systemId]
  );

  const nameMap = useMemo(() => {
    return {
      systems: Object.fromEntries(catalog.systems.map((s) => [s.id, s.nameAr])),
      grades: Object.fromEntries(catalog.grades.map((g) => [g.id, g.nameAr])),
      specs: Object.fromEntries(catalog.specializations.map((s) => [s.id, s.nameAr])),
      years: Object.fromEntries(catalog.academicYears.map((y) => [y.id, y.label])),
      subjects: Object.fromEntries(catalog.subjects.map((s) => [s.id, s.nameAr])),
      categories: Object.fromEntries(catalog.categories.map((c) => [c.id, c.nameAr])),
    };
  }, [catalog]);

  const visibleResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((res) => {
      if (!res.published && !isAdmin) return false;
      if (systemId && res.systemId !== systemId) return false;
      if (gradeId && res.gradeId !== gradeId) return false;
      if (specId && res.specializationId !== specId) return false;
      if (yearId && res.academicYearId !== yearId) return false;
      if (subjectId && res.subjectId !== subjectId) return false;
      if (categoryId && res.categoryId !== categoryId) return false;
      if (term && res.term !== term) return false;
      if (q) {
        const hay = `${res.title} ${res.description || ''} ${nameMap.subjects[res.subjectId] || ''} ${nameMap.grades[res.gradeId] || ''} ${res.fileName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, isAdmin, systemId, gradeId, specId, yearId, subjectId, categoryId, term, search, nameMap]);

  const toggleFavorite = async (res: EducationalResource) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const favId = `${user.uid}_${res.id}`.slice(0, 128);
    const ref = doc(db, 'favorites', favId);
    try {
      if (favoriteIds.has(res.id)) {
        await deleteDoc(ref);
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          next.delete(res.id);
          return next;
        });
        setFeedback('تمت إزالة المورد من المفضلة.');
      } else {
        await setDoc(ref, {
          userId: user.uid,
          resourceId: res.id,
          resourceTitle: res.title.slice(0, 200),
          createdAt: serverTimestamp(),
        });
        setFavoriteIds((prev) => new Set(prev).add(res.id));
        setFeedback('تم حفظ المورد في المفضلة.');
      }
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'favorites');
    }
  };

  const handleDownload = async (res: EducationalResource) => {
    if (!res.fileId) return;
    // Log download in Firestore if authenticated
    if (user) {
      const logId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setDoc(doc(db, 'downloads', logId), {
        resourceId: res.id,
        resourceTitle: res.title.slice(0, 200),
        userId: user.uid,
        downloadedAt: serverTimestamp(),
      }).catch(() => {
        // non-blocking
      });
    }
    const a = document.createElement('a');
    a.href = `/api/files/${res.fileId}/download`;
    a.download = res.fileName || `${res.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const resetFilters = () => {
    setSearch('');
    setSystemId('');
    setGradeId('');
    setSpecId('');
    setYearId('');
    setSubjectId('');
    setCategoryId('');
    setTerm('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
            المكتبة التعليمية المصرية
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            تصفح الكتب والملخصات والملفات التعليمية المنشورة والمرفوعة فعلياً حسب النظام والصف والشعبة والمادة.
          </p>
        </div>
        {isAdmin && onOpenAdmin && (
          <button
            onClick={onOpenAdmin}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            إدارة ورفع الموارد
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الكتاب أو المادة أو الصف..."
              className="w-full min-h-[42px] pr-10 pl-4 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            onClick={resetFilters}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            مسح الفلاتر
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <select
            value={systemId}
            onChange={(e) => {
              setSystemId(e.target.value);
              setGradeId('');
              setSpecId('');
              setSubjectId('');
            }}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل أنظمة التعليم</option>
            {catalog.systems.map((s) => (
              <option key={s.id} value={s.id}>{s.nameAr}</option>
            ))}
          </select>

          <select
            value={gradeId}
            onChange={(e) => setGradeId(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل الصفوف</option>
            {filteredGrades.map((g) => (
              <option key={g.id} value={g.id}>{g.nameAr}</option>
            ))}
          </select>

          <select
            value={specId}
            onChange={(e) => setSpecId(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل الشعب والتخصصات</option>
            {filteredSpecs.map((sp) => (
              <option key={sp.id} value={sp.id}>{sp.nameAr}</option>
            ))}
          </select>

          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل المواد</option>
            {filteredSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>{sub.nameAr}</option>
            ))}
          </select>

          <select
            value={yearId}
            onChange={(e) => setYearId(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل الأعوام</option>
            {catalog.academicYears.map((y) => (
              <option key={y.id} value={y.id}>{y.label}</option>
            ))}
          </select>

          <select
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">كل الفصول الدراسية</option>
            <option value="first">الترم الأول</option>
            <option value="second">الترم الثاني</option>
            <option value="full">العام كامل</option>
          </select>
        </div>

        {/* Category segmented buttons */}
        {catalog.categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              onClick={() => setCategoryId('')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                categoryId === ''
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              الكل
            </button>
            {catalog.categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategoryId(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  categoryId === cat.id
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat.nameAr}
              </button>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-4 py-2.5">
          {feedback}
        </div>
      )}

      {error && (
        <div className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl p-5">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : visibleResources.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            لا توجد موارد تعليمية منشورة مطابقة حالياً
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            تعرض المنصة فقط الكتب والملفات التي تم رفعها والتحقق منها ونشرها فعلياً عبر الإدارة — لا يتم عرض أي كتب وهمية أو غير مرفوعة.
          </p>
          {isAdmin && onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              رفع أول مورد تعليمي من لوحة التحكم
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleResources.map((res) => {
            const isFav = favoriteIds.has(res.id);
            const KindIcon =
              res.resourceKind === 'video'
                ? Film
                : res.resourceKind === 'image'
                ? ImageIcon
                : FileText;

            return (
              <article
                key={res.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  {/* Quiet unboxed metadata line (Zero-Pill discipline) */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span>{nameMap.systems[res.systemId] || 'نظام تعليمي'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{nameMap.grades[res.gradeId] || 'صف'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{TERM_LABELS[res.term]}</span>
                    {!res.published && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">مسودة غير منشورة</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {res.title}
                    </h2>
                    <button
                      onClick={() => toggleFavorite(res)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                      className={`p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
                        isFav
                          ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {res.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {res.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <KindIcon className="w-3.5 h-3.5" />
                    <span>{nameMap.subjects[res.subjectId] || 'مادة'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{nameMap.categories[res.categoryId] || res.resourceKind}</span>
                    {res.sizeBytes ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatFileSize(res.sizeBytes)}</span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  {res.fileId && (
                    <>
                      <button
                        onClick={() => setPreviewResource(res)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        معاينة
                      </button>
                      <button
                        onClick={() => handleDownload(res)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        تحميل
                      </button>
                    </>
                  )}
                  {res.resourceKind === 'video' && isValidSafeUrl(res.videoUrl) && (
                    <a
                      href={res.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      مشاهدة الفيديو
                    </a>
                  )}
                  {(res.indexedChunks || 0) > 0 && (
                    <button
                      onClick={() => onAskAI(res.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg cursor-pointer"
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      اسأل عنه
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewResource && previewResource.fileId && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {previewResource.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {previewResource.fileName} · {formatFileSize(previewResource.sizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownload(previewResource)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  تحميل
                </button>
                <button
                  onClick={() => setPreviewResource(null)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 overflow-auto flex items-center justify-center p-2">
              {previewError ? (
                <p className="text-sm text-rose-700 dark:text-rose-400 p-6 text-center">{previewError}</p>
              ) : !previewBlobUrl ? (
                <p className="text-sm text-slate-500 p-6">جاري تحميل المعاينة...</p>
              ) : previewResource.mimeType?.startsWith('image/') ? (
                <img
                  src={previewBlobUrl}
                  alt={previewResource.title}
                  className="max-w-full max-h-full object-contain rounded"
                />
              ) : (
                <iframe
                  title={previewResource.title}
                  src={previewBlobUrl}
                  className="w-full h-full rounded border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
