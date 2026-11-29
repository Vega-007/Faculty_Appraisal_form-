'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { ShieldCheck, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';

export default function AccountActivationPage() {
  const [token, setToken] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [empId, setEmpId] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isActivated, setIsActivated] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get('token') || '';
      setToken(urlToken);

      if (urlToken) {
        try {
          const decoded = JSON.parse(Buffer.from(urlToken, 'base64url').toString('utf-8'));
          if (decoded.email) setEmail(decoded.email);
          if (decoded.empId) setEmpId(decoded.empId);
        } catch (e) {
          // ignore
        }
      }
    }
  }, []);

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setErrorMsg('Password must contain both letters and numbers.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter identical passwords.');
      return;
    }

    setIsLoading(true);

    try {
      const resp = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          email,
          password,
          confirmPassword,
        }),
      });

      const data = await resp.json();
      if (!resp.ok || !data.success) {
        throw new Error(data.error || 'Account activation failed.');
      }

      setIsActivated(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Activation failed. Please check your invitation token.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans selection:bg-blue-100 selection:text-blue-900">
      <header className="bg-white border-b border-slate-200 py-3.5 px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <img
            src="/Final-Logo.png"
            alt="SRM Institute of Science and Technology"
            className="h-8 sm:h-11 w-auto object-contain max-h-11 shrink-0"
          />
          <div className="h-6 w-[1.5px] bg-slate-200 hidden sm:block" />
          <div className="hidden sm:block leading-tight">
            <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight block">
              Faculty Performance &amp; Appraisal Portal
            </span>
          </div>
        </div>

        <a
          href="/portal"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Portal</span>
        </a>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-4 sm:my-8">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto shadow-2xs">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Faculty Account Activation
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Welcome to the SRMIST Faculty Appraisal Portal. Please activate your account and establish your personal password.
            </p>
          </div>

          {isActivated ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3 animate-in fade-in">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-emerald-900">Account Activated Successfully!</h3>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Your institutional account is now active and your personal password has been securely stored in Supabase Auth.
              </p>
              <div className="pt-2">
                <a
                  href="/portal"
                  className="inline-block text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-xl shadow-xs transition-colors"
                >
                  Proceed to Portal Sign In &rarr;
                </a>
              </div>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold p-3.5 rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <span className="flex-1 leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {email && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">Invited Institutional Account</span>
                  <div className="font-semibold text-slate-800">{email}</div>
                  {empId && <div className="text-[11px] text-slate-500">Employee ID: {empId}</div>}
                </div>
              )}

              <form onSubmit={handleActivateSubmit} className="space-y-4">
                {!email && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 tracking-wide block">
                      Institutional Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. vy9693@srmist.edu.in"
                      className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 tracking-wide block">
                    Create Personal Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters (letters & numbers)"
                      className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 pr-10 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">Must be at least 8 characters with numbers and letters</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 tracking-wide block">
                    Confirm Personal Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password identically"
                    className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isLoading}
                  className="w-full font-bold mt-2"
                >
                  {isLoading ? 'Activating Account...' : 'Activate & Establish Password'}
                </Button>
              </form>
            </>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 py-3 text-center text-xs font-medium text-slate-400 bg-white">
        SRM Institute of Science and Technology &bull; Faculty Performance &amp; Appraisal Portal &bull; All Rights Reserved
      </footer>
    </div>
  );
}
