import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isSrmistEmail } from '@/lib/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = (body?.token || '').trim();
    const email = (body?.email || '').trim().toLowerCase();
    const newPassword = (body?.password || '').trim();
    const confirmPassword = (body?.confirmPassword || '').trim();

    if (!newPassword || !confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'New password and password confirmation are required.' },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'Passwords do not match. Please re-enter identical passwords.' },
        { status: 400 }
      );
    }

    // Password strength validation: min 8 characters, at least 1 number, 1 letter
    if (newPassword.length < 8) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 8 characters long.' },
        { status: 400 }
      );
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return NextResponse.json(
        { success: false, error: 'Password must contain both letters and numbers for institutional security.' },
        { status: 400 }
      );
    }

    let targetEmail = email;

    // Verify token if provided
    if (token) {
      try {
        const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf-8'));
        if (decoded.exp && Date.now() > decoded.exp) {
          return NextResponse.json(
            { success: false, error: 'This activation or recovery link has expired. Please request a new one.' },
            { status: 410 }
          );
        }
        if (decoded.email) {
          targetEmail = decoded.email.toLowerCase();
        }
      } catch (e) {
        return NextResponse.json(
          { success: false, error: 'Invalid or corrupted activation link token.' },
          { status: 400 }
        );
      }
    }

    if (!targetEmail || !isSrmistEmail(targetEmail)) {
      return NextResponse.json(
        { success: false, error: 'Valid institutional email is required for password update.' },
        { status: 400 }
      );
    }

    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: 'Database service is not configured on the server.' },
        { status: 503 }
      );
    }

    // 1. Update Supabase Auth user password
    try {
      const { data: userData } = await supabaseAdmin.auth.admin.listUsers();
      const existingUser = userData?.users?.find(
        (u) => u.email?.toLowerCase() === targetEmail
      );

      if (existingUser) {
        await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
          password: newPassword,
          email_confirm: true,
        });
      } else {
        // Create auth user if not exists yet
        await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: newPassword,
          email_confirm: true,
        });
      }
    } catch (authErr) {
      console.warn('Supabase Auth update note:', authErr);
    }

    // 2. Mark profile as activated in database
    const nowIso = new Date().toISOString();
    await supabaseAdmin
      .from('profiles')
      .update({
        appraisal_access_enabled: true,
        updated_at: nowIso,
      })
      .ilike('email', targetEmail);

    // 3. Write audit log
    await supabaseAdmin.from('audit_logs').insert({
      id: `audit-pwd-${Date.now()}`,
      timestamp: nowIso,
      performed_by: targetEmail,
      role: 'TEACHER',
      action: 'PASSWORD_UPDATED',
      details: JSON.stringify({
        email: targetEmail,
        action: 'Account activated or password reset completed successfully.',
      }),
    });

    return NextResponse.json({
      success: true,
      message: 'Your personal password has been successfully established. You can now sign in.',
      email: targetEmail,
    });
  } catch (err: any) {
    console.error('Password reset error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to establish new password.' },
      { status: 500 }
    );
  }
}
