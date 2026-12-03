import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { evaluateRoomAccess } from '../services/videoService.js';
import { rooms } from './roomRegistry.js';
import { ACCOUNT_STATUS } from '../utils/validators.js';

/**
 * Servidor de señalización WebRTC (Socket.IO).
 *
 * El audio, video, chat y pizarra viajan directo entre navegadores (P2P, cifrado DTLS-SRTP):
 * este servidor solo presenta a los dos participantes, reenvía las ofertas/respuestas SDP
 * y los candidatos ICE, y registra la asistencia en el historial de la sesión.
 */

const MAX_PARTICIPANTS = 2;
const LEAVE_GRACE_MS = 20_000; // tiempo para reconectar sin registrar una "salida"
const MAX_SDP_LENGTH = 20_000;
const MAX_CANDIDATE_LENGTH = 1_000;
const RATE_LIMIT = { windowMs: 10_000, maxEvents: 300 }; // por conexión
const SDP_TYPES = new Set(['offer', 'answer', 'rollback']);

// `${sessionId}:${userId}` -> { timer, joinedAt } (salidas pendientes de confirmar)
const pendingLeaves = new Map();

const roomName = (sessionId) => `video:${sessionId}`;

function normalizeOrigin(value) {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '*') return trimmed;
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

/**
 * Valida y reconstruye un mensaje de señalización: solo se reenvían los campos esperados
 * de una descripción SDP o de un candidato ICE, con límites de tamaño. Todo lo demás se descarta.
 */
export function sanitizeSignal(data) {
  if (!data || typeof data !== 'object') return null;
  const { description, candidate } = data;

  if (description && typeof description === 'object') {
    const { type, sdp = '' } = description;
    if (!SDP_TYPES.has(type) || typeof sdp !== 'string' || sdp.length > MAX_SDP_LENGTH) return null;
    return { description: { type, sdp } };
  }

  if (candidate && typeof candidate === 'object') {
    const text = candidate.candidate;
    if (typeof text !== 'string' || text.length > MAX_CANDIDATE_LENGTH) return null;
    const clean = { candidate: text };
    if (typeof candidate.sdpMid === 'string' && candidate.sdpMid.length <= 32) clean.sdpMid = candidate.sdpMid;
    if (Number.isInteger(candidate.sdpMLineIndex) && candidate.sdpMLineIndex >= 0 && candidate.sdpMLineIndex < 16) {
      clean.sdpMLineIndex = candidate.sdpMLineIndex;
    }
    if (typeof candidate.usernameFragment === 'string' && candidate.usernameFragment.length <= 256) {
      clean.usernameFragment = candidate.usernameFragment;
    }
    return { candidate: clean };
  }

  return null;
}

async function logHistory(sessionId, actorName, action, note = '') {
  try {
    await sessionRepository.addHistory({
      id: `hist-${crypto.randomUUID().slice(0, 12)}`,
      sessionId,
      action,
      timestamp: new Date(),
      actorName,
      note,
    });
  } catch (err) {
    console.warn(`[Video] No se pudo registrar asistencia: ${err.message}`);
  }
}

function minutesBetween(from, to) {
  return Math.max(1, Math.round((to - from) / 60_000));
}

export function attachVideoSignaling(httpServer) {
  const allowedOrigins = env.corsOrigin.split(',').map(normalizeOrigin).filter(Boolean);

  const io = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: allowedOrigins.includes('*') ? true : allowedOrigins,
      credentials: true,
    },
    // Latidos frecuentes: mantienen viva la conexión y al servicio de Render despierto
    pingInterval: 20_000,
    pingTimeout: 20_000,
    // Ningún mensaje de señalización legítimo supera unos pocos KB
    maxHttpBufferSize: 64 * 1024,
  });

  // Autenticación con el mismo JWT de la API REST
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('AUTH_TOKEN_MISSING'));
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await userRepository.findById(payload.sub);
      if (!user) return next(new Error('AUTH_USER_NOT_FOUND'));
      if (user.accountStatus === ACCOUNT_STATUS.BLOQUEADO) return next(new Error('ACCOUNT_BLOCKED'));
      socket.data.user = {
        id: user.id,
        name: `${user.firstName} ${user.lastName}`.trim(),
        photoUrl: user.photoUrl || '',
      };
      return next();
    } catch {
      return next(new Error('AUTH_TOKEN_INVALID'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    // Límite de tasa: una conexión que inunda el servidor de eventos se cierra
    let windowStart = Date.now();
    let eventCount = 0;
    let limited = false;
    socket.use((_packet, next) => {
      if (limited) return next(new Error('RATE_LIMITED'));
      const now = Date.now();
      if (now - windowStart > RATE_LIMIT.windowMs) {
        windowStart = now;
        eventCount = 0;
      }
      eventCount += 1;
      if (eventCount > RATE_LIMIT.maxEvents) {
        limited = true;
        console.warn(`[Video] Conexión cerrada por exceso de eventos (usuario ${user.id}).`);
        socket.disconnect(true);
        return next(new Error('RATE_LIMITED'));
      }
      return next();
    });

    socket.on('room:join', async ({ sessionId } = {}, ack = () => {}) => {
      try {
        if (typeof sessionId !== 'string' || !sessionId) {
          return ack({ ok: false, code: 'BAD_REQUEST', reason: 'Falta el id de la sesión.' });
        }

        const session = await sessionRepository.findPlainById(sessionId);
        const access = evaluateRoomAccess(session, user.id);
        if (!access.canJoin) {
          return ack({ ok: false, code: access.code, reason: access.reason });
        }

        const room = rooms.get(sessionId) || new Map();

        // Si el mismo usuario entra desde otra pestaña/dispositivo, reemplaza la conexión anterior
        const previous = room.get(user.id);
        if (previous && previous.socketId !== socket.id) {
          const oldSocket = io.sockets.sockets.get(previous.socketId);
          oldSocket?.emit('room:replaced');
          oldSocket?.leave(roomName(sessionId));
          // La pestaña reemplazada ya no puede reenviar señales a esta sala
          if (oldSocket) oldSocket.data.sessionId = null;
          room.delete(user.id);
        }

        if (room.size >= MAX_PARTICIPANTS) {
          return ack({ ok: false, code: 'ROOM_FULL', reason: 'La sala ya tiene dos participantes.' });
        }

        // ¿Vuelve dentro del periodo de gracia? Entonces es una reconexión, no una nueva entrada.
        const leaveKey = `${sessionId}:${user.id}`;
        const pending = pendingLeaves.get(leaveKey);
        let joinedAt = new Date();
        if (pending) {
          clearTimeout(pending.timer);
          pendingLeaves.delete(leaveKey);
          joinedAt = pending.joinedAt;
        } else if (!previous) {
          await logHistory(
            sessionId,
            user.name,
            'Ingresó a la sala virtual',
            `Rol: ${access.role}.`
          );
        } else {
          joinedAt = previous.joinedAt;
        }

        const me = { socketId: socket.id, userId: user.id, name: user.name, photoUrl: user.photoUrl, role: access.role, joinedAt };
        room.set(user.id, me);
        rooms.set(sessionId, room);
        socket.data.sessionId = sessionId;
        socket.join(roomName(sessionId));

        // La sala se cierra sola a la hora límite: nadie puede quedarse conectado fuera de horario
        clearTimeout(socket.data.closeTimer);
        if (!env.video.allowAnytime && access.closesAt) {
          const msLeft = new Date(access.closesAt).getTime() - Date.now();
          socket.data.closeTimer = setTimeout(() => {
            socket.emit('room:closed');
            leave(true);
          }, Math.max(0, msLeft));
        }

        const peers = [...room.values()]
          .filter((p) => p.userId !== user.id)
          .map(({ userId, name, photoUrl, role }) => ({ userId, name, photoUrl, role }));

        socket.to(roomName(sessionId)).emit('peer:joined', {
          userId: user.id,
          name: user.name,
          photoUrl: user.photoUrl,
          role: access.role,
        });

        return ack({
          ok: true,
          self: { userId: user.id, name: user.name, role: access.role },
          peers,
          closesAt: access.closesAt,
        });
      } catch (err) {
        console.error('[Video] Error en room:join:', err);
        return ack({ ok: false, code: 'SERVER_ERROR', reason: 'Error interno al entrar a la sala.' });
      }
    });

    // Reenvío de SDP y candidatos ICE al otro participante
    socket.on('signal', (data) => {
      const sessionId = socket.data.sessionId;
      if (!sessionId) return;
      const clean = sanitizeSignal(data);
      if (!clean) return;
      socket.to(roomName(sessionId)).emit('signal', { from: user.id, ...clean });
    });

    function leave(explicit) {
      clearTimeout(socket.data.closeTimer);
      const sessionId = socket.data.sessionId;
      if (!sessionId) return;
      socket.data.sessionId = null;

      const room = rooms.get(sessionId);
      const entry = room?.get(user.id);
      if (!entry || entry.socketId !== socket.id) return; // ya fue reemplazado por otra conexión

      room.delete(user.id);
      if (room.size === 0) rooms.delete(sessionId);
      socket.leave(roomName(sessionId));
      socket.to(roomName(sessionId)).emit('peer:left', { userId: user.id, explicit });

      const leaveKey = `${sessionId}:${user.id}`;
      const finalize = () => {
        pendingLeaves.delete(leaveKey);
        logHistory(
          sessionId,
          user.name,
          'Salió de la sala virtual',
          `Permaneció ${minutesBetween(entry.joinedAt, new Date())} min en la llamada.`
        );
      };

      if (explicit) {
        finalize();
      } else {
        pendingLeaves.set(leaveKey, {
          joinedAt: entry.joinedAt,
          timer: setTimeout(finalize, LEAVE_GRACE_MS),
        });
      }
    }

    socket.on('room:leave', () => leave(true));
    socket.on('disconnect', () => leave(false));
  });

  console.log('[Video] Señalización WebRTC activa en /socket.io');
  return io;
}
