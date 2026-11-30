import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

function isBrevoConfigured() {
  return Boolean(env.email.brevoApiKey && env.email.fromEmail);
}

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

export function getActiveEmailProvider() {
  if (isBrevoConfigured()) return 'brevo';
  if (isSmtpConfigured()) return 'smtp';
  return 'simulated';
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
  }
  return cachedTransporter;
}

function buildHtmlTemplate({ code, purposeText }) {
  return `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 500px; margin: 0 auto; color: #1C1B2E; padding: 24px; border: 1px solid #E2E1EC; border-radius: 12px;">
      <h2 style="color: #3B3596; margin-top: 0;">Tutorías entre Pares · Universidad de Lima</h2>
      <p style="font-size: 14px; line-height: 1.6;">${purposeText}</p>
      <div style="background: #EAE8F7; border-radius: 10px; padding: 18px; text-align: center; margin: 22px 0;">
        <span style="font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #3B3596;">${code}</span>
      </div>
      <p style="font-size: 12px; color: #6E6C82; margin-bottom: 0;">
        Este código vence en 15 minutos. Si no solicitaste este código, puedes ignorar este correo.
      </p>
    </div>
  `;
}

async function sendViaBrevo({ to, subject, code, purposeText }) {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'api-key': env.email.brevoApiKey,
    },
    body: JSON.stringify({
      sender: {
        name: env.email.fromName,
        email: env.email.fromEmail,
      },
      to: [{ email: to }],
      subject,
      htmlContent: buildHtmlTemplate({ code, purposeText }),
      textContent: `${purposeText}\n\nTu código de verificación es: ${code}\n\nEste código vence en 15 minutos.`,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Brevo HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  return { delivered: true, mode: 'brevo' };
}

/**
 * Envía un código de verificación de 6 dígitos al correo real:
 * 1) Brevo HTTPS API (recomendado en Render Free Tier, puerto 443).
 * 2) SMTP con Nodemailer (local o servidor con SMTP habilitado).
 * 3) Modo simulado si no hay proveedor configurado.
 */
export async function sendVerificationEmail({ to, subject, code, purposeText }) {
  if (isBrevoConfigured()) {
    try {
      return await sendViaBrevo({ to, subject, code, purposeText });
    } catch (err) {
      console.warn(`[EMAIL] Error enviando vía Brevo a ${to}: ${err.message}.`);
    }
  }

  const transporter = getTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({
        from: env.smtp.from,
        to,
        subject,
        text: `${purposeText}\n\nTu código de verificación es: ${code}\n\nEste código vence en 15 minutos.`,
        html: buildHtmlTemplate({ code, purposeText }),
      });
      return { delivered: true, mode: 'smtp' };
    } catch (err) {
      console.warn(`[EMAIL] Error enviando vía SMTP a ${to}: ${err.message}.`);
    }
  }

  return { delivered: false, mode: 'simulated' };
}
