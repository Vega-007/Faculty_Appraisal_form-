import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadServerGradingConfig } from '@/lib/gradingConfigServer';
import { evaluateAppraisal } from '@/lib/scoring';
import { AppraisalRecord } from '@/types/appraisal';

export const dynamic = 'force-dynamic';

interface FailedItem {
  id: string;
  empId: string;
  facultyName: string;
  reason: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const hoiEmpId = (body?.hoiEmpId as string) || 'HOI001';
    const hoiName = (body?.hoiName as string) || 'Dr. Head of Institution (HOI)';
    const hoiRemarks =
      (body?.hoiRemarks as string) ||
      'Institutional approval granted via HOI bulk sign-off.';
    const targetRecordIds = Array.isArray(body?.recordIds) ? (body.recordIds as string[]) : null;
    const institutionFilter = (body?.institution as string) || null;
    const monthYear = (body?.monthYear as string) || null;

    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: 'Database connection is not configured on the server.' },
        { status: 503 }
      );
    }

    const config = await loadServerGradingConfig();

    // Query candidate records from Supabase
    let query = supabaseAdmin.from('appraisals').select('*');
    if (targetRecordIds && targetRecordIds.length > 0) {
      query = query.in('id', targetRecordIds);
    } else {
      query = query.eq('status', 'HOD_APPROVED');
    }
    if (institutionFilter && institutionFilter !== 'SRM IST') {
      query = query.eq('institution', institutionFilter);
    }
    if (monthYear) {
      query = query.eq('month_year', monthYear);
    }

    const { data: rows, error: fetchErr } = await query;
    if (fetchErr) {
      return NextResponse.json(
        { success: false, error: `Failed to load pending records: ${fetchErr.message}` },
        { status: 500 }
      );
    }

    const candidateRows = Array.isArray(rows) ? rows : [];
    const succeededIds: string[] = [];
    const updatedRecords: AppraisalRecord[] = [];
    const failedItems: FailedItem[] = [];
    const skippedItems: FailedItem[] = [];

    const nowIso = new Date().toISOString();

    for (const row of candidateRows) {
      const id = row.id as string;
      const empId = (row.emp_id as string) || '';
      const facultyName = (row.faculty_name as string) || 'Unknown';

      // Eligibility checks
      if (row.status === 'HOI_APPROVED' || row.status === 'LOCKED') {
        skippedItems.push({
          id,
          empId,
          facultyName,
          reason: `Already ${row.status} (duplicate sign-off prevented).`,
        });
        continue;
      }

      if (row.status !== 'HOD_APPROVED') {
        skippedItems.push({
          id,
          empId,
          facultyName,
          reason: `Not eligible: HOD review not completed (current status: ${row.status}).`,
        });
        continue;
      }

      const activeFlags = Array.isArray(row.revision_flags) ? row.revision_flags : [];
      if (activeFlags.length > 0) {
        skippedItems.push({
          id,
          empId,
          facultyName,
          reason: `Rejected / Revision pending (${activeFlags.length} active flag(s)).`,
        });
        continue;
      }

      if (!empId || !row.department) {
        failedItems.push({
          id,
          empId,
          facultyName,
          reason: 'Incomplete record: missing Employee ID or Department.',
        });
        continue;
      }

      const recordLike: AppraisalRecord = {
        id,
        facultyId: row.faculty_id,
        facultyName,
        empId,
        department: row.department,
        institution: row.institution,
        campus: row.campus,
        designation: row.designation,
        monthYear: row.month_year,
        status: row.status,
        generalDetails: row.general_details,
        cat1: row.cat1,
        cat2: row.cat2,
        cat3: row.cat3,
        duties: row.duties,
        undertaking: row.undertaking,
        selfScoreTotal: Number(row.self_score_total ?? 0),
        hodScoreTotal: Number(row.hod_score_total ?? 0),
        hoiScoreTotal: Number(row.hoi_score_total ?? 0),
        grade: row.grade,
        hodRemarks: row.hod_remarks,
        hoiRemarks: row.hoi_remarks,
        revisionFlags: activeFlags,
        revisionRemarks: row.revision_remarks || '',
        appraisalAccessEnabled: row.appraisal_access_enabled ?? true,
        customFields: row.custom_fields || {},
        updatedAt: nowIso,
      };

      const evalRes = evaluateAppraisal(recordLike, config);
      const updatedCustomFields = {
        ...(row.custom_fields || {}),
        hoiSignedOffBy: hoiName,
        hoiSignedOffEmpId: hoiEmpId,
        hoiSignedOffAt: nowIso,
      };

      // Optimistic concurrency guard: ONLY update if still in HOD_APPROVED state
      const { data: updatedRow, error: updErr } = await supabaseAdmin
        .from('appraisals')
        .update({
          status: 'HOI_APPROVED',
          hoi_score_total: evalRes.hodScoreTotal,
          hod_score_total: evalRes.hodScoreTotal,
          self_score_total: evalRes.selfScoreTotal,
          grade: evalRes.grade,
          hoi_remarks: row.hoi_remarks && row.hoi_remarks.trim() ? row.hoi_remarks : hoiRemarks,
          custom_fields: updatedCustomFields,
          updated_at: nowIso,
        })
        .eq('id', id)
        .eq('status', 'HOD_APPROVED')
        .select('*')
        .maybeSingle();

      if (updErr) {
        failedItems.push({
          id,
          empId,
          facultyName,
          reason: updErr.message || 'Database update error',
        });
      } else if (!updatedRow) {
        failedItems.push({
          id,
          empId,
          facultyName,
          reason: 'Record state changed concurrently (not in HOD_APPROVED state).',
        });
      } else {
        succeededIds.push(id);
        updatedRecords.push({
          ...recordLike,
          cat1: { ...recordLike.cat1, totalSelfScore: evalRes.cat1Self, totalHodScore: evalRes.cat1Hod },
          cat2: { ...recordLike.cat2, totalSelfScore: evalRes.cat2Self, totalHodScore: evalRes.cat2Hod },
          cat3: { ...recordLike.cat3, totalSelfScore: evalRes.cat3Self, totalHodScore: evalRes.cat3Hod },
          selfScoreTotal: evalRes.selfScoreTotal,
          hodScoreTotal: evalRes.hodScoreTotal,
          hoiScoreTotal: evalRes.hodScoreTotal,
          grade: evalRes.grade,
          status: 'HOI_APPROVED',
          hoiRemarks: updatedRow.hoi_remarks,
          customFields: updatedCustomFields,
          revisionHistory: updatedCustomFields._revisionHistory || [],
          updatedAt: nowIso,
        });
      }
    }

    // Write audit trail
    if (succeededIds.length > 0 || failedItems.length > 0) {
      await supabaseAdmin.from('audit_logs').insert({
        id: `log-hoi-bulk-${Date.now()}`,
        timestamp: nowIso,
        performed_by: `${hoiName} (${hoiEmpId})`,
        role: 'HOI',
        action: 'HOI_BULK_SIGNOFF',
        details: `Bulk HOI sign-off processed by ${hoiName} (${hoiEmpId}) at ${nowIso}: ${succeededIds.length} succeeded, ${failedItems.length} failed, ${skippedItems.length} skipped. IDs: ${succeededIds.slice(0, 15).join(', ')}${succeededIds.length > 15 ? ` (+${succeededIds.length - 15} more)` : ''}`,
      });
    }

    return NextResponse.json({
      success: failedItems.length === 0,
      totalFound: candidateRows.length,
      succeededCount: succeededIds.length,
      failedCount: failedItems.length,
      skippedCount: skippedItems.length,
      succeededIds,
      failedItems,
      skippedItems,
      updatedRecords,
      signedOffAt: nowIso,
      signedOffBy: `${hoiName} (${hoiEmpId})`,
    });
  } catch (error: any) {
    console.error('HOI bulk sign-off failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Bulk sign-off failed' },
      { status: 500 }
    );
  }
}
