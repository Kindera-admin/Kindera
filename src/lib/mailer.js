// Sends email through Resend's HTTP API (https://resend.com). No SDK needed.
//
// Env:
//   RESEND_API_KEY  — from the Resend dashboard. Without it, nothing is sent:
//                     outside production the message is printed to the server
//                     console (so links can be tested locally); in production
//                     it is reported as not sent.
//   EMAIL_FROM      — e.g. "Kindera <no-reply@kindera.co>" (the domain must be verified in Resend).

// False only on the live site with no RESEND_API_KEY: nothing can be sent.
// Outside production, unsent messages are printed to the console instead, so the flows still work.
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY) || process.env.NODE_ENV !== 'production';
}

export async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Kindera <no-reply@kindera.co>';

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n[mailer] RESEND_API_KEY not set — email not sent.\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
      return { sent: false, reason: 'not_configured' };
    }
    console.error('[mailer] RESEND_API_KEY is not set; email not sent.');
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      console.error('[mailer] Resend refused the email:', res.status, await res.text().catch(() => ''));
      return { sent: false, reason: 'provider_error' };
    }
    return { sent: true };
  } catch (error) {
    console.error('[mailer] Could not reach Resend:', error?.message);
    return { sent: false, reason: 'network_error' };
  }
}

// Absolute links in emails. APP_URL is the site's public address, e.g. https://kindera.co.
export function appUrl(path) {
  const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return `${base}${path}`;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A plain, branded email with one button. Returns { html, text }.
export function actionEmail({ greeting, intro, buttonLabel, url, outro }) {
  const text = `${greeting}\n\n${intro}\n\n${buttonLabel}: ${url}\n\n${outro}\n\n— Kindera`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px" cellpadding="0" cellspacing="0">
<tr><td style="font-size:20px;font-weight:bold;color:#0f2a4a;padding-bottom:16px">Kindera</td></tr>
<tr><td style="font-size:15px;line-height:1.6;padding-bottom:8px">${escapeHtml(greeting)}</td></tr>
<tr><td style="font-size:15px;line-height:1.6;padding-bottom:24px">${escapeHtml(intro)}</td></tr>
<tr><td style="padding-bottom:24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#0f2a4a;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:8px">${escapeHtml(buttonLabel)}</a></td></tr>
<tr><td style="font-size:13px;line-height:1.6;color:#6b7280;padding-bottom:8px">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(url)}</span></td></tr>
<tr><td style="font-size:13px;line-height:1.6;color:#6b7280">${escapeHtml(outro)}</td></tr>
</table></td></tr></table></body></html>`;
  return { html, text };
}
