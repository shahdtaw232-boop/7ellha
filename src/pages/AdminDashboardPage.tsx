import React, { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiJson, apiUploadWithProgress } from '../lib/api.ts';
import { db, formatFileSize, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { initializeEgyptianCatalog } from '../lib/seedCatalog.ts';
import type { EducationalResource, PlatformCatalog, ResourceKind, ResourceTerm } from '../types.ts';

interface AdminDashboardPageProps {
  catalog: PlatformCatalog;
  resources: EducationalResource[];
  onRefresh: () => Promise<void>;
}

interface AdminStats {
  totalFiles: number;
  publishedFiles: number;
  draftFiles: number;
  totalBytes: number;
  totalDownloads: number;
  totalIndexedChunks: number;
}

type AdminTab = 'overview' | 'resources' | 'catalog';

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  catalog,
  resources,
  onRefresh,
}) => {
  const { user, isAdmin, authReady } = useAuth();
  const [tab, setTab] = useState<AdminTab>('resources');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initializingCatalog, setInitializingCatalog] = useState(false);

  // Resource upload form state
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [systemId, setSystemId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [specId, setSpecId] = useState('');
  const [yearId, setYearId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [term, setTerm] = useState<ResourceTerm>('first');
  const [resourceKind, setResourceKind] = useState<ResourceKind>('pdf');
  const [videoUrl, setVideoUrl] = useState('');
  const [published, setPublished] = useState(true);
  const [verifiedSource, setVerifiedSource] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [searchFilter, setSearchFilter] = useState('');
  const [editingResource, setEditingResource] = useState<EducationalResource | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTerm, setEditTerm] = useState<ResourceTerm>('first');
  const [savingEdit, setSavingEdit] = useState(false);

  // Quick taxonomy add state
  const [newSysName, setNewSysName] = useState('');
  const [newSysCode, setNewSysCode] = useState('');
  const [newGradeName, setNewGradeName] = useState('');
  const [newGradeSys, setNewGradeSys] = useState('');
  const [newSpecName, setNewSpecName] = useState('');
  const [newSpecSys, setNewSpecSys] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectSys, setNewSubjectSys] = useState('');
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolSys, setNewSchoolSys] = useState('');

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await apiJson<AdminStats>('/api/admin/stats');
      setStats(data);
    } catch {
      // handled silently
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) loadStats();
  }, [isAdmin, loadStats]);

  useEffect(() => {
    if (!systemId && catalog.systems[0]) setSystemId(catalog.systems[0].id);
    if (!yearId && catalog.academicYears[0]) setYearId(catalog.academicYears[0].id);
    if (!categoryId && catalog.categories[0]) setCategoryId(catalog.categories[0].id);
  }, [catalog, systemId, yearId, categoryId]);

  useEffect(() => {
    const validGrades = catalog.grades.filter((g) => g.systemId === systemId);
    if (validGrades.length > 0 && !validGrades.some((g) => g.id === gradeId)) {
      setGradeId(validGrades[0].id);
    }
    const validSubs = catalog.subjects.filter((s) => s.systemId === systemId);
    if (validSubs.length > 0 && !validSubs.some((s) => s.id === subjectId)) {
      setSubjectId(validSubs[0].id);
    }
  }, [systemId, catalog.grades, catalog.subjects, gradeId, subjectId]);

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-slate-500">جاري التحقق من الصلاحيات...</div>;
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          وصول مقيّد — للمسؤول فقط
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          هذه اللوحة محمية من الخادم وقواعد أمان قاعدة البيانات. لا يمكن لحسابات المستخدمين العاديين الوصول إليها أو تعديل المحتوى التعليمي.
        </p>
      </div>
    );
  }

  const handleInitCatalog = async () => {
    setInitializingCatalog(true);
    setError(null);
    setNotice(null);
    try {
      await initializeEgyptianCatalog();
      await onRefresh();
      setNotice('تم تجهيز الهيكل التعليمي المصري الأساسي بنجاح (الثانوية العامة، الصناعي، التجاري، الزراعي، التطبيقي).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تجهيز الهيكل التعليمي.');
    } finally {
      setInitializingCatalog(false);
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!resTitle.trim() || !systemId || !gradeId || !yearId || !subjectId || !categoryId) {
      setError('يرجى إكمال الحقول الأساسية (العنوان، النظام، الصف، العام، المادة، النوع).');
      return;
    }

    if (resourceKind !== 'video' && !selectedFile) {
      setError('يرجى اختيار ملف PDF أو صورة أو نص لرفعه.');
      return;
    }

    if (resourceKind === 'video' && !videoUrl.startsWith('https://') && !videoUrl.startsWith('http://')) {
      setError('يرجى إدخال رابط فيديو صحيح يبدأ بـ https://');
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      const resourceId = `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const subjectName = catalog.subjects.find((s) => s.id === subjectId)?.nameAr || 'مادة';

      let uploadedMeta: {
        fileId?: string;
        fileName?: string;
        mimeType?: string;
        sizeBytes?: number;
        pageCount?: number;
        indexedChunks?: number;
        extractionWarning?: string;
      } = {};

      if (resourceKind !== 'video' && selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('resourceId', resourceId);
        fd.append('title', resTitle.trim());
        fd.append('subjectId', subjectId);
        fd.append('subjectName', subjectName);
        fd.append('published', String(published));

        uploadedMeta = await apiUploadWithProgress('/api/admin/upload', fd, setUploadProgress);
      }

      await setDoc(doc(db, 'resources', resourceId), {
        title: resTitle.trim().slice(0, 200),
        description: resDesc.trim().slice(0, 1500),
        systemId,
        gradeId,
        specializationId: specId || '',
        academicYearId: yearId,
        subjectId,
        categoryId,
        term,
        resourceKind,
        fileId: uploadedMeta.fileId || '',
        fileName: uploadedMeta.fileName || '',
        mimeType: uploadedMeta.mimeType || '',
        sizeBytes: uploadedMeta.sizeBytes || 0,
        pageCount: uploadedMeta.pageCount || 0,
        indexedChunks: uploadedMeta.indexedChunks || 0,
        videoUrl: resourceKind === 'video' ? videoUrl.trim().slice(0, 500) : '',
        published,
        verifiedSource,
        uploadedBy: user.uid,
        downloadCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setResTitle('');
      setResDesc('');
      setVideoUrl('');
      setSelectedFile(null);
      setUploadProgress(0);
      await Promise.all([onRefresh(), loadStats()]);

      const warn = uploadedMeta.extractionWarning ? ` (${uploadedMeta.extractionWarning})` : '';
      setNotice(
        `تم حفظ المورد بنجاح${uploadedMeta.indexedChunks ? ` وفهرسة ${uploadedMeta.indexedChunks} مقطع نصي للمساعد الذكي` : ''}.${warn}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل رفع المورد التعليمي.');
    } finally {
      setUploading(false);
    }
  };

  const togglePublish = async (res: EducationalResource) => {
    setError(null);
    try {
      const next = !res.published;
      await updateDoc(doc(db, 'resources', res.id), {
        published: next,
        updatedAt: serverTimestamp(),
      });
      if (res.fileId) {
        await apiJson(`/api/admin/files/${res.fileId}/publish`, {
          method: 'POST',
          body: { published: next },
        }).catch(() => {});
      }
      await Promise.all([onRefresh(), loadStats()]);
      setNotice(next ? 'تم نشر المورد للطلاب والزوار.' : 'تم تحويل المورد إلى مسودة غير منشورة.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `resources/${res.id}`);
      } catch {
        setError('تعذّر تحديث حالة النشر.');
      }
    }
  };

  const reindexResource = async (res: EducationalResource) => {
    if (!res.fileId) return;
    setError(null);
    setNotice(null);
    try {
      const result = await apiJson<{ pageCount: number; indexedChunks: number }>(
        `/api/admin/files/${res.fileId}/reindex`,
        { method: 'POST' }
      );
      await updateDoc(doc(db, 'resources', res.id), {
        pageCount: result.pageCount,
        indexedChunks: result.indexedChunks,
        updatedAt: serverTimestamp(),
      });
      await Promise.all([onRefresh(), loadStats()]);
      setNotice(`تمت إعادة فهرسة "${res.title}" (${result.indexedChunks} مقطع).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إعادة الفهرسة.');
    }
  };

  const deleteResource = async (res: EducationalResource) => {
    setError(null);
    try {
      if (res.fileId) {
        await apiJson(`/api/admin/files/${res.fileId}`, { method: 'DELETE' }).catch(() => {});
      }
      await deleteDoc(doc(db, 'resources', res.id));
      await Promise.all([onRefresh(), loadStats()]);
      setNotice(`تم حذف "${res.title}" وملفاته المفهرسة.`);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `resources/${res.id}`);
      } catch {
        setError('تعذّر حذف المورد.');
      }
    }
  };

  const addCatalogItem = async (
    col: string,
    idPrefix: string,
    payload: Record<string, unknown>,
    reset: () => void
  ) => {
    setError(null);
    try {
      const id = `${idPrefix}_${Date.now()}`;
      await setDoc(doc(db, col, id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      reset();
      await onRefresh();
      setNotice('تمت الإضافة بنجاح.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, col);
      } catch {
        setError('تعذّر إضافة العنصر.');
      }
    }
  };

  const deleteCatalogItem = async (col: string, id: string) => {
    setError(null);
    try {
      await deleteDoc(doc(db, col, id));
      await onRefresh();
      setNotice('تم الحذف بنجاح.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
      } catch {
        setError('تعذّر حذف العنصر.');
      }
    }
  };

  const filteredResources = resources.filter((r) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return r.title.toLowerCase().includes(q) || (r.fileName || '').toLowerCase().includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">لوحة تحكم المسؤول</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            إدارة الأنظمة التعليمية، رفع كتب PDF وفهرستها للمساعد الذكي، والتحكم في النشر والإحصائيات.
          </p>
        </div>

        <button
          onClick={handleInitCatalog}
          disabled={initializingCatalog}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {initializingCatalog ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
          تجهيز الهيكل التعليمي المصري الأساسي
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg w-fit">
        {[
          { id: 'resources' as AdminTab, label: 'الموارد ورفع الملفات' },
          { id: 'catalog' as AdminTab, label: 'الهيكل التعليمي' },
          { id: 'overview' as AdminTab, label: 'الإحصائيات' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-3">
          {notice}
        </div>
      )}
      {error && (
        <div className="text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
            <p className="text-xs text-slate-500">إجمالي الملفات المرفوعة</p>
            <p className="text-2xl font-bold tabular-nums">{stats?.totalFiles ?? 0}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
            <p className="text-xs text-slate-500">الموارد المنشورة / المسودات</p>
            <p className="text-2xl font-bold tabular-nums">
              {stats?.publishedFiles ?? 0} / {stats?.draftFiles ?? 0}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
            <p className="text-xs text-slate-500">إجمالي التحميلات</p>
            <p className="text-2xl font-bold tabular-nums">{stats?.totalDownloads ?? 0}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
            <p className="text-xs text-slate-500">المقاطع المفهرسة للذكاء الاصطناعي</p>
            <p className="text-2xl font-bold tabular-nums">{stats?.totalIndexedChunks ?? 0}</p>
          </div>
          <div className="col-span-2 lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span>حجم التخزين المستخدم: <strong className="tabular-nums text-slate-900 dark:text-slate-100">{formatFileSize(stats?.totalBytes)}</strong></span>
            <span>الأنظمة: <strong className="tabular-nums">{catalog.systems.length}</strong> · الصفوف: <strong className="tabular-nums">{catalog.grades.length}</strong> · المواد: <strong className="tabular-nums">{catalog.subjects.length}</strong></span>
          </div>
        </div>
      )}

      {tab === 'resources' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Upload Form */}
          <form
            onSubmit={handleCreateResource}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              رفع مورد تعليمي جديد
            </h2>

            {catalog.systems.length === 0 && (
              <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg p-3">
                اضغط أولاً على زر "تجهيز الهيكل التعليمي المصري الأساسي" بالأعلى لإضافة الأنظمة والصفوف والمواد.
              </p>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium">عنوان الكتاب أو المورد</label>
              <input
                type="text"
                required
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="مثال: كتاب أساسيات الكهرباء — الصف الأول الصناعي"
                className="w-full min-h-[40px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium">وصف مختصر</label>
              <textarea
                rows={2}
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium">النظام التعليمي</label>
                <select value={systemId} onChange={(e) => setSystemId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {catalog.systems.map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">الصف الدراسي</label>
                <select value={gradeId} onChange={(e) => setGradeId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {catalog.grades.filter((g) => !systemId || g.systemId === systemId).map((g) => <option key={g.id} value={g.id}>{g.nameAr}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">المادة</label>
                <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {catalog.subjects.filter((s) => !systemId || s.systemId === systemId).map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">التخصص (اختياري)</label>
                <select value={specId} onChange={(e) => setSpecId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="">عام</option>
                  {catalog.specializations.filter((sp) => !systemId || sp.systemId === systemId).map((sp) => <option key={sp.id} value={sp.id}>{sp.nameAr}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">العام الدراسي</label>
                <select value={yearId} onChange={(e) => setYearId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {catalog.academicYears.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">التصنيف</label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {catalog.categories.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">الترم</label>
                <select value={term} onChange={(e) => setTerm(e.target.value as ResourceTerm)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="first">الترم الأول</option>
                  <option value="second">الترم الثاني</option>
                  <option value="full">العام كامل</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">نوع الملف</label>
                <select value={resourceKind} onChange={(e) => setResourceKind(e.target.value as ResourceKind)} className="w-full min-h-[38px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="pdf">ملف PDF</option>
                  <option value="image">صورة تعليمية</option>
                  <option value="text">ملف نصي (TXT)</option>
                  <option value="video">رابط فيديو تعليمي</option>
                </select>
              </div>
            </div>

            {resourceKind === 'video' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">رابط الفيديو</label>
                <input
                  type="url"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full min-h-[40px] px-3 text-xs text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">اختر الملف (الحد الأقصى 20 MB)</label>
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp,text/plain"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 dark:text-slate-300 file:ml-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100"
                />
                {selectedFile && (
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {selectedFile.name} · {formatFileSize(selectedFile.size)}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
                نشر مباشرة للطلاب والزوار
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={verifiedSource} onChange={(e) => setVerifiedSource(e.target.checked)} />
                مصدر موثّق
              </label>
            </div>

            {uploading && (
              <div className="space-y-1">
                <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  جاري الرفع وفهرسة النص للمساعد الذكي ({uploadProgress}%)...
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'جاري الرفع والحفظ...' : 'رفع وحفظ المورد'}
            </button>
          </form>

          {/* Resource Management Table */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                الموارد المسجلة ({resources.length})
              </h2>
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="بحث في الموارد..."
                className="min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            {filteredResources.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                لا توجد موارد تعليمية مرفوعة بعد.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredResources.map((res) => (
                  <div key={res.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {res.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {res.published ? 'منشور' : 'مسودة'} · {res.resourceKind.toUpperCase()} · {formatFileSize(res.sizeBytes)} · {res.indexedChunks || 0} مقطع RAG
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setEditingResource(res);
                          setEditTitle(res.title);
                          setEditDesc(res.description || '');
                          setEditTerm(res.term);
                        }}
                        title="تعديل بيانات المورد"
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => togglePublish(res)}
                        title={res.published ? 'إلغاء النشر' : 'نشر'}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {res.published ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      {res.fileId && (
                        <button
                          onClick={() => reindexResource(res)}
                          title="إعادة فهرسة للبحث الذكي"
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => deleteResource(res)}
                        title="حذف المورد"
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {editingResource && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editTitle.trim()) return;
              setSavingEdit(true);
              setError(null);
              try {
                await updateDoc(doc(db, 'resources', editingResource.id), {
                  title: editTitle.trim().slice(0, 200),
                  description: editDesc.trim().slice(0, 1500),
                  term: editTerm,
                  updatedAt: serverTimestamp(),
                });
                setEditingResource(null);
                await onRefresh();
                setNotice('تم تحديث بيانات المورد بنجاح.');
              } catch (err) {
                try {
                  handleFirestoreError(err, OperationType.UPDATE, `resources/${editingResource.id}`);
                } catch {
                  setError('تعذّر تعديل بيانات المورد.');
                }
              } finally {
                setSavingEdit(false);
              }
            }}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">تعديل بيانات المورد</h3>
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">العنوان</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full min-h-[40px] px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">الوصف</label>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">الترم</label>
              <select
                value={editTerm}
                onChange={(e) => setEditTerm(e.target.value as ResourceTerm)}
                className="w-full min-h-[40px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="first">الترم الأول</option>
                <option value="second">الترم الثاني</option>
                <option value="full">العام كامل</option>
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {savingEdit ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Systems */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">أنظمة التعليم ({catalog.systems.length})</h3>
            <div className="space-y-2">
              <input value={newSysName} onChange={(e) => setNewSysName(e.target.value)} placeholder="اسم النظام (مثال: التعليم المزدوج)" className="w-full min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <div className="flex gap-2">
                <input value={newSysCode} onChange={(e) => setNewSysCode(e.target.value)} placeholder="dual-edu" dir="ltr" className="flex-1 min-h-[36px] px-3 text-xs text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
                <button
                  onClick={() => {
                    if (!newSysName.trim() || !newSysCode.trim()) return;
                    addCatalogItem('educationSystems', 'sys', {
                      nameAr: newSysName.trim(),
                      code: newSysCode.trim().replace(/[^a-zA-Z0-9_-]/g, '-'),
                      description: newSysName.trim(),
                      sortOrder: catalog.systems.length + 1,
                    }, () => { setNewSysName(''); setNewSysCode(''); });
                  }}
                  className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.systems.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{s.nameAr}</span>
                  <button onClick={() => deleteCatalogItem('educationSystems', s.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>

          {/* Grades */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">الصفوف ({catalog.grades.length})</h3>
            <div className="space-y-2">
              <input value={newGradeName} onChange={(e) => setNewGradeName(e.target.value)} placeholder="اسم الصف" className="w-full min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <div className="flex gap-2">
                <select value={newGradeSys} onChange={(e) => setNewGradeSys(e.target.value)} className="flex-1 min-h-[36px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="">اختر النظام</option>
                  {catalog.systems.map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
                <button
                  onClick={() => {
                    if (!newGradeName.trim() || !newGradeSys) return;
                    addCatalogItem('grades', 'gr', { nameAr: newGradeName.trim(), systemId: newGradeSys, level: 10 }, () => setNewGradeName(''));
                  }}
                  className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.grades.map((g) => (
                <li key={g.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{g.nameAr}</span>
                  <button onClick={() => deleteCatalogItem('grades', g.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>

          {/* Subjects */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">المواد الدراسية ({catalog.subjects.length})</h3>
            <div className="space-y-2">
              <input value={newSubjectName} onChange={(e) => setNewSubjectName(e.target.value)} placeholder="اسم المادة" className="w-full min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <div className="flex gap-2">
                <select value={newSubjectSys} onChange={(e) => setNewSubjectSys(e.target.value)} className="flex-1 min-h-[36px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="">اختر النظام</option>
                  {catalog.systems.map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
                <button
                  onClick={() => {
                    if (!newSubjectName.trim() || !newSubjectSys) return;
                    addCatalogItem('subjects', 'sub', { nameAr: newSubjectName.trim(), systemId: newSubjectSys }, () => setNewSubjectName(''));
                  }}
                  className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.subjects.map((sub) => (
                <li key={sub.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{sub.nameAr}</span>
                  <button onClick={() => deleteCatalogItem('subjects', sub.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>

          {/* Specializations */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">التخصصات والأقسام ({catalog.specializations.length})</h3>
            <div className="space-y-2">
              <input value={newSpecName} onChange={(e) => setNewSpecName(e.target.value)} placeholder="اسم التخصص" className="w-full min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <div className="flex gap-2">
                <select value={newSpecSys} onChange={(e) => setNewSpecSys(e.target.value)} className="flex-1 min-h-[36px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="">اختر النظام</option>
                  {catalog.systems.map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
                <button
                  onClick={() => {
                    if (!newSpecName.trim() || !newSpecSys) return;
                    addCatalogItem('specializations', 'sp', { nameAr: newSpecName.trim(), systemId: newSpecSys }, () => setNewSpecName(''));
                  }}
                  className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.specializations.map((sp) => (
                <li key={sp.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{sp.nameAr}</span>
                  <button onClick={() => deleteCatalogItem('specializations', sp.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>

          {/* Schools */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">المدارس ({catalog.schools.length})</h3>
            <div className="space-y-2">
              <input value={newSchoolName} onChange={(e) => setNewSchoolName(e.target.value)} placeholder="اسم المدرسة أو نوعها" className="w-full min-h-[36px] px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <div className="flex gap-2">
                <select value={newSchoolSys} onChange={(e) => setNewSchoolSys(e.target.value)} className="flex-1 min-h-[36px] px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <option value="">اختر النظام</option>
                  {catalog.systems.map((s) => <option key={s.id} value={s.id}>{s.nameAr}</option>)}
                </select>
                <button
                  onClick={() => {
                    if (!newSchoolName.trim() || !newSchoolSys) return;
                    addCatalogItem('schools', 'sch', { nameAr: newSchoolName.trim(), systemId: newSchoolSys, schoolType: 'عام' }, () => setNewSchoolName(''));
                  }}
                  className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.schools.map((sch) => (
                <li key={sch.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>{sch.nameAr}</span>
                  <button onClick={() => deleteCatalogItem('schools', sch.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>

          {/* Academic Years */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold">الأعوام الدراسية ({catalog.academicYears.length})</h3>
            <div className="flex gap-2">
              <input value={newYearLabel} onChange={(e) => setNewYearLabel(e.target.value)} placeholder="2027/2028" dir="ltr" className="flex-1 min-h-[36px] px-3 text-xs text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg" />
              <button
                onClick={() => {
                  if (!newYearLabel.trim()) return;
                  addCatalogItem('academicYears', 'yr', { label: newYearLabel.trim(), isCurrent: false }, () => setNewYearLabel(''));
                }}
                className="px-3 bg-emerald-700 text-white rounded-lg text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
              {catalog.academicYears.map((y) => (
                <li key={y.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="tabular-nums">{y.label}</span>
                  <button onClick={() => deleteCatalogItem('academicYears', y.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
