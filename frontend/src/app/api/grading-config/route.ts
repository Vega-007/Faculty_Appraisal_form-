import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadServerGradingConfig, saveServerGradingConfig } from '@/lib/gradingConfigServer';
import { evaluateAppraisal } from '@/lib/scoring';
import { AppraisalRecord, GradingConfig } from '@/types/appraisal';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = await loadServerGradingConfig();
    return NextResponse.json({ success: true, config });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load grading configuration' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const incomingConfig = body?.config as GradingConfig;
    const updatedBy = (body?.updatedBy as string) || 'Chairman';

    if (!incomingConfig || !incomingConfig.designationThresholds || !incomingConfig.categoryMaxScores) {
      return NextResponse.json(
        { success: false, error: 'Invalid grading configuration payload' },
        { status: 400 }
      );
    }

    const { saved, storage } = await saveServerGradingConfig(incomingConfig, updatedBy);

    // Dynamically recalculate all persisted appraisals in Supabase under the new grading config
    let recalculatedCount = 0;
    if (supabaseAdmin) {
      const { data: rows, error: fetchErr } = await supabaseAdmin
        .from('appraisals')
        .select('*');

      if (!fetchErr && Array.isArray(rows) && rows.length > 0) {
        const batchSize = 25;
        for (let i = 0; i < rows.length; i += batchSize) {
          const batch = rows.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (row: any) => {
              const recordLike: AppraisalRecord = {
                id: row.id,
                facultyId: row.faculty_id,
                facultyName: row.faculty_name,
                empId: row.emp_id,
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
                updatedAt: row.updated_at,
              };

              const evalRes = evaluateAppraisal(recordLike, saved);
              const { error: updErr } = await supabaseAdmin!
                .from('appraisals')
                .update({
                  self_score_total: evalRes.selfScoreTotal,
                  hod_score_total: evalRes.hodScoreTotal,
                  hoi_score_total:
                    row.status === 'HOI_APPROVED' ? evalRes.hodScoreTotal : Number(row.hoi_score_total ?? evalRes.hodScoreTotal),
                  grade: evalRes.grade,
                })
                .eq('id', row.id);

              if (!updErr) recalculatedCount += 1;
            })
          );
        }
      }

      // Log audit event
      await supabaseAdmin.from('audit_logs').insert({
        id: `log-cfg-${Date.now()}`,
        timestamp: new Date().toISOString(),
        performed_by: updatedBy,
        role: 'ADMIN_CHAIRMAN',
        action: 'GRADING_CONFIG_UPDATED',
        details: `Universal grading configuration updated (${storage}). Recalculated ${recalculatedCount} appraisal record(s).`,
      });
    }

    return NextResponse.json({
      success: true,
      config: saved,
      storage,
      recalculatedCount,
    });
  } catch (error: any) {
    console.error('Grading config update failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update grading configuration' },
      { status: 500 }
    );
  }
}
