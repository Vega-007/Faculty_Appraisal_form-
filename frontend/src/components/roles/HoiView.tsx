'use client';

import React, { useState, useMemo } from 'react';
import { AppraisalRecord, GradeType, GradingConfig, MockUser } from '@/types/appraisal';
import { MOCK_USERS } from '@/lib/initialData';
import {
  DEFAULT_GRADING_CONFIG,
  calculateCategory1,
  calculateCategory2,
  calculateCategory3,
  calculateGrade,
  evaluateAppraisal,
} from '@/lib/scoring';
import { bulkSignOffHoiApi, BulkSignoffResult } from '@/lib/api';
import {
  CheckCircle2,
  Building2,
  Users,
  RotateCcw,
  Award,
  Search,
  Eye,
  X,
  FileCheck,
  Clock,
  School,
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import { FullAppraisalModal } from '@/components/FullAppraisalModal';
import { GradeDetailModal } from '@/components/GradeDetailModal';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { GradeBadge } from '@/components/ui/GradeBadge';
import { StatCard } from '@/components/ui/StatCard';
import { typography, tableTokens } from '@/lib/design-tokens';

interface HoiViewProps {
  appraisals?: AppraisalRecord[];
  onUpdateAppraisal: (updated: AppraisalRecord) => void;
  onBulkRecordsUpdate?: (updatedRecords: AppraisalRecord[]) => void;
  onRefreshData?: () => Promise<boolean>;
  currentUser?: MockUser;
  gradingConfig?: GradingConfig;
  focusedRecordId?: string | null;
  onClearFocusRecord?: () => void;
}

type HoiTab = 'ALL' | 'PENDING_REVIEW' | 'DEPARTMENTS';

export const HoiView: React.FC<HoiViewProps> = ({
  appraisals = [],
  onUpdateAppraisal,
  onBulkRecordsUpdate,
  onRefreshData,
  currentUser,
  gradingConfig = DEFAULT_GRADING_CONFIG,
  focusedRecordId,
  onClearFocusRecord,
}) => {
  // Navigation & Master Filter States
  const [activeTab, setActiveTab] = useState<HoiTab>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedHodName, setSelectedHodName] = useState<string>('ALL');
  const [selectedFacultyEmpId, setSelectedFacultyEmpId] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GradeType>('ALL');
  const [selectedGradeModal, setSelectedGradeModal] = useState<GradeType | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const safeAppraisals = useMemo(() => (Array.isArray(appraisals) ? appraisals : []), [appraisals]);

  // Modal / Drawer States
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [viewFullModalRecord, setViewFullModalRecord] = useState<AppraisalRecord | null>(null);
  const [isHoiReviewOpen, setIsHoiReviewOpen] = useState<boolean>(false);

  // Bulk Sign-Off States
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState<boolean>(false);
  const [bulkRemarks, setBulkRemarks] = useState<string>('Institutional approval granted via HOI bulk sign-off.');
  const [isBulkSigningOff, setIsBulkSigningOff] = useState<boolean>(false);
  const [bulkResult, setBulkResult] = useState<BulkSignoffResult | null>(null);

  // Active selected record for HOI Review modal
  const selectedRecord = useMemo(
    () => safeAppraisals.find((a) => a.id === selectedRecordId) || safeAppraisals[0],
    [safeAppraisals, selectedRecordId]
  );

  const [recordData, setRecordData] = useState<AppraisalRecord | undefined>(selectedRecord);
  const [hoiRemarks, setHoiRemarks] = useState<string>('');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  React.useEffect(() => {
    if (selectedRecord) {
      setRecordData(selectedRecord);
      setHoiRemarks(selectedRecord.hoiRemarks || selectedRecord.hodRemarks || '');
    }
  }, [selectedRecordId, selectedRecord]);

  React.useEffect(() => {
    if (focusedRecordId) {
      const target = safeAppraisals.find((a) => a.id === focusedRecordId);
      if (target) {
        setSelectedRecordId(target.id);
        setIsHoiReviewOpen(true);
      }
      if (onClearFocusRecord) onClearFocusRecord();
    }
  }, [focusedRecordId, safeAppraisals, onClearFocusRecord]);

  const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Refresh handler
  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (onRefreshData) {
        const ok = await onRefreshData();
        if (ok) triggerToast('Refreshed HOI institutional dashboard data.');
        else triggerToast('Failed to refresh data.', 'error');
      } else {
        triggerToast('Refreshed HOI dashboard.');
      }
    } catch {
      triggerToast('Refresh failed.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Universal Grade calculate helper
  const getCalculatedGrade = (rec: AppraisalRecord): GradeType => {
    if (!rec) return 'Grade C';
    return evaluateAppraisal(rec, gradingConfig).grade;
  };

  // Eligible records for HOI sign-off: strictly HOD_APPROVED, no active revision flags, valid identity
  const isEligibleForHoiSignOff = (rec: AppraisalRecord) => {
    if (!rec) return false;
    if (rec.status !== 'HOD_APPROVED') return false;
    if (rec.revisionFlags && rec.revisionFlags.length > 0) return false;
    if (!rec.empId || !rec.department) return false;
    return true;
  };

  const pendingEligibleAll = useMemo(
    () => safeAppraisals.filter(isEligibleForHoiSignOff),
    [safeAppraisals]
  );

  /* ── 1. Unique Departments List within HOI's Scope ── */
  const availableDepartments = useMemo(() => {
    const set = new Set(safeAppraisals.map((a) => a.department).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [safeAppraisals]);

  /* ── 2. Unique HOD Names List Scoped to HOI's Institution ── */
  const availableHods = useMemo(() => {
    const scopeDepts = new Set(safeAppraisals.map((a) => a.department).filter(Boolean));
    const hodUsers = MOCK_USERS.filter(
      (u) =>
        u.role === 'HOD' &&
        scopeDepts.has(u.department) &&
        (!currentUser?.institution ||
          currentUser.institution === 'SRM IST' ||
          u.institution === currentUser.institution)
    );
    const hodNamesFromAppraisals = safeAppraisals.map((a) => a.generalDetails?.reportingHodName).filter(Boolean);
    const combined = Array.from(new Set([...hodUsers.map((h) => h.name), ...hodNamesFromAppraisals])).sort();
    return ['ALL', ...combined];
  }, [safeAppraisals, currentUser]);

  /* ── 3. Department-Wise Progress & Grade Summary ── */
  const departmentSummaryRows = useMemo(() => {
    const scopeDepts = Array.from(new Set(safeAppraisals.map((a) => a.department).filter(Boolean))).sort();
    return scopeDepts.map((dept) => {
      const deptRecords = safeAppraisals.filter((a) => a.department === dept);
      const hodUser = MOCK_USERS.find(
        (u) =>
          u.role === 'HOD' &&
          u.department === dept &&
          (!currentUser?.institution ||
            currentUser.institution === 'SRM IST' ||
            u.institution === currentUser.institution)
      );
      const hodName =
        hodUser?.name ||
        deptRecords.find((r) => r.generalDetails?.reportingHodName)?.generalDetails?.reportingHodName ||
        'Department HOD';

      let hodApproved = 0;
      let hoiApproved = 0;
      let pendingHoi = 0;
      let gradeA = 0;
      let gradeB = 0;
      let gradeC = 0;

      deptRecords.forEach((r) => {
        if (r.status === 'HOD_APPROVED' || r.status === 'HOI_APPROVED') hodApproved += 1;
        if (r.status === 'HOI_APPROVED') hoiApproved += 1;
        if (isEligibleForHoiSignOff(r)) pendingHoi += 1;
        const g = getCalculatedGrade(r);
        if (g === 'Grade A') gradeA += 1;
        else if (g === 'Grade B') gradeB += 1;
        else gradeC += 1;
      });

      return {
        dept,
        hodName,
        hodDesignation: hodUser?.designation || 'HOD',
        total: deptRecords.length,
        hodApproved,
        pendingHoi,
        hoiApproved,
        gradeA,
        gradeB,
        gradeC,
      };
    });
  }, [safeAppraisals, currentUser, gradingConfig]);

  /* ── 4. Master Filtered Appraisals List ── */
  const filteredAppraisals = useMemo(() => {
    return safeAppraisals.filter((a) => {
      if (!a) return false;

      // In Pending Review view: show HOD_APPROVED by default unless user explicitly selects another status
      if (activeTab === 'PENDING_REVIEW') {
        if (statusFilter === 'ALL' && !isEligibleForHoiSignOff(a)) {
          return false;
        }
      }

      // Search Query
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        searchQuery === '' ||
        (a.facultyName && a.facultyName.toLowerCase().includes(q)) ||
        (a.empId && a.empId.toLowerCase().includes(q)) ||
        (a.department && a.department.toLowerCase().includes(q)) ||
        (a.generalDetails?.reportingHodName && a.generalDetails.reportingHodName.toLowerCase().includes(q));

      // Department Filter (exact match)
      const matchesDept = selectedDept === 'ALL' || a.department === selectedDept;

      // HOD Name Filter
      const matchesHod = selectedHodName === 'ALL' || a.generalDetails?.reportingHodName === selectedHodName;

      // Faculty Specific Selection
      const matchesFaculty = selectedFacultyEmpId === 'ALL' || a.empId === selectedFacultyEmpId;

      // Grade Filter
      const calculatedGrade = getCalculatedGrade(a);
      const matchesGrade = gradeFilter === 'ALL' || calculatedGrade === gradeFilter;

      // Status Filter
      const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;

      return matchesSearch && matchesDept && matchesHod && matchesFaculty && matchesGrade && matchesStatus;
    });
  }, [
    safeAppraisals,
    activeTab,
    searchQuery,
    selectedDept,
    selectedHodName,
    selectedFacultyEmpId,
    gradeFilter,
    statusFilter,
    gradingConfig,
  ]);

  // Eligible pending records currently targeted by active filters (used in Pending Review Bulk Sign-off)
  const targetedPendingRecords = useMemo(() => {
    return (activeTab === 'PENDING_REVIEW' ? filteredAppraisals : safeAppraisals).filter(isEligibleForHoiSignOff);
  }, [activeTab, filteredAppraisals, safeAppraisals]);

  // KPI Metrics
  const totalCount = safeAppraisals.length;
  const hoiApprovedCount = safeAppraisals.filter((a) => a && a.status === 'HOI_APPROVED').length;
  const pendingHoiCount = pendingEligibleAll.length;
  const gradeACount = safeAppraisals.filter((a) => a && getCalculatedGrade(a) === 'Grade A').length;
  const gradeBCount = safeAppraisals.filter((a) => a && getCalculatedGrade(a) === 'Grade B').length;
  const gradeCCount = safeAppraisals.filter((a) => a && getCalculatedGrade(a) === 'Grade C').length;

  // Individual HOI Approval Handler
  const handleApprove = () => {
    if (!recordData) return;
    if (recordData.status !== 'HOD_APPROVED') {
      triggerToast(
        `Cannot grant HOI approval: HOD review must be completed first (current status: ${recordData.status}).`,
        'error'
      );
      return;
    }

    const c1 = calculateCategory1(recordData.cat1 || ({} as any), gradingConfig).hodTotal;
    const c2 = calculateCategory2(recordData.cat2 || ({} as any), gradingConfig).hodTotal;
    const c3 = calculateCategory3(recordData.cat3 || ({} as any), gradingConfig).hodTotal;
    const totalHoi = Number(Math.min(gradingConfig.categoryMaxScores.total, c1 + c2 + c3).toFixed(1));
    const grade = calculateGrade(recordData.designation, totalHoi, gradingConfig);
    const nowIso = new Date().toISOString();

    const updated: AppraisalRecord = {
      ...recordData,
      cat1: { ...recordData.cat1, totalHodScore: c1 },
      cat2: { ...recordData.cat2, totalHodScore: c2 },
      cat3: { ...recordData.cat3, totalHodScore: c3 },
      hodScoreTotal: totalHoi,
      hoiScoreTotal: totalHoi,
      grade,
      status: 'HOI_APPROVED',
      hoiRemarks: hoiRemarks || 'Institutional approval granted by HOI.',
      customFields: {
        ...(recordData.customFields || {}),
        hoiSignedOffBy: currentUser?.name || 'Dr. Head of Institution (HOI)',
        hoiSignedOffEmpId: currentUser?.empId || 'HOI001',
        hoiSignedOffAt: nowIso,
      },
      updatedAt: nowIso,
    };
    setRecordData(updated);
    onUpdateAppraisal(updated);
    setIsHoiReviewOpen(false);
    triggerToast(`Final Institutional Approval granted for ${updated.facultyName}.`);
  };

  // Bulk HOI Sign-Off Handler
  const handleExecuteBulkSignOff = async () => {
    if (isBulkSigningOff || targetedPendingRecords.length === 0) return;
    setIsBulkSigningOff(true);
    try {
      const targetIds = targetedPendingRecords.map((r) => r.id);
      const res = await bulkSignOffHoiApi({
        hoiEmpId: currentUser?.empId || 'HOI001',
        hoiName: currentUser?.name || 'Dr. Head of Institution (HOI)',
        hoiRemarks: bulkRemarks,
        recordIds: targetIds,
        institution: currentUser?.institution,
      });

      setBulkResult(res);

      if (res.updatedRecords && res.updatedRecords.length > 0 && onBulkRecordsUpdate) {
        onBulkRecordsUpdate(res.updatedRecords);
      }
      if (onRefreshData) {
        await onRefreshData();
      }

      if (res.failedCount === 0 && res.succeededCount > 0) {
        triggerToast(`Signed off ${res.succeededCount} pending appraisal(s) successfully.`);
        setIsBulkConfirmOpen(false);
      } else if (res.succeededCount > 0 && res.failedCount > 0) {
        triggerToast(
          `Partial sign-off: ${res.succeededCount} succeeded, ${res.failedCount} failed. Check report details.`,
          'error'
        );
      } else {
        triggerToast(res.error || 'Bulk sign-off did not complete any records.', 'error');
      }
    } catch (err: any) {
      triggerToast(err?.message || 'Bulk sign-off request failed.', 'error');
    } finally {
      setIsBulkSigningOff(false);
    }
  };

  // HOI Revision Handler (Flows to HOD first, then faculty)
  const handleRequestRevision = () => {
    if (!recordData) return;
    const nowIso = new Date().toISOString();
    const newHistoryEntry = {
      id: `rev-${Date.now()}`,
      timestamp: nowIso,
      senderRole: 'HOI' as const,
      senderName: currentUser?.name || 'Head of Institution (HOI)',
      recipientRole: 'HOD' as const,
      remarks: hoiRemarks || 'HOI requested department verification & adjustments before faculty re-check.',
      flaggedCount: 1,
      flaggedItems: [{ key: 'hoi.general', label: 'Overall Institutional Review' }],
      statusAtRevision: 'HOD_APPROVED' as const,
    };

    const existingHistory = recordData.revisionHistory || [];

    const updated: AppraisalRecord = {
      ...recordData,
      status: 'SUBMITTED', // Routed back to HOD for departmental scrutiny first
      hoiRemarks: hoiRemarks,
      revisionRemarks: hoiRemarks || 'HOI requested departmental revision.',
      revisionFlags: [{ key: 'hoi.general', flaggedBy: 'HOI', reason: hoiRemarks || 'Please review overall appraisal.' }],
      revisionHistory: [newHistoryEntry, ...existingHistory],
      updatedAt: nowIso,
    };
    setRecordData(updated);
    onUpdateAppraisal(updated);
    setIsHoiReviewOpen(false);
    triggerToast(`Revision requested for ${updated.facultyName}. Sent back to HOD for review.`, 'error');
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 text-slate-900 font-sans overflow-hidden text-xs min-h-0">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-5 z-[160] flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold border animate-in slide-in-from-top-2 duration-200 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ── STICKY TOP HEADER BAR ── */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={typography.h1}>HOI Executive Console</h1>
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold">
                HOI
              </span>
            </div>
            <p className={typography.caption}>
              {currentUser?.institution || 'SRM Institute of Science & Technology (SRMIST)'} — Institutional oversight &amp; final sign-off authority.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Tab Switcher */}
          <div className="bg-slate-100 p-0.5 rounded-xl flex items-center gap-0.5 border border-slate-200">
            <button
              onClick={() => {
                setActiveTab('ALL');
                setStatusFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Appraisals ({totalCount})
            </button>
            <button
              onClick={() => {
                setActiveTab('PENDING_REVIEW');
                setStatusFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'PENDING_REVIEW'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review ({pendingHoiCount})</span>
            </button>
            <button
              onClick={() => setActiveTab('DEPARTMENTS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'DEPARTMENTS' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Departments ({departmentSummaryRows.length})</span>
            </button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            icon={<RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />}
          >
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </Button>
        </div>
      </div>

      {/* ── GRADE FILTER BANNER ── */}
      {gradeFilter !== 'ALL' && (
        <div className="shrink-0 bg-blue-50 border-b border-blue-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 animate-in fade-in duration-150">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-semibold text-slate-800 truncate">
              Filtered Grade View: <strong className="text-blue-900 font-bold">{gradeFilter}</strong> ({filteredAppraisals.length} faculty matched)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedGradeModal(gradeFilter as GradeType)}
              icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
            >
              <span>View {gradeFilter} Report</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setGradeFilter('ALL')}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
            >
              <span>Back to All Grades</span>
            </Button>
          </div>
        </div>
      )}

      {/* ── KPI CARDS ROW ── */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200">
        <StatCard
          icon={<Users className="w-5 h-5 text-blue-600" />}
          label="Total Faculty"
          value={totalCount}
          subtext={`${departmentSummaryRows.length} Departments`}
          iconBg="bg-blue-50 text-blue-600 border border-blue-100"
          onClick={() => {
            setActiveTab('ALL');
            setGradeFilter('ALL');
            setStatusFilter('ALL');
          }}
          className={activeTab === 'ALL' && gradeFilter === 'ALL' && statusFilter === 'ALL' ? 'border-blue-400 ring-2 ring-blue-500/20 bg-blue-50/30' : ''}
        />
        <StatCard
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
          label="HOI Approved"
          value={hoiApprovedCount}
          subtext="Click to filter signed off"
          iconBg="bg-emerald-50 text-emerald-600 border border-emerald-100"
          onClick={() => {
            setActiveTab('ALL');
            setStatusFilter(statusFilter === 'HOI_APPROVED' ? 'ALL' : 'HOI_APPROVED');
          }}
          className={statusFilter === 'HOI_APPROVED' ? 'border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50/50' : 'hover:border-emerald-300'}
        />
        <StatCard
          icon={<Clock className="w-5 h-5 text-blue-600" />}
          label="Pending Review"
          value={pendingHoiCount}
          subtext="Click to review & bulk sign-off"
          iconBg="bg-blue-50 text-blue-600 border border-blue-100"
          onClick={() => {
            setActiveTab('PENDING_REVIEW');
            setStatusFilter('ALL');
          }}
          className={activeTab === 'PENDING_REVIEW' ? 'border-blue-500 ring-2 ring-blue-500/25 bg-blue-50/60' : 'hover:border-blue-300'}
        />
        <StatCard
          icon={<Award className="w-5 h-5 text-emerald-600" />}
          label="Grade A Faculty"
          value={gradeACount}
          subtext={`Grade B: ${gradeBCount} · Grade C: ${gradeCCount}`}
          iconBg="bg-emerald-50 text-emerald-600 border border-emerald-100"
          onClick={() => {
            if (activeTab === 'DEPARTMENTS') setActiveTab('ALL');
            setGradeFilter(gradeFilter === 'Grade A' ? 'ALL' : 'Grade A');
          }}
          className={gradeFilter === 'Grade A' ? 'border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50/50' : 'hover:border-emerald-300'}
        />
      </div>

      {/* ── BULK SIGN-OFF RESULT BANNER (IF ANY ERRORS OR PARTIAL RESULTS) ── */}
      {bulkResult && (bulkResult.failedCount > 0 || bulkResult.succeededCount > 0) && (
        <div className={`shrink-0 px-4 sm:px-6 py-2.5 border-b flex items-start justify-between gap-3 ${
          bulkResult.failedCount > 0 ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="space-y-1 text-xs">
            <p className="font-bold">
              Bulk Sign-Off Summary: {bulkResult.succeededCount} succeeded &bull; {bulkResult.failedCount} failed &bull; {bulkResult.skippedCount ?? 0} skipped
              {bulkResult.signedOffAt ? ` (${new Date(bulkResult.signedOffAt).toLocaleString()})` : ''}
            </p>
            {bulkResult.failedItems && bulkResult.failedItems.length > 0 && (
              <ul className="list-disc ml-4 text-[11px] text-rose-800 font-medium">
                {bulkResult.failedItems.map((f) => (
                  <li key={f.id}>
                    {f.facultyName} ({f.empId}): {f.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            onClick={() => setBulkResult(null)}
            className="text-slate-500 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── PENDING REVIEW ACTION BAR ── */}
      {activeTab === 'PENDING_REVIEW' && (
        <div className="shrink-0 bg-blue-50/80 border-b border-blue-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Pending HOI Sign-Off Queue</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-600 text-white">
                {targetedPendingRecords.length} Eligible
              </span>
            </h2>
            <p className="text-xs text-slate-600">
              Showing HOD-verified records awaiting final HOI approval. Incomplete or flagged records are excluded from bulk sign-off.
            </p>
          </div>
          <Button
            variant="success"
            size="sm"
            disabled={targetedPendingRecords.length === 0 || isBulkSigningOff}
            onClick={() => setIsBulkConfirmOpen(true)}
            icon={<CheckCircle2 className="w-4 h-4" />}
          >
            <span>Sign Off All Pending Records ({targetedPendingRecords.length})</span>
          </Button>
        </div>
      )}

      {/* ── DEPARTMENT OVERVIEW TAB ── */}
      {activeTab === 'DEPARTMENTS' ? (
        <div className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-6">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className={typography.h2}>Department-Wise HOD &amp; HOI Progress Overview</h2>
                <p className={typography.caption}>
                  Click any department to view its faculty appraisal records and sign-off status.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {departmentSummaryRows.length} Departments
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[820px] border-collapse">
                <thead>
                  <tr>
                    <th className={tableTokens.th}>Department</th>
                    <th className={tableTokens.th}>Reporting HOD</th>
                    <th className={tableTokens.thCenter}>Faculty Count</th>
                    <th className={tableTokens.thCenter}>HOD Reviewed</th>
                    <th className={tableTokens.thCenter}>Pending HOI</th>
                    <th className={tableTokens.thCenter}>HOI Approved</th>
                    <th className={tableTokens.thCenter}>Grades (A / B / C)</th>
                    <th className={tableTokens.thRight}>Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {departmentSummaryRows.map((row) => (
                    <tr key={row.dept} className={tableTokens.tr}>
                      <td className="px-4 py-3 font-bold text-slate-900">{row.dept}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{row.hodName}</p>
                        <p className="text-[11px] text-slate-500">{row.hodDesignation}</p>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">{row.total}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-semibold border border-blue-200">
                          {row.hodApproved} / {row.total}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-md font-semibold border ${row.pendingHoi > 0 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                          {row.pendingHoi}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                          {row.hoiApproved} / {row.total}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs font-bold">
                        <span className="text-emerald-700">{row.gradeA}</span>
                        {' / '}
                        <span className="text-amber-700">{row.gradeB}</span>
                        {' / '}
                        <span className="text-rose-700">{row.gradeC}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedDept(row.dept);
                            setActiveTab(row.pendingHoi > 0 ? 'PENDING_REVIEW' : 'ALL');
                          }}
                        >
                          Inspect Dept
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* ── FILTER TOOLBAR ── */}
          <div className="shrink-0 px-4 sm:px-6 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative min-w-[180px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search faculty, ID, HOD..."
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all shadow-2xs font-medium"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Department */}
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedFacultyEmpId('ALL');
              }}
              className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[190px] truncate shadow-2xs"
              title={`Department: ${selectedDept}`}
            >
              <option value="ALL">All Departments</option>
              {availableDepartments
                .filter((d) => d !== 'ALL')
                .map((dept) => (
                  <option key={dept} value={dept} title={dept}>
                    {dept}
                  </option>
                ))}
            </select>

            {/* HOD */}
            <select
              value={selectedHodName}
              onChange={(e) => {
                setSelectedHodName(e.target.value);
                setSelectedFacultyEmpId('ALL');
              }}
              className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[180px] truncate shadow-2xs"
              title={`HOD: ${selectedHodName}`}
            >
              <option value="ALL">All HOD Names</option>
              {availableHods
                .filter((h) => h !== 'ALL')
                .map((hod) => (
                  <option key={hod} value={hod} title={hod}>
                    {hod}
                  </option>
                ))}
            </select>

            {/* Status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer shadow-2xs"
            >
              <option value="ALL">
                {activeTab === 'PENDING_REVIEW' ? 'Pending HOI (HOD Approved)' : 'All Statuses'}
              </option>
              <option value="HOD_APPROVED">HOD APPROVED</option>
              <option value="HOI_APPROVED">HOI APPROVED</option>
              <option value="SUBMITTED">SUBMITTED</option>
              <option value="DRAFT">DRAFT</option>
            </select>

            {/* Grade pills */}
            <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl p-1 shadow-2xs">
              {(['ALL', 'Grade A', 'Grade B', 'Grade C'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setGradeFilter(g)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    gradeFilter === g
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  {g === 'ALL' ? 'All' : g}
                </button>
              ))}
            </div>

            <span className="ml-auto text-xs text-slate-400 font-medium">
              {filteredAppraisals.length} / {totalCount} shown
            </span>
          </div>

          {/* ── SCROLLABLE TABLE ── */}
          <div className="flex-1 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left min-w-[980px] border-collapse">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className={tableTokens.th}>Faculty Member</th>
                  <th className={tableTokens.th}>Department &amp; Designation</th>
                  <th className={tableTokens.th}>Reporting HOD</th>
                  <th className={tableTokens.thCenter}>Score Summary</th>
                  <th className={tableTokens.thCenter}>Grade</th>
                  <th className={tableTokens.thCenter}>HOD Review / Status</th>
                  <th className={tableTokens.thCenter}>Submitted Date</th>
                  <th className={tableTokens.thRight}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredAppraisals.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-16 text-center text-slate-400 font-medium text-sm">
                      {activeTab === 'PENDING_REVIEW'
                        ? 'All eligible HOD-approved appraisals have been signed off! No pending records remaining.'
                        : 'No faculty members found matching your filter criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredAppraisals.map((rec) => {
                    const evalRes = evaluateAppraisal(rec, gradingConfig);
                    const calculatedGrade = evalRes.grade;
                    const isSelected = selectedRecordId === rec.id;
                    const selfScore = evalRes.selfScoreTotal;
                    const hodScore = evalRes.hodScoreTotal;
                    const isEligible = isEligibleForHoiSignOff(rec);

                    return (
                      <tr key={rec.id} className={`${tableTokens.tr} ${isSelected ? 'bg-blue-50/30' : ''}`}>
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center gap-3 min-w-0" title={`${rec.facultyName} (${rec.empId})`}>
                            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 font-bold text-sm flex items-center justify-center shrink-0 border border-blue-200 shadow-2xs">
                              {rec.facultyName?.charAt(0) ?? '?'}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 leading-tight truncate">{rec.facultyName ?? 'N/A'}</p>
                              <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">{rec.empId}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <div className="min-w-0">
                            <p className="font-medium text-sm text-slate-800 truncate" title={rec.department}>{rec.department}</p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate" title={rec.designation}>{rec.designation}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle">
                          <span className="font-medium text-slate-800 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 inline-block text-xs truncate max-w-[160px]" title={rec.generalDetails?.reportingHodName || '—'}>
                            {rec.generalDetails?.reportingHodName || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center align-middle">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold text-slate-800 text-xs border border-slate-200">
                              Self: {selfScore}/{gradingConfig.categoryMaxScores.total}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-semibold text-xs border border-emerald-200">
                              HOD: {hodScore}/{gradingConfig.categoryMaxScores.total}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center align-middle">
                          <GradeBadge
                            grade={calculatedGrade}
                            onClick={() => setSelectedGradeModal(calculatedGrade as GradeType)}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-center align-middle">
                          <StatusPill status={rec.status} />
                        </td>
                        <td className="px-4 py-3.5 text-center align-middle text-xs font-mono text-slate-500">
                          {rec.updatedAt ? new Date(rec.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right align-middle">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setViewFullModalRecord(rec)}
                              icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                            >
                              View Details
                            </Button>
                            <Button
                              variant={isEligible ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() => {
                                setSelectedRecordId(rec.id);
                                setIsHoiReviewOpen(true);
                              }}
                              icon={<FileCheck className="w-3.5 h-3.5" />}
                            >
                              {rec.status === 'HOI_APPROVED' ? 'Reviewed' : 'Sign-Off'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── BULK SIGN-OFF CONFIRMATION MODAL ── */}
      {isBulkConfirmOpen && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={typography.h2}>Confirm Bulk HOI Sign-Off</h3>
                  <p className={typography.caption}>Safe server-side institutional sign-off transaction</p>
                </div>
              </div>
              <button
                onClick={() => !isBulkSigningOff && setIsBulkConfirmOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1">
                <p className="font-bold text-emerald-900 text-sm">
                  {targetedPendingRecords.length} eligible appraisal record(s) will be signed off
                </p>
                <p className="text-emerald-800">
                  Signed off by: <strong>{currentUser?.name || 'Dr. Head of Institution (HOI)'}</strong> ({currentUser?.empId || 'HOI001'}) &bull; Role: <strong>HOI</strong>
                </p>
              </div>

              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  Only records with status <strong>HOD APPROVED</strong> and zero active revision flags are eligible. Drafts, unverified submissions, and already signed-off records are automatically excluded to prevent duplicate or premature approvals.
                </p>
              </div>

              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {targetedPendingRecords.slice(0, 25).map((r) => (
                  <div key={r.id} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-800 truncate">
                      {r.facultyName} <span className="font-mono text-slate-400">({r.empId})</span>
                    </span>
                    <span className="text-slate-500 shrink-0 ml-2">
                      {r.department} &bull; {getCalculatedGrade(r)}
                    </span>
                  </div>
                ))}
                {targetedPendingRecords.length > 25 && (
                  <div className="px-3 py-2 text-center text-slate-500 font-medium">
                    + {targetedPendingRecords.length - 25} more eligible record(s)
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className={typography.labelMicro}>Institutional Sign-Off Remarks</label>
                <textarea
                  value={bulkRemarks}
                  onChange={(e) => setBulkRemarks(e.target.value)}
                  rows={2}
                  className="w-full border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isBulkSigningOff}
                onClick={() => setIsBulkConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="success"
                size="sm"
                disabled={isBulkSigningOff || targetedPendingRecords.length === 0}
                onClick={handleExecuteBulkSignOff}
                icon={<CheckCircle2 className="w-4 h-4" />}
              >
                <span>{isBulkSigningOff ? 'Signing Off...' : `Confirm Sign-Off (${targetedPendingRecords.length})`}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── HOI REVIEW & SIGN-OFF MODAL ── */}
      {isHoiReviewOpen && recordData && (
        <div className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-4xl max-h-[96vh] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 my-0 sm:my-auto">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 font-bold text-base flex items-center justify-center shrink-0 border border-blue-200 shadow-2xs">
                  {recordData.facultyName?.charAt(0) ?? '?'}
                </div>
                <div className="min-w-0">
                  <h3 className={`${typography.h1} truncate`}>HOI Institutional Approval — {recordData.facultyName}</h3>
                  <p className={typography.caption}>{recordData.empId} &bull; {recordData.designation} &bull; {recordData.department}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 no-print">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewFullModalRecord(recordData)}
                  icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                >
                  Full Profile
                </Button>
                <button onClick={() => setIsHoiReviewOpen(false)} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {/* Modal Content */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5 text-xs text-slate-800 bg-slate-50/50">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div>
                  <span className={typography.labelMicro}>Reporting HOD</span>
                  <span className="text-xs font-semibold text-slate-900 mt-0.5 block">{recordData.generalDetails?.reportingHodName || '—'}</span>
                </div>
                <div>
                  <span className={typography.labelMicro}>Verified Score</span>
                  <span className="text-sm font-bold text-emerald-700 mt-0.5 block">
                    {evaluateAppraisal(recordData, gradingConfig).hodScoreTotal} / {gradingConfig.categoryMaxScores.total}
                  </span>
                </div>
                <div>
                  <span className={typography.labelMicro}>Calculated Grade</span>
                  <span className="mt-1 block">
                    <GradeBadge grade={getCalculatedGrade(recordData)} size="sm" />
                  </span>
                </div>
                <div>
                  <span className={typography.labelMicro}>Current Status</span>
                  <span className="mt-1 block">
                    <StatusPill status={recordData.status} size="sm" />
                  </span>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-2xs">
                <h4 className={typography.h3}>Category Score Breakdown (HOD Verified)</h4>
                <div className="grid grid-cols-3 gap-3 text-center pt-1">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className={typography.labelMicro}>Cat I: Teaching</span>
                    <span className="text-sm font-bold text-slate-900 mt-1 block">
                      {evaluateAppraisal(recordData, gradingConfig).cat1Hod} / {gradingConfig.categoryMaxScores.cat1}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className={typography.labelMicro}>Cat II: Co-Curricular</span>
                    <span className="text-sm font-bold text-slate-900 mt-1 block">
                      {evaluateAppraisal(recordData, gradingConfig).cat2Hod} / {gradingConfig.categoryMaxScores.cat2}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className={typography.labelMicro}>Cat III: Research</span>
                    <span className="text-sm font-bold text-slate-900 mt-1 block">
                      {evaluateAppraisal(recordData, gradingConfig).cat3Hod} / {gradingConfig.categoryMaxScores.cat3}
                    </span>
                  </div>
                </div>
              </div>
              {/* Revision History Log Section */}
              {recordData.revisionHistory && recordData.revisionHistory.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                      Revision Timeline &amp; Notes ({recordData.revisionHistory.length})
                    </h5>
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      Institutional Audit
                    </span>
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {recordData.revisionHistory.map((entry, idx) => (
                      <div key={entry.id || idx} className="bg-white border border-amber-200/80 rounded-lg p-2.5 text-xs text-slate-700 space-y-1 shadow-2xs">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-900">
                            {entry.senderName} ({entry.senderRole}) &rarr; {entry.recipientRole}
                          </span>
                          <span className="text-slate-500 font-mono">
                            {new Date(entry.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-amber-900 font-medium italic">
                          &ldquo;{entry.remarks}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1 shadow-2xs">
                <span className={typography.labelMicro}>HOD Reviewer Remarks</span>
                <p className="text-slate-700 italic font-medium">{recordData.hodRemarks || 'HOD verified criteria scores and approved submission.'}</p>
              </div>
              <div className="space-y-1.5">
                <label className={typography.labelMicro}>HOI Institutional Remarks</label>
                <textarea
                  value={hoiRemarks}
                  onChange={(e) => setHoiRemarks(e.target.value)}
                  placeholder="Enter HOI institutional notes, commendations, or revision notes..."
                  rows={3}
                  className="w-full text-xs border border-slate-200 rounded-xl p-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none shadow-2xs font-medium"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between shrink-0 no-print">
              <Button variant="secondary" size="sm" onClick={() => setIsHoiReviewOpen(false)}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="danger" size="sm" onClick={handleRequestRevision}>
                  Request Revision
                </Button>
                <Button
                  variant="success"
                  size="sm"
                  disabled={recordData.status !== 'HOD_APPROVED'}
                  onClick={handleApprove}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  title={
                    recordData.status !== 'HOD_APPROVED'
                      ? `HOD approval required before HOI sign-off (status: ${recordData.status})`
                      : 'Grant final HOI institutional sign-off'
                  }
                >
                  Grant Institutional Approval
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── GRADE DETAIL MODAL ── */}
      {selectedGradeModal && (
        <GradeDetailModal
          grade={selectedGradeModal}
          appraisals={appraisals}
          gradingConfig={gradingConfig}
          onClose={() => setSelectedGradeModal(null)}
          onSelectRecord={(rec) => setViewFullModalRecord(rec)}
        />
      )}

      {/* ── FULL APPRAISAL MODAL ── */}
      {viewFullModalRecord && (
        <FullAppraisalModal
          record={viewFullModalRecord}
          gradingConfig={gradingConfig}
          onClose={() => setViewFullModalRecord(null)}
        />
      )}
    </div>
  );
};
