'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { UserRole, MockUser, AppraisalRecord } from '@/types/appraisal';
import { MOCK_USERS } from '@/lib/initialData';
import { INITIAL_APPRAISALS } from '@/lib/mockSeedData';
import {
  Eye,
  EyeOff,
  UserCheck,
  ShieldCheck,
  ChevronDown,
  GraduationCap,
  Briefcase,
  Lock,
  ClipboardCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { typography, cardTokens } from '@/lib/design-tokens';

interface LoginPageProps {
  onLogin: (user: MockUser) => void;
  appraisals?: AppraisalRecord[];
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin, appraisals }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('TEACHER');
  const [facultyFilter, setFacultyFilter] = useState<'PENDING_ONLY' | 'ALL'>('PENDING_ONLY');
  const [selectedUserEmpId, setSelectedUserEmpId] = useState<string>('DEMO009');

  const [empIdInput, setEmpIdInput] = useState<string>('DEMO009');
  const [password, setPassword] = useState<string>('teacher123');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  /* ── 1. Appraisals Source ── */
  const source = useMemo(() => {
    return appraisals && appraisals.length > 0 ? appraisals : INITIAL_APPRAISALS;
  }, [appraisals]);

  /* ── 2. Dependent Faculty Users (Role = TEACHER) ── */
  const availableFaculty = useMemo(() => {
    return MOCK_USERS.filter((u) => u.role === 'TEACHER');
  }, []);

  /* ── 3. Dependent HOD Users (Role = HOD) ── */
  const availableHods = useMemo(() => {
    return MOCK_USERS.filter((u) => u.role === 'HOD');
  }, []);

  /* ── 4. Split Faculty into Pending vs Submitted ── */
  const pendingFaculty = useMemo(() => {
    return availableFaculty.filter((f) => {
      const rec = source.find((a) => a.empId === f.empId);
      return !rec || rec.status === 'DRAFT';
    });
  }, [availableFaculty, source]);

  const submittedFaculty = useMemo(() => {
    return availableFaculty.filter((f) => {
      const rec = source.find((a) => a.empId === f.empId);
      return rec && rec.status !== 'DRAFT';
    });
  }, [availableFaculty, source]);

  /* ── 5. Selected User Metadata Object ── */
  const currentUser = useMemo(() => {
    const match = MOCK_USERS.find((u) => u.empId.toUpperCase() === selectedUserEmpId.toUpperCase());
    if (match) return match;
    const roleMatch = MOCK_USERS.find((u) => u.role === selectedRole);
    return roleMatch || MOCK_USERS[0];
  }, [selectedUserEmpId, selectedRole]);

  const currentUserAppraisal = useMemo(() => {
    return source.find((a) => a.empId === currentUser.empId);
  }, [source, currentUser.empId]);

  const isCurrentDraft = !currentUserAppraisal || currentUserAppraisal.status === 'DRAFT';

  /* ── Role Switcher Reset ── */
  useEffect(() => {
    if (selectedRole === 'TEACHER') {
      const first = pendingFaculty[0] || availableFaculty[0] || MOCK_USERS.find((u) => u.role === 'TEACHER');
      if (first) {
        setSelectedUserEmpId(first.empId);
        setEmpIdInput(first.empId);
        setPassword('teacher123');
      }
    } else if (selectedRole === 'HOD') {
      const first = availableHods[0] || MOCK_USERS.find((u) => u.role === 'HOD');
      if (first) {
        setSelectedUserEmpId(first.empId);
        setEmpIdInput(first.empId);
        setPassword('hod123');
      }
    } else if (selectedRole === 'HOI') {
      const hoi = MOCK_USERS.find((u) => u.role === 'HOI') || MOCK_USERS[0];
      setSelectedUserEmpId(hoi.empId);
      setEmpIdInput(hoi.empId);
      setPassword('hoi123');
    } else if (selectedRole === 'VERIFICATION_COMMITTEE') {
      const vc = MOCK_USERS.find((u) => u.role === 'VERIFICATION_COMMITTEE');
      setSelectedUserEmpId(vc?.empId || 'VC001');
      setEmpIdInput(vc?.empId || 'VC001');
      setPassword('vc123');
    } else if (selectedRole === 'ADMIN_CHAIRMAN') {
      const admin = MOCK_USERS.find((u) => u.role === 'ADMIN_CHAIRMAN') || MOCK_USERS[0];
      setSelectedUserEmpId(admin.empId);
      setEmpIdInput(admin.empId);
      setPassword('admin123');
    }
  }, [selectedRole, availableFaculty, availableHods]);

  /* ── Handle Selecting a Faculty or HOD Name from Dropdown ── */
  const handleUserSelect = (empId: string) => {
    setSelectedUserEmpId(empId);
    setEmpIdInput(empId);
    const u = MOCK_USERS.find((x) => x.empId === empId);
    if (u) {
      setPassword(u.password || (u.role === 'HOD' ? 'hod123' : 'teacher123'));
    }
  };

  /* ── Form Submit Handler ── */
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    setTimeout(() => {
      const match = MOCK_USERS.find(
        (u) => u.empId.toUpperCase() === empIdInput.toUpperCase()
      );

      const userToLogin = match || currentUser;

      if (userToLogin) {
        // Enforce active selected tab role if logging in via role tab
        const finalUser: MockUser = {
          ...userToLogin,
          role: selectedRole,
        };
        onLogin(finalUser);
      } else {
        setError('Invalid Employee ID or password. Please check your credentials.');
        setIsLoading(false);
      }
    }, 300);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between font-sans selection:bg-blue-100 selection:text-blue-900">
      
      {/* ── TOP MINIMALIST INSTITUTIONAL HEADER BAR ── */}
      <header className="bg-white border-b border-slate-200 py-3 px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="flex items-center shrink-0">
            <img
              src="/Final-Logo.png"
              alt="SRM Institute of Science and Technology"
              className="h-8 sm:h-12 w-auto object-contain max-h-12 shrink-0"
            />
          </div>
          <div className="h-7 w-[1.5px] bg-slate-200 hidden sm:block" />
          <div className="hidden sm:block leading-tight">
            <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight block">
              Faculty Performance &amp; Analytics Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/portal"
            className="text-xs font-bold text-blue-700 hover:text-blue-900 underline decoration-blue-300 hover:decoration-blue-700 hidden sm:inline"
          >
            Explore New Faculty Appraisal Portal &rarr;
          </a>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            Auth Demo
          </span>
        </div>
      </header>

      {/* ── CENTERED LOGIN PORTAL ── */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-4 sm:my-8">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
          
          {/* Card Header & Branding */}
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto shadow-2xs">
              <GraduationCap className="w-6 h-6" />
            </div>
            <h1 className={typography.h1}>
              Sign In to Portal
            </h1>
            <p className={typography.caption}>
              Role-Based Authentication &amp; Institutional Governance
            </p>
            <div className="pt-2">
              <a
                href="/portal"
                className="inline-flex items-center justify-center gap-2 text-xs font-bold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3.5 py-1.5 rounded-full shadow-2xs transition-all group"
              >
                <span>Explore New Faculty Appraisal Portal</span>
                <span className="group-hover:translate-x-0.5 transition-transform text-blue-500">→</span>
              </a>
            </div>
          </div>

          {/* 1. ROLE SWITCHER TABS */}
          <div className="space-y-1.5">
            <label className={typography.labelMicro}>
              Select Login Role
            </label>
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              {(
                [
                  { role: 'TEACHER', label: 'Faculty', icon: UserCheck },
                  { role: 'HOD', label: 'HOD', icon: Briefcase },
                  { role: 'VERIFICATION_COMMITTEE', label: 'Verification', icon: ClipboardCheck },
                  { role: 'HOI', label: 'HOI / Dean', icon: GraduationCap },
                  { role: 'ADMIN_CHAIRMAN', label: 'Chairman', icon: ShieldCheck },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const isActive = selectedRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => setSelectedRole(item.role)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. DEMO PROFILE SELECTOR DROPDOWN */}
          {(selectedRole === 'TEACHER' || selectedRole === 'HOD') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className={typography.labelMicro}>
                  Select {selectedRole === 'TEACHER' ? 'Faculty Profile' : 'HOD Profile'}
                </label>
                <span className="text-blue-600 font-semibold text-[11px]">
                  {selectedRole === 'TEACHER'
                    ? facultyFilter === 'PENDING_ONLY'
                      ? `${pendingFaculty.length} Demo-Ready (Not Submitted)`
                      : `${availableFaculty.length} Total Faculty`
                    : `${availableHods.length} HODs`}
                </span>
              </div>

              {/* Faculty Filter Toggle: Demo Ready (Draft) vs All Faculty */}
              {selectedRole === 'TEACHER' && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setFacultyFilter('PENDING_ONLY');
                      if (pendingFaculty.length > 0 && !pendingFaculty.some((f) => f.empId === selectedUserEmpId)) {
                        handleUserSelect(pendingFaculty[0].empId);
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      facultyFilter === 'PENDING_ONLY'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <span>★ Demo Ready ({pendingFaculty.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFacultyFilter('ALL')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      facultyFilter === 'ALL'
                        ? 'bg-white text-slate-800 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <span>All Faculty ({availableFaculty.length})</span>
                  </button>
                </div>
              )}

              <div className="relative">
                <select
                  value={selectedUserEmpId}
                  onChange={(e) => handleUserSelect(e.target.value)}
                  className={`w-full text-xs font-medium text-slate-800 rounded-xl px-3.5 py-2.5 appearance-none outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-2xs ${
                    selectedRole === 'TEACHER' && isCurrentDraft
                      ? 'bg-amber-50/60 border-2 border-amber-300'
                      : 'bg-slate-50 border border-slate-200'
                  }`}
                >
                  {selectedRole === 'TEACHER' ? (
                    facultyFilter === 'PENDING_ONLY' ? (
                      pendingFaculty.map((f) => (
                        <option key={f.empId} value={f.empId}>
                          ★ {f.name} ({f.empId}) — {f.department} ★
                        </option>
                      ))
                    ) : (
                      <>
                        {pendingFaculty.length > 0 && (
                          <optgroup label={`★ Demo Ready / Not Submitted (${pendingFaculty.length})`}>
                            {pendingFaculty.map((f) => (
                              <option key={f.empId} value={f.empId}>
                                ★ {f.name} ({f.empId}) — {f.department} [★ NOT SUBMITTED] ★
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {submittedFaculty.length > 0 && (
                          <optgroup label={`✓ Already Submitted / Approved (${submittedFaculty.length})`}>
                            {submittedFaculty.map((f) => {
                              const rec = source.find((a) => a.empId === f.empId);
                              const st = rec?.status || 'SUBMITTED';
                              return (
                                <option key={f.empId} value={f.empId}>
                                  ✓ {f.name} ({f.empId}) — {f.department} [{st}]
                                </option>
                              );
                            })}
                          </optgroup>
                        )}
                      </>
                    )
                  ) : (
                    availableHods.map((h) => (
                      <option key={h.empId} value={h.empId}>
                        {h.name} ({h.empId}) — {h.department}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* ACTIVE USER METADATA CARD */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            {/* Visual Callout for Demo Readiness */}
            {selectedRole === 'TEACHER' && (
              isCurrentDraft ? (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-2.5 flex items-center justify-between text-xs text-amber-900 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-500 text-base leading-none font-black">★</span>
                    <div>
                      <span className="font-bold text-amber-900 text-xs block">
                        DEMO READY &bull; NOT SUBMITTED
                      </span>
                      <span className="text-amber-700 text-[11px] block mt-0.5">
                        Appraisal is unlocked. Log in to fill scores and click <b>&ldquo;Submit Appraisal&rdquo;</b>.
                      </span>
                    </div>
                  </div>
                  <span className="bg-amber-500 text-white font-extrabold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                    Editable
                  </span>
                </div>
              ) : (
                <div className="bg-slate-100 border border-slate-200 rounded-lg p-2 flex items-center justify-between text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-sm leading-none font-bold">✓</span>
                    <div>
                      <span className="font-semibold text-slate-800 text-xs block">
                        Status: {currentUserAppraisal?.status || 'SUBMITTED'}
                      </span>
                      <span className="text-slate-500 text-[11px] block mt-0.5">
                        Already submitted &bull; Form opens in Read-Only mode.
                      </span>
                    </div>
                  </div>
                  <span className="bg-slate-200 text-slate-700 text-[10px] font-semibold px-2 py-0.5 rounded">
                    Locked
                  </span>
                </div>
              )
            )}

            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 pt-0.5">
              <span className={typography.labelMicro}>Active User Profile</span>
              <span className="font-bold text-slate-900">{currentUser.name}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Employee ID:</span>
                <span className="font-mono font-semibold text-slate-800">{currentUser.empId}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Department:</span>
                <span className="font-medium text-slate-800 truncate block">{currentUser.department}</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="text-slate-400 text-[11px]">Designation:</span>
              <span className="font-semibold text-slate-700 truncate max-w-[240px]">
                {currentUser.role === 'HOI'
                  ? 'HOI'
                  : currentUser.role === 'VERIFICATION_COMMITTEE'
                    ? 'Verification Committee'
                    : currentUser.designation}
              </span>
            </div>
            {currentUser.reportingHodName && (
              <div className="bg-blue-50 border border-blue-200/80 rounded-lg px-2.5 py-1 flex items-center justify-between text-xs mt-1">
                <span className="text-blue-700 font-semibold text-[11px]">Reporting HOD:</span>
                <span className="font-bold text-blue-900">{currentUser.reportingHodName}</span>
              </div>
            )}
          </div>

          {/* 3. LOGIN FORM INPUTS */}
          <form onSubmit={handleLogin} className="space-y-3.5">
            
            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold p-3 rounded-xl">
                {error}
              </div>
            )}

            <div className="space-y-1">
              <label className={typography.labelMicro}>
                Employee ID Code
              </label>
              <input
                type="text"
                required
                value={empIdInput}
                onChange={(e) => setEmpIdInput(e.target.value)}
                className="w-full text-xs font-mono font-semibold text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                placeholder="Enter Employee ID"
              />
            </div>

            <div className="space-y-1">
              <label className={typography.labelMicro}>
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-xs font-medium text-slate-900 border border-slate-200 rounded-xl px-3.5 py-2.5 pr-10 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-2xs"
                  placeholder="Enter Password"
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
              className="w-full mt-2"
            >
              {isLoading ? (
                <span>Authenticating...</span>
              ) : selectedRole === 'TEACHER' && isCurrentDraft ? (
                <span>Sign In as {currentUser.name} ★ (Ready to Submit)</span>
              ) : (
                <span>Sign In as {currentUser.name}</span>
              )}
            </Button>

          </form>

        </div>
      </main>

      {/* ── MINIMALIST INSTITUTIONAL FOOTER ── */}
      <footer className="border-t border-slate-200 py-3 text-center text-xs font-medium text-slate-400 bg-white">
        SRM Institute of Science and Technology &bull; Faculty Performance Portal System &bull; All Rights Reserved
      </footer>

    </div>
  );
};
