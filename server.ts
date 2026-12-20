import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { z } from 'zod';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';
import {
  getPrivateUploadDir,
  getPublicUploadDir,
  loadFileRegistry,
  loadPrivateRegistry,
  loadRagIndex,
  removeFileAndChunks,
  removePrivateFile,
  safeResolve,
  sanitizeDisplayFilename,
  saveFileRegistry,
  savePrivateRegistry,
  type StoredFileMeta,
} from './src/server/storage.ts';
import {
  getPlainTextPages,
  searchRagChunks,
  splitTextIntoChunks,
  upsertChunksForFile,
  type ExtractedPage,
} from './src/server/rag.ts';
import {
  analyzePrivateDocumentOcr,
  extractDocumentPagesWithGemini,
  getGeminiClient,
  isGeminiConfigured,
} from './src/server/ai.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

// Bootstrapped initial admin emails — enforced strictly server-side with email_verified check
const INITIAL_ADMIN_EMAILS = new Set<string>(
  [
    process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase(),
    'shahdtaw232@gmail.com',
  ].filter((v): v is string => Boolean(v))
);

// Initialize Firebase Admin SDK with projectId only (zero IAM required for verifyIdToken)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends express.Request {
  authUser?: DecodedIdToken;
  isAdmin?: boolean;
}

function isVerifiedAdmin(token: DecodedIdToken | null | undefined): boolean {
  if (!token || token.email_verified !== true || !token.email) return false;
  return INITIAL_ADMIN_EMAILS.has(token.email.toLowerCase());
}

async function tryVerifyBearer(req: express.Request): Promise<DecodedIdToken | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) return null;
  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    return null;
  }
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const decoded = await tryVerifyBearer(req);
  if (!decoded) {
    res.status(401).json({ error: 'يجب تسجيل الدخول أولاً للوصول إلى هذه الخدمة.' });
    return;
  }
  req.authUser = decoded;
  req.isAdmin = isVerifiedAdmin(decoded);
  next();
}

async function requireAdmin(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const decoded = await tryVerifyBearer(req);
  if (!decoded) {
    res.status(401).json({ error: 'غير مصرح لك. يرجى تسجيل الدخول بحساب مسؤول.' });
    return;
  }
  if (!isVerifiedAdmin(decoded)) {
    res.status(403).json({
      error: 'هذا الإجراء متاح فقط لحساب المسؤول المعتمد بعد تأكيد البريد الإلكتروني.',
    });
    return;
  }
  req.authUser = decoded;
  req.isAdmin = true;
  next();
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('نوع الملف غير مدعوم. الأنواع المسموحة: PDF، صور (PNG/JPG/WebP)، أو TXT.'));
      return;
    }
    cb(null, true);
  },
});

function handleMulterUpload(req: express.Request, res: express.Response): Promise<Express.Multer.File | null> {
  return new Promise((resolve, reject) => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(req.file || null);
    });
  });
}

function formatExtension(mimeType: string): string {
  switch (mimeType) {
    case 'application/pdf':
      return '.pdf';
    case 'image/png':
      return '.png';
    case 'image/jpeg':
      return '.jpg';
    case 'image/webp':
      return '.webp';
    case 'text/plain':
      return '.txt';
    default:
      return '.bin';
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Health & safe public capability status (no secrets exposed)
app.get('/api/config/status', (_req, res) => {
  res.json({
    aiConfigured: isGeminiConfigured(),
    googleOAuthConfigured: Boolean(firebaseConfig.oAuthClientId),
    maxUploadBytes: MAX_UPLOAD_BYTES,
    allowedMimeTypes: Array.from(ALLOWED_MIME_TYPES),
  });
});

// Verify caller auth & admin role on the server
app.get('/api/admin/check', async (req, res) => {
  const decoded = await tryVerifyBearer(req);
  if (!decoded) {
    res.json({ authenticated: false, isAdmin: false, email: null, emailVerified: false });
    return;
  }
  res.json({
    authenticated: true,
    isAdmin: isVerifiedAdmin(decoded),
    email: decoded.email || null,
    emailVerified: decoded.email_verified === true,
    uid: decoded.uid,
  });
});

// Public registry of published uploaded files (for sync verification)
app.get('/api/files/registry', (_req, res) => {
  const items = loadFileRegistry()
    .filter((f) => f.published)
    .map((f) => ({
      fileId: f.fileId,
      resourceId: f.resourceId,
      title: f.title,
      subjectName: f.subjectName,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      pageCount: f.pageCount,
      indexedChunks: f.indexedChunks,
      downloadCount: f.downloadCount,
      uploadedAt: f.uploadedAt,
    }));
  res.json({ files: items });
});

// Admin: upload real educational PDF / image / text + index for RAG
app.post('/api/admin/upload', requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const file = await handleMulterUpload(req, res);
    if (!file) {
      res.status(400).json({ error: 'يرجى اختيار ملف للرفع.' });
      return;
    }

    const schema = z.object({
      resourceId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
      title: z.string().min(2).max(200),
      subjectId: z.string().max(128).optional().default(''),
      subjectName: z.string().max(120).optional().default('غير محدد'),
      published: z.enum(['true', 'false']).optional().default('true'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات الملف المرسل غير صالحة.' });
      return;
    }

    const fileId = crypto.randomUUID();
    const ext = formatExtension(file.mimetype);
    const storedName = `${fileId}${ext}`;
    const targetPath = safeResolve(getPublicUploadDir(), storedName);
    if (!targetPath) {
      res.status(400).json({ error: 'مسار الحفظ غير آمن.' });
      return;
    }

    fs.writeFileSync(targetPath, file.buffer);

    const displayName = sanitizeDisplayFilename(file.originalname);
    let pages: ExtractedPage[] = [];
    let extractionWarning = '';

    if (file.mimetype === 'text/plain') {
      pages = getPlainTextPages(file.buffer.toString('utf-8'));
    } else if (isGeminiConfigured()) {
      try {
        pages = await extractDocumentPagesWithGemini(
          file.buffer.toString('base64'),
          file.mimetype,
          displayName
        );
      } catch (aiErr) {
        console.error('RAG extraction error:', aiErr);
        extractionWarning =
          'تم حفظ الملف بنجاح، لكن تعذّر فهرسة النص تلقائياً للبحث الذكي حالياً. يمكنك إعادة الفهرسة لاحقاً.';
      }
    } else {
      extractionWarning =
        'تم حفظ الملف بنجاح، لكن مفتاح الذكاء الاصطناعي غير مهيأ لفهرسة محتوى PDF/الصور تلقائياً.';
    }

    const chunks = splitTextIntoChunks(pages, {
      fileId,
      resourceId: parsed.data.resourceId,
      title: parsed.data.title,
      subjectId: parsed.data.subjectId,
      subjectName: parsed.data.subjectName,
    });
    upsertChunksForFile(fileId, chunks);

    const meta: StoredFileMeta = {
      fileId,
      resourceId: parsed.data.resourceId,
      title: parsed.data.title,
      subjectId: parsed.data.subjectId,
      subjectName: parsed.data.subjectName,
      originalName: displayName,
      storedName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      pageCount: pages.length || (file.mimetype === 'application/pdf' ? 1 : 1),
      indexedChunks: chunks.length,
      published: parsed.data.published === 'true',
      uploadedBy: req.authUser?.uid || 'admin',
      uploadedByEmail: req.authUser?.email || '',
      downloadCount: 0,
      uploadedAt: new Date().toISOString(),
    };

    const registry = loadFileRegistry();
    registry.unshift(meta);
    saveFileRegistry(registry);

    res.status(201).json({
      fileId: meta.fileId,
      fileName: meta.originalName,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      pageCount: meta.pageCount,
      indexedChunks: meta.indexedChunks,
      viewUrl: `/api/files/${meta.fileId}/view`,
      downloadUrl: `/api/files/${meta.fileId}/download`,
      extractionWarning: extractionWarning || undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء رفع الملف.';
    res.status(400).json({ error: msg });
  }
});

// Admin: update published visibility flag on server file storage
app.post('/api/admin/files/:fileId/publish', requireAdmin, (req, res) => {
  const fileId = req.params.fileId;
  const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'قيمة النشر غير صالحة.' });
    return;
  }
  const registry = loadFileRegistry();
  const idx = registry.findIndex((item) => item.fileId === fileId || item.resourceId === fileId);
  if (idx === -1) {
    res.status(404).json({ error: 'لم يتم العثور على الملف.' });
    return;
  }
  registry[idx].published = parsed.data.published;
  saveFileRegistry(registry);
  res.json({ ok: true, published: registry[idx].published });
});

// Admin: re-index an uploaded file for RAG
app.post('/api/admin/files/:fileId/reindex', requireAdmin, async (req, res) => {
  try {
    const fileId = req.params.fileId;
    const registry = loadFileRegistry();
    const meta = registry.find((item) => item.fileId === fileId || item.resourceId === fileId);
    if (!meta) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }
    const targetPath = safeResolve(getPublicUploadDir(), meta.storedName);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'ملف التخزين الفعلي غير موجود.' });
      return;
    }

    const buffer = fs.readFileSync(targetPath);
    const pages =
      meta.mimeType === 'text/plain'
        ? getPlainTextPages(buffer.toString('utf-8'))
        : await extractDocumentPagesWithGemini(buffer.toString('base64'), meta.mimeType, meta.originalName);

    const chunks = splitTextIntoChunks(pages, {
      fileId: meta.fileId,
      resourceId: meta.resourceId,
      title: meta.title,
      subjectId: meta.subjectId,
      subjectName: meta.subjectName,
    });
    upsertChunksForFile(meta.fileId, chunks);

    meta.pageCount = pages.length || 1;
    meta.indexedChunks = chunks.length;
    saveFileRegistry(registry);

    res.json({
      ok: true,
      pageCount: meta.pageCount,
      indexedChunks: meta.indexedChunks,
    });
  } catch (err) {
    console.error('Reindex failed:', err);
    res.status(500).json({ error: 'تعذّر إعادة فهرسة الملف. يرجى التحقق من إعدادات الذكاء الاصطناعي.' });
  }
});

// Admin: delete uploaded file and its RAG chunks
app.delete('/api/admin/files/:fileId', requireAdmin, (req, res) => {
  const fileId = req.params.fileId;
  const registry = loadFileRegistry();
  const found = registry.find((f) => f.fileId === fileId || f.resourceId === fileId);
  if (!found) {
    res.status(404).json({ error: 'الملف غير موجود.' });
    return;
  }
  removeFileAndChunks(found.fileId);
  res.json({ ok: true });
});

// Admin: server-side storage and RAG statistics
app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const registry = loadFileRegistry();
  const ragChunks = loadRagIndex();
  const totalBytes = registry.reduce((acc, f) => acc + f.sizeBytes, 0);
  const totalDownloads = registry.reduce((acc, f) => acc + (f.downloadCount || 0), 0);
  res.json({
    totalFiles: registry.length,
    publishedFiles: registry.filter((f) => f.published).length,
    draftFiles: registry.filter((f) => !f.published).length,
    totalBytes,
    totalDownloads,
    totalIndexedChunks: ragChunks.length,
    files: registry.slice(0, 50),
  });
});

// Inline file preview (public only if published; admins can preview drafts)
app.get('/api/files/:fileId/view', async (req, res) => {
  const fileId = req.params.fileId;
  const registry = loadFileRegistry();
  const meta = registry.find((item) => item.fileId === fileId);
  if (!meta) {
    res.status(404).json({ error: 'الملف غير موجود.' });
    return;
  }

  if (!meta.published) {
    const decoded = await tryVerifyBearer(req);
    if (!isVerifiedAdmin(decoded)) {
      res.status(403).json({ error: 'هذا الملف غير منشور حالياً.' });
      return;
    }
  }

  const targetPath = safeResolve(getPublicUploadDir(), meta.storedName);
  if (!targetPath || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'تعذر العثور على الملف على الخادم.' });
    return;
  }

  res.setHeader('Content-Type', meta.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(meta.originalName)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(targetPath).pipe(res);
});

// Download published file (increments download counter)
app.get('/api/files/:fileId/download', async (req, res) => {
  const fileId = req.params.fileId;
  const registry = loadFileRegistry();
  const idx = registry.findIndex((item) => item.fileId === fileId);
  if (idx === -1) {
    res.status(404).json({ error: 'الملف غير موجود.' });
    return;
  }
  const meta = registry[idx];
  if (!meta.published) {
    const decoded = await tryVerifyBearer(req);
    if (!isVerifiedAdmin(decoded)) {
      res.status(403).json({ error: 'هذا الملف غير متاح للتحميل حالياً.' });
      return;
    }
  }

  const targetPath = safeResolve(getPublicUploadDir(), meta.storedName);
  if (!targetPath || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'تعذر العثور على الملف على الخادم.' });
    return;
  }

  registry[idx].downloadCount = (registry[idx].downloadCount || 0) + 1;
  saveFileRegistry(registry);

  res.setHeader('Content-Type', meta.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(meta.originalName)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(targetPath).pipe(res);
});

// Authenticated user: Private Document OCR & Summarization
app.post('/api/user/documents/ocr', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة تحليل المستندات الذكية غير مهيأة حالياً.' });
      return;
    }
    const file = await handleMulterUpload(req, res);
    if (!file) {
      res.status(400).json({ error: 'يرجى اختيار صورة أو ملف PDF لتحليله.' });
      return;
    }

    const uid = req.authUser!.uid;
    const fileId = crypto.randomUUID();
    const ext = formatExtension(file.mimetype);
    const storedName = `${fileId}${ext}`;
    const targetPath = safeResolve(getPrivateUploadDir(), storedName);
    if (!targetPath) {
      res.status(400).json({ error: 'مسار الحفظ غير آمن.' });
      return;
    }

    fs.writeFileSync(targetPath, file.buffer);
    const displayName = sanitizeDisplayFilename(file.originalname);

    let result: { extractedText: string; summary: string; keyPoints: string[] };
    if (file.mimetype === 'text/plain') {
      const text = file.buffer.toString('utf-8').slice(0, 19500);
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: 'لخّص هذا النص العربي أو الإنجليزي واستخرج أهم النقاط والمواعيد والمبالغ إن وجدت.',
        input: text,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              keyPoints: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'keyPoints'],
          },
        },
        store: false,
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        summary?: string;
        keyPoints?: string[];
      };
      result = {
        extractedText: text,
        summary: parsed.summary || '',
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
      };
    } else {
      result = await analyzePrivateDocumentOcr(file.buffer.toString('base64'), file.mimetype, displayName);
    }

    const privRegistry = loadPrivateRegistry();
    privRegistry.unshift({
      fileId,
      ownerId: uid,
      originalName: displayName,
      storedName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
    });
    savePrivateRegistry(privRegistry);

    res.status(201).json({
      fileId,
      fileName: displayName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      extractedText: result.extractedText,
      summary: result.summary,
      keyPoints: result.keyPoints,
    });
  } catch (err) {
    console.error('OCR failed:', err);
    res.status(500).json({ error: 'تعذّر قراءة المستند. تأكد من وضوح الملف وأنه بصيغة مدعومة.' });
  }
});

// Authenticated owner-only view of private OCR document
app.get('/api/user/documents/:fileId/view', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.authUser!.uid;
  const meta = loadPrivateRegistry().find(
    (item) => item.fileId === req.params.fileId && item.ownerId === uid
  );
  if (!meta) {
    res.status(404).json({ error: 'المستند غير موجود أو لا تملك صلاحية الوصول إليه.' });
    return;
  }
  const targetPath = safeResolve(getPrivateUploadDir(), meta.storedName);
  if (!targetPath || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'ملف المستند غير موجود.' });
    return;
  }
  res.setHeader('Content-Type', meta.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(meta.originalName)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(targetPath).pipe(res);
});

app.delete('/api/user/documents/:fileId', requireAuth, (req: AuthenticatedRequest, res) => {
  const removed = removePrivateFile(req.params.fileId, req.authUser!.uid);
  if (!removed) {
    res.status(404).json({ error: 'المستند غير موجود أو لا تملك صلاحية حذفه.' });
    return;
  }
  res.json({ ok: true });
});

// AI 1: Educational RAG Assistant (answers STRICTLY from uploaded & indexed documents)
app.post('/api/ai/edu-assistant', async (req, res) => {
  try {
    const schema = z.object({
      question: z.string().min(2).max(1500),
      resourceId: z.string().max(128).optional(),
      subjectId: z.string().max(128).optional(),
      history: z
        .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
        .max(10)
        .optional()
        .default([]),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى كتابة سؤال واضح.' });
      return;
    }

    const decoded = await tryVerifyBearer(req);
    const includeUnpublished = isVerifiedAdmin(decoded);

    const hits = searchRagChunks({
      query: parsed.data.question,
      resourceId: parsed.data.resourceId || undefined,
      subjectId: parsed.data.subjectId || undefined,
      includeUnpublished,
      topK: 5,
    });

    // Strictly do NOT invent textbook content when no documents match!
    if (hits.length === 0) {
      const totalChunks = loadRagIndex().length;
      const msg =
        totalChunks === 0
          ? 'لا توجد ملفات تعليمية مفهرسة في المكتبة حالياً. يمكن للمسؤول رفع ملفات الكتب والمذكرات (PDF أو نص أو صور) من لوحة التحكم ليتمكن المساعد من البحث فيها والإجابة بدقة مع ذكر الصفحة والمصدر.'
          : 'لم أجد إجابة مطابقة لسؤالك داخل الملفات التعليمية المنشورة حالياً. جرّب إعادة صياغة السؤال بكلمات مفتاحية أو اختيار كتاب محدد من القائمة، أو اطلب من المسؤول رفع المنهج المطلوب.';
      res.json({
        answer: msg,
        foundInDocuments: false,
        citations: [],
        followUpSuggestions: [
          'تصفح المكتبة التعليمية',
          'ما الكتب المرفوعة حالياً؟',
        ],
      });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً.' });
      return;
    }

    const contextBlocks = hits
      .map(
        (h, i) =>
          `[مقطع ${i + 1}] الكتاب/الملف: "${h.chunk.title}" | المادة: ${h.chunk.subjectName} | صفحة: ${h.chunk.pageNumber} | القسم: ${h.chunk.sectionTitle}\nالنص:\n${h.chunk.text}`
      )
      .join('\n\n---\n\n');

    const historyText = parsed.data.history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'الطالب' : 'المساعد'}: ${m.content}`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `أنت المساعد التعليمي الرسمي لمنصة حلّها (7ellha).
القواعد الصارمة:
1. أجب باللغة العربية الواضحة والمنظمة فقط اعتماداً على المقاطع المرجعية المرفقة أدناه.
2. ممنوع تماماً اختلاق أو تخمين أي معلومات دراسية غير موجودة في المقاطع المرفقة.
3. إذا كانت المقاطع لا تكفي للإجابة الكاملة، صرّح بذلك بوضوح وحدد ما هو متوفر فقط.
4. اذكر دائماً اسم الكتاب ورقم الصفحة أو القسم الذي استندت إليه داخل إجابتك.`,
      input: `${historyText ? `سياق المحادثة السابقة:\n${historyText}\n\n` : ''}المقاطع المرجعية المستخرجة من الملفات المرفوعة:\n${contextBlocks}\n\nسؤال الطالب الحالي:\n${parsed.data.question}`,
      store: false,
    });

    const citations = hits.map((h) => ({
      resourceId: h.chunk.resourceId,
      title: h.chunk.title,
      subjectName: h.chunk.subjectName,
      pageNumber: h.chunk.pageNumber,
      sectionTitle: h.chunk.sectionTitle,
      snippet: h.chunk.text.slice(0, 220) + (h.chunk.text.length > 220 ? '...' : ''),
    }));

    res.json({
      answer: interaction.output_text || 'تعذّر توليد الإجابة.',
      foundInDocuments: true,
      citations,
      followUpSuggestions: [
        `لخّص أهم نقطة في "${hits[0].chunk.sectionTitle}"`,
        'اذكر سؤالاً تدريبياً من نفس المقطع',
      ],
    });
  } catch (err) {
    console.error('Edu AI error:', err);
    res.status(500).json({ error: 'حدث خطأ أثناء البحث في الملفات وتوليد الإجابة.' });
  }
});

// AI 2: Central Problem Router on Homepage
app.post('/api/ai/central-router', async (req, res) => {
  try {
    const parsed = z.object({ problem: z.string().min(2).max(1000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اكتب مشكلتك أو ما تحتاج المساعدة فيه.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة التوجيه الذكي غير مهيأة حالياً.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `أنت المساعد المركزي لمنصة حلّها (7ellha) المصرية.
مهمتك فهم طلب المستخدم باللغة العربية وتوجيهه إلى القسم الأنسب في المنصة من هذه الأقسام فقط:
- library: تصفح وتحميل الكتب والملفات والمناهج التعليمية المصرية
- ai-edu: طرح سؤال دراسي والبحث داخل الكتب المرفوعة بالذكاء الاصطناعي
- finance: تنظيم الدخل والمصروفات والميزانية الشهرية الشخصية
- shopping: مقارنة أسعار المنتجات والبحث عنها عبر الإنترنت بمصادر موثقة
- home-repair: حل أعطال المنزل والأجهزة المنزلية خطوة بخطوة مع تنبيهات السلامة
- documents: رفع صورة أو ملف PDF لاستخراج النص (OCR) وتلخيصه
- organizer: إنشاء مهام يومية وجدولة مواعيد وتذكيرات`,
      input: parsed.data.problem,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            targetPage: {
              type: 'string',
              enum: ['library', 'ai-edu', 'finance', 'shopping', 'home-repair', 'documents', 'organizer'],
            },
            targetLabel: { type: 'string' },
            explanation: { type: 'string' },
            suggestedQuery: { type: 'string' },
          },
          required: ['targetPage', 'targetLabel', 'explanation', 'suggestedQuery'],
        },
      },
      store: false,
    });

    const parsedOut = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsedOut);
  } catch (err) {
    console.error('Central router error:', err);
    res.status(500).json({ error: 'تعذر تحليل الطلب حالياً.' });
  }
});

// AI 3: Shopping Assistant with REAL Google Search Grounding & citations
app.post('/api/ai/shopping', async (req, res) => {
  try {
    const parsed = z.object({ query: z.string().min(2).max(300) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى كتابة اسم المنتج المطلوب مقارنته.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة مقارنة الأسعار عبر البحث المباشر غير مهيأة حالياً.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أنت مساعد تسوق ومقارنة أسعار موثّق للسوق المصري. ابحث عن الأسعار الفعلية المتاحة عبر الويب للمنتج المطلوب (يفضّل بالجنيه المصري في متاجر مصر مثل أمازون مصر، نون، بي تك، جوميا أو المتاجر الرسمية). ممنوع اختلاق أسعار حية غير موجودة في نتائج البحث. إن لم تتوفر أسعار دقيقة فاذكر ذلك بوضوح وقدّم نصائح شراء ومواصفات للمقارنة.',
      input: `قارن أسعار ومواصفات المنتج التالي في مصر مع ذكر المصادر: ${parsed.data.query}`,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const sourcesMap = new Map<string, string>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                sourcesMap.set(ann.url, ann.title || ann.url);
              }
            }
          }
        }
      }
    }

    const sources = Array.from(sourcesMap.entries()).map(([url, title]) => ({ url, title }));

    res.json({
      summary: interaction.output_text || 'لم يتم العثور على نتائج مقارنة دقيقة حالياً.',
      sources,
      searchedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Shopping AI error:', err);
    res.status(500).json({ error: 'تعذّر إتمام البحث المباشر عن الأسعار حالياً.' });
  }
});

// AI 4: Home Problem Assistant with structured safety guidance
app.post('/api/ai/home-repair', async (req, res) => {
  try {
    const parsed = z.object({ problem: z.string().min(4).max(1200) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى وصف المشكلة المنزلية بتفصيل كافٍ.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة مساعد الصيانة المنزلية غير مهيأة حالياً.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أنت خبير صيانة منزلية آمنة لمنصة حلّها. قدّم خطوات عملية واضحة وآمنة باللغة العربية لحل المشاكل المنزلية الشائعة. ضع دائماً تحذير سلامة صريح، وحدد بوضوح متى تتطلب المشكلة فني متخصص (خصوصاً الكهرباء عالية الجهد، تسريبات الغاز، السباكة الرئيسية، أو التكييفات والغسالات التي تتطلب فكاً داخلياً).',
      input: parsed.data.problem,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            severity: { type: 'string', enum: ['low', 'medium', 'high'] },
            requiresTechnician: { type: 'boolean' },
            safetyWarning: { type: 'string' },
            possibleCauses: { type: 'array', items: { type: 'string' } },
            steps: { type: 'array', items: { type: 'string' } },
            toolsNeeded: { type: 'array', items: { type: 'string' } },
          },
          required: ['severity', 'requiresTechnician', 'safetyWarning', 'possibleCauses', 'steps', 'toolsNeeded'],
        },
      },
      store: false,
    });

    const out = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(out);
  } catch (err) {
    console.error('Home repair AI error:', err);
    res.status(500).json({ error: 'تعذّر تحليل المشكلة المنزلية حالياً.' });
  }
});

// AI 5: Follow-up Q&A over a user's own extracted OCR document
app.post('/api/ai/documents/chat', requireAuth, async (req, res) => {
  try {
    const parsed = z
      .object({
        question: z.string().min(2).max(1000),
        extractedText: z.string().min(1).max(20000),
        fileName: z.string().max(200).optional().default('المستند'),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى كتابة سؤال واضح عن المستند.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أجب عن سؤال المستخدم بدقة وبالعربية استناداً فقط إلى نص المستند المرفق. إذا لم ترد الإجابة في المستند، وضّح ذلك صراحة.',
      input: `اسم المستند: ${parsed.data.fileName}\n\nنص المستند:\n${parsed.data.extractedText}\n\nالسؤال:\n${parsed.data.question}`,
      store: false,
    });

    res.json({ answer: interaction.output_text || 'تعذّر توليد الإجابة.' });
  } catch (err) {
    console.error('Document chat AI error:', err);
    res.status(500).json({ error: 'تعذّر تحليل السؤال على المستند.' });
  }
});

// Error handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'المسار المطلوب غير موجود.' });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`7ellha server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
