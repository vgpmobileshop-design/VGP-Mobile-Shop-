/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Smartphone } from 'lucide-react';
import { useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { CustomerWebsite } from './components/CustomerWebsite';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { OwnerSetupScreen } from './components/OwnerSetupScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { useBranches } from './hooks/useBranches';
import { usePosAuth } from './hooks/usePosAuth';
import { useShopSettings } from './hooks/useShopSettings';
import { type LanguageMode, SHOP_NAME } from './types/pos';

type ViewMode = 'auto' | 'login' | 'website';

function PosShell() {
  const authState = usePosAuth();
  const shopSettingsState = useShopSettings();
  const [viewMode, setViewMode] = useState<ViewMode>('auto');
  const [lang, setLang] = useState<LanguageMode>('en');

  const {
    authReady,
    syncingProfile,
    profileError,
    firebaseUser,
    systemLoaded,
    userLoaded,
    adminLoaded,
    userProfile,
    adminRecord,
    isOwner,
    isOwnerInitialized,
    hasDashboardAccess,
  } = authState;

  const { shopContact, shopSettings } = shopSettingsState;
  const branchesState = useBranches(Boolean(hasDashboardAccess), shopContact);
  const activeShopName = shopSettings.shopName || SHOP_NAME;

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'ta' : 'en'));

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Smartphone className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">{activeShopName}</p>
          <p className="text-xs text-slate-500">Checking authentication session...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated visitors see the public Customer Website by default, or Staff Login when chosen
  if (!firebaseUser) {
    if (viewMode === 'login' || profileError) {
      return (
        <LoginScreen
          externalError={profileError}
          shopContact={shopContact}
          onBackToWebsite={() => setViewMode('website')}
        />
      );
    }
    return (
      <CustomerWebsite
        onOpenStaffPortal={() => setViewMode('login')}
        isStaffSignedIn={false}
        shopContact={shopContact}
        branches={branchesState.activeBranches}
        lang={lang}
        onToggleLang={toggleLang}
      />
    );
  }

  // Authenticated Staff/Owner can preview the Customer Website without losing POS session
  if (viewMode === 'website') {
    return (
      <CustomerWebsite
        onOpenStaffPortal={() => setViewMode('auto')}
        isStaffSignedIn={true}
        shopContact={shopContact}
        branches={branchesState.activeBranches}
        lang={lang}
        onToggleLang={toggleLang}
      />
    );
  }

  if (profileError) {
    return (
      <LoginScreen
        externalError={profileError}
        shopContact={shopContact}
        onBackToWebsite={() => setViewMode('website')}
      />
    );
  }

  if (syncingProfile || !systemLoaded || !userLoaded || !adminLoaded) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Smartphone className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">{activeShopName}</p>
          <p className="text-xs text-slate-500">Verifying role &amp; Firestore permissions...</p>
        </div>
      </div>
    );
  }

  if (isOwner && !isOwnerInitialized) {
    return <OwnerSetupScreen user={firebaseUser} />;
  }

  if (!hasDashboardAccess) {
    return (
      <PendingApprovalScreen
        user={firebaseUser}
        userProfile={userProfile}
        adminRecord={adminRecord}
        isOwnerInitialized={isOwnerInitialized}
        shopContact={shopContact}
      />
    );
  }

  return (
    <AdminDashboard
      authState={authState}
      shopSettingsState={shopSettingsState}
      branchesState={branchesState}
      onOpenCustomerSite={() => setViewMode('website')}
      lang={lang}
      onToggleLang={toggleLang}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PosShell />
    </ErrorBoundary>
  );
}
