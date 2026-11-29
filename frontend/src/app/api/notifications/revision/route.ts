import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendAppraisalRevisionNotification } from '@/lib/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const appraisalId = (body?.appraisalId || '').trim();
    const facultyEmpId = (body?.facultyEmpId || '').trim();
    const facultyName = (body?.facultyName || '').trim();
    const department = (body?.department || '').trim();
    const initiatingUserName = (body?.initiatingUserName || '').trim();
    const initiatingUserRole = (body?.initiatingUserRole || 'HOD').trim();
    const revisionReason = (body?.revisionReason || '').trim();
    const flaggedItemsCount = body?.flaggedItemsCount || 0;

    if (!appraisalId || !facultyEmpId) {
      return NextResponse.json(
        { success: false, error: 'Appraisal ID and Faculty Employee ID are required.' },
        { status: 400 }
      );
    }

    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: 'Database service is not configured on the server.' },
        { status: 503 }
      );
    }

    // 1. Retrieve faculty member's registered email
    let recipientEmail = '';
    const { data: profRows } = await supabaseAdmin
      .from('profiles')
      .select('email, name, department')
      .eq('emp_id', facultyEmpId)
      .limit(1);

    if (profRows && profRows.length > 0 && profRows[0].email) {
      recipientEmail = profRows[0].email.trim();
    } else {
      recipientEmail = `${facultyEmpId.toLowerCase()}@srmist.edu.in`;
    }

    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const portalUrl = `${origin}/portal?appraisalId=${appraisalId}`;

    // 2. Dispatch modular revision notification email
    const emailResult = await sendAppraisalRevisionNotification({
      facultyName: facultyName || profRows?.[0]?.name || 'Faculty Member',
      facultyEmail: recipientEmail,
      department: department || profRows?.[0]?.department || 'Department',
      appraisalRefId: appraisalId,
      initiatingUserName: initiatingUserName || 'Institutional Reviewer',
      initiatingUserRole,
      revisionReason,
      portalUrl,
      flaggedItemsCount,
    });

    return NextResponse.json({
      success: true,
      message: `Revision notification email logged for ${recipientEmail}.`,
      recipientEmail,
      emailResult,
    });
  } catch (err: any) {
    console.error('Revision notification error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to dispatch revision notification.' },
      { status: 500 }
    );
  }
}
