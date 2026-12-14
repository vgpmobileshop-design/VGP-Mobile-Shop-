import { ArrowLeft, Lock, MessageCircle, ShieldCheck, Smartphone, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle } from '../services/posAuthService';
import {
  OWNER_EMAIL,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../types/pos';
import { buildWhatsAppUrl } from '../utils/invoiceUtils';

export function LoginScreen({
  externalError,
  onBackToWebsite,
  shopContact = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
}: {
  externalError?: string | null;
  onBackToWebsite?: () => void;
  shopContact?: ShopContactInfo;
}) {
  const whatsappNumber = shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in popup was closed before completion. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to sign in with Google. Check Firebase Authentication settings.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || externalError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Brand & Architecture Overview */}
          <section className="lg:col-span-7 bg-slate-900 text-white rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 text-white" />
                </div>
                <span className="font-display text-lg font-bold tracking-tight">
                  {SHOP_NAME}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance mb-4">
                Secure role-based foundation for mobile retail &amp; repair operations.
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl">
                Phase 1 establishes verified Google Sign-In, Owner initialization, and
                Firestore-enforced Admin approval before point-of-sale modules are unlocked.
              </p>
            </div>

            <div className="mt-10 pt-8 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <div className="flex items-center gap-2 text-blue-400 text-sm font-semibold mb-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Owner Control</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Full system initialization, admin approvals, and instant revocation.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold mb-1.5">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>Verified Admins</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Permanent access after Owner approval until explicitly revoked.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-200 text-sm font-semibold mb-1.5">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Zero-Trust Rules</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Server-enforced Firestore rules prevent self-assigned roles.
                </p>
              </div>
            </div>
          </section>

          {/* Sign-In Card */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
            <div>
              {onBackToWebsite && (
                <button
                  type="button"
                  onClick={onBackToWebsite}
                  className="mb-5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Customer Website</span>
                </button>
              )}
              <p className="text-xs font-medium text-blue-700 mb-2">
                Staff &amp; Owner Access Control
              </p>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
                Sign in to your account
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-8">
                Authenticate using your verified Google account. Access is granted based on your
                Owner or Owner-approved Admin status.
              </p>

              {displayError && (
                <div
                  role="alert"
                  className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {displayError}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.5 7.4l3.2 2.3C7.6 7.9 9.6 6.6 12 6.6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.6c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.1 4.9 5.3 8.8 5.3z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.6 14.3c0-.5-.1-.9-.1-1.3H12v3.9h5.5c-.3 1.3-1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 3.3-4.1 3.3-8.1z"
                  />
                </svg>
                <span className="whitespace-nowrap">
                  {loading ? 'Connecting to Google...' : 'Continue with Google'}
                </span>
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 space-y-2 text-xs text-slate-500">
              <div className="flex items-center justify-between gap-2">
                <span>Owner Account</span>
                <span className="font-mono text-slate-700 truncate">{OWNER_EMAIL}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Admin Onboarding</span>
                <span className="text-slate-700">Requires Owner Approval</span>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <a
                  href={buildWhatsAppUrl(
                    whatsappNumber,
                    'Hello VGP MOBILE SHOP! Staff portal support enquiry.'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline tabular-nums"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp: {whatsappNumber}</span>
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
      <footer className="py-4 px-4 text-center text-xs text-slate-500">
        {SHOP_NAME} · WhatsApp: {whatsappNumber}
      </footer>
    </div>
  );
}
