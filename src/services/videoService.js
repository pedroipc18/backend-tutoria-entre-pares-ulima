import crypto from 'crypto';
import { env } from '../config/env.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { getRoomParticipants } from '../realtime/roomRegistry.js';
import { AppError } from '../utils/AppError.js';
import { MODALITIES, SESSION_STATUS } from '../utils/validators.js';

/**
 * VideoService — Sala de videollamada propia (WebRTC) ligada a cada tutoría remota.
 *
 * Reglas de acceso:
 *  - Solo el tutor y el estudiante de la sesión pueden entrar.
 *  - La sesión debe estar "programada" y ser de modalidad "remota".
 *  - La sala abre N minutos antes del inicio y cierra M minutos después del fin
 *    (hora de Lima, configurable). VIDEO_ALLOW_ANYTIME=true desactiva esta regla para demos.
 */

const FALLBACK_ICE_SERVERS = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
];

function sessionInstant(date, hour) {
  // Las fechas/horas de la BD están en hora local de Lima: se fija el desfase explícitamente
  // para que el cálculo no dependa de la zona horaria del servidor (Render corre en UTC).
  return new Date(`${date}T${hour}:00${env.video.tzOffset}`);
}

export function getRoomWindow(session) {
  const start = sessionInstant(session.date, session.startHour);
  const end = sessionInstant(session.date, session.endHour);
  return {
    opensAt: new Date(start.getTime() - env.video.opensMinutesBefore * 60_000),
    closesAt: new Date(end.getTime() + env.video.closesMinutesAfter * 60_000),
  };
}

/**
 * Evalúa si un usuario puede entrar a la sala de una sesión.
 * Devuelve { canJoin, reason, code, role, opensAt, closesAt }.
 */
export function evaluateRoomAccess(session, userId, now = new Date()) {
  if (!session) {
    return { canJoin: false, code: 'SESSION_NOT_FOUND', reason: 'La sesión no existe.' };
  }

  const role =
    session.tutorId === userId ? 'tutor' : session.studentId === userId ? 'estudiante' : null;
  if (!role) {
    return {
      canJoin: false,
      code: 'NOT_A_PARTICIPANT',
      reason: 'Solo el tutor y el estudiante de esta sesión pueden entrar a la sala.',
    };
  }

  const { opensAt, closesAt } = getRoomWindow(session);
  const base = { role, opensAt: opensAt.toISOString(), closesAt: closesAt.toISOString() };

  if (session.modality !== MODALITIES.REMOTA) {
    return { ...base, canJoin: false, code: 'NOT_REMOTE', reason: 'Esta sesión es presencial.' };
  }
  if (session.status !== SESSION_STATUS.PROGRAMADA) {
    return {
      ...base,
      canJoin: false,
      code: 'NOT_SCHEDULED',
      reason: `La sala solo está disponible para sesiones programadas (estado actual: ${session.status}).`,
    };
  }
  if (!env.video.allowAnytime) {
    if (now < opensAt) {
      return {
        ...base,
        canJoin: false,
        code: 'ROOM_NOT_OPEN_YET',
        reason: `La sala se abre ${env.video.opensMinutesBefore} minutos antes del inicio.`,
      };
    }
    if (now > closesAt) {
      return { ...base, canJoin: false, code: 'ROOM_CLOSED', reason: 'La sala ya se cerró.' };
    }
  }

  return { ...base, canJoin: true, code: 'OK', reason: '' };
}

async function generateIceServers(userId) {
  const { turnKeyId, turnKeyToken, turnTtlSeconds } = env.video;
  if (!turnKeyId || !turnKeyToken) {
    return { iceServers: FALLBACK_ICE_SERVERS, relay: false };
  }

  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${turnKeyId}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${turnKeyToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ttl: turnTtlSeconds,
          // Etiqueta anónima para ver el consumo por usuario en el panel de Cloudflare
          customIdentifier: crypto.createHash('sha256').update(userId).digest('hex').slice(0, 16),
        }),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const iceServers = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers];
    return { iceServers, relay: true };
  } catch (err) {
    console.warn(`[Video] No se pudieron generar credenciales TURN (${err.message}). Solo STUN.`);
    return { iceServers: FALLBACK_ICE_SERVERS, relay: false };
  }
}

export const videoService = {
  /** Consulta liviana para el lobby: quién está ya dentro de la sala. */
  async getPresence(sessionId, userId) {
    const session = await sessionRepository.findPlainById(sessionId);
    if (!session) throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    if (session.tutorId !== userId && session.studentId !== userId) {
      throw new AppError('No tienes acceso a esta sala.', 403, 'FORBIDDEN_ACTION');
    }
    return { participants: getRoomParticipants(session.id).filter((p) => p.userId !== userId) };
  },

  async getRoomAccess(sessionId, userId) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }

    const access = evaluateRoomAccess(session, userId);
    const fullName = (u) => (u ? `${u.firstName} ${u.lastName}`.trim() : '');
    const counterpart = access.role === 'tutor' ? session.student : session.tutor;
    if (access.code === 'NOT_A_PARTICIPANT') {
      throw new AppError(access.reason, 403, 'FORBIDDEN_ACTION');
    }

    const result = {
      ...access,
      session: {
        id: session.id,
        code: session.code,
        courseCode: session.courseCode,
        courseName: session.courseName,
        topic: session.topic,
        date: session.date,
        startHour: session.startHour,
        endHour: session.endHour,
      },
      // Solo el nombre de la otra persona (sin correo ni datos personales adicionales)
      counterpart: counterpart ? { name: fullName(counterpart), photoUrl: counterpart.photoUrl || '' } : null,
      // Quién ya está dentro (para el lobby: "Ariana ya está en la sala")
      participants: getRoomParticipants(session.id).filter((p) => p.userId !== userId),
      iceServers: [],
      relay: false,
      iceTransportPolicy: 'all',
    };

    if (access.canJoin) {
      Object.assign(result, await generateIceServers(userId));
      // Modo privacidad: sin conexiones directas, las IP de los participantes quedan ocultas.
      // Solo es posible si hay TURN disponible; si no, se usa la ruta normal.
      if (env.video.forceRelay && result.relay) result.iceTransportPolicy = 'relay';
    }
    return result;
  },
};
