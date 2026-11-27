import { AppError } from '../utils/AppError.js';

/**
 * roleMiddleware — Protege rutas según el rol autenticado ('estudiante' | 'coordinador').
 */
export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError('Autenticación requerida para acceder a esta ruta.', 401, 'UNAUTHORIZED')
      );
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'No tienes permisos para acceder a este recurso.',
          403,
          'FORBIDDEN_ROLE'
        )
      );
    }

    return next();
  };
}
