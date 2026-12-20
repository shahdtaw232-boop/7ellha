import crypto from 'crypto';
import { loadFileRegistry, loadRagIndex, saveRagIndex, type RagChunk } from './storage.ts';

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك',
  'التي', 'الذي', 'الذين', 'ما', 'ماذا', 'كيف', 'متى', 'أين', 'اين', 'لماذا',
  'هل', 'هو', 'هي', 'هم', 'نحن', 'انا', 'أنا', 'انت', 'أنت', 'او', 'أو', 'ثم',
  'لكن', 'أن', 'ان', 'إن', 'كان', 'كانت', 'يكون', 'يكونوا', 'ليس', 'كل', 'بعض',
  'غير', 'بين', 'عند', 'قد', 'لقد', 'لا', 'لم', 'لن', 'يا', 'به', 'بها', 'له',
  'لها', 'فيه', 'فيها', 'عليه', 'عليها', 'منه', 'منها', 'اشرح', 'وضح', 'عرف',
  'اذكر', 'قارن', 'اعطني', 'أعطني', 'اريد', 'أريد', 'سؤال', 'الكتاب', 'الدرس',
  'the', 'is', 'are', 'in', 'on', 'at', 'of', 'to', 'and', 'or', 'what', 'how',
]);

export function normalizeArabic(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // remove tashkeel & tatweel
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  const normalized = normalizeArabic(input);
  return normalized
    .split(' ')
    .filter((token) => token.length >= 2 && !ARABIC_STOPWORDS.has(token))
    .map((token) => (token.startsWith('ال') && token.length > 4 ? token.slice(2) : token));
}

export interface ExtractedPage {
  pageNumber: number;
  sectionTitle: string;
  text: string;
}

export function splitTextIntoChunks(
  pages: ExtractedPage[],
  meta: {
    fileId: string;
    resourceId: string;
    title: string;
    subjectId: string;
    subjectName: string;
  }
): RagChunk[] {
  const MAX_CHUNK_LEN = 1100;
  const OVERLAP = 150;
  const chunks: RagChunk[] = [];
  const now = new Date().toISOString();

  for (const page of pages) {
    const cleanText = (page.text || '').replace(/\r/g, '').trim();
    if (!cleanText) continue;

    if (cleanText.length <= MAX_CHUNK_LEN) {
      chunks.push({
        id: crypto.randomUUID(),
        fileId: meta.fileId,
        resourceId: meta.resourceId,
        title: meta.title,
        subjectId: meta.subjectId,
        subjectName: meta.subjectName,
        pageNumber: page.pageNumber || 1,
        sectionTitle: page.sectionTitle || `صفحة ${page.pageNumber || 1}`,
        text: cleanText,
        normalizedText: normalizeArabic(`${meta.title} ${page.sectionTitle} ${cleanText}`),
        createdAt: now,
      });
    } else {
      let start = 0;
      let partIdx = 1;
      while (start < cleanText.length) {
        const end = Math.min(start + MAX_CHUNK_LEN, cleanText.length);
        const slice = cleanText.slice(start, end).trim();
        if (slice.length > 40) {
          const sectionTitle = page.sectionTitle
            ? `${page.sectionTitle} (جزء ${partIdx})`
            : `صفحة ${page.pageNumber || 1} — جزء ${partIdx}`;
          chunks.push({
            id: crypto.randomUUID(),
            fileId: meta.fileId,
            resourceId: meta.resourceId,
            title: meta.title,
            subjectId: meta.subjectId,
            subjectName: meta.subjectName,
            pageNumber: page.pageNumber || 1,
            sectionTitle,
            text: slice,
            normalizedText: normalizeArabic(`${meta.title} ${sectionTitle} ${slice}`),
            createdAt: now,
          });
        }
        if (end >= cleanText.length) break;
        start = Math.max(end - OVERLAP, start + 1);
        partIdx++;
      }
    }
  }

  return chunks;
}

export function upsertChunksForFile(fileId: string, newChunks: RagChunk[]): void {
  const existing = loadRagIndex().filter((chunk) => chunk.fileId !== fileId);
  saveRagIndex([...existing, ...newChunks]);
}

export interface SearchOptions {
  query: string;
  resourceId?: string;
  subjectId?: string;
  includeUnpublished?: boolean;
  topK?: number;
}

export interface ScoredChunk {
  chunk: RagChunk;
  score: number;
}

export function searchRagChunks(options: SearchOptions): ScoredChunk[] {
  const { query, resourceId, subjectId, includeUnpublished = false, topK = 5 } = options;
  const registry = loadFileRegistry();
  const allowedFileIds = new Set(
    registry
      .filter((item) => includeUnpublished || item.published)
      .map((item) => item.fileId)
  );

  const allChunks = loadRagIndex().filter((chunk) => {
    if (!allowedFileIds.has(chunk.fileId)) return false;
    if (resourceId && chunk.resourceId !== resourceId && chunk.fileId !== resourceId) return false;
    if (subjectId && chunk.subjectId !== subjectId) return false;
    return true;
  });

  if (allChunks.length === 0) return [];

  const normQuery = normalizeArabic(query);
  const queryTokens = Array.from(new Set(tokenize(query)));

  // If user asks a very general summary question about a specifically selected document
  if (queryTokens.length === 0 && resourceId) {
    return allChunks.slice(0, topK).map((chunk) => ({ chunk, score: 1 }));
  }

  if (queryTokens.length === 0) return [];

  const scored: ScoredChunk[] = [];
  for (const chunk of allChunks) {
    let score = 0;
    const normTitle = normalizeArabic(chunk.title);
    const normSection = normalizeArabic(chunk.sectionTitle);

    if (normQuery.length >= 4 && chunk.normalizedText.includes(normQuery)) {
      score += 8;
    }

    for (const token of queryTokens) {
      if (chunk.normalizedText.includes(token)) {
        const occurrences = chunk.normalizedText.split(token).length - 1;
        score += 2 + Math.min(occurrences, 4) * 0.6;
      }
      if (normTitle.includes(token)) score += 1.5;
      if (normSection.includes(token)) score += 1.2;
    }

    if (score > 0) {
      scored.push({ chunk, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export function getPlainTextPages(text: string): ExtractedPage[] {
  const sections = text.split(/\n{3,}|\f/).map((s) => s.trim()).filter(Boolean);
  if (sections.length === 0) return [];
  return sections.map((sec, idx) => {
    const firstLine = sec.split('\n')[0]?.trim() || '';
    const sectionTitle = firstLine.length > 0 && firstLine.length <= 80 ? firstLine : `قسم ${idx + 1}`;
    return {
      pageNumber: idx + 1,
      sectionTitle,
      text: sec,
    };
  });
}
