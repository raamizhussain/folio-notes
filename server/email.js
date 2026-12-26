// Transactional email helper supporting Resend API (zero extra dependencies)
// Falls back cleanly to server logs when RESEND_API_KEY is not configured.

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getAppUrl(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (!req) return 'http://localhost:5173';
  const proto =
    req.headers['x-forwarded-proto']?.toString().split(',')[0]?.trim() ||
    req.protocol ||
    'http';
  const host =
    req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() ||
    req.headers.host ||
    'localhost:5173';
  return `${proto}://${host}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailLayout({ title, greeting, body, ctaLabel, ctaUrl, footer }) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background:#FAF9F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;color:#1F1E1B;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E1D8;border-radius:16px;padding:32px;">
      <tr>
        <td>
          <div style="font-size:20px;font-weight:600;color:#3A5A4A;margin-bottom:20px;font-family:Georgia,serif;">Folio</div>
          <h1 style="font-size:22px;font-weight:500;margin:0 0 12px;font-family:Georgia,serif;color:#1F1E1B;">${escapeHtml(title)}</h1>
          <p style="font-size:15px;line-height:1.6;color:#4E4B44;margin:0 0 10px;">${escapeHtml(greeting)}</p>
          <p style="font-size:15px;line-height:1.6;color:#4E4B44;margin:0 0 24px;">${escapeHtml(body)}</p>
          <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#3A5A4A;color:#FAF9F6;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">${escapeHtml(ctaLabel)}</a>
          <p style="font-size:12.5px;line-height:1.5;color:#7B766C;margin:24px 0 0;word-break:break-all;">Or copy this link into your browser:<br/><a href="${escapeHtml(ctaUrl)}" style="color:#3A5A4A;">${escapeHtml(ctaUrl)}</a></p>
          <hr style="border:none;border-top:1px solid #EDEAE2;margin:24px 0 16px;"/>
          <p style="font-size:12px;color:#7B766C;margin:0;">${escapeHtml(footer)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || 'Folio Notes <onboarding@resend.dev>';

  if (!apiKey) {
    console.log(`[folio-email:dev] To: ${to} | Subject: ${subject}\n${text}`);
    return { delivered: false, devLogged: true };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`Email delivery failed (${res.status}):`, errText);
    throw new Error('Could not send email right now. Please try again later.');
  }

  return { delivered: true, devLogged: false };
}

export async function sendVerificationEmail({ to, name, verifyUrl }) {
  const subject = 'Verify your email for Folio';
  const text = `Hi ${name},\n\nConfirm your email address for Folio by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours. If you didn't create a Folio account, you can safely ignore this message.`;
  const html = renderEmailLayout({
    title: 'Verify your email',
    greeting: `Hi ${name},`,
    body: 'Please confirm your email address so you can securely recover your account if you ever forget your password.',
    ctaLabel: 'Verify email',
    ctaUrl: verifyUrl,
    footer: 'This link expires in 24 hours. If you did not create a Folio account, you can ignore this email.',
  });
  return sendEmail({ to, subject, html, text });
}

export async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const subject = 'Reset your Folio password';
  const text = `Hi ${name},\n\nSomeone requested a password reset for your Folio account. Choose a new password here:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't ask for this, you can safely ignore this email.`;
  const html = renderEmailLayout({
    title: 'Reset your password',
    greeting: `Hi ${name},`,
    body: 'We received a request to reset the password for your Folio account. Click the button below to choose a new password.',
    ctaLabel: 'Reset password',
    ctaUrl: resetUrl,
    footer: 'This link expires in 1 hour and can only be used once. If you did not request a reset, your password remains unchanged.',
  });
  return sendEmail({ to, subject, html, text });
}
