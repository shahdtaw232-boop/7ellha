import React, { useState } from 'react';
import {
  Menu,
  Moon,
  Sun,
  X,
  LogOut,
  User as UserIcon,
  ShieldCheck,
  Bookmark,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import type { PageId } from '../types.ts';

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ activePage, onNavigate, children }) => {
  const { user, profile, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const navLinks: Array<{ id: PageId; label: string }> = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'library', label: 'المكتبة' },
    { id: 'ai-edu', label: 'المساعد التعليمي' },
    { id: 'finance', label: 'المالية' },
    { id: 'organizer', label: 'المهام' },
  ];

  const handleNav = (page: PageId) => {
    setMobileOpen(false);
    setAccountMenuOpen(false);
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => handleNav('home')}
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            حلّها
          </button>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="التنقل الرئيسي">
            {navLinks.map((link) => {
              const active = activePage === link.id;
              return (
                <button
                  key={link.id}
                  onClick={() => handleNav(link.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-emerald-700 dark:text-emerald-400 border-emerald-700 dark:border-emerald-400'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary account action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="max-w-[120px] truncate">
                    {profile?.displayName || user.displayName || 'حسابي'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {accountMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setAccountMenuOpen(false)}
                    />
                    <div className="absolute left-0 mt-2 w-56 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5">
                      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {profile?.displayName || user.displayName || 'مستخدم'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {user.email}
                        </p>
                      </div>
                      <button
                        onClick={() => handleNav('profile')}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <UserIcon className="w-4 h-4" />
                        الملف الشخصي
                      </button>
                      <button
                        onClick={() => handleNav('favorites')}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Bookmark className="w-4 h-4" />
                        المفضلة
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => handleNav('admin')}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          لوحة التحكم
                        </button>
                      )}
                      <button
                        onClick={toggleTheme}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        {theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                      </button>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        onClick={async () => {
                          setAccountMenuOpen(false);
                          await logout();
                          handleNav('home');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        تسجيل الخروج
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={() => handleNav('auth')}
                className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                تسجيل الدخول
              </button>
            )}

            <button
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="القائمة"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 space-y-1">
          {[
            { id: 'home' as PageId, label: 'الرئيسية' },
            { id: 'library' as PageId, label: 'المكتبة التعليمية' },
            { id: 'ai-edu' as PageId, label: 'المساعد التعليمي' },
            { id: 'finance' as PageId, label: 'المالية الشخصية' },
            { id: 'shopping' as PageId, label: 'مقارنة الأسعار' },
            { id: 'home-repair' as PageId, label: 'الصيانة المنزلية' },
            { id: 'documents' as PageId, label: 'تحليل المستندات' },
            { id: 'organizer' as PageId, label: 'المنظم اليومي' },
            ...(user ? [{ id: 'favorites' as PageId, label: 'المفضلة' }] : []),
            ...(user ? [{ id: 'profile' as PageId, label: 'الملف الشخصي' }] : []),
            ...(isAdmin ? [{ id: 'admin' as PageId, label: 'لوحة تحكم المسؤول' }] : []),
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`block w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                activePage === item.id
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              onClick={toggleTheme}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'نهاري' : 'ليلي'}
            </button>
            {user ? (
              <button
                onClick={async () => {
                  setMobileOpen(false);
                  await logout();
                  handleNav('home');
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                خروج
              </button>
            ) : (
              <button
                onClick={() => handleNav('auth')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                تسجيل الدخول
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
                حلّها · 7ellha
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                منصة عربية شاملة تخدم طلاب مصر ومستخدميها اليوميين بمكتبة تعليمية منظمة، ومساعد ذكي موثّق بالمصادر المرفوعة، وأدوات عملية للحياة اليومية.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="space-y-2">
                <p className="font-semibold text-slate-900 dark:text-slate-100">الأقسام</p>
                <button onClick={() => handleNav('library')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">المكتبة التعليمية</button>
                <button onClick={() => handleNav('ai-edu')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">المساعد التعليمي</button>
                <button onClick={() => handleNav('finance')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">المالية الشخصية</button>
                <button onClick={() => handleNav('organizer')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">المنظم اليومي</button>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900 dark:text-slate-100">أدوات أخرى</p>
                <button onClick={() => handleNav('shopping')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">مقارنة الأسعار</button>
                <button onClick={() => handleNav('home-repair')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">الصيانة المنزلية</button>
                <button onClick={() => handleNav('documents')} className="block text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer">تحليل المستندات</button>
                {isAdmin && (
                  <button onClick={() => handleNav('admin')} className="block text-emerald-700 dark:text-emerald-400 font-medium cursor-pointer">لوحة التحكم</button>
                )}
              </div>
            </div>
            <div className="flex flex-col md:items-end justify-between gap-4">
              <button
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors w-fit cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-500">
                © {new Date().getFullYear()} حلّها (7ellha) — جميع الحقوق محفوظة
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
