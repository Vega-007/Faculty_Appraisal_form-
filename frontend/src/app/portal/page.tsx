'use client';

import React, { useState, useEffect } from 'react';
import {
  INSTITUTIONAL_FACULTIES,
  InstitutionalFacultyKey,
  InstitutionalFacultyOption,
} from '@/lib/institutionMapping';
import { isSrmistEmail } from '@/lib/emailService';
import { MockUser, AppraisalRecord, MonthlyWindow, AuditLog, GradingConfig } from '@/types/appraisal';
import { initialWindows, initialAuditLogs, initialAppraisals, MOCK_USERS, createEmptyAppraisal } from '@/lib/initialData';
import { DEFAULT_GRADING_CONFIG, evaluateAppraisal } from '@/lib/scoring';
import {
  fetchWindows,
  toggleWindowApi,
  fetchAppraisalsApi,
  saveAppraisalApi,
  fetchAuditLogsApi,
  fetchGradingConfigApi,
  updateGradingConfigApi,
} from '@/lib/api';
import { AppHeader } from '@/components/RoleSwitcher';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { TeacherView } from '@/components/roles/TeacherView';
import { HodView } from '@/components/roles/HodView';
import { HoiView } from '@/components/roles/HoiView';
import { VerificationCommitteeView } from '@/components/roles/VerificationCommitteeView';
import { AdminChairmanView } from '@/components/roles/AdminChairmanView';
import {
  GraduationCap,
  Building2,
  Cpu,
  Briefcase,
  Compass,
  ArrowRight,
  ArrowLeft,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function PortalPage() {
  // Step 1: null = Institution Selection Screen, or selected institution key
  const [selectedFacultyKey, setSelectedFacultyKey] = useState<InstitutionalFacultyKey | null>(null);

  // Login Form States
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Authenticated State
  const [authenticatedUser, setAuthenticatedUser] = useState<MockUser | null>(null);

  // Portal Dashboard Data States
  const [activeMonth, setActiveMonth] = useState<string>('January 2026');
  const [windows, setWindows] = useState<MonthlyWindow[]>(initialWindows);
  const [appraisals, setAppraisals] = useState<AppraisalRecord[]>(initialAppraisals);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialAuditLogs);
  const [gradingConfig, setGradingConfig] = useState<GradingConfig>(DEFAULT_GRADING_CONFIG);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);

  const selectedFacultyObj = INSTITUTIONAL_FACULTIES.find((f) => f.key === selectedFacultyKey);

  // Load backend appraisal and grading data once authenticated
  useEffect(() => {
    if (!authenticatedUser) return;
    async function loadPortalData() {
      setIsLoadingData(true);
      try {
        const [wins, cfg, logs, dbAppraisals] = await Promise.all([
          fetchWindows(),
          fetchGradingConfigApi(),
          fetchAuditLogsApi(),
          fetchAppraisalsApi(),
        ]);
        setWindows(wins);
        setGradingConfig(cfg);
        setAuditLogs(logs);
        const validEmpIds = new Set(MOCK_USERS.map((u) => u.empId));
        const cleanAppraisals = dbAppraisals
          .filter((a) => validEmpIds.has(a.empId) || a.empId.startsWith('DEMO_ADD_') || a.empId.startsWith('T') || a.empId.startsWith('EMP'))
          .map((a) => {
            const evalRes = evaluateAppraisal(a, cfg);
            return {
              ...a,
              cat1: { ...a.cat1, totalSelfScore: evalRes.cat1Self, totalHodScore: evalRes.cat1Hod },
              cat2: { ...a.cat2, totalSelfScore: evalRes.cat2Self, totalHodScore: evalRes.cat2Hod },
              cat3: { ...a.cat3, totalSelfScore: evalRes.cat3Self, totalHodScore: evalRes.cat3Hod },
              selfScoreTotal: evalRes.selfScoreTotal,
              hodScoreTotal: evalRes.hodScoreTotal,
              grade: evalRes.grade,
            };
          });
        if (cleanAppraisals.length > 0) {
          setAppraisals(cleanAppraisals);
        }
      } catch (err) {
        console.error('Portal data load error:', err);
      } finally {
        setIsLoadingData(false);
      }
    }
    loadPortalData();
  }, [authenticatedUser]);

  // Handle Login Submit
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your institutional email address.');
      return;
    }

    if (!isSrmistEmail(trimmedEmail)) {
      setErrorMsg('Invalid email domain. Please enter an authorized SRMIST institutional email ending in @srmist.edu.in.');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          selectedInstitution: selectedFacultyKey,
        }),
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        throw new Error(data.error || 'Authentication failed. Please verify your credentials.');
      }

      setAuthenticatedUser(data.user);
    } catch (err: any) {
      setErrorMsg(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    setAuthenticatedUser(null);
    setPassword('');
    setErrorMsg(null);
  };

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: AUTHENTICATED DASHBOARD VIEW
  // ══════════════════════════════════════════════════════════════════════════
  if (authenticatedUser) {
    const isWindowOpen = windows.some((w) => w.monthYear === activeMonth && w.isOpen);

    const teacherAppraisal =
      appraisals.find(
        (a) => a.empId === authenticatedUser.empId && a.monthYear === activeMonth
      ) ||
      createEmptyAppraisal(
        authenticatedUser.empId,
        authenticatedUser.name,
        authenticatedUser.department,
        authenticatedUser.designation,
        activeMonth,
        authenticatedUser.institution || 'SRM IST',
        authenticatedUser.campus || 'SRM Ramapuram Campus'
      );

    const hodAppraisals = appraisals.filter((a) => {
      if (a.monthYear !== activeMonth) return false;
      if (authenticatedUser.role === 'HOD') {
        return a.department === authenticatedUser.department;
      }
      return true;
    });

    const hoiAppraisals = appraisals.filter((a) => {
      if (a.monthYear !== activeMonth) return false;
      return true;
    });

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased">
        <AppHeader
          user={authenticatedUser}
          activeMonth={activeMonth}
          onMonthChange={setActiveMonth}
          windows={windows}
          onLogout={handleLogout}
          appraisals={appraisals}
        />

        <main className="flex-1">
          {authenticatedUser.role === 'TEACHER' && teacherAppraisal && (
            <ErrorBoundary portalName="Faculty Performance Console">
              <TeacherView
                appraisal={teacherAppraisal}
                onUpdateAppraisal={async (rec: AppraisalRecord) => {
                  const saved = await saveAppraisalApi(rec);
                  setAppraisals((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
                }}
                isWindowOpen={isWindowOpen}
                gradingConfig={gradingConfig}
                allAppraisals={appraisals}
              />
            </ErrorBoundary>
          )}

          {authenticatedUser.role === 'HOD' && (
            <ErrorBoundary portalName="HOD Departmental Verification">
              <HodView
                appraisals={hodAppraisals}
                onUpdateAppraisal={async (rec) => {
                  const saved = await saveAppraisalApi(rec);
                  setAppraisals((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
                  // Trigger email revision notification if status returned to DRAFT
                  if (rec.status === 'DRAFT' && rec.revisionFlags && rec.revisionFlags.length > 0) {
                    fetch('/api/notifications/revision', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        appraisalId: rec.id,
                        facultyEmpId: rec.empId,
                        facultyName: rec.facultyName,
                        department: rec.department,
                        initiatingUserName: authenticatedUser.name,
                        initiatingUserRole: 'HOD',
                        revisionReason: rec.revisionRemarks,
                        flaggedItemsCount: rec.revisionFlags.length,
                      }),
                    }).catch(console.error);
                  }
                }}
                onRefreshData={async () => {
                  const fresh = await fetchAppraisalsApi();
                  setAppraisals(fresh);
                  return true;
                }}
                currentUser={authenticatedUser}
                gradingConfig={gradingConfig}
              />
            </ErrorBoundary>
          )}

          {authenticatedUser.role === 'VERIFICATION_COMMITTEE' && (
            <ErrorBoundary portalName="Verification Committee Portal">
              <VerificationCommitteeView
                appraisals={hoiAppraisals}
                onUpdateAppraisal={async (rec) => {
                  const saved = await saveAppraisalApi(rec);
                  setAppraisals((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
                  if (rec.status === 'DRAFT' && rec.revisionFlags && rec.revisionFlags.length > 0) {
                    fetch('/api/notifications/revision', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        appraisalId: rec.id,
                        facultyEmpId: rec.empId,
                        facultyName: rec.facultyName,
                        department: rec.department,
                        initiatingUserName: authenticatedUser.name,
                        initiatingUserRole: 'VERIFICATION_COMMITTEE',
                        revisionReason: rec.revisionRemarks,
                        flaggedItemsCount: rec.revisionFlags.length,
                      }),
                    }).catch(console.error);
                  }
                }}
                onRefreshData={async () => {
                  const fresh = await fetchAppraisalsApi();
                  setAppraisals(fresh);
                  return true;
                }}
                currentUser={authenticatedUser}
                gradingConfig={gradingConfig}
              />
            </ErrorBoundary>
          )}

          {authenticatedUser.role === 'HOI' && (
            <ErrorBoundary portalName="HOI Consolidated Governance">
              <HoiView
                appraisals={hoiAppraisals}
                currentUser={authenticatedUser}
                gradingConfig={gradingConfig}
                onRefreshData={async () => {
                  const fresh = await fetchAppraisalsApi();
                  setAppraisals(fresh);
                  return true;
                }}
              />
            </ErrorBoundary>
          )}

          {authenticatedUser.role === 'ADMIN_CHAIRMAN' && (
            <ErrorBoundary portalName="Chairman Executive Console">
              <AdminChairmanView
                monthlyWindows={windows}
                onToggleWindow={async (m) => {
                  const targetWin = windows.find((w) => w.monthYear === m);
                  const updated = await toggleWindowApi(m, targetWin?.isOpen ?? true);
                  setWindows(updated);
                }}
                appraisals={appraisals}
                auditLogs={auditLogs}
                onUpdateAppraisal={async (rec) => {
                  const saved = await saveAppraisalApi(rec);
                  setAppraisals((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
                }}
                onRefreshData={async () => {
                  const fresh = await fetchAppraisalsApi();
                  setAppraisals(fresh);
                  return true;
                }}
                gradingConfig={gradingConfig}
                onUpdateGradingConfig={async (cfg) => {
                  await updateGradingConfigApi(cfg, 'CHAIRMAN');
                  setGradingConfig(cfg);
                }}
                activeMonth={activeMonth}
              />
            </ErrorBoundary>
          )}
        </main>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: SCREEN 2: DEDICATED INSTITUTIONAL LOGIN FORM
  // ══════════════════════════════════════════════════════════════════════════
  if (selectedFacultyKey && selectedFacultyObj) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans selection:bg-blue-100 selection:text-blue-900">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 py-3 px-4 sm:px-8 flex items-center justify-between">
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

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedFacultyKey(null);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change Faculty</span>
            </button>
            <a
              href="/"
              className="text-xs font-medium text-slate-500 hover:text-slate-700 px-2 py-1 rounded"
            >
              Auth Demo
            </a>
          </div>
        </header>

        {/* Login Card */}
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-4 sm:my-8">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Institution Badge & Title */}
            <div className="text-center space-y-2">
              <span
                className={`inline-block px-3 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full border ${selectedFacultyObj.colorScheme.badgeBg} ${selectedFacultyObj.colorScheme.badgeText}`}
              >
                {selectedFacultyObj.badge}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                {selectedFacultyObj.name}
              </h1>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Sign in with your registered institutional SRMIST email account to access your appraisal dashboard.
              </p>
            </div>

            {errorMsg && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold p-3.5 rounded-xl flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span className="flex-1 leading-relaxed">{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 tracking-wide block">
                  Institutional Email ID
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. vy9693@srmist.edu.in"
                  className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                />
                <span className="text-[11px] text-slate-400">Must end in @srmist.edu.in</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 tracking-wide block">
                    Password
                  </label>
                  <a
                    href="/portal/forgot-password"
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Forgot Password?
                  </a>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your personal password"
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
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isLoading}
                className="w-full mt-2 font-bold"
              >
                {isLoading ? (
                  <span>Authenticating via Supabase Auth...</span>
                ) : (
                  <span>Sign In to {selectedFacultyObj.shortName}</span>
                )}
              </Button>
            </form>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>First time using the portal?</span>
              <a
                href="/portal/activate"
                className="font-bold text-blue-600 hover:underline"
              >
                Activate Account &rarr;
              </a>
            </div>
          </div>
        </main>

        <footer className="border-t border-slate-200 py-3 text-center text-xs font-medium text-slate-400 bg-white">
          SRM Institute of Science and Technology &bull; Faculty Performance &amp; Appraisal Portal &bull; All Rights Reserved
        </footer>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: SCREEN 1: INSTITUTION SELECTION SCREEN (4 Professional Cards)
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 py-3.5 px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <img
            src="/Final-Logo.png"
            alt="SRM Institute of Science and Technology"
            className="h-9 sm:h-12 w-auto object-contain max-h-12 shrink-0"
          />
          <div className="h-7 w-[1.5px] bg-slate-200 hidden sm:block" />
          <div className="hidden sm:block leading-tight">
            <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight block">
              Faculty Performance &amp; Analytics Portal
            </span>
            <span className="text-[11px] text-slate-500">
              Institutional Governance &amp; Appraisal System
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/"
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg border border-slate-200 transition-colors"
          >
            ← Back to Auth Demo
          </a>
        </div>
      </header>

      {/* Main Content: 4 Institutional Faculty Options */}
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        <div className="text-center space-y-3 mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Secure Institutional Gateway</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Select Your Institutional Faculty
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Please choose the institutional faculty unit to which your department belongs to proceed to the secure appraisal login portal.
          </p>
        </div>

        {/* 4 Professional Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
          {INSTITUTIONAL_FACULTIES.map((item) => {
            const Icon =
              item.key === 'FSH'
                ? GraduationCap
                : item.key === 'ET'
                  ? Cpu
                  : item.key === 'MANAGEMENT'
                    ? Briefcase
                    : Compass;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSelectedFacultyKey(item.key);
                  setErrorMsg(null);
                }}
                className={`group relative text-left bg-white border rounded-3xl p-6 sm:p-7 transition-all duration-200 cursor-pointer shadow-xs hover:shadow-lg hover:-translate-y-0.5 ${item.colorScheme.border}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-white bg-gradient-to-br shadow-sm ${item.colorScheme.gradient}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <span
                    className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full border ${item.colorScheme.badgeBg} ${item.colorScheme.badgeText}`}
                  >
                    {item.code}
                  </span>
                </div>

                <div className="mt-5 space-y-1.5">
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                    {item.name}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
                  <span>Sign In as {item.shortName} Faculty</span>
                  <div className="w-7 h-7 rounded-full bg-slate-100 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center transition-colors">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Security & Confidentiality Notice */}
        <div className="mt-10 p-4 rounded-2xl bg-slate-100/80 border border-slate-200 flex items-center justify-center gap-2 text-xs text-slate-500 text-center">
          <Lock className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Institutional access is strictly monitored. Sign in requires an authorized <strong>@srmist.edu.in</strong> account.
          </span>
        </div>
      </main>

      {/* Institutional Footer */}
      <footer className="border-t border-slate-200 py-3.5 text-center text-xs font-medium text-slate-400 bg-white">
        SRM Institute of Science and Technology &bull; Faculty Performance &amp; Appraisal Portal &bull; All Rights Reserved
      </footer>
    </div>
  );
}
