'use client';

import React, { useState, useMemo } from 'react';
import { AppraisalRecord, GradeType, GradingConfig, MockUser } from '@/types/appraisal';
import { DEFAULT_GRADING_CONFIG, evaluateAppraisal } from '@/lib/scoring';
import { bulkSignOffHoiApi, BulkSignoffResult } from '@/lib/api';
import {
  CheckCircle2,
  ClipboardCheck,
  AlertTriangle,
  Eye,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
  Flag,
  ExternalLink,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { FullAppraisalModal } from '@/components/FullAppraisalModal';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { GradeBadge } from '@/components/ui/GradeBadge';
import { StatCard } from '@/components/ui/StatCard';
import { typography, tableTokens } from '@/lib/design-tokens';

interface VerificationCommitteeViewProps {
  appraisals?: AppraisalRecord[];
  onUpdateAppraisal: (updated: AppraisalRecord) => void;
  onBulkRecordsUpdate?: (updatedRecords: AppraisalRecord[]) => void;
  onRefreshData?: () => Promise<boolean>;
  currentUser?: MockUser;
  gradingConfig?: GradingConfig;
}

type CommitteeTab = 'PENDING' | 'VERIFIED' | 'ALL';

const ALL_CRITERIA_LIST: Array<{ key: string; label: string; cat: string; max: number }> = [
  // Cat 1
  { key: 'cat1.teachingLoad', label: '1.1 Teaching Load Compliance', cat: 'Category I', max: 10 },
  { key: 'cat1.eContent', label: '1.2 E-Content / Textbooks', cat: 'Category I', max: 10 },
  { key: 'cat1.innovativePedagogy', label: '1.3 Innovative Pedagogies', cat: 'Category I', max: 15 },
  { key: 'cat1.remedialTeaching', label: '1.4 Remedial Teaching', cat: 'Category I', max: 5 },
  { key: 'cat1.examDuties', label: '1.5 End-Sem Exam Duties', cat: 'Category I', max: 5 },
  { key: 'cat1.moocDevelopment', label: '1.6 MOOC Development', cat: 'Category I', max: 10 },
  { key: 'cat1.nptelCompletion', label: '1.7 NPTEL Course Completion', cat: 'Category I', max: 10 },
  { key: 'cat1.certifications', label: '1.8 Industry Certifications', cat: 'Category I', max: 5 },
  { key: 'cat1.examResults', label: '1.9 Avg Exam Pass Percentage', cat: 'Category I', max: 5 },
  { key: 'cat1.copoAttainment', label: '1.10 CO-PO Attainment', cat: 'Category I', max: 5 },
  { key: 'cat1.industryConnect', label: '1.11 Industry Connect', cat: 'Category I', max: 10 },
  { key: 'cat1.studentGuiding', label: '1.12 Guiding Competitions', cat: 'Category I', max: 10 },
  { key: 'cat1.deptContribution', label: '1.13 Dept Contribution', cat: 'Category I', max: 10 },
  // Cat 2
  { key: 'cat2.communityService', label: '2.1 Community Service', cat: 'Category II', max: 5 },
  { key: 'cat2.professionCommittees', label: '2.2 Professional Committees', cat: 'Category II', max: 5 },
  { key: 'cat2.workshopsWebinars', label: '2.3 Workshops / Webinars', cat: 'Category II', max: 5 },
  { key: 'cat2.fdpAttended', label: '2.4 FDP / Training Programs', cat: 'Category II', max: 5 },
  { key: 'cat2.professionalMemberships', label: '2.5 Professional Memberships', cat: 'Category II', max: 5 },
  { key: 'cat2.intlEventsOrganized', label: '2.6 International Events', cat: 'Category II', max: 5 },
  { key: 'cat2.natlEventsOrganized', label: '2.7 National Events', cat: 'Category II', max: 3 },
  { key: 'cat2.stateEventsOrganized', label: '2.8 State / College Events', cat: 'Category II', max: 2 },
  { key: 'cat2.lecturesChaired', label: '2.9 Keynote Lectures / Chair', cat: 'Category II', max: 5 },
  { key: 'cat2.brandBuilding', label: '2.10 Brand Building & Outreach', cat: 'Category II', max: 5 },
  { key: 'cat2.conferencePapers', label: '2.11 Conference Papers', cat: 'Category II', max: 5 },
  // Cat 3
  { key: 'cat3.journals', label: '3.1 Journal Publications', cat: 'Category III', max: 60 },
  { key: 'cat3.consultancy', label: '3.4 Consultancy Projects', cat: 'Category III', max: 20 },
  { key: 'cat3.patents', label: '3.5 Patents Published/Granted', cat: 'Category III', max: 20 },
  { key: 'cat3.fundedProjects', label: '3.8 Sponsored Grants', cat: 'Category III', max: 15 },
  { key: 'cat3.industryUseCases', label: '3.11 Industry Use Cases', cat: 'Category III', max: 10 },
];

function getMissingInfoSummary(rec: AppraisalRecord): string[] {
  const issues: string[] = [];
  if (rec.revisionFlags && rec.revisionFlags.length > 0) {
    issues.push(`${rec.revisionFlags.length} flagged item(s)`);
  }
  if (!rec.hodRemarks || !rec.hodRemarks.trim()) {
    issues.push('Missing HOD remarks');
  }
  return issues;
}

export const VerificationCommitteeView: React.FC<VerificationCommitteeViewProps> = ({
  appraisals = [],
  onUpdateAppraisal,
  onBulkRecordsUpdate,
  onRefreshData,
  currentUser,
  gradingConfig = DEFAULT_GRADING_CONFIG,
}) => {
  const [activeTab, setActiveTab] = useState<CommitteeTab>('PENDING');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GradeType>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [viewFullModalRecord, setViewFullModalRecord] = useState<AppraisalRecord | null>(null);

  // Detailed Verification & Flagging Modal State
  const [inspectRecord, setInspectRecord] = useState<AppraisalRecord | null>(null);
  const [flaggedKeys, setFlaggedKeys] = useState<string[]>([]);
  const [itemRemarks, setItemRemarks] = useState<Record<string, string>>({});
  const [generalRemarks, setGeneralRemarks] = useState<string>('');
  const [activeCategoryTab, setActiveCategoryTab] = useState<'ALL' | 'Category I' | 'Category II' | 'Category III'>('ALL');
  const [vcScoreInput, setVcScoreInput] = useState<number>(0);
  const [showPendingModal, setShowPendingModal] = useState<boolean>(false);
  const [pendingStatusFilter, setPendingStatusFilter] = useState<'ALL' | 'DRAFT' | 'SUBMITTED'>('ALL');

  // Bulk Verify Modal
  const [isBulkOpen, setIsBulkOpen] = useState<boolean>(false);
  const [isBulkRunning, setIsBulkRunning] = useState<boolean>(false);
  const [bulkResult, setBulkResult] = useState<BulkSignoffResult | null>(null);

  const safeAppraisals = useMemo(() => (Array.isArray(appraisals) ? appraisals : []), [appraisals]);

  const evaluatedRecords = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ record: AppraisalRecord; evalRes: ReturnType<typeof evaluateAppraisal> }> = [];
    for (const r of safeAppraisals) {
      const key = r.empId || r.id;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ record: r, evalRes: evaluateAppraisal(r, gradingConfig) });
    }
    return list;
  }, [safeAppraisals, gradingConfig]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    evaluatedRecords.forEach(({ record }) => {
      if (record.department) set.add(record.department);
    });
    return Array.from(set).sort();
  }, [evaluatedRecords]);

  const counts = useMemo(() => {
    const pending = evaluatedRecords.filter(({ record }) => record.status === 'HOD_APPROVED').length;
    const verified = evaluatedRecords.filter(
      ({ record }) => record.status === 'HOI_APPROVED' || record.status === 'LOCKED'
    ).length;
    const needsInfo = evaluatedRecords.filter(
      ({ record }) => record.status === 'HOD_APPROVED' && getMissingInfoSummary(record).length > 0
    ).length;
    const notSubmitted = evaluatedRecords.filter(({ record }) => record.status === 'DRAFT').length;
    const awaitingHod = evaluatedRecords.filter(({ record }) => record.status === 'SUBMITTED').length;
    return { pending, verified, needsInfo, notSubmitted, awaitingHod, pendingFacultyTotal: notSubmitted + awaitingHod, total: evaluatedRecords.length };
  }, [evaluatedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedRecords.filter(({ record, evalRes }) => {
      if (activeTab === 'PENDING' && record.status !== 'HOD_APPROVED') return false;
      if (activeTab === 'VERIFIED' && record.status !== 'HOI_APPROVED' && record.status !== 'LOCKED') return false;
      if (selectedDept !== 'ALL' && record.department !== selectedDept) return false;
      if (gradeFilter !== 'ALL' && evalRes.grade !== gradeFilter) return false;
      if (q) {
        const hay = `${record.facultyName} ${record.empId} ${record.department} ${record.hodRemarks || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedRecords, activeTab, selectedDept, gradeFilter, searchQuery]);

  // Open detailed inspection drawer/modal
  const handleOpenInspect = (rec: AppraisalRecord) => {
    setInspectRecord(rec);
    const evalRes = evaluateAppraisal(rec, gradingConfig);
    setVcScoreInput(rec.vcScoreTotal !== undefined ? rec.vcScoreTotal : evalRes.hodScoreTotal);
    const existingFlags = rec.revisionFlags || [];
    setFlaggedKeys(existingFlags.map((f) => f.key));
    const remarksMap: Record<string, string> = {};
    existingFlags.forEach((f) => {
      if (f.reason) remarksMap[f.key] = f.reason;
    });
    setItemRemarks(remarksMap);
    setGeneralRemarks(rec.revisionRemarks || '');
  };

  const toggleFlagKey = (key: string) => {
    setFlaggedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleVerifyFromModal = () => {
    if (!inspectRecord) return;
    const nowIso = new Date().toISOString();
    const evalRes = evaluateAppraisal(inspectRecord, gradingConfig);
    const finalVcScore = Number(Math.min(gradingConfig.categoryMaxScores.total, Math.max(0, vcScoreInput)).toFixed(1));
    onUpdateAppraisal({
      ...inspectRecord,
      status: 'HOI_APPROVED',
      selfScoreTotal: evalRes.selfScoreTotal,
      hodScoreTotal: evalRes.hodScoreTotal,
      vcScoreTotal: finalVcScore,
      hoiScoreTotal: finalVcScore,
      grade: evalRes.grade,
      hoiRemarks: inspectRecord.hoiRemarks || `Verified by Verification Committee (${currentUser?.name || 'VC001'})`,
      revisionFlags: [],
      revisionRemarks: '',
      customFields: {
        ...(inspectRecord.customFields || {}),
        verificationStatus: 'VERIFIED',
        verifiedBy: currentUser?.name || 'Verification Committee',
        verifiedAt: nowIso,
        vcScoreTotal: finalVcScore,
      },
      updatedAt: nowIso,
    });
    setInspectRecord(null);
  };

  const handleSendRevisionFromModal = () => {
    if (!inspectRecord) return;
    const nowIso = new Date().toISOString();
    const revisionItems = flaggedKeys.map((k) => ({
      key: k,
      flaggedBy: 'HOI' as const, // Represents institutional committee review
      reason: itemRemarks[k]?.trim() || generalRemarks.trim() || 'Missing document proof or score discrepancy.',
    }));

    const newHistoryEntry = {
      id: `vc-rev-${Date.now()}`,
      timestamp: nowIso,
      senderRole: 'HOI' as const,
      senderName: currentUser?.name || 'Verification Committee',
      recipientRole: 'TEACHER' as const,
      remarks: generalRemarks.trim() || `Verification Committee flagged ${flaggedKeys.length} item(s) for revision.`,
      flaggedCount: flaggedKeys.length,
      flaggedItems: flaggedKeys.map((k) => ({ key: k, reason: itemRemarks[k] })),
      statusAtRevision: inspectRecord.status,
    };

    onUpdateAppraisal({
      ...inspectRecord,
      status: 'DRAFT', // Returned to faculty
      revisionRemarks: generalRemarks.trim() || `Verification Committee flagged ${flaggedKeys.length} item(s) for correction.`,
      revisionFlags: revisionItems,
      revisionHistory: [newHistoryEntry, ...(inspectRecord.revisionHistory || [])],
      customFields: {
        ...(inspectRecord.customFields || {}),
        verificationStatus: 'REVISION_REQUESTED',
        verifiedBy: currentUser?.name || 'Verification Committee',
        verifiedAt: nowIso,
      },
      updatedAt: nowIso,
    });

    // Dispatch institutional email notification for revision
    fetch('/api/notifications/revision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appraisalId: inspectRecord.id,
        facultyEmpId: inspectRecord.empId,
        facultyName: inspectRecord.facultyName,
        department: inspectRecord.department,
        initiatingUserName: currentUser?.name || 'Verification Committee',
        initiatingUserRole: 'VERIFICATION_COMMITTEE',
        revisionReason: generalRemarks.trim() || `Verification Committee flagged ${flaggedKeys.length} item(s) for correction.`,
        flaggedItemsCount: flaggedKeys.length,
      }),
    }).catch(console.error);

    setInspectRecord(null);
  };

  const handleBulkVerify = async () => {
    setIsBulkRunning(true);
    setBulkResult(null);
    try {
      const pendingIds = filteredRecords
        .filter(({ record }) => record.status === 'HOD_APPROVED')
        .map(({ record }) => record.id);
      const res = await bulkSignOffHoiApi({
        hoiEmpId: currentUser?.empId || 'VC001',
        hoiName: currentUser?.name || 'Verification Committee',
        hoiRemarks: 'Verified and approved by Verification Committee.',
        recordIds: pendingIds,
        institution: currentUser?.institution,
      });
      setBulkResult(res);
      if (res.updatedRecords && res.updatedRecords.length > 0 && onBulkRecordsUpdate) {
        onBulkRecordsUpdate(res.updatedRecords);
      }
      if (onRefreshData) {
        await onRefreshData();
      }
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshData) return;
    setIsRefreshing(true);
    try {
      await onRefreshData();
    } finally {
      setIsRefreshing(false);
    }
  };

  const filteredCriteria = useMemo(() => {
    if (activeCategoryTab === 'ALL') return ALL_CRITERIA_LIST;
    return ALL_CRITERIA_LIST.filter((c) => c.cat === activeCategoryTab);
  }, [activeCategoryTab]);

  return (
    <div className="min-h-screen bg-slate-50/70 pb-16">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={typography.h1}>Verification Committee Portal</h1>
                <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                  VERIFICATION COMMITTEE
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Workflow: Faculty → HOD → Verification Committee → HOI • In-depth parameter verification &amp; flag/revision system
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {counts.pending > 0 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setBulkResult(null);
                  setIsBulkOpen(true);
                }}
                className="gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                Verify All Pending ({counts.pending})
              </Button>
            )}
            {onRefreshData && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="gap-1.5"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Pending Verification"
            value={counts.pending}
            subtext="HOD-approved & awaiting check"
            icon={<ClipboardCheck className="w-5 h-5" />}
            iconBg="bg-amber-50 text-amber-600 border border-amber-100"
            onClick={() => setActiveTab('PENDING')}
            className={activeTab === 'PENDING' ? 'ring-2 ring-amber-500' : ''}
          />
          <StatCard
            label="Verified Records"
            value={counts.verified}
            subtext="Completed committee verification"
            icon={<CheckCircle2 className="w-5 h-5" />}
            iconBg="bg-emerald-50 text-emerald-600 border border-emerald-100"
            onClick={() => setActiveTab('VERIFIED')}
            className={activeTab === 'VERIFIED' ? 'ring-2 ring-emerald-500' : ''}
          />
          <StatCard
            label="Pending Faculty Submissions"
            value={counts.pendingFacultyTotal}
            subtext={`${counts.notSubmitted} Not Submitted · ${counts.awaitingHod} Awaiting HOD`}
            icon={<AlertTriangle className="w-5 h-5" />}
            iconBg="bg-rose-50 text-rose-600 border border-rose-100"
            onClick={() => setShowPendingModal(true)}
            className="cursor-pointer hover:ring-2 hover:ring-rose-300"
          />
          <StatCard
            label="Total Institutional"
            value={counts.total}
            subtext="All faculty records"
            icon={<ShieldCheck className="w-5 h-5" />}
            iconBg="bg-blue-50 text-blue-600 border border-blue-100"
            onClick={() => setActiveTab('ALL')}
            className={activeTab === 'ALL' ? 'ring-2 ring-blue-500' : ''}
          />
        </div>

        {/* Filters & Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">All Departments ({departments.length})</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value as 'ALL' | GradeType)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">All Grades</option>
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Grade C">Grade C</option>
              </select>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search faculty, Emp ID, department..."
                className="w-full text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className={tableTokens.th}>Faculty</th>
                  <th className={tableTokens.th}>Department</th>
                  <th className={tableTokens.th}>HOD Details</th>
                  <th className={`${tableTokens.th} text-center`}>Submitted</th>
                  <th className={`${tableTokens.th} text-center`}>HOD Review</th>
                  <th className={`${tableTokens.th} text-center`}>Grade</th>
                  <th className={tableTokens.th}>Verification &amp; Flags</th>
                  <th className={`${tableTokens.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                      No records found for this verification filter.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map(({ record, evalRes }) => {
                    const missing = getMissingInfoSummary(record);
                    const isVerified = record.status === 'HOI_APPROVED' || record.status === 'LOCKED';
                    const isPending = record.status === 'HOD_APPROVED';
                    const flagCount = record.revisionFlags?.length || 0;
                    return (
                      <tr key={record.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className={tableTokens.td}>
                          <div className="font-semibold text-slate-800">{record.facultyName}</div>
                          <div className="text-[11px] text-slate-500">
                            {record.empId} • {record.designation}
                          </div>
                        </td>
                        <td className={`${tableTokens.td} text-slate-700`}>{record.department}</td>
                        <td className={tableTokens.td}>
                          <div className="text-xs font-semibold text-slate-700">
                            HOD Score: {evalRes.hodScoreTotal}
                          </div>
                          <div className="text-[11px] text-slate-500 max-w-[180px] truncate" title={record.hodRemarks || ''}>
                            {record.hodRemarks || 'No HOD remarks'}
                          </div>
                        </td>
                        <td className={`${tableTokens.td} text-center text-xs text-slate-600`}>
                          {record.updatedAt ? new Date(record.updatedAt).toLocaleDateString() : '—'}
                        </td>
                        <td className={`${tableTokens.td} text-center`}>
                          <StatusPill status={record.status} />
                        </td>
                        <td className={`${tableTokens.td} text-center`}>
                          <GradeBadge grade={evalRes.grade} />
                        </td>
                        <td className={tableTokens.td}>
                          <div className="space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                isVerified
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isPending
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {isVerified ? 'Verified' : isPending ? 'Pending Verification' : 'Awaiting HOD'}
                            </span>
                            {flagCount > 0 && (
                              <div className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                                <Flag className="w-3 h-3 text-rose-500" />
                                {flagCount} item(s) flagged for revision
                              </div>
                            )}
                            {missing.length > 0 && flagCount === 0 && (
                              <div className="text-[11px] text-amber-600 font-medium">
                                {missing.join(' • ')}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className={`${tableTokens.td} text-right`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setViewFullModalRecord(record)}
                              title="Open complete appraisal form"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            {isPending && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleOpenInspect(record)}
                                className="gap-1 bg-teal-600 hover:bg-teal-700 text-white"
                              >
                                <Flag className="w-3 h-3" />
                                Verify &amp; Flag
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── DETAILED VERIFICATION & REVISION FLAGGING MODAL ── */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setInspectRecord(null)}
                  icon={<ArrowLeft className="w-4 h-4 text-slate-700" />}
                  className="bg-white border-slate-300 hover:bg-slate-100 font-semibold shadow-2xs"
                >
                  <span>Back to List</span>
                </Button>
                <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center font-bold">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Verification &amp; Revision Console — {inspectRecord.facultyName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {inspectRecord.empId} • {inspectRecord.designation} • {inspectRecord.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                title="Back to Verification List"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Category Selector & Summary Bar */}
            <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                {(['ALL', 'Category I', 'Category II', 'Category III'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategoryTab(cat)}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      activeCategoryTab === cat
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Three-Stage Score Summary + Verification Committee Score Input */}
              <div className="flex items-center gap-3 flex-wrap text-xs">
                <div className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                  Self: <strong>{evaluateAppraisal(inspectRecord, gradingConfig).selfScoreTotal}</strong>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-semibold text-blue-800">
                  HOD: <strong>{evaluateAppraisal(inspectRecord, gradingConfig).hodScoreTotal}</strong>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-300 font-semibold text-teal-900">
                  <span>VC Score:</span>
                  <input
                    type="number"
                    min={0}
                    max={gradingConfig.categoryMaxScores.total}
                    step="0.5"
                    value={vcScoreInput}
                    onChange={(e) => setVcScoreInput(Math.max(0, Number(e.target.value)))}
                    className="w-16 text-center text-xs font-bold bg-white border border-teal-300 rounded px-1.5 py-0.5 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="font-medium text-slate-500">
                  Flagged for Revision: <strong className="text-rose-600">{flaggedKeys.length}</strong> items
                </span>
                {flaggedKeys.length > 0 && (
                  <button
                    onClick={() => setFlaggedKeys([])}
                    className="text-slate-500 hover:text-rose-600 text-xs font-semibold underline"
                  >
                    Clear Flags
                  </button>
                )}
              </div>
            </div>

            {/* Modal Body: Parameter Table with Flag Checkbox & Specific Remarks */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Criterion Parameter</th>
                      <th className="px-3 py-2.5 text-center w-24">Self Score</th>
                      <th className="px-3 py-2.5 text-center w-24">HOD Score</th>
                      <th className="px-3 py-2.5 text-center w-20">Proof</th>
                      <th className="px-3 py-2.5 text-center w-20">Flag Item</th>
                      <th className="px-4 py-2.5 w-64">Specific Revision Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCriteria.map((item) => {
                      const isFlagged = flaggedKeys.includes(item.key);
                      const catPrefix = item.key.split('.')[0] as 'cat1' | 'cat2' | 'cat3';
                      const subKey = item.key.split('.')[1];
                      const catObj = (inspectRecord as any)[catPrefix] || {};
                      const field = catObj[subKey] || { selfScore: 0, hodScore: 0, proofUrl: '' };

                      return (
                        <tr
                          key={item.key}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            isFlagged ? 'bg-rose-50/50' : ''
                          }`}
                        >
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            <div>{item.label}</div>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {item.cat} • Max {item.max} pts
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-slate-700">
                            {field.selfScore ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-teal-700">
                            {field.hodScore ?? field.selfScore ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {field.proofUrl && field.proofUrl !== 'NA' ? (
                              <a
                                href={field.proofUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold"
                              >
                                View <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={isFlagged}
                              onChange={() => toggleFlagKey(item.key)}
                              className="w-4 h-4 accent-rose-600 rounded cursor-pointer"
                              title="Flag this item for faculty revision"
                            />
                          </td>
                          <td className="px-4 py-3">
                            {isFlagged ? (
                              <input
                                type="text"
                                value={itemRemarks[item.key] || ''}
                                onChange={(e) =>
                                  setItemRemarks((prev) => ({ ...prev, [item.key]: e.target.value }))
                                }
                                placeholder="State discrepancy or missing document..."
                                className="w-full text-xs border border-rose-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                              />
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">No flags</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Research Publications Impact Factor, Achievements & Declarations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
                    Research Publications &amp; Impact Factor ({inspectRecord.cat3?.journals?.length || 0})
                  </div>
                  {(inspectRecord.cat3?.journals?.length || 0) === 0 ? (
                    <p className="text-slate-400 italic text-[11px]">No journal publications recorded.</p>
                  ) : (
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {inspectRecord.cat3.journals.map((j, idx) => (
                        <div key={j.id || idx} className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2 py-1 text-[11px]">
                          <span className="truncate font-medium text-slate-700">{j.title || 'Untitled'} ({j.indexing})</span>
                          <span className="font-bold text-blue-700 shrink-0">IF: {j.impactFactor !== undefined ? j.impactFactor : '—'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
                    Additional Achievements ({inspectRecord.additionalAchievements?.length || 0})
                  </div>
                  {(inspectRecord.additionalAchievements?.length || 0) === 0 ? (
                    <p className="text-slate-400 italic text-[11px]">No additional achievements added.</p>
                  ) : (
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {inspectRecord.additionalAchievements!.map((ach, idx) => (
                        <div key={ach.id || idx} className="bg-white border border-slate-200 rounded px-2 py-1 text-[11px] flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-700 truncate">{ach.title || `Achievement #${idx + 1}`}</span>
                          {ach.proofUrl && (
                            <a href={ach.proofUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-semibold shrink-0">Proof</a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className={`p-3 rounded-xl border ${inspectRecord.facultySelfDeclaration?.accepted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                  <strong>Faculty Self-Declaration:</strong>{' '}
                  {inspectRecord.facultySelfDeclaration?.accepted
                    ? `Accepted by ${inspectRecord.facultySelfDeclaration.acceptedByName || inspectRecord.facultyName}`
                    : 'Pending / Not Accepted'}
                </div>
                <div className={`p-3 rounded-xl border ${inspectRecord.hodSelfDeclaration?.accepted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                  <strong>HOD Self-Declaration:</strong>{' '}
                  {inspectRecord.hodSelfDeclaration?.accepted
                    ? `Accepted by ${inspectRecord.hodSelfDeclaration.acceptedByName || 'HOD'}`
                    : 'Pending / Not Accepted'}
                </div>
              </div>

              {/* General Committee Revision Remarks */}
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-bold text-slate-700">
                  General Verification &amp; Committee Remarks:
                </label>
                <textarea
                  rows={2}
                  value={generalRemarks}
                  onChange={(e) => setGeneralRemarks(e.target.value)}
                  placeholder="Provide overall notes, recommendations, or instructions for the faculty member..."
                  className="w-full text-xs border border-slate-200 rounded-xl p-3 outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50"
                />
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <Button variant="secondary" size="sm" onClick={() => setInspectRecord(null)}>
                Cancel
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setInspectRecord(null)}
                  icon={<ArrowLeft className="w-4 h-4" />}
                >
                  Back to List
                </Button>
                {flaggedKeys.length > 0 ? (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleSendRevisionFromModal}
                    className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold"
                  >
                    <Flag className="w-4 h-4" />
                    Return to Faculty with {flaggedKeys.length} Flagged Item(s)
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleVerifyFromModal}
                    className="gap-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm &amp; Finalize Verification
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Verify Modal */}
      {isBulkOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className={typography.h3}>Verify All Pending Records</h3>
              <button
                type="button"
                onClick={() => setIsBulkOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bulkResult ? (
              <div className="text-xs space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="font-semibold text-emerald-700">Succeeded: {bulkResult.succeededCount}</div>
                <div className="text-slate-600">Skipped: {bulkResult.skippedCount}</div>
                <div className="text-rose-600">Failed: {bulkResult.failedCount}</div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                This will verify all {counts.pending} HOD-approved records in the current filter and advance them to the final verified stage.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsBulkOpen(false)} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
                Back
              </Button>
              {!bulkResult && (
                <Button variant="primary" size="sm" onClick={handleBulkVerify} disabled={isBulkRunning}>
                  {isBulkRunning ? 'Verifying...' : 'Confirm Verify All'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {viewFullModalRecord && (
        <FullAppraisalModal
          record={viewFullModalRecord}
          onClose={() => setViewFullModalRecord(null)}
        />
      )}

      {/* Pending Faculty Submissions Modal */}
      {showPendingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className={typography.h3}>Pending Faculty Submissions ({counts.pendingFacultyTotal})</h3>
                <p className="text-xs text-slate-500">
                  {counts.notSubmitted} Not Submitted (Draft) &bull; {counts.awaitingHod} Submitted (Awaiting HOD Review)
                </p>
              </div>
              <button type="button" onClick={() => setShowPendingModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-2.5 border-b border-slate-200 flex items-center gap-2 flex-wrap bg-white">
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-none"
              >
                <option value="ALL">All Departments ({departments.length})</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select
                value={pendingStatusFilter}
                onChange={(e) => setPendingStatusFilter(e.target.value as any)}
                className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-none"
              >
                <option value="ALL">All Pending (Draft + Submitted)</option>
                <option value="DRAFT">Not Submitted (Draft)</option>
                <option value="SUBMITTED">Awaiting HOD (Submitted)</option>
              </select>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Faculty</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Department</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Designation</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {evaluatedRecords
                    .filter(({ record }) => {
                      if (pendingStatusFilter === 'ALL') {
                        if (record.status !== 'DRAFT' && record.status !== 'SUBMITTED') return false;
                      } else if (record.status !== pendingStatusFilter) {
                        return false;
                      }
                      if (selectedDept !== 'ALL' && record.department !== selectedDept) return false;
                      return true;
                    })
                    .map(({ record }) => (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {record.facultyName} <span className="text-slate-400 font-mono">({record.empId})</span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{record.department}</td>
                        <td className="px-4 py-2.5 text-slate-600">{record.designation}</td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={record.status} size="sm" />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setShowPendingModal(false)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
