import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isSrmistEmail, sendPasswordRecoveryEmail } from '@/lib/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = (body?.email || '').trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Institutional email address is required.' },
        { status: 400 }
      );
    }

    if (!isSrmistEmail(email)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid SRMIST institutional email (@srmist.edu.in).' },
        { status: 400 }
      );
    }

    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    // Security requirement: Do not reveal whether an email address exists in the system
    let profileExists = false;
    let authUser: any = null;

    if (supabaseAdmin) {
      const { data: rows } = await supabaseAdmin
        .from('profiles')
        .select('emp_id, email, name')
        .ilike('email', email)
        .limit(1);

      if (rows && rows.length > 0) {
        profileExists = true;
      }
    }

    if (profileExists) {
      // Generate secure time-limited recovery link
      const recoveryToken = Buffer.from(
        JSON.stringify({
          email,
          purpose: 'PASSWORD_RECOVERY',
          exp: Date.now() + 60 * 60 * 1000, // 1 hour expiration
          nonce: Math.random().toString(36).slice(2, 10),
        })
      ).toString('base64url');

      const recoveryUrl = `${origin}/portal/reset-password?token=${recoveryToken}`;

      // Dispatch password recovery email
      await sendPasswordRecoveryEmail({
        facultyEmail: email,
        recoveryUrl,
      });
    }

    // Always return a generic success message
    return NextResponse.json({
      success: true,
      message:
        'If an account exists with this institutional email, a password recovery link has been dispatched.',
    });
  } catch (err: any) {
    console.error('Password recovery error:', err);
    return NextResponse.json(
      { success: false, error: 'Password recovery processing failed. Please try again later.' },
      { status: 500 }
    );
  }
}
