import { auth } from './firebase.ts';

async function buildAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore token errors; server will return 401 if auth required
    }
  }
  return headers;
}

export async function apiJson<T>(
  url: string,
  options?: {
    method?: string;
    body?: unknown;
    requireToken?: boolean;
  }
): Promise<T> {
  const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(url, {
    method: options?.method || 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string })?.error || `خطأ في الاتصال بالخادم (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function apiUploadWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise(async (resolve, reject) => {
    try {
      const headers = await buildAuthHeaders();
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      if (headers.Authorization) {
        xhr.setRequestHeader('Authorization', headers.Authorization);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed as T);
          } else {
            reject(new Error((parsed as { error?: string })?.error || `فشل الرفع (${xhr.status})`));
          }
        } catch {
          reject(new Error('استجابة غير صالحة من الخادم.'));
        }
      };

      xhr.onerror = () => {
        reject(new Error('انقطع الاتصال أثناء رفع الملف. تحقق من الشبكة وحاول مرة أخرى.'));
      };

      xhr.send(formData);
    } catch (err) {
      reject(err);
    }
  });
}

export async function fetchProtectedBlobUrl(url: string): Promise<string> {
  const headers = await buildAuthHeaders();
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string })?.error || 'تعذّر فتح الملف.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
