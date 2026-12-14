'use strict';

const DEFAULT_FRONTEND_URL = 'https://higea-bay.vercel.app';

function getFrontendBaseUrl() {
  const raw =
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_APP_URL ||
    (process.env.CORS_ORIGIN || '').split(',')[0] ||
    DEFAULT_FRONTEND_URL;
  return String(raw || DEFAULT_FRONTEND_URL).trim().replace(/\/+$/, '');
}

function buildResetEmailHtml({ fullName, resetUrl }) {
  const firstName = String(fullName || 'Usuario').trim().split(/\s+/)[0];
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Recuperación de contraseña · Higea</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:20px;border:1px solid #E2E8F0;overflow:hidden;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#0D9488,#14B8A6);"></td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0D9488;margin-bottom:8px;">
                HIGEA · SEGURIDAD CLÍNICA
              </div>
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0F172A;">
                Recuperación de contraseña
              </h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
                Hola <strong>${firstName}</strong>, recibimos una solicitud verificada para restablecer la contraseña de tu cuenta en <strong>Higea</strong>.
              </p>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
                Haz clic en el siguiente botón para abrir la página segura y crear tu nueva contraseña. Este enlace expira en <strong>30 minutos</strong> y es de un solo uso.
              </p>
              <div style="text-align:center;margin:26px 0;">
                <a href="${resetUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background-color:#0D9488;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;">
                  Restablecer mi contraseña
                </a>
              </div>
              <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
                Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
                <a href="${resetUrl}" style="color:#0D9488;">${resetUrl}</a>
              </p>
              <hr style="border:none;border-top:1px solid #E2E8F0;margin:22px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748B;">
                Si no solicitaste este cambio, puedes ignorar este correo con tranquilidad. Tu contraseña actual permanecerá protegida bajo la Ley N.º 8968.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  const html = buildResetEmailHtml({ fullName, resetUrl });
  const subject = 'Restablece tu contraseña · Higea Clínica';

  // Proveedor principal recomendado en producción (Railway): Resend HTTP API
  if (process.env.RESEND_API_KEY) {
    const from = process.env.EMAIL_FROM || 'Higea Clínica <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error('[Higea Email] Error enviando correo con Resend:', res.status, errBody);
      throw new Error(`No se pudo enviar el correo de recuperación (${res.status}).`);
    }

    return { sent: true, provider: 'resend' };
  }

  // Proveedor alternativo HTTP: Brevo
  if (process.env.BREVO_API_KEY) {
    const senderEmail = process.env.EMAIL_FROM_ADDRESS || 'no-reply@higea.cr';
    const senderName = process.env.EMAIL_FROM_NAME || 'Higea Clínica';
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to, name: fullName || to }],
        subject,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error('[Higea Email] Error enviando correo con Brevo:', res.status, errBody);
      throw new Error(`No se pudo enviar el correo de recuperación (${res.status}).`);
    }

    return { sent: true, provider: 'brevo' };
  }

  console.warn('[Higea Email] RESEND_API_KEY / BREVO_API_KEY no configurada. Enlace generado para', to, '->', resetUrl);
  return { sent: false, provider: 'console_fallback' };
}

module.exports = {
  getFrontendBaseUrl,
  sendPasswordResetEmail,
};
