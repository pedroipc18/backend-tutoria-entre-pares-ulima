import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { runTransaction } from '../config/prisma.js';
import { userRepository } from '../repositories/userRepository.js';
import { invitationRepository } from '../repositories/invitationRepository.js';
import { AppError } from '../utils/AppError.js';
import { sendVerificationEmail } from '../utils/emailSender.js';
import {
  ACCOUNT_STATUS,
  HTTP_URL_REGEX,
  USER_ROLES,
  isValidCoordinatorEmail,
  isValidInstitutionalEmail,
  isValidStudentEmail,
} from '../utils/validators.js';

const BCRYPT_ROUNDS = 10;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const CODE_EXPIRY_MINUTES = 15;

function sanitizeUser(userInstance) {
  if (!userInstance) return null;
  const plain = typeof userInstance.toJSON === 'function' ? userInstance.toJSON() : userInstance;
  const {
    passwordHash,
    resetToken,
    resetTokenExpiresAt,
    emailVerificationCode,
    emailVerificationExpiresAt,
    failedLoginAttempts,
    lockedUntil,
    ...safeUser
  } = plain;
  return safeUser;
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      isTutor: user.isTutor,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function buildUserId(prefix = 'usr') {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * AuthService (HU-1 — Cuenta y acceso)
 * Contiene toda la lógica de negocio y validaciones de servidor sin depender de req/res.
 */
export const authService = {
  async registerStudent(payload) {
    const firstName = payload.firstName?.trim();
    const lastName = payload.lastName?.trim();
    const email = payload.email?.trim().toLowerCase();
    const password = payload.password || '';
    const career = payload.career?.trim();
    const cycle = payload.cycle?.trim();

    if (!firstName || !lastName) {
      throw new AppError('Nombres y apellidos son obligatorios.', 400, 'VALIDATION_ERROR');
    }
    if (!email || !isValidStudentEmail(email)) {
      throw new AppError(
        'El correo institucional del estudiante debe terminar en @aloe.ulima.edu.pe.',
        400,
        'INVALID_INSTITUTIONAL_EMAIL'
      );
    }
    if (!career || !cycle) {
      throw new AppError('Debes indicar tu carrera y ciclo actual.', 400, 'VALIDATION_ERROR');
    }
    if (password.length < 8) {
      throw new AppError(
        'La contraseña debe tener al menos 8 caracteres.',
        400,
        'WEAK_PASSWORD'
      );
    }
    if (payload.photoUrl && !HTTP_URL_REGEX.test(payload.photoUrl.trim())) {
      throw new AppError(
        'La URL de fotografía debe comenzar con http:// o https://.',
        400,
        'INVALID_PHOTO_URL'
      );
    }

    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new AppError(
        'Ya existe una cuenta registrada con este correo institucional.',
        409,
        'EMAIL_ALREADY_REGISTERED'
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const verificationCode = generateSixDigitCode();
    const verificationExpiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);

    let created;
    try {
      created = await userRepository.create({
        id: buildUserId('usr'),
        firstName,
        lastName,
        email,
        passwordHash,
        studentCode:
          payload.studentCode?.trim() || `2026${Math.floor(1000 + Math.random() * 8999)}`,
        career,
        cycle,
        phone: payload.phone?.trim() || '',
        photoUrl: payload.photoUrl?.trim() || '',
        role: USER_ROLES.ESTUDIANTE,
        isTutor: false,
        accountStatus: ACCOUNT_STATUS.ACTIVO,
        emailVerified: false,
        emailVerificationCode: verificationCode,
        emailVerificationExpiresAt: verificationExpiresAt,
      });
    } catch (err) {
      if (err.code === 'P2002') {
        throw new AppError(
          'Ya existe una cuenta registrada con este correo institucional.',
          409,
          'EMAIL_ALREADY_REGISTERED'
        );
      }
      throw err;
    }

    const delivery = await sendVerificationEmail({
      to: created.email,
      subject: 'Código de verificación de cuenta — Tutorías entre Pares ULima',
      code: verificationCode,
      purposeText: `Hola ${created.firstName}, usa este código de 6 dígitos para verificar tu correo institucional y activar tu cuenta:`,
    });

    return {
      requiresVerification: true,
      email: created.email,
      user: sanitizeUser(created),
      activeMode: 'estudiante',
      emailDelivery: delivery.mode,
      ...(delivery.delivered ? {} : { verificationCode }),
      message: delivery.delivered
        ? 'Enviamos un código de 6 dígitos a tu correo institucional.'
        : 'Código de verificación de 6 dígitos generado (envío de correo simulado).',
    };
  },

  async registerCoordinator(payload) {
    const firstName = payload.firstName?.trim();
    const lastName = payload.lastName?.trim();
    const email = payload.email?.trim().toLowerCase();
    const password = payload.password || '';
    const invitationCode = payload.invitationCode?.trim();

    if (!firstName || !lastName) {
      throw new AppError('Nombres y apellidos son obligatorios.', 400, 'VALIDATION_ERROR');
    }
    if (!email || !isValidCoordinatorEmail(email)) {
      throw new AppError(
        'El correo de coordinador debe terminar en @ulima.edu.pe.',
        400,
        'INVALID_COORDINATOR_EMAIL'
      );
    }
    if (!invitationCode) {
      throw new AppError(
        'El código de invitación es obligatorio para registrar un coordinador.',
        400,
        'INVITATION_REQUIRED'
      );
    }
    if (password.length < 8) {
      throw new AppError(
        'La contraseña debe tener al menos 8 caracteres.',
        400,
        'WEAK_PASSWORD'
      );
    }

    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new AppError(
        'Ya existe una cuenta registrada con este correo.',
        409,
        'EMAIL_ALREADY_REGISTERED'
      );
    }

    const verificationCode = generateSixDigitCode();
    const verificationExpiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);

    let created;
    try {
      created = await runTransaction(async (transaction) => {
        const invitation = await invitationRepository.findActiveByCode(invitationCode, {
          transaction,
        });
        if (!invitation) {
          throw new AppError(
            'Código de invitación inválido o ya utilizado. Solicita uno a la Dirección de Bienestar.',
            400,
            'INVALID_INVITATION_CODE'
          );
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const user = await userRepository.create(
          {
            id: buildUserId('coord'),
            firstName,
            lastName,
            email,
            passwordHash,
            studentCode: `COORD-${Math.floor(100 + Math.random() * 899)}`,
            career: 'Dirección de Bienestar Universitario',
            cycle: 'Coordinación',
            phone: payload.phone?.trim() || '',
            photoUrl: '',
            role: USER_ROLES.COORDINADOR,
            isTutor: false,
            accountStatus: ACCOUNT_STATUS.ACTIVO,
            emailVerified: false,
            emailVerificationCode: verificationCode,
            emailVerificationExpiresAt: verificationExpiresAt,
          },
          { transaction }
        );

        await invitationRepository.markAsUsed(invitation, { transaction });
        return user;
      });
    } catch (err) {
      if (err.code === 'P2002') {
        throw new AppError(
          'Ya existe una cuenta registrada con este correo.',
          409,
          'EMAIL_ALREADY_REGISTERED'
        );
      }
      throw err;
    }

    const delivery = await sendVerificationEmail({
      to: created.email,
      subject: 'Código de verificación de cuenta — Coordinación Tutorías ULima',
      code: verificationCode,
      purposeText: `Hola ${created.firstName}, usa este código de 6 dígitos para verificar tu correo institucional de coordinador:`,
    });

    return {
      requiresVerification: true,
      email: created.email,
      user: sanitizeUser(created),
      activeMode: 'coordinador',
      emailDelivery: delivery.mode,
      ...(delivery.delivered ? {} : { verificationCode }),
      message: delivery.delivered
        ? 'Enviamos un código de 6 dígitos a tu correo institucional.'
        : 'Código de verificación de 6 dígitos generado (envío de correo simulado).',
    };
  },

  async verifyEmail({ email, code }) {
    const normalizedEmail = email?.trim().toLowerCase();
    const cleanCode = String(code || '').trim();

    if (!normalizedEmail || !cleanCode) {
      throw new AppError(
        'Ingresa tu correo y el código de verificación de 6 dígitos.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new AppError(
        'El código de verificación debe tener exactamente 6 dígitos numéricos.',
        400,
        'INVALID_VERIFICATION_CODE'
      );
    }

    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError('Cuenta no encontrada.', 404, 'USER_NOT_FOUND');
    }

    const activeMode =
      user.role === USER_ROLES.COORDINADOR ? 'coordinador' : 'estudiante';

    if (user.emailVerified) {
      return {
        token: signToken(user),
        user: sanitizeUser(user),
        activeMode,
        message: 'Tu correo ya estaba verificado.',
      };
    }

    const expired =
      !user.emailVerificationExpiresAt ||
      new Date(user.emailVerificationExpiresAt) < new Date();
    if (expired) {
      throw new AppError(
        'El código de verificación ha expirado. Solicita un nuevo código.',
        400,
        'VERIFICATION_CODE_EXPIRED'
      );
    }

    if (user.emailVerificationCode !== cleanCode) {
      throw new AppError(
        'El código ingresado no es correcto. Verifica los 6 dígitos e inténtalo nuevamente.',
        400,
        'INVALID_VERIFICATION_CODE'
      );
    }

    const updated = await userRepository.updateById(user.id, {
      emailVerified: true,
      emailVerificationCode: null,
      emailVerificationExpiresAt: null,
    });

    return {
      token: signToken(updated),
      user: sanitizeUser(updated),
      activeMode,
      message: 'Correo verificado correctamente. Bienvenido(a) al programa.',
    };
  },

  async resendVerificationCode({ email }) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !isValidInstitutionalEmail(normalizedEmail)) {
      throw new AppError('Ingresa un correo institucional ULima válido.', 400, 'VALIDATION_ERROR');
    }

    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError('No encontramos una cuenta con ese correo.', 404, 'USER_NOT_FOUND');
    }
    if (user.emailVerified) {
      throw new AppError('Esta cuenta ya se encuentra verificada.', 400, 'ALREADY_VERIFIED');
    }

    const verificationCode = generateSixDigitCode();
    const verificationExpiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);

    await userRepository.updateById(user.id, {
      emailVerificationCode: verificationCode,
      emailVerificationExpiresAt: verificationExpiresAt,
    });

    const delivery = await sendVerificationEmail({
      to: user.email,
      subject: 'Nuevo código de verificación — Tutorías entre Pares ULima',
      code: verificationCode,
      purposeText: `Hola ${user.firstName}, aquí tienes tu nuevo código de 6 dígitos para verificar tu cuenta:`,
    });

    return {
      email: user.email,
      emailDelivery: delivery.mode,
      ...(delivery.delivered ? {} : { verificationCode }),
      message: delivery.delivered
        ? 'Nuevo código enviado a tu correo institucional.'
        : 'Nuevo código de 6 dígitos generado (envío de correo simulado).',
    };
  },

  async login({ email, password }) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new AppError(
        'Ingresa tu correo institucional y contraseña.',
        400,
        'CREDENTIALS_REQUIRED'
      );
    }

    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError(
        'Correo o contraseña incorrectos. Verifica tus datos e inténtalo otra vez.',
        401,
        'INVALID_CREDENTIALS'
      );
    }

    if (user.accountStatus === ACCOUNT_STATUS.BLOQUEADO) {
      throw new AppError(
        'Tu cuenta se encuentra bloqueada. Contacta a tutorias@ulima.edu.pe para más información.',
        403,
        'ACCOUNT_BLOCKED'
      );
    }

    if (user.emailVerified === false) {
      throw new AppError(
        'Debes verificar tu correo con el código de 6 dígitos antes de iniciar sesión.',
        403,
        'EMAIL_NOT_VERIFIED'
      );
    }

    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      throw new AppError(
        'Acceso temporalmente bloqueado por múltiples intentos fallidos. Inténtalo en 15 minutos.',
        423,
        'ACCOUNT_LOCKED'
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const remaining = MAX_LOGIN_ATTEMPTS - nextAttempts;

      if (remaining <= 0) {
        await userRepository.updateById(user.id, {
          failedLoginAttempts: 0,
          lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60 * 1000),
        });
        throw new AppError(
          'Has superado el máximo de intentos. Tu acceso fue bloqueado temporalmente por 15 minutos.',
          423,
          'ACCOUNT_LOCKED'
        );
      }

      await userRepository.updateById(user.id, { failedLoginAttempts: nextAttempts });
      throw new AppError(
        `Correo o contraseña incorrectos. Te quedan ${remaining} ${
          remaining === 1 ? 'intento' : 'intentos'
        } antes de bloquear el acceso por 15 minutos.`,
        401,
        'INVALID_CREDENTIALS',
        { remainingAttempts: remaining }
      );
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await userRepository.updateById(user.id, {
        failedLoginAttempts: 0,
        lockedUntil: null,
      });
    }

    const activeMode =
      user.role === USER_ROLES.COORDINADOR ? 'coordinador' : 'estudiante';

    return {
      token: signToken(user),
      user: sanitizeUser(user),
      activeMode,
    };
  },

  async getProfile(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }
    return sanitizeUser(user);
  },

  async updateProfile(userId, updates) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }

    const firstName = updates.firstName !== undefined ? updates.firstName.trim() : user.firstName;
    const lastName = updates.lastName !== undefined ? updates.lastName.trim() : user.lastName;
    const photoUrl = updates.photoUrl !== undefined ? updates.photoUrl.trim() : user.photoUrl;

    if (!firstName || !lastName) {
      throw new AppError('Nombres y apellidos no pueden quedar vacíos.', 400, 'VALIDATION_ERROR');
    }
    if (photoUrl && !HTTP_URL_REGEX.test(photoUrl)) {
      throw new AppError(
        'Ingresa una URL válida que comience con http:// o https://.',
        400,
        'INVALID_PHOTO_URL'
      );
    }

    const phone = updates.phone !== undefined ? String(updates.phone).trim() : user.phone;
    if (phone && !/^(9\d{8}|\d{7})$/.test(phone.replace(/\s+/g, ''))) {
      throw new AppError(
        'Ingresa un celular de 9 dígitos que empiece con 9 o un teléfono fijo de 7 dígitos.',
        400,
        'INVALID_PHONE'
      );
    }

    const allowed = {
      firstName,
      lastName,
      phone,
      photoUrl,
    };

    if (user.role !== USER_ROLES.COORDINADOR) {
      if (updates.career !== undefined) allowed.career = updates.career.trim();
      if (updates.cycle !== undefined) allowed.cycle = updates.cycle.trim();
    }

    const updated = await userRepository.updateById(userId, allowed);
    return sanitizeUser(updated);
  },

  async changePassword(userId, { currentPassword, newPassword }) {
    if (!currentPassword || !newPassword) {
      throw new AppError(
        'Debes indicar tu contraseña actual y la nueva contraseña.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (newPassword.length < 8) {
      throw new AppError(
        'La nueva contraseña debe tener al menos 8 caracteres.',
        400,
        'WEAK_PASSWORD'
      );
    }

    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('La contraseña actual no es correcta.', 400, 'WRONG_CURRENT_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await userRepository.updateById(userId, { passwordHash });
    return { message: 'Contraseña actualizada correctamente.' };
  },

  async requestPasswordRecovery({ email }) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !isValidInstitutionalEmail(normalizedEmail)) {
      throw new AppError(
        'Ingresa un correo institucional ULima válido.',
        400,
        'INVALID_INSTITUTIONAL_EMAIL'
      );
    }

    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError(
        'No encontramos una cuenta asociada a ese correo institucional.',
        404,
        'USER_NOT_FOUND'
      );
    }

    const recoveryCode = generateSixDigitCode();
    const resetTokenExpiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);

    await userRepository.updateById(user.id, {
      resetToken: recoveryCode,
      resetTokenExpiresAt,
    });

    const delivery = await sendVerificationEmail({
      to: user.email,
      subject: 'Código de recuperación de contraseña — Tutorías entre Pares ULima',
      code: recoveryCode,
      purposeText: `Hola ${user.firstName}, usa este código de 6 dígitos para restablecer tu contraseña:`,
    });

    return {
      email: user.email,
      sentAt: new Date().toISOString(),
      emailDelivery: delivery.mode,
      message: delivery.delivered
        ? 'Enviamos un código de recuperación de 6 dígitos a tu correo institucional.'
        : 'Código de recuperación de 6 dígitos generado (envío de correo simulado).',
      ...(delivery.delivered ? {} : { recoveryCode, recoveryToken: recoveryCode }),
    };
  },

  async resetPassword({ email, code, token, newPassword }) {
    const normalizedEmail = email?.trim().toLowerCase();
    const providedCode = String(code || token || '').trim();

    if (!normalizedEmail || !newPassword) {
      throw new AppError('Correo y nueva contraseña son obligatorios.', 400, 'VALIDATION_ERROR');
    }
    if (!providedCode || !/^\d{6}$/.test(providedCode)) {
      throw new AppError(
        'Ingresa el código de verificación de 6 dígitos enviado a tu correo.',
        400,
        'INVALID_RESET_TOKEN'
      );
    }
    if (newPassword.length < 8) {
      throw new AppError(
        'La nueva contraseña debe tener al menos 8 caracteres.',
        400,
        'WEAK_PASSWORD'
      );
    }

    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError('Cuenta no encontrada.', 404, 'USER_NOT_FOUND');
    }

    const tokenExpired =
      !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt) < new Date();
    if (!user.resetToken || tokenExpired) {
      throw new AppError(
        'El código de recuperación ha expirado o no fue solicitado. Solicita uno nuevo.',
        400,
        'RESET_CODE_EXPIRED'
      );
    }
    if (user.resetToken !== providedCode) {
      throw new AppError(
        'El código de verificación no coincide. Revisa los 6 dígitos e inténtalo nuevamente.',
        400,
        'INVALID_RESET_TOKEN'
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await userRepository.updateById(user.id, {
      passwordHash,
      emailVerified: true,
      emailVerificationCode: null,
      emailVerificationExpiresAt: null,
      resetToken: null,
      resetTokenExpiresAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });

    return { message: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.' };
  },
};
