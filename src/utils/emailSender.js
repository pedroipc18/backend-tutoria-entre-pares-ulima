import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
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

/**
 * Envía un código de verificación de 6 dígitos por SMTP si está configurado.
 * Si no hay credenciales SMTP en el entorno (alcance base del curso), opera en
 * modo simulado devolviendo { delivered: false, mode: 'simulated' }.
 */
export async function sendVerificationEmail({ to, subject, code, purposeText }) {
  const transporter = getTransporter();
  if (!transporter) {
    return { delivered: false, mode: 'simulated' };
  }

  try {
    await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text: `${purposeText}\n\nTu código de verificación es: ${code}\n\nEste código vence en 15 minutos.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #1C1B2E;">
          <h2 style="color: #3B3596;">Tutorías entre Pares · Universidad de Lima</h2>
          <p>${purposeText}</p>
          <div style="background: #EAE8F7; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
            <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #3B3596;">${code}</span>
          </div>
          <p style="font-size: 13px; color: #6E6C82;">Este código vence en 15 minutos. Si no realizaste esta solicitud, ignora este mensaje.</p>
        </div>
      `,
    });
    return { delivered: true, mode: 'smtp' };
  } catch (err) {
    console.warn(`[EMAIL] Error enviando correo SMTP a ${to}: ${err.message}. Usando modo simulado.`);
    return { delivered: false, mode: 'simulated' };
  }
}
