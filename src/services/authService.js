import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { runTransaction } from '../config/prisma.js';
import { userRepository } from '../repositories/userRepository.js';
import { invitationRepository } from '../repositories/invitationRepository.js';
import { AppError } from '../utils/AppError.js';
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

function sanitizeUser(userInstance) {
  if (!userInstance) return null;
  const plain = typeof userInstance.toJSON === 'function' ? userInstance.toJSON() : userInstance;
  const {
    passwordHash,
    resetToken,
    resetTokenExpiresAt,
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

    return {
      token: signToken(created),
      user: sanitizeUser(created),
      activeMode: 'estudiante',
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

    return {
      token: signToken(created),
      user: sanitizeUser(created),
      activeMode: 'coordinador',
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

    const allowed = {
      firstName,
      lastName,
      phone: updates.phone !== undefined ? updates.phone.trim() : user.phone,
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

    const resetToken = crypto.randomBytes(24).toString('hex');
    const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await userRepository.updateById(user.id, { resetToken, resetTokenExpiresAt });

    return {
      email: user.email,
      sentAt: new Date().toISOString(),
      message: 'Enlace de recuperación generado (envío de correo simulado).',
      // En entorno sin SMTP (alcance del proyecto), devolvemos el token para completar el flujo
      recoveryToken: resetToken,
    };
  },

  async resetPassword({ email, token, newPassword }) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail || !newPassword) {
      throw new AppError('Correo y nueva contraseña son obligatorios.', 400, 'VALIDATION_ERROR');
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

    if (token) {
      const tokenExpired =
        !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt) < new Date();
      if (user.resetToken !== token || tokenExpired) {
        throw new AppError(
          'El enlace de recuperación es inválido o ha expirado.',
          400,
          'INVALID_RESET_TOKEN'
        );
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await userRepository.updateById(user.id, {
      passwordHash,
      resetToken: null,
      resetTokenExpiresAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });

    return { message: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.' };
  },
};
