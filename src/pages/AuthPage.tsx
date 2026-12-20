import React, { useState } from 'react';
import { Loader2, Mail, Lock, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { translateFirebaseAuthError } from '../lib/firebase.ts';

interface AuthPageProps {
  onSuccess: () => void;
}

type Mode = 'login' | 'register' | 'reset';

export const AuthPage: React.FC<AuthPageProps> = ({ onSuccess }) => {
  const { signInEmail, signUpEmail, signInGoogle, resetPassword, googleOAuthConfigured } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInEmail(email, password);
        onSuccess();
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          setError('يرجى إدخال الاسم الكامل.');
          setLoading(false);
          return;
        }
        await signUpEmail(email, password, displayName);
        setSuccess('تم إنشاء الحساب بنجاح! تم إرسال رابط تأكيد إلى بريدك الإلكتروني.');
        setTimeout(onSuccess, 800);
      } else {
        await resetPassword(email);
        setSuccess('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
      }
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await signInGoogle();
      onSuccess();
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-6">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {mode === 'login'
              ? 'تسجيل الدخول إلى حلّها'
              : mode === 'register'
              ? 'إنشاء حساب جديد'
              : 'استعادة كلمة المرور'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'reset'
              ? 'أدخل بريدك الإلكتروني لإرسال رابط إعادة التعيين.'
              : 'احفظ مفضلاتك ومعاملاتك المالية ومهامك ومستنداتك بشكل آمن.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setSuccess(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setSuccess(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            حساب جديد
          </button>
        </div>

        {error && (
          <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-4 py-3 leading-relaxed">
            {error}
          </div>
        )}

        {success && (
          <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-3 leading-relaxed">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">الاسم الكامل</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="أحمد محمد"
                  className="w-full min-h-[44px] pr-10 pl-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">البريد الإلكتروني</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[44px] pr-10 pl-3 text-sm text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">كلمة المرور</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pr-10 pl-3 text-sm text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login'
              ? 'دخول'
              : mode === 'register'
              ? 'إنشاء الحساب'
              : 'إرسال رابط إعادة التعيين'}
          </button>
        </form>

        {mode === 'login' && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
                setSuccess(null);
              }}
              className="text-xs text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-4 cursor-pointer"
            >
              نسيت كلمة المرور؟
            </button>
          </div>
        )}

        {mode !== 'reset' && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              أو المتابعة باستخدام (اختياري)
            </p>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading || !googleOAuthConfigured}
              className="w-full inline-flex items-center justify-center gap-2.5 min-h-[44px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              تسجيل الدخول بحساب Google
            </button>
            {!googleOAuthConfigured && (
              <p className="text-[11px] text-center text-amber-700 dark:text-amber-400">
                تسجيل الدخول عبر Google غير مهيأ حالياً؛ استخدم البريد الإلكتروني وكلمة المرور.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
