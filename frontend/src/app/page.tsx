'use client';

import React, { useState, useEffect } from 'react';
import { AppraisalRecord, MonthlyWindow, AuditLog, MockUser, GradingConfig } from '@/types/appraisal';
import { initialWindows, initialAuditLogs, initialAppraisals, createEmptyAppraisal, MOCK_USERS } from '@/lib/initialData';
import { DEFAULT_GRADING_CONFIG, evaluateAppraisal } from '@/lib/scoring';
import {
  fetchWindows,
  toggleWindowApi,
  fetchAppraisalsApi,
  saveAppraisalApi,
  fetchAuditLogsApi,
  logAuditEventApi,
  fetchGradingConfigApi,
  updateGradingConfigApi,
} from '@/lib/api';
import { LoginPage } from '@/components/LoginPage';
import { AppHeader } from '@/components/RoleSwitcher';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { TeacherView } from '@/components/roles/TeacherView';
import { HodView } from '@/components/roles/HodView';
import { HoiView } from '@/components/roles/HoiView';
import { VerificationCommitteeView } from '@/components/roles/VerificationCommitteeView';
import { AdminChairmanView } from '@/components/roles/AdminChairmanView';

export default function Home() {
  const [loggedInUser, setLoggedInUser] = useState<MockUser | null>(null);
  const [activeMonth, setActiveMonth] = useState<string>('January 2026');
  const [windows, setWindows] = useState<MonthlyWindow[]>(initialWindows);
  const [appraisals, setAppraisals] = useState<AppraisalRecord[]>(initialAppraisals);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialAuditLogs);
  const [gradingConfig, setGradingConfig] = useState<GradingConfig>(DEFAULT_GRADING_CONFIG);
  const [focusedRecordId, setFocusedRecordId] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);

  /* ── Load initial data from API ── */
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('role') === 'CHAIRMAN') {
        const adminUser = MOCK_USERS.find(u => u.role === 'ADMIN_CHAIRMAN');
        if (adminUser) {
          setLoggedInUser(adminUser);
          // Optional: clean up the URL
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    }

    async function loadData() {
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
          .filter((a) => validEmpIds.has(a.empId))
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
        } else {
          setAppraisals(initialAppraisals);
        }
      } catch (err) {
        console.warn('[page] API load failed — using local seed data.', err);
        setAppraisals(initialAppraisals);
      } finally {
        setIsLoadingData(false);
      }
    }
    loadData();
  }, []);

  /* ── Login / Logout ── */
  const handleLogin = (user: MockUser) => {
    setLoggedInUser(user);

    // If teacher, ensure populated appraisal exists for them and map reporting HOD
    if (user.role === 'TEACHER') {
      setAppraisals((prev) => {
        const existing = prev.find(
          (a) => a.empId === user.empId && a.monthYear === activeMonth
        );
        if (existing) {
          if (!existing.generalDetails.reportingHodName && user.reportingHodName) {
            const updatedRec = {
              ...existing,
              generalDetails: {
                ...existing.generalDetails,
                reportingHodName: user.reportingHodName,
              },
            };
            saveAppraisalApi(updatedRec);
            return prev.map((a) => (a.id === existing.id ? updatedRec : a));
          }
          return prev;
        }
        const seedMatch = initialAppraisals.find((s) => s.empId === user.empId);
        if (seedMatch) {
          const formatted = {
            ...seedMatch,
            monthYear: activeMonth,
            generalDetails: {
              ...seedMatch.generalDetails,
              reportingHodName: user.reportingHodName || seedMatch.generalDetails.reportingHodName || '',
            },
          };
          saveAppraisalApi(formatted);
          return [...prev, formatted];
        }
        const blank = createEmptyAppraisal(
          user.empId,
          user.name,
          user.department,
          user.designation as any,
          activeMonth,
          user.institution || 'SRM IST',
          user.campus || 'SRM Ramapuram Campus',
          user.reportingHodName
        );
        saveAppraisalApi(blank);
        return [...prev, blank];
      });
    }
  };

  const handleLogout = () => {
    setLoggedInUser(null);
  };

  /* ── Appraisal Update ── */
  const handleUpdateAppraisal = (updated: AppraisalRecord) => {
    const evalRes = evaluateAppraisal(updated, gradingConfig);
    const authoritative: AppraisalRecord = {
      ...updated,
      cat1: { ...updated.cat1, totalSelfScore: evalRes.cat1Self, totalHodScore: evalRes.cat1Hod },
      cat2: { ...updated.cat2, totalSelfScore: evalRes.cat2Self, totalHodScore: evalRes.cat2Hod },
      cat3: { ...updated.cat3, totalSelfScore: evalRes.cat3Self, totalHodScore: evalRes.cat3Hod },
      selfScoreTotal: evalRes.selfScoreTotal,
      hodScoreTotal: evalRes.hodScoreTotal,
      hoiScoreTotal:
        updated.status === 'HOI_APPROVED' ? evalRes.hodScoreTotal : (updated.hoiScoreTotal ?? evalRes.hodScoreTotal),
      grade: evalRes.grade,
    };

    setAppraisals((prev) => {
      const exists = prev.find((a) => a.id === authoritative.id);
      if (exists) return prev.map((a) => (a.id === authoritative.id ? authoritative : a));
      return [...prev, authoritative];
    });

    // Save to BaaS database (backend recalculates & enforces universal grading)
    saveAppraisalApi(authoritative, gradingConfig).then((serverRecord) => {
      if (serverRecord && serverRecord.id === authoritative.id) {
        setAppraisals((prev) => prev.map((a) => (a.id === serverRecord.id ? serverRecord : a)));
      }
    });

    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      performedBy: loggedInUser?.name ?? 'Unknown',
      role: loggedInUser?.role ?? 'TEACHER',
      action:
        authoritative.status === 'SUBMITTED'
          ? 'APPRAISAL_SUBMITTED'
          : authoritative.status === 'HOD_APPROVED'
          ? 'APPRAISAL_APPROVED'
          : authoritative.status === 'HOI_APPROVED'
          ? 'HOI_APPROVED'
          : 'DRAFT_SAVED',
      details: `Appraisal for ${authoritative.facultyName} (${authoritative.empId}) — Status: ${authoritative.status}. Total Score: ${evalRes.effectiveScore} (${authoritative.grade})`,
    };
    setAuditLogs((prev) => [newLog, ...prev]);
    logAuditEventApi(newLog);
  };

  /* ── Bulk Appraisal Update (e.g. HOI Bulk Sign-Off) ── */
  const handleBulkRecordsUpdate = (updatedList: AppraisalRecord[]) => {
    if (!updatedList || updatedList.length === 0) return;
    const byId = new Map(updatedList.map((r) => [r.id, r]));
    setAppraisals((prev) => prev.map((a) => byId.get(a.id) || a));
    fetchAuditLogsApi().then((logs) => setAuditLogs(logs));
  };

  /* ── Universal Grading Config Update ── */
  const handleUpdateGradingConfig = async (newConfig: GradingConfig) => {
    const res = await updateGradingConfigApi(newConfig, loggedInUser?.name || 'Chairman');
    const appliedConfig = res.config || newConfig;
    setGradingConfig(appliedConfig);
    setAppraisals((prev) =>
      prev.map((a) => {
        const evalRes = evaluateAppraisal(a, appliedConfig);
        return {
          ...a,
          cat1: { ...a.cat1, totalSelfScore: evalRes.cat1Self, totalHodScore: evalRes.cat1Hod },
          cat2: { ...a.cat2, totalSelfScore: evalRes.cat2Self, totalHodScore: evalRes.cat2Hod },
          cat3: { ...a.cat3, totalSelfScore: evalRes.cat3Self, totalHodScore: evalRes.cat3Hod },
          selfScoreTotal: evalRes.selfScoreTotal,
          hodScoreTotal: evalRes.hodScoreTotal,
          grade: evalRes.grade,
        };
      })
    );
    const logs = await fetchAuditLogsApi();
    setAuditLogs(logs);
    return res;
  };

  /* ── Window Toggle ── */
  const handleToggleWindow = async (monthYear: string) => {
    const targetWin = windows.find((w) => w.monthYear === monthYear);
    const updatedWins = await toggleWindowApi(monthYear, targetWin?.isOpen ?? true);
    setWindows(updatedWins);

    const action = targetWin?.isOpen ? 'WINDOW_CLOSED' : 'WINDOW_OPENED';
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      performedBy: loggedInUser?.name ?? 'Admin',
      role: 'ADMIN_CHAIRMAN',
      action,
      details: `${action}: Appraisal submission window for ${monthYear} was updated.`,
    };
    setAuditLogs((prev) => [newLog, ...prev]);
    logAuditEventApi(newLog);
  };

  /* ── Data Refresh Callback ── */
  const handleRefreshData = async (): Promise<boolean> => {
    try {
      const [wins, cfg, dbAppraisals, logs] = await Promise.all([
        fetchWindows(),
        fetchGradingConfigApi(),
        fetchAppraisalsApi(),
        fetchAuditLogsApi(),
      ]);
      setWindows(wins);
      setGradingConfig(cfg);
      if (dbAppraisals && dbAppraisals.length > 0) {
        const validEmpIds = new Set(MOCK_USERS.map((u) => u.empId));
        setAppraisals(
          dbAppraisals
            .filter((a) => validEmpIds.has(a.empId))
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
            })
        );
      }
      setAuditLogs(logs);
      return true;
    } catch (err) {
      console.warn('[page] Refresh failed:', err);
      return false;
    }
  };

  const sameInstitution = (aInst?: string, uInst?: string) => {
    if (!aInst || !uInst) return true;
    if (aInst === uInst) return true;
    if (aInst.includes('Dental') && uInst.includes('Dental')) return true;
    if (aInst.includes('SRMIST') && (uInst.includes('SRMIST') || uInst === 'SRM IST')) return true;
    return false;
  };

  /* ── Derived values ── */
  const activeWin = windows.find((w) => w.monthYear === activeMonth);
  const isWindowOpen = activeWin ? activeWin.isOpen : true;

  // Teacher's own appraisal record
  const teacherAppraisal = loggedInUser
    ? appraisals.find(
        (a) => a.empId === loggedInUser.empId && a.monthYear === activeMonth
      )
    : undefined;

  // HOD sees faculty members under their department / institution for active month
  const hodAppraisals = appraisals.filter((a) => {
    if (a.monthYear !== activeMonth) return false;
    if (loggedInUser?.role === 'HOD') {
      return (
        a.empId !== loggedInUser.empId &&
        !a.designation?.includes('Head of Department(HOD)') &&
        sameInstitution(a.institution, loggedInUser.institution) &&
        (a.department === loggedInUser.department ||
          a.generalDetails?.reportingHodName === loggedInUser.name)
      );
    }
    return true;
  });

  // HOI sees faculty members across their institution for active month
  const hoiAppraisals = appraisals.filter((a) => {
    if (a.monthYear !== activeMonth) return false;
    if (loggedInUser?.role === 'HOI') {
      if (loggedInUser.institution && loggedInUser.institution !== 'SRM IST') {
        return sameInstitution(a.institution, loggedInUser.institution);
      }
      if (loggedInUser.campus && loggedInUser.campus !== 'ALL') {
        return a.campus === loggedInUser.campus;
      }
      return true;
    }
    return true;
  });

  /* ── Render ── */
  if (!loggedInUser) {
    return <LoginPage onLogin={handleLogin} appraisals={appraisals} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased">
      {/* Top indeterminate loader bar during data synchronization */}
      {isLoadingData && (
        <div className="fixed top-0 left-0 right-0 z-[9999] h-1 bg-blue-100 overflow-hidden">
          <div className="h-full bg-blue-600 animate-pulse w-full"></div>
        </div>
      )}

      <AppHeader
        user={loggedInUser}
        activeMonth={activeMonth}
        onMonthChange={(month) => {
          setActiveMonth(month);
          // If teacher switches month, ensure their appraisal exists for that month
          if (loggedInUser.role === 'TEACHER') {
            setAppraisals((prev) => {
              const exists = prev.find(
                (a) => a.empId === loggedInUser.empId && a.monthYear === month
              );
              if (exists) return prev;
              const blank = createEmptyAppraisal(
                loggedInUser.empId,
                loggedInUser.name,
                loggedInUser.department,
                loggedInUser.designation,
                month,
                loggedInUser.institution || 'SRM IST',
                loggedInUser.campus || 'SRM Ramapuram Campus'
              );
              saveAppraisalApi(blank);
              return [...prev, blank];
            });
          }
        }}
        windows={windows}
        onLogout={handleLogout}
        appraisals={appraisals}
        onSelectRevision={(recordId) => {
          // If HOD or HOI, jump directly to that record
          if (loggedInUser.role === 'TEACHER') {
            document.getElementById('sec-general')?.scrollIntoView({ behavior: 'smooth' });
          } else {
            setFocusedRecordId(recordId);
          }
        }}
      />

      <main className="flex-1 flex flex-col min-w-0">
        {/* TEACHER VIEW */}
        {loggedInUser.role === 'TEACHER' && teacherAppraisal && (
          <ErrorBoundary portalName="Faculty Portal">
            <TeacherView
              appraisal={teacherAppraisal}
              onUpdateAppraisal={handleUpdateAppraisal}
              isWindowOpen={isWindowOpen}
              gradingConfig={gradingConfig}
              allAppraisals={appraisals}
            />
          </ErrorBoundary>
        )}

        {/* HOD VIEW */}
        {loggedInUser.role === 'HOD' && (
          <ErrorBoundary portalName="HOD Verification Portal">
            <HodView
              appraisals={hodAppraisals}
              onUpdateAppraisal={handleUpdateAppraisal}
              onRefreshData={handleRefreshData}
              currentUser={loggedInUser}
              gradingConfig={gradingConfig}
              focusedRecordId={focusedRecordId}
              onClearFocusRecord={() => setFocusedRecordId(null)}
            />
          </ErrorBoundary>
        )}

        {/* VERIFICATION COMMITTEE VIEW */}
        {loggedInUser.role === 'VERIFICATION_COMMITTEE' && (
          <ErrorBoundary portalName="Verification Committee Portal">
            <VerificationCommitteeView
              appraisals={hoiAppraisals}
              onUpdateAppraisal={handleUpdateAppraisal}
              onBulkRecordsUpdate={handleBulkRecordsUpdate}
              onRefreshData={handleRefreshData}
              currentUser={loggedInUser}
              gradingConfig={gradingConfig}
            />
          </ErrorBoundary>
        )}

        {/* HOI (HEAD OF INSTITUTION) VIEW */}
        {loggedInUser.role === 'HOI' && (
          <ErrorBoundary portalName="HOI Institutional Portal">
            <HoiView
              appraisals={hoiAppraisals}
              onUpdateAppraisal={handleUpdateAppraisal}
              onBulkRecordsUpdate={handleBulkRecordsUpdate}
              onRefreshData={handleRefreshData}
              currentUser={loggedInUser}
              gradingConfig={gradingConfig}
              focusedRecordId={focusedRecordId}
              onClearFocusRecord={() => setFocusedRecordId(null)}
            />
          </ErrorBoundary>
        )}

        {/* ADMIN / CHAIRMAN VIEW */}
        {loggedInUser.role === 'ADMIN_CHAIRMAN' && (
          <ErrorBoundary portalName="Chairman Analytics Console">
            <AdminChairmanView
              monthlyWindows={windows}
              onToggleWindow={handleToggleWindow}
              appraisals={appraisals}
              auditLogs={auditLogs}
              onUpdateAppraisal={handleUpdateAppraisal}
              onRefreshData={handleRefreshData}
              gradingConfig={gradingConfig}
              onUpdateGradingConfig={handleUpdateGradingConfig}
              activeMonth={activeMonth}
            />
          </ErrorBoundary>
        )}
      </main>

      <footer className="mt-auto shrink-0 border-t border-slate-200 py-3 text-center text-xs text-slate-400 bg-white">
        SRM Institute of Science and Technology — Faculty Performance &amp; Analytics System 2025
      </footer>
    </div>
  );
}
