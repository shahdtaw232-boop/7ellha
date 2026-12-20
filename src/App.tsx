/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout } from './components/Layout.tsx';
import { useCatalog } from './hooks/useCatalog.ts';
import { HomePage } from './pages/HomePage.tsx';
import { LibraryPage } from './pages/LibraryPage.tsx';
import { AIEduPage } from './pages/AIEduPage.tsx';
import { FinancePage } from './pages/FinancePage.tsx';
import { ShoppingPage } from './pages/ShoppingPage.tsx';
import { HomeRepairPage } from './pages/HomeRepairPage.tsx';
import { DocumentsPage } from './pages/DocumentsPage.tsx';
import { OrganizerPage } from './pages/OrganizerPage.tsx';
import { FavoritesPage } from './pages/FavoritesPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import type { PageId } from './types.ts';

function AppShell() {
  const { isAdmin } = useAuth();
  const { catalog, resources, loading, error, refresh } = useCatalog(isAdmin);

  const [activePage, setActivePage] = useState<PageId>('home');
  const [navSystemId, setNavSystemId] = useState<string | undefined>(undefined);
  const [navResourceId, setNavResourceId] = useState<string | undefined>(undefined);
  const [navPrefill, setNavPrefill] = useState<string | undefined>(undefined);

  const handleNavigate = (
    page: PageId,
    options?: { systemId?: string; resourceId?: string; prefill?: string }
  ) => {
    setNavSystemId(options?.systemId);
    setNavResourceId(options?.resourceId);
    setNavPrefill(options?.prefill);
    setActivePage(page);
  };

  const publishedCount = resources.filter((r) => r.published).length;

  return (
    <Layout activePage={activePage} onNavigate={(page) => handleNavigate(page)}>
      {activePage === 'home' && (
        <HomePage
          systems={catalog.systems}
          publishedCount={publishedCount}
          onNavigate={handleNavigate}
        />
      )}
      {activePage === 'library' && (
        <LibraryPage
          catalog={catalog}
          resources={resources}
          loading={loading}
          error={error}
          initialSystemId={navSystemId}
          initialQuery={navPrefill}
          onAskAI={(resourceId) => handleNavigate('ai-edu', { resourceId })}
          onRequireAuth={() => handleNavigate('auth')}
          onOpenAdmin={() => handleNavigate('admin')}
        />
      )}
      {activePage === 'ai-edu' && (
        <AIEduPage
          catalog={catalog}
          resources={resources}
          initialResourceId={navResourceId}
          initialQuery={navPrefill}
        />
      )}
      {activePage === 'finance' && (
        <FinancePage onRequireAuth={() => handleNavigate('auth')} />
      )}
      {activePage === 'shopping' && <ShoppingPage initialQuery={navPrefill} />}
      {activePage === 'home-repair' && <HomeRepairPage initialQuery={navPrefill} />}
      {activePage === 'documents' && (
        <DocumentsPage onRequireAuth={() => handleNavigate('auth')} />
      )}
      {activePage === 'organizer' && (
        <OrganizerPage onRequireAuth={() => handleNavigate('auth')} />
      )}
      {activePage === 'favorites' && (
        <FavoritesPage
          onRequireAuth={() => handleNavigate('auth')}
          onOpenLibrary={() => handleNavigate('library')}
        />
      )}
      {activePage === 'profile' && (
        <ProfilePage catalog={catalog} onRequireAuth={() => handleNavigate('auth')} />
      )}
      {activePage === 'admin' && (
        <AdminDashboardPage
          catalog={catalog}
          resources={resources}
          onRefresh={refresh}
        />
      )}
      {activePage === 'auth' && <AuthPage onSuccess={() => handleNavigate('home')} />}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
