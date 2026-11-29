'use client';

import React, { useState } from 'react';
import { isSrmistEmail } from '@/lib/emailService';
import { Button } from '@/components/ui/Button';
import { KeyRound, ArrowLeft, CheckCircle2, AlertCircle, Mail } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setErrorMsg('Please enter your institutional email address.');
      return;
    }

    if (!isSrmistEmail(trimmed)) {
      setErrorMsg('Invalid email. Please enter your institutional SRMIST email ending in @srmist.edu.in.');
      return;
    }

    setIsLoading(true);

    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });

      const data = await resp.json();
      if (!resp.ok || !data.success) {
        throw new Error(data.error || 'Failed to dispatch password recovery request.');
      }

      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* Top Header */}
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

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-4 sm:my-8">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto shadow-2xs">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Password Recovery
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Enter your registered SRMIST institutional email to receive a secure, time-limited password recovery link.
            </p>
          </div>

          {submitted ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3 animate-in fade-in">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-emerald-900">Recovery Request Dispatched</h3>
              <p className="text-xs text-emerald-800 leading-relaxed">
                If an account exists under <strong>{email}</strong>, a recovery link has been sent. Please check your inbox and follow the instructions to choose a new password.
              </p>
              <div className="pt-2">
                <a
                  href="/portal"
                  className="inline-block text-xs font-bold text-emerald-800 bg-white border border-emerald-300 px-4 py-2 rounded-xl hover:bg-emerald-50 transition-colors"
                >
                  Return to Portal Login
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

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 tracking-wide block">
                    Institutional Email Address
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. vy9693@srmist.edu.in"
                      className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                    />
                  </div>
                  <span className="text-[11px] text-slate-400">Must be an active @srmist.edu.in account</span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isLoading}
                  className="w-full font-bold"
                >
                  {isLoading ? 'Dispatching Recovery Email...' : 'Send Password Recovery Email'}
                </Button>
              </form>

              <div className="text-center pt-2">
                <a
                  href="/portal"
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Remember your password? Sign In
                </a>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-3 text-center text-xs font-medium text-slate-400 bg-white">
        SRM Institute of Science and Technology &bull; Faculty Performance &amp; Appraisal Portal &bull; All Rights Reserved
      </footer>
    </div>
  );
}
