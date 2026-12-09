import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadServerGradingConfig } from '@/lib/gradingConfigServer';
import { evaluateAppraisal } from '@/lib/scoring';
import { MOCK_USERS } from '@/lib/initialData';
import { AppraisalRecord } from '@/types/appraisal';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const record = body?.record as AppraisalRecord;

    if (!record || !record.id || !record.empId) {
      return NextResponse.json(
        { success: false, error: 'Invalid appraisal record payload' },
        { status: 400 }
      );
    }

    // 1. Load universal grading configuration from authoritative backend source
    const config = await loadServerGradingConfig();
    const evalRes = evaluateAppraisal(record, config);

    const authoritativeRecord: AppraisalRecord = {
      ...record,
      cat1: {
        ...record.cat1,
        totalSelfScore: evalRes.cat1Self,
        totalHodScore: evalRes.cat1Hod,
      },
      cat2: {
        ...record.cat2,
        totalSelfScore: evalRes.cat2Self,
        totalHodScore: evalRes.cat2Hod,
      },
      cat3: {
        ...record.cat3,
        totalSelfScore: evalRes.cat3Self,
        totalHodScore: evalRes.cat3Hod,
      },
      selfScoreTotal: evalRes.selfScoreTotal,
      hodScoreTotal: evalRes.hodScoreTotal,
      hoiScoreTotal:
        record.status === 'HOI_APPROVED' ? evalRes.hodScoreTotal : (record.hoiScoreTotal ?? evalRes.hodScoreTotal),
      grade: evalRes.grade,
      updatedAt: record.updatedAt || new Date().toISOString(),
    };

    if (supabaseAdmin) {
      // Determine true role so HODs are never downgraded to TEACHER on save
      const knownUser = MOCK_USERS.find(
        (u) => u.empId.toUpperCase() === authoritativeRecord.empId.toUpperCase()
      );
      let existingRole: string | undefined;
      try {
        const { data: prof } = await supabaseAdmin
          .from('profiles')
          .select('role')
          .eq('emp_id', authoritativeRecord.empId)
          .maybeSingle();
        existingRole = prof?.role;
      } catch {
        // ignore
      }

      const trueRole = knownUser?.role || existingRole || 'TEACHER';

      const { error: pErr } = await supabaseAdmin.from('profiles').upsert(
        {
          emp_id: authoritativeRecord.empId,
          name: authoritativeRecord.facultyName,
          role: trueRole,
          department: authoritativeRecord.department,
          institution: authoritativeRecord.institution || 'SRM Institute of Science & Technology (SRMIST)',
          campus: authoritativeRecord.campus || 'SRM Ramapuram Campus',
          designation: authoritativeRecord.designation || 'Assistant Professor',
          updated_at: authoritativeRecord.updatedAt,
        },
        { onConflict: 'emp_id' }
      );
      if (pErr) console.error('Server profile upsert error:', pErr);

      const { error: wErr } = await supabaseAdmin.from('monthly_windows').upsert(
        {
          month_year: authoritativeRecord.monthYear,
          is_open: true,
        },
        { onConflict: 'month_year' }
      );
      if (wErr) console.error('Server window upsert error:', wErr);

      const dbPayload = {
        id: authoritativeRecord.id,
        faculty_id: authoritativeRecord.empId,
        emp_id: authoritativeRecord.empId,
        faculty_name: authoritativeRecord.facultyName,
        department: authoritativeRecord.department,
        institution: authoritativeRecord.institution || 'SRM Institute of Science & Technology (SRMIST)',
        campus: authoritativeRecord.campus || 'SRM Ramapuram Campus',
        designation: authoritativeRecord.designation || 'Assistant Professor',
        month_year: authoritativeRecord.monthYear,
        status: authoritativeRecord.status,
        general_details: authoritativeRecord.generalDetails,
        cat1: authoritativeRecord.cat1,
        cat2: authoritativeRecord.cat2,
        cat3: authoritativeRecord.cat3,
        duties: authoritativeRecord.duties,
        undertaking: authoritativeRecord.undertaking,
        self_score_total: authoritativeRecord.selfScoreTotal,
        hod_score_total: authoritativeRecord.hodScoreTotal,
        hoi_score_total: authoritativeRecord.hoiScoreTotal,
        grade: authoritativeRecord.grade,
        hod_remarks: authoritativeRecord.hodRemarks ?? null,
        hoi_remarks: authoritativeRecord.hoiRemarks ?? null,
        revision_flags: authoritativeRecord.revisionFlags || [],
        revision_remarks: authoritativeRecord.revisionRemarks || '',
        appraisal_access_enabled:
          authoritativeRecord.appraisalAccessEnabled !== undefined
            ? authoritativeRecord.appraisalAccessEnabled
            : true,
        custom_fields: {
          ...(authoritativeRecord.customFields || {}),
          ...(authoritativeRecord.revisionHistory
            ? { _revisionHistory: authoritativeRecord.revisionHistory }
            : {}),
          ...(authoritativeRecord.additionalAchievements
            ? { _additionalAchievements: authoritativeRecord.additionalAchievements }
            : {}),
          ...(authoritativeRecord.facultySelfDeclaration
            ? { _facultySelfDeclaration: authoritativeRecord.facultySelfDeclaration }
            : {}),
          ...(authoritativeRecord.hodSelfDeclaration
            ? { _hodSelfDeclaration: authoritativeRecord.hodSelfDeclaration }
            : {}),
          ...(authoritativeRecord.vcScoreTotal !== undefined
            ? { vcScoreTotal: authoritativeRecord.vcScoreTotal }
            : {}),
        },
        updated_at: authoritativeRecord.updatedAt,
      };

      const { error: aErr } = await supabaseAdmin
        .from('appraisals')
        .upsert(dbPayload, { onConflict: 'id' });

      if (aErr) {
        console.error('Server appraisal upsert error:', aErr);
        return NextResponse.json(
          { success: false, error: aErr.message, record: authoritativeRecord },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ success: true, record: authoritativeRecord });
  } catch (error: any) {
    console.error('Backend save appraisal failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Save failed' },
      { status: 500 }
    );
  }
}
