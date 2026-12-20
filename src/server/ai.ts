import { GoogleGenAI } from '@google/genai';
import type { ExtractedPage } from './rag.ts';

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY غير مضبوط في بيئة الخادم.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export async function extractDocumentPagesWithGemini(
  base64Data: string,
  mimeType: string,
  fileName: string
): Promise<ExtractedPage[]> {
  const ai = getGeminiClient();
  const blockType = mimeType === 'application/pdf' ? 'document' : 'image';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'أنت محرك دقيق لاستخراج النصوص من الكتب والملفات التعليمية المصرية (PDF أو صور) باللغتين العربية والإنجليزية. استخرج النص كما هو دون تأليف أو اختصار، وقسّمه حسب رقم الصفحة وعنوان القسم. إذا كانت الصفحة غير واضحة اكتب ما يمكن قراءته بدقة فقط.',
    input: [
      {
        type: blockType,
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: `استخرج المحتوى النصي الكامل للملف التعليمي "${fileName}" مُقسماً حسب الصفحات مع رقم الصفحة وعنوان القسم.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          pages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                pageNumber: { type: 'integer' },
                sectionTitle: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['pageNumber', 'sectionTitle', 'text'],
            },
          },
        },
        required: ['pages'],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    return [];
  }
  const parsed = JSON.parse(raw) as { pages?: ExtractedPage[] };
  return Array.isArray(parsed.pages)
    ? parsed.pages.filter((p) => typeof p.text === 'string' && p.text.trim().length > 0)
    : [];
}

export async function analyzePrivateDocumentOcr(
  base64Data: string,
  mimeType: string,
  fileName: string
): Promise<{ extractedText: string; summary: string; keyPoints: string[] }> {
  const ai = getGeminiClient();
  const blockType = mimeType === 'application/pdf' ? 'document' : 'image';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'أنت مساعد متخصص في قراءة واستخراج نصوص المستندات والصور (OCR) باللغة العربية والإنجليزية بدقة وأمان. استخرج النص الفعلي بدقة دون إضافة معلومات غير موجودة، ثم قدّم ملخصاً واضحاً ونقاطاً منظمة (تواريخ، مبالغ، التزامات، خطوات مطلوبة).',
    input: [
      {
        type: blockType,
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: `قم بقراءة المستند "${fileName}" واستخراج نصه وتلخيصه واستخراج أهم النقاط.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          extractedText: { type: 'string' },
          summary: { type: 'string' },
          keyPoints: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['extractedText', 'summary', 'keyPoints'],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as {
    extractedText?: string;
    summary?: string;
    keyPoints?: string[];
  };
  return {
    extractedText: (parsed.extractedText || '').slice(0, 19500),
    summary: (parsed.summary || '').slice(0, 3900),
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 12) : [],
  };
}
