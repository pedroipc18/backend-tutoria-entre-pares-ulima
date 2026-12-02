import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/userRepository.js';
import { AppError } from '../utils/AppError.js';
import { ACCOUNT_STATUS } from '../utils/validators.js';

export async function authMiddleware(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError(
        'Debes iniciar sesión para acceder a este recurso.',
        401,
        'AUTH_TOKEN_MISSING'
      );
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError('Token de autenticación vacío.', 401, 'AUTH_TOKEN_MISSING');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw new AppError(
        'Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente.',
        401,
        'AUTH_TOKEN_INVALID'
      );
    }

    const user = await userRepository.findById(payload.sub);
    if (!user) {
      throw new AppError('Usuario asociado al token no encontrado.', 401, 'AUTH_USER_NOT_FOUND');
    }

    if (user.accountStatus === ACCOUNT_STATUS.BLOQUEADO) {
      throw new AppError(
        'Tu cuenta se encuentra bloqueada. Contacta a tutorias@ulima.edu.pe.',
        403,
        'ACCOUNT_BLOCKED'
      );
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      isTutor: user.isTutor,
      firstName: user.firstName,
      lastName: user.lastName,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthMiddleware(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return next();

    const token = header.slice(7).trim();
    if (!token) return next();

    const payload = jwt.verify(token, env.jwtSecret);
    const user = await userRepository.findById(payload.sub);
    if (user && user.accountStatus !== ACCOUNT_STATUS.BLOQUEADO) {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        isTutor: user.isTutor,
        firstName: user.firstName,
        lastName: user.lastName,
      };
    }
  } catch {
  }
  return next();
}
