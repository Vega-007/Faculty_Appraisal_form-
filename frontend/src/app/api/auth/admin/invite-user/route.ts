import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isSrmistEmail, sendAccountInvitationEmail } from '@/lib/emailService';
import { getInstitutionalFacultyForDepartment } from '@/lib/institutionMapping';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = (body?.name || '').trim();
    const email = (body?.email || '').trim().toLowerCase();
    const empId = (body?.empId || '').trim().toUpperCase();
    const department = (body?.department || '').trim();
    const designation = (body?.designation || 'Assistant Professor').trim();
    const role = (body?.role || 'TEACHER').trim();
    const campus = (body?.campus || 'SRM Ramapuram Campus').trim();
    const institution = (body?.institution || 'SRM Institute of Science & Technology (SRMIST)').trim();
    const initiatingAdminId = (body?.adminId || 'ADMIN_CHAIRMAN').trim();

    if (!name || !email || !empId || !department) {
      return NextResponse.json(
        { success: false, error: 'Name, institutional email, Employee ID, and Department are required.' },
        { status: 400 }
      );
    }

    if (!isSrmistEmail(email)) {
      return NextResponse.json(
        { success: false, error: 'Only institutional SRMIST emails ending in @srmist.edu.in are permitted.' },
        { status: 400 }
      );
    }

    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: 'Supabase admin client is not configured on the server.' },
        { status: 503 }
      );
    }

    // 1. Check for duplicate employee ID or email
    const { data: existingProfiles } = await supabaseAdmin
      .from('profiles')
      .select('emp_id, email, name')
      .or(`emp_id.eq.${empId},email.ilike.${email}`);

    if (existingProfiles && existingProfiles.length > 0) {
      const match = existingProfiles[0];
      return NextResponse.json(
        {
          success: false,
          error: `An account already exists with this ${match.emp_id === empId ? 'Employee ID (' + empId + ')' : 'Email (' + email + ')'}.`,
        },
        { status: 409 }
      );
    }

    // 2. Generate initial temporary password for Supabase Auth creation
    const tempPassword = `Srmist@${Math.random().toString(36).slice(2, 8)}#2026`;

    let authUser: any = null;
    let authError: string | null = null;

    try {
      // Create user in Supabase Auth
      const { data: createData, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          name,
          empId,
          department,
          designation,
          role,
          campus,
          institution,
        },
      });

      if (createErr) {
        authError = createErr.message;
      } else {
        authUser = createData.user;
      }
    } catch (e: any) {
      authError = e?.message;
    }

    // 3. Insert into public.profiles table
    const nowIso = new Date().toISOString();
    const { error: profInsertErr } = await supabaseAdmin.from('profiles').insert({
      emp_id: empId,
      name,
      email,
      role,
      department,
      institution,
      campus,
      designation,
      appraisal_access_enabled: false, // Inactive until user sets personal password
      created_at: nowIso,
      updated_at: nowIso,
    });

    if (profInsertErr) {
      return NextResponse.json(
        { success: false, error: `Failed to create profile: ${profInsertErr.message}` },
        { status: 500 }
      );
    }

    // 4. Generate unique, time-limited activation token / link
    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const activationToken = Buffer.from(
      JSON.stringify({
        email,
        empId,
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
        authId: authUser?.id || null,
      })
    ).toString('base64url');

    const activationUrl = `${origin}/portal/activate?token=${activationToken}`;

    // 5. Send account invitation email via modular email service
    const emailResult = await sendAccountInvitationEmail({
      facultyName: name,
      facultyEmail: email,
      empId,
      department,
      role,
      activationUrl,
      initiatingAdminId,
    });

    // 6. Write admin audit log
    await supabaseAdmin.from('audit_logs').insert({
      id: `audit-invite-${Date.now()}`,
      timestamp: nowIso,
      performed_by: initiatingAdminId,
      role: 'ADMIN_CHAIRMAN',
      action: 'FACULTY_ACCOUNT_CREATED',
      details: JSON.stringify({
        empId,
        name,
        email,
        department,
        role,
        invitationStatus: emailResult.status,
        provider: emailResult.provider,
        emailLogId: emailResult.logId,
      }),
    });

    return NextResponse.json({
      success: true,
      message: `Faculty account created for ${name} (${empId}). Activation email dispatched.`,
      faculty: {
        empId,
        name,
        email,
        department,
        designation,
        role,
        institutionalFaculty: getInstitutionalFacultyForDepartment(department),
      },
      activationUrl,
      emailResult,
    });
  } catch (err: any) {
    console.error('Account invitation error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create faculty account.' },
      { status: 500 }
    );
  }
}
