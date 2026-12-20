import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_ROOT = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const PUBLIC_UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(DATA_ROOT, 'uploads'));
const PRIVATE_UPLOAD_DIR = path.resolve(path.join(DATA_ROOT, 'private_uploads'));
const REGISTRY_FILE = path.resolve(path.join(DATA_ROOT, 'file_registry.json'));
const RAG_INDEX_FILE = path.resolve(path.join(DATA_ROOT, 'rag_index.json'));
const PRIVATE_REGISTRY_FILE = path.resolve(path.join(DATA_ROOT, 'private_registry.json'));

export interface StoredFileMeta {
  fileId: string;
  resourceId: string;
  title: string;
  subjectId: string;
  subjectName: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  indexedChunks: number;
  published: boolean;
  uploadedBy: string;
  uploadedByEmail: string;
  downloadCount: number;
  uploadedAt: string;
}

export interface PrivateFileMeta {
  fileId: string;
  ownerId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface RagChunk {
  id: string;
  fileId: string;
  resourceId: string;
  title: string;
  subjectId: string;
  subjectName: string;
  pageNumber: number;
  sectionTitle: string;
  text: string;
  normalizedText: string;
  createdAt: string;
}

function ensureDirs(): void {
  for (const dir of [DATA_ROOT, PUBLIC_UPLOAD_DIR, PRIVATE_UPLOAD_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

ensureDirs();

export function safeResolve(baseDir: string, fileName: string): string | null {
  if (!fileName || fileName.includes('\0')) return null;
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, path.basename(fileName));
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return resolved;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Failed to read JSON file ${path.basename(filePath)}:`, err);
    return fallback;
  }
}

function writeJsonAtomic<T>(filePath: string, data: T): void {
  ensureDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function getPublicUploadDir(): string {
  ensureDirs();
  return PUBLIC_UPLOAD_DIR;
}

export function getPrivateUploadDir(): string {
  ensureDirs();
  return PRIVATE_UPLOAD_DIR;
}

export function sanitizeDisplayFilename(name: string): string {
  const base = path.basename(name || 'file').replace(/[\r\n\t\0<>:"/\\|?*]+/g, '_').trim();
  return base.slice(0, 180) || 'document';
}

export function loadFileRegistry(): StoredFileMeta[] {
  return readJson<StoredFileMeta[]>(REGISTRY_FILE, []);
}

export function saveFileRegistry(items: StoredFileMeta[]): void {
  writeJsonAtomic(REGISTRY_FILE, items);
}

export function loadPrivateRegistry(): PrivateFileMeta[] {
  return readJson<PrivateFileMeta[]>(PRIVATE_REGISTRY_FILE, []);
}

export function savePrivateRegistry(items: PrivateFileMeta[]): void {
  writeJsonAtomic(PRIVATE_REGISTRY_FILE, items);
}

export function loadRagIndex(): RagChunk[] {
  return readJson<RagChunk[]>(RAG_INDEX_FILE, []);
}

export function saveRagIndex(chunks: RagChunk[]): void {
  writeJsonAtomic(RAG_INDEX_FILE, chunks);
}

export function removeFileAndChunks(fileId: string): boolean {
  const registry = loadFileRegistry();
  const meta = registry.find((item) => item.fileId === fileId);
  if (!meta) return false;

  const target = safeResolve(PUBLIC_UPLOAD_DIR, meta.storedName);
  if (target && fs.existsSync(target)) {
    fs.unlinkSync(target);
  }

  saveFileRegistry(registry.filter((item) => item.fileId !== fileId));
  const chunks = loadRagIndex();
  saveRagIndex(chunks.filter((chunk) => chunk.fileId !== fileId));
  return true;
}

export function removePrivateFile(fileId: string, ownerId: string): boolean {
  const registry = loadPrivateRegistry();
  const meta = registry.find((item) => item.fileId === fileId && item.ownerId === ownerId);
  if (!meta) return false;

  const target = safeResolve(PRIVATE_UPLOAD_DIR, meta.storedName);
  if (target && fs.existsSync(target)) {
    fs.unlinkSync(target);
  }

  savePrivateRegistry(registry.filter((item) => !(item.fileId === fileId && item.ownerId === ownerId)));
  return true;
}
