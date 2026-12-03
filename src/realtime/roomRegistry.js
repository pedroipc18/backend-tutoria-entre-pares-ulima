/**
 * Registro en memoria de quién está conectado a cada sala virtual.
 * Lo comparten la señalización (que lo actualiza) y la API (que lo consulta para el lobby).
 */

// sessionId -> Map<userId, { socketId, userId, name, photoUrl, role, joinedAt }>
export const rooms = new Map();

/** Participantes conectados a la sala, sin datos sensibles (solo nombre, foto y rol). */
export function getRoomParticipants(sessionId) {
  const room = rooms.get(sessionId);
  if (!room) return [];
  return [...room.values()].map(({ userId, name, photoUrl, role }) => ({ userId, name, photoUrl, role }));
}
