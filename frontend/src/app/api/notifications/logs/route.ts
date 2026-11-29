import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json({ success: false, error: 'Database not configured.' }, { status: 503 });
    }

    const searchParams = req.nextUrl.searchParams;
    const recipient = searchParams.get('recipient');
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    // 1. Try public.email_logs table
    try {
      let query = supabaseAdmin.from('email_logs').select('*').order('created_at', { ascending: false }).limit(limit);
      if (recipient) {
        query = query.ilike('recipient_email', recipient);
      }
      const { data: logs, error: logsErr } = await query;
      if (!logsErr && Array.isArray(logs)) {
        return NextResponse.json({ success: true, count: logs.length, logs });
      }
    } catch (e) {
      // Fallback
    }

    // 2. Fallback to audit_logs where action is EMAIL_NOTIFICATION
    let auditQuery = supabaseAdmin
      .from('audit_logs')
      .select('*')
      .eq('action', 'EMAIL_NOTIFICATION')
      .order('timestamp', { ascending: false })
      .limit(limit);

    const { data: auditRows } = await auditQuery;

    const normalizedLogs = (auditRows || []).map((row) => {
      let details: any = {};
      try {
        details = JSON.parse(row.details || '{}');
      } catch (e) {
        details = { raw: row.details };
      }
      return {
        id: row.id,
        sender_email: details.from || 'vy9693@srmist.edu.in',
        recipient_email: details.to || '',
        notification_type: details.type || 'SYSTEM',
        subject: details.subject || 'SRMIST Portal Notification',
        delivery_status: details.status || 'Sent',
        provider: details.provider || 'INSTITUTIONAL_STAGING',
        created_at: row.timestamp,
        details,
      };
    });

    return NextResponse.json({
      success: true,
      count: normalizedLogs.length,
      logs: normalizedLogs,
    });
  } catch (err: any) {
    console.error('Fetch email logs error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Failed to fetch logs.' }, { status: 500 });
  }
}
