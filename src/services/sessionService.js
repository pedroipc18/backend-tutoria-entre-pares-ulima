import crypto from 'crypto';
import { runTransaction } from '../config/prisma.js';
import { courseRepository } from '../repositories/courseRepository.js';
import { reviewRepository } from '../repositories/reviewRepository.js';
import { sessionRepository } from '../repositories/sessionRepository.js';
import { tutorProfileRepository } from '../repositories/tutorProfileRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { AppError } from '../utils/AppError.js';
import {
  buildSessionDateTime,
  formatLongDate,
  getDayKeyFromIso,
  getEndHour,
  getMonthShortLabel,
  hoursBetweenDates,
  isHourWithinException,
  isSlotInPast,
  slotsOverlap,
} from '../utils/dateUtils.js';
import { formatSession, isPublishedTutor } from '../utils/formatters.js';
import {
  ACTIVE_BOOKING_STATUSES,
  CLOSED_HISTORY_STATUSES,
  HTTP_URL_REGEX,
  MODALITIES,
  SESSION_MODALITIES,
  SESSION_STATUS,
  USER_ROLES,
  isValidHour,
  isValidIsoDate,
} from '../utils/validators.js';

const CANCELLATION_WINDOW_HOURS = 12;

function buildId(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

async function detectOverlap({
  studentId,
  tutorId,
  date,
  startHour,
  durationMinutes = 60,
  excludeSessionId = null,
  transaction = undefined,
}) {
  const endHour = getEndHour(startHour, durationMinutes);
  const candidates = await sessionRepository.findActiveByDateAndParticipants(
    { studentId, tutorId, date, excludeSessionId },
    { transaction }
  );

  for (const existing of candidates) {
    if (!slotsOverlap(startHour, endHour, existing.startHour, existing.endHour)) {
      continue;
    }

    const involvesStudent =
      existing.studentId === studentId || existing.tutorId === studentId;
    if (involvesStudent) {
      const other = existing.studentId === studentId ? existing.tutor : existing.student;
      const otherName = other ? `${other.firstName} ${other.lastName}` : 'otro participante';
      const statusLabel =
        existing.status === SESSION_STATUS.PROGRAMADA ? 'programada' : 'pendiente';
      return {
        hasConflict: true,
        type: 'student',
        conflictSessionId: existing.id,
        message: `Ya tienes una sesión ${statusLabel} el ${formatLongDate(
          date
        ).toLowerCase()} de ${existing.startHour} a ${existing.endHour} con ${otherName} (${
          existing.courseCode
        }). Elige otro bloque o cancela la sesión anterior.`,
      };
    }

    const involvesTutor = existing.tutorId === tutorId || existing.studentId === tutorId;
    if (involvesTutor) {
      return {
        hasConflict: true,
        type: 'tutor',
        conflictSessionId: existing.id,
        message:
          'Este bloque ya fue reservado para el tutor en otro compromiso activo. Por favor elige otro bloque libre.',
      };
    }
  }

  return { hasConflict: false, type: null, message: '' };
}

/**
 * SessionService (HU-4 Agenda de sesiones + HU-5 Desarrollo y cierre)
 */
export const sessionService = {
  // =========================================================================
  // HU-4: Agenda de sesiones
  // =========================================================================
  async checkOverlap({ studentId, tutorId, date, startHour, durationMinutes = 60, excludeSessionId }) {
    if (!tutorId || !date || !startHour) {
      throw new AppError(
        'Debes indicar tutorId, date y startHour para verificar disponibilidad.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (!isValidIsoDate(date)) {
      throw new AppError('Formato de fecha inválido (usa YYYY-MM-DD).', 400, 'INVALID_DATE');
    }
    if (!isValidHour(startHour)) {
      throw new AppError('Formato de hora inválido (usa HH:MM).', 400, 'INVALID_HOUR');
    }

    return detectOverlap({
      studentId,
      tutorId,
      date,
      startHour,
      durationMinutes,
      excludeSessionId,
    });
  },

  async createSessionRequest(
    studentId,
    { tutorId, courseCode, topic, modality, date, startHour, durationMinutes = 60 }
  ) {
    const cleanTopic = topic?.trim();
    const cleanCourseCode = courseCode?.trim().toUpperCase();
    const cleanModality = modality?.trim().toLowerCase();
    const cleanDate = date?.trim();
    const cleanStartHour = startHour?.trim();
    const duration = Number(durationMinutes) || 60;

    if (!tutorId || !cleanCourseCode || !cleanTopic || !cleanModality || !cleanDate || !cleanStartHour) {
      throw new AppError(
        'Todos los campos obligatorios (tutor, curso, tema, modalidad, fecha y hora) deben completarse.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (studentId === tutorId) {
      throw new AppError(
        'No puedes solicitar una sesión de tutoría contigo mismo.',
        400,
        'SELF_BOOKING_NOT_ALLOWED'
      );
    }
    if (!SESSION_MODALITIES.includes(cleanModality)) {
      throw new AppError(
        'La modalidad de la sesión debe ser "presencial" o "remota".',
        400,
        'INVALID_MODALITY'
      );
    }
    if (!isValidIsoDate(cleanDate)) {
      throw new AppError('Fecha inválida. Usa formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (!isValidHour(cleanStartHour)) {
      throw new AppError('Hora de inicio inválida. Usa formato HH:MM.', 400, 'INVALID_HOUR');
    }
    if (isSlotInPast(cleanDate, cleanStartHour)) {
      throw new AppError(
        'No puedes solicitar una sesión en una fecha u horario que ya pasó.',
        400,
        'PAST_SLOT_NOT_ALLOWED'
      );
    }
    if (![60, 90, 120].includes(duration)) {
      throw new AppError(
        'La duración de la sesión debe ser de 60, 90 o 120 minutos.',
        400,
        'INVALID_DURATION'
      );
    }
    if (cleanTopic.length < 5) {
      throw new AppError(
        'Describe brevemente el tema a trabajar (mínimo 5 caracteres).',
        400,
        'VALIDATION_ERROR'
      );
    }

    const [student, tutorProfile] = await Promise.all([
      userRepository.findById(studentId),
      tutorProfileRepository.findByUserId(tutorId),
    ]);

    if (!student) {
      throw new AppError('Estudiante no encontrado.', 404, 'USER_NOT_FOUND');
    }
    if (!tutorProfile || !tutorProfile.user) {
      throw new AppError('El tutor seleccionado no existe.', 404, 'TUTOR_NOT_FOUND');
    }
    if (!isPublishedTutor(tutorProfile, tutorProfile.user)) {
      throw new AppError(
        'El tutor seleccionado no se encuentra activo o disponible para nuevas reservas.',
        400,
        'TUTOR_UNAVAILABLE'
      );
    }

    // Validar compatibilidad de modalidad
    if (
      tutorProfile.modality !== MODALITIES.AMBAS &&
      tutorProfile.modality !== cleanModality
    ) {
      throw new AppError(
        `Este tutor solo atiende en modalidad ${tutorProfile.modality}.`,
        400,
        'MODALITY_NOT_SUPPORTED'
      );
    }

    // Validar curso dictado por el tutor
    const tutorCourse = (tutorProfile.courses || []).find(
      (c) => c.courseCode === cleanCourseCode
    );
    if (!tutorCourse) {
      throw new AppError(
        `El tutor no dicta el curso ${cleanCourseCode}.`,
        400,
        'COURSE_NOT_TAUGHT_BY_TUTOR'
      );
    }
    const catalogCourse = await courseRepository.findByCode(cleanCourseCode);

    // Validar que no exista una excepción del tutor en esa fecha y hora
    const blockedByException = (tutorProfile.exceptions || []).find(
      (ex) => ex.date === cleanDate && isHourWithinException(cleanStartHour, ex.range)
    );
    if (blockedByException) {
      throw new AppError(
        `El tutor registró una excepción de no disponibilidad el ${formatLongDate(
          cleanDate
        )} (${blockedByException.reason || blockedByException.range}).`,
        409,
        'TUTOR_EXCEPTION_CONFLICT'
      );
    }

    // Validar que el día esté dentro de su disponibilidad semanal (si tiene bloques)
    const dayKey = getDayKeyFromIso(cleanDate);
    if (!dayKey) {
      throw new AppError(
        'No se permiten tutorías los domingos.',
        400,
        'SUNDAY_NOT_ALLOWED'
      );
    }

    // Crear sesión con validación transaccional estricta de solapamiento (409 Conflict)
    const createdId = await runTransaction(async (transaction) => {
      const overlap = await detectOverlap({
        studentId,
        tutorId,
        date: cleanDate,
        startHour: cleanStartHour,
        durationMinutes: duration,
        transaction,
      });

      if (overlap.hasConflict) {
        throw new AppError(overlap.message, 409, 'SESSION_OVERLAP', {
          conflictType: overlap.type,
          conflictSessionId: overlap.conflictSessionId,
        });
      }

      const existingCodes = await sessionRepository.findAllCodes({ transaction });
      const maxNum = existingCodes.reduce((max, c) => {
        const match = String(c).match(/(\d+)$/);
        const n = match ? Number(match[1]) : 0;
        return n > max ? n : max;
      }, 191);
      const code = `TU-2026-${String(maxNum + 1).padStart(4, '0')}`;
      const endHour = getEndHour(cleanStartHour, duration);
      const sessionId = buildId('ses');

      await sessionRepository.create(
        {
          id: sessionId,
          code,
          studentId,
          tutorId,
          courseCode: cleanCourseCode,
          courseName: tutorCourse.courseName || catalogCourse?.name || cleanCourseCode,
          topic: cleanTopic,
          modality: cleanModality,
          date: cleanDate,
          startHour: cleanStartHour,
          endHour,
          durationMinutes: duration,
          status: SESSION_STATUS.PENDIENTE,
          meetingUrl: null,
          location: cleanModality === MODALITIES.PRESENCIAL ? tutorProfile.campus : null,
          proposedSlot: null,
          rejectionReason: null,
          cancellationReason: null,
          studentAttended: null,
          tutorAttended: null,
          workedOn: '',
          pendingTopics: '',
          closedAt: null,
          closureIsDraft: false,
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId,
          action: 'Solicitud enviada',
          timestamp: new Date(),
          actorName: `${student.firstName} ${student.lastName}`,
          note: `Bloque solicitado: ${formatLongDate(cleanDate)} · ${cleanStartHour} a ${endHour}`,
        },
        { transaction }
      );

      return sessionId;
    });

    const [created, tutorReviews] = await Promise.all([
      sessionRepository.findById(createdId),
      reviewRepository.findByTutorId(tutorId),
    ]);

    return formatSession(created, tutorReviews);
  },

  async getMySessions(userId, filters = {}) {
    const {
      viewMode = 'estudiante',
      status = '',
      courseCode = '',
      dateFrom = '',
      dateTo = '',
      page,
      pageSize,
    } = filters;

    const queryFilters = viewMode === 'tutor' ? { tutorId: userId } : { studentId: userId };

    if (status && Object.values(SESSION_STATUS).includes(status)) {
      queryFilters.status = status;
    }
    if (courseCode.trim()) {
      queryFilters.courseCode = courseCode.trim().toUpperCase();
    }
    if (dateFrom) {
      if (!isValidIsoDate(dateFrom)) {
        throw new AppError('dateFrom debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
      }
      queryFilters.dateFrom = dateFrom;
    }
    if (dateTo) {
      if (!isValidIsoDate(dateTo)) {
        throw new AppError('dateTo debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
      }
      queryFilters.dateTo = dateTo;
    }

    const [sessions, allReviews] = await Promise.all([
      sessionRepository.findAllWithDetails(queryFilters),
      reviewRepository.findAll(),
    ]);

    const formatted = sessions.map((s) =>
      formatSession(
        s,
        allReviews.filter((r) => r.tutorId === s.tutorId)
      )
    );

    if (page || pageSize) {
      const p = Math.max(1, Number(page) || 1);
      const ps = Math.min(50, Math.max(1, Number(pageSize) || 10));
      const total = formatted.length;
      const start = (p - 1) * ps;
      return {
        items: formatted.slice(start, start + ps),
        total,
        page: p,
        pageSize: ps,
        totalPages: Math.max(1, Math.ceil(total / ps)),
      };
    }

    return {
      items: formatted,
      total: formatted.length,
    };
  },

  async getTutorRequests(tutorId) {
    const [sessions, tutorProfile, tutorReviews] = await Promise.all([
      sessionRepository.findByTutorId(tutorId),
      tutorProfileRepository.findByUserId(tutorId),
      reviewRepository.findByTutorId(tutorId),
    ]);

    const allSessions = sessions.map((s) => formatSession(s, tutorReviews));
    const pending = allSessions
      .filter(
        (s) =>
          s.status === SESSION_STATUS.PENDIENTE ||
          s.status === SESSION_STATUS.HORARIO_PROPUESTO
      )
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    const acceptedCount = allSessions.filter((s) =>
      [SESSION_STATUS.PROGRAMADA, SESSION_STATUS.REALIZADA].includes(s.status)
    ).length;
    const rejectedCount = allSessions.filter((s) => s.status === SESSION_STATUS.RECHAZADA).length;

    return {
      pending,
      counts: {
        pending: pending.length,
        accepted: acceptedCount,
        rejected: rejectedCount,
      },
      tutorProfile: tutorProfile || null,
      allSessions,
    };
  },

  async acceptRequest(sessionId, tutorId) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Solicitud de sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede aceptar esta solicitud.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (ses.status !== SESSION_STATUS.PENDIENTE) {
      throw new AppError(
        `No se puede aceptar una sesión en estado "${ses.status}". Solo solicitudes pendientes pueden aceptarse.`,
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    const tutor = await userRepository.findById(tutorId);

    await runTransaction(async (transaction) => {
      const overlap = await detectOverlap({
        studentId: ses.studentId,
        tutorId: ses.tutorId,
        date: ses.date,
        startHour: ses.startHour,
        durationMinutes: ses.durationMinutes,
        excludeSessionId: ses.id,
        transaction,
      });

      if (overlap.hasConflict) {
        throw new AppError(overlap.message, 409, 'SESSION_OVERLAP', {
          conflictType: overlap.type,
        });
      }

      const meetingUrl =
        ses.modality === MODALITIES.REMOTA && !ses.meetingUrl
          ? `https://meet.ulima.edu.pe/${ses.code.toLowerCase()}`
          : ses.meetingUrl;

      await sessionRepository.update(
        ses,
        {
          status: SESSION_STATUS.PROGRAMADA,
          meetingUrl,
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId: ses.id,
          action: 'Solicitud aceptada',
          timestamp: new Date(),
          actorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor',
          note: 'Sesión confirmada y agregada a la agenda.',
        },
        { transaction }
      );
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async rejectRequest(sessionId, tutorId, { reason }) {
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 5) {
      throw new AppError(
        'Debes indicar un motivo para el rechazo (mínimo 5 caracteres).',
        400,
        'REJECTION_REASON_REQUIRED'
      );
    }

    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Solicitud de sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede rechazar esta solicitud.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (
      ![SESSION_STATUS.PENDIENTE, SESSION_STATUS.HORARIO_PROPUESTO].includes(ses.status)
    ) {
      throw new AppError(
        `No se puede rechazar una sesión en estado "${ses.status}".`,
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    const tutor = await userRepository.findById(tutorId);

    await runTransaction(async (transaction) => {
      await sessionRepository.update(
        ses,
        {
          status: SESSION_STATUS.RECHAZADA,
          rejectionReason: cleanReason,
          proposedSlot: null,
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId: ses.id,
          action: 'Solicitud rechazada',
          timestamp: new Date(),
          actorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor',
          note: cleanReason,
        },
        { transaction }
      );
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async proposeAlternative(sessionId, tutorId, { date, startHour, durationMinutes, note = '' }) {
    const cleanDate = date?.trim();
    const cleanStartHour = startHour?.trim();

    if (!cleanDate || !isValidIsoDate(cleanDate)) {
      throw new AppError('Indica una fecha propuesta válida (YYYY-MM-DD).', 400, 'INVALID_DATE');
    }
    if (!cleanStartHour || !isValidHour(cleanStartHour)) {
      throw new AppError('Indica una hora propuesta válida (HH:MM).', 400, 'INVALID_HOUR');
    }
    if (isSlotInPast(cleanDate, cleanStartHour)) {
      throw new AppError(
        'No puedes proponer un horario alternativo en una fecha u hora que ya pasó.',
        400,
        'PAST_SLOT_NOT_ALLOWED'
      );
    }

    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Solicitud de sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede proponer un horario alternativo.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (ses.status !== SESSION_STATUS.PENDIENTE) {
      throw new AppError(
        'Solo se puede proponer un horario alternativo a una solicitud pendiente.',
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    const duration = Number(durationMinutes) || ses.durationMinutes || 60;
    const endHour = getEndHour(cleanStartHour, duration);
    const tutor = await userRepository.findById(tutorId);

    await runTransaction(async (transaction) => {
      const overlap = await detectOverlap({
        studentId: ses.studentId,
        tutorId,
        date: cleanDate,
        startHour: cleanStartHour,
        durationMinutes: duration,
        excludeSessionId: ses.id,
        transaction,
      });

      if (overlap.hasConflict) {
        throw new AppError(overlap.message, 409, 'SESSION_OVERLAP', {
          conflictType: overlap.type,
        });
      }

      await sessionRepository.update(
        ses,
        {
          status: SESSION_STATUS.HORARIO_PROPUESTO,
          proposedSlot: {
            date: cleanDate,
            startHour: cleanStartHour,
            endHour,
            note: String(note || '').trim(),
          },
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId: ses.id,
          action: 'Horario alternativo propuesto',
          timestamp: new Date(),
          actorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor',
          note: `Propuesto: ${formatLongDate(cleanDate)} · ${cleanStartHour} a ${endHour}${
            note?.trim() ? ` (${note.trim()})` : ''
          }`,
        },
        { transaction }
      );
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async respondToProposedSlot(sessionId, studentId, { accept }) {
    if (typeof accept !== 'boolean') {
      throw new AppError(
        'Debes indicar explícitamente si aceptas (true) o rechazas (false) la propuesta.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.studentId !== studentId) {
      throw new AppError(
        'Solo el estudiante solicitante puede responder a la propuesta de horario.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (ses.status !== SESSION_STATUS.HORARIO_PROPUESTO || !ses.proposedSlot) {
      throw new AppError(
        'No hay una propuesta de horario activa para esta sesión.',
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    const student = await userRepository.findById(studentId);
    const actorName = student ? `${student.firstName} ${student.lastName}` : 'Estudiante';

    await runTransaction(async (transaction) => {
      if (accept) {
        const { date, startHour, endHour } = ses.proposedSlot;
        const overlap = await detectOverlap({
          studentId: ses.studentId,
          tutorId: ses.tutorId,
          date,
          startHour,
          durationMinutes: ses.durationMinutes,
          excludeSessionId: ses.id,
          transaction,
        });

        if (overlap.hasConflict) {
          throw new AppError(overlap.message, 409, 'SESSION_OVERLAP', {
            conflictType: overlap.type,
          });
        }

        const meetingUrl =
          ses.modality === MODALITIES.REMOTA && !ses.meetingUrl
            ? `https://meet.ulima.edu.pe/${ses.code.toLowerCase()}`
            : ses.meetingUrl;

        await sessionRepository.update(
          ses,
          {
            date,
            startHour,
            endHour,
            proposedSlot: null,
            status: SESSION_STATUS.PROGRAMADA,
            meetingUrl,
          },
          { transaction }
        );

        await sessionRepository.addHistory(
          {
            id: buildId('hist'),
            sessionId: ses.id,
            action: 'Propuesta aceptada',
            timestamp: new Date(),
            actorName,
            note: `Confirmado para ${formatLongDate(date)} · ${startHour} a ${endHour}`,
          },
          { transaction }
        );
      } else {
        const cancelReason = 'El estudiante rechazó el horario alternativo propuesto.';
        await sessionRepository.update(
          ses,
          {
            status: SESSION_STATUS.CANCELADA,
            proposedSlot: null,
            cancellationReason: cancelReason,
          },
          { transaction }
        );

        await sessionRepository.addHistory(
          {
            id: buildId('hist'),
            sessionId: ses.id,
            action: 'Propuesta rechazada',
            timestamp: new Date(),
            actorName,
            note: cancelReason,
          },
          { transaction }
        );
      }
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(ses.tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async cancelSession(sessionId, actorId, actorRole, { reason = '' } = {}) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }

    const isParticipant = ses.studentId === actorId || ses.tutorId === actorId;
    const isCoordinator = actorRole === USER_ROLES.COORDINADOR;
    if (!isParticipant && !isCoordinator) {
      throw new AppError('No tienes permisos para cancelar esta sesión.', 403, 'FORBIDDEN_ACTION');
    }

    if (!ACTIVE_BOOKING_STATUSES.includes(ses.status)) {
      throw new AppError(
        `No se puede cancelar una sesión en estado "${ses.status}". Solo sesiones pendientes, propuestas o programadas pueden cancelarse.`,
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    // Validar ventana permitida de cancelación (12 horas antes para sesiones programadas)
    if (ses.status === SESSION_STATUS.PROGRAMADA && !isCoordinator) {
      const sessionStart = buildSessionDateTime(ses.date, ses.startHour);
      const now = new Date();
      const hoursUntil = hoursBetweenDates(now, sessionStart);
      if (hoursUntil > 0 && hoursUntil < CANCELLATION_WINDOW_HOURS) {
        throw new AppError(
          `No es posible cancelar con menos de ${CANCELLATION_WINDOW_HOURS} horas de anticipación al inicio de la sesión.`,
          400,
          'CANCELLATION_WINDOW_EXCEEDED'
        );
      }
    }

    const actor = await userRepository.findById(actorId);
    const cleanReason =
      String(reason || '').trim() || 'Cancelada dentro de la ventana permitida.';

    await runTransaction(async (transaction) => {
      await sessionRepository.update(
        ses,
        {
          status: SESSION_STATUS.CANCELADA,
          proposedSlot: null,
          cancellationReason: cleanReason,
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId: ses.id,
          action: 'Sesión cancelada',
          timestamp: new Date(),
          actorName: actor ? `${actor.firstName} ${actor.lastName}` : 'Usuario',
          note: cleanReason,
        },
        { transaction }
      );
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(ses.tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async getSessionDetail(sessionId, actorId, actorRole) {
    const ses = await sessionRepository.findById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }

    const isParticipant = ses.studentId === actorId || ses.tutorId === actorId;
    const isCoordinator = actorRole === USER_ROLES.COORDINADOR;
    if (!isParticipant && !isCoordinator) {
      throw new AppError(
        'No tienes permisos para ver el detalle de esta sesión.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const tutorReviews = await reviewRepository.findByTutorId(ses.tutorId);
    return formatSession(ses, tutorReviews);
  },

  // =========================================================================
  // HU-5: Desarrollo, cierre, materiales e historial/resumen de horas
  // =========================================================================
  async saveClosureDraft(
    sessionId,
    tutorId,
    { studentAttended, tutorAttended, durationMinutes, workedOn = '', pendingTopics = '' }
  ) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede registrar notas de cierre.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (ses.status !== SESSION_STATUS.PROGRAMADA) {
      throw new AppError(
        'Solo puedes guardar borrador de cierre en una sesión programada.',
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    const nextDuration = Number(durationMinutes) || ses.durationMinutes || 60;
    await sessionRepository.update(ses, {
      studentAttended:
        studentAttended === undefined || studentAttended === null ? null : Boolean(studentAttended),
      tutorAttended:
        tutorAttended === undefined || tutorAttended === null ? null : Boolean(tutorAttended),
      durationMinutes: nextDuration,
      workedOn: String(workedOn || ''),
      pendingTopics: String(pendingTopics || ''),
      closureIsDraft: true,
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  async closeSession(
    sessionId,
    tutorId,
    { studentAttended, tutorAttended, durationMinutes, workedOn = '', pendingTopics = '' }
  ) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede cerrar esta sesión.',
        403,
        'FORBIDDEN_ACTION'
      );
    }
    if (ses.status !== SESSION_STATUS.PROGRAMADA) {
      throw new AppError(
        `Transición de estado inválida: solo se pueden cerrar sesiones en estado "programada" (estado actual: "${ses.status}").`,
        400,
        'INVALID_STATE_TRANSITION'
      );
    }

    if (typeof studentAttended !== 'boolean' || typeof tutorAttended !== 'boolean') {
      throw new AppError(
        'Debes registrar la asistencia tanto del estudiante (studentAttended) como del tutor (tutorAttended).',
        400,
        'ATTENDANCE_REQUIRED'
      );
    }

    const nextStatus =
      studentAttended && tutorAttended
        ? SESSION_STATUS.REALIZADA
        : SESSION_STATUS.NO_ASISTIO;

    const cleanWorkedOn = String(workedOn || '').trim();
    const cleanPendingTopics = String(pendingTopics || '').trim();

    if (nextStatus === SESSION_STATUS.REALIZADA && cleanWorkedOn.length < 10) {
      throw new AppError(
        'Para cerrar la sesión como realizada debes registrar un resumen de lo trabajado (mínimo 10 caracteres).',
        400,
        'WORKED_ON_REQUIRED'
      );
    }

    const nextDuration = Number(durationMinutes) || ses.durationMinutes || 60;
    if (nextDuration < 15 || nextDuration > 240) {
      throw new AppError(
        'La duración registrada debe estar entre 15 y 240 minutos.',
        400,
        'INVALID_DURATION'
      );
    }

    const tutor = await userRepository.findById(tutorId);
    const now = new Date();

    await runTransaction(async (transaction) => {
      await sessionRepository.update(
        ses,
        {
          status: nextStatus,
          studentAttended,
          tutorAttended,
          durationMinutes: nextDuration,
          endHour: getEndHour(ses.startHour, nextDuration),
          workedOn: nextStatus === SESSION_STATUS.REALIZADA ? cleanWorkedOn : '',
          pendingTopics: nextStatus === SESSION_STATUS.REALIZADA ? cleanPendingTopics : '',
          closedAt: now,
          closureIsDraft: false,
        },
        { transaction }
      );

      await sessionRepository.addHistory(
        {
          id: buildId('hist'),
          sessionId: ses.id,
          action:
            nextStatus === SESSION_STATUS.REALIZADA
              ? 'Sesión cerrada como realizada'
              : 'Sesión cerrada como no asistió',
          timestamp: now,
          actorName: tutor ? `${tutor.firstName} ${tutor.lastName}` : 'Tutor',
          note:
            nextStatus === SESSION_STATUS.REALIZADA
              ? `Duración real: ${nextDuration} min. Asistencia confirmada.`
              : !studentAttended
              ? 'El estudiante no asistió a la sesión.'
              : 'El tutor registró inasistencia.',
        },
        { transaction }
      );
    });

    const [updated, tutorReviews] = await Promise.all([
      sessionRepository.findById(sessionId),
      reviewRepository.findByTutorId(tutorId),
    ]);
    return formatSession(updated, tutorReviews);
  },

  // --- Materiales compartidos (solo URLs) ---
  async listMaterials(sessionId, actorId, actorRole) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }

    const isParticipant = ses.studentId === actorId || ses.tutorId === actorId;
    if (!isParticipant && actorRole !== USER_ROLES.COORDINADOR) {
      throw new AppError('No tienes permisos para ver los materiales de esta sesión.', 403, 'FORBIDDEN_ACTION');
    }

    const materials = await sessionRepository.findMaterialsBySessionId(sessionId);
    return materials;
  },

  async addMaterial(sessionId, tutorId, { title, description = '', url }) {
    const cleanTitle = title?.trim();
    const cleanUrl = url?.trim();
    if (!cleanTitle) {
      throw new AppError('Ingresa un título para el material compartido.', 400, 'VALIDATION_ERROR');
    }
    if (!cleanUrl || !HTTP_URL_REGEX.test(cleanUrl)) {
      throw new AppError(
        'Solo se admiten enlaces web válidos que comiencen con http:// o https://.',
        400,
        'INVALID_MATERIAL_URL'
      );
    }

    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede agregar material a la sesión.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const created = await sessionRepository.createMaterial({
      id: buildId('mat'),
      sessionId,
      title: cleanTitle,
      description: String(description || '').trim(),
      url: cleanUrl,
    });

    const materials = await sessionRepository.findMaterialsBySessionId(sessionId);
    return {
      material: created,
      materials,
    };
  },

  async updateMaterial(sessionId, materialId, tutorId, { title, description = '', url }) {
    const cleanTitle = title?.trim();
    const cleanUrl = url?.trim();
    if (!cleanTitle) {
      throw new AppError('Ingresa un título para el material compartido.', 400, 'VALIDATION_ERROR');
    }
    if (!cleanUrl || !HTTP_URL_REGEX.test(cleanUrl)) {
      throw new AppError(
        'Solo se admiten enlaces web válidos que comiencen con http:// o https://.',
        400,
        'INVALID_MATERIAL_URL'
      );
    }

    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede editar el material de la sesión.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const material = await sessionRepository.findMaterialById(materialId, sessionId);
    if (!material) {
      throw new AppError('Material compartido no encontrado.', 404, 'MATERIAL_NOT_FOUND');
    }

    const updated = await sessionRepository.updateMaterial(material, {
      title: cleanTitle,
      description: String(description || '').trim(),
      url: cleanUrl,
    });

    const materials = await sessionRepository.findMaterialsBySessionId(sessionId);
    return {
      material: updated,
      materials,
    };
  },

  async deleteMaterial(sessionId, materialId, tutorId) {
    const ses = await sessionRepository.findPlainById(sessionId);
    if (!ses) {
      throw new AppError('Sesión no encontrada.', 404, 'SESSION_NOT_FOUND');
    }
    if (ses.tutorId !== tutorId) {
      throw new AppError(
        'Solo el tutor asignado puede eliminar material de la sesión.',
        403,
        'FORBIDDEN_ACTION'
      );
    }

    const material = await sessionRepository.findMaterialById(materialId, sessionId);
    if (!material) {
      throw new AppError('Material compartido no encontrado.', 404, 'MATERIAL_NOT_FOUND');
    }

    await sessionRepository.deleteMaterial(material);
    const materials = await sessionRepository.findMaterialsBySessionId(sessionId);
    return {
      deletedId: materialId,
      materials,
    };
  },

  // --- Historial filtrable ---
  async getSessionHistory(userId, filters = {}) {
    const {
      viewMode = 'estudiante',
      status = '',
      courseCode = '',
      dateFrom = '',
      dateTo = '',
    } = filters;

    const queryFilters = viewMode === 'tutor' ? { tutorId: userId } : { studentId: userId };

    if (status) {
      if (!CLOSED_HISTORY_STATUSES.includes(status)) {
        throw new AppError(
          `Estado de historial inválido. Usa uno de: ${CLOSED_HISTORY_STATUSES.join(', ')}.`,
          400,
          'INVALID_STATUS'
        );
      }
      queryFilters.status = status;
    } else {
      queryFilters.statuses = CLOSED_HISTORY_STATUSES;
    }

    if (courseCode.trim()) {
      queryFilters.courseCode = courseCode.trim().toUpperCase();
    }
    if (dateFrom) queryFilters.dateFrom = dateFrom;
    if (dateTo) queryFilters.dateTo = dateTo;

    const [sessions, allReviews] = await Promise.all([
      sessionRepository.findAllWithDetails(queryFilters),
      reviewRepository.findAll(),
    ]);

    const items = sessions.map((s) =>
      formatSession(
        s,
        allReviews.filter((r) => r.tutorId === s.tutorId)
      )
    );

    return { items, total: items.length };
  },

  // --- Resumen de horas acumuladas por tutor y por curso ---
  async getTutorHoursSummary(tutorId, { dateFrom = '2026-05-01', dateTo = '2026-12-31' } = {}) {
    if (dateFrom && !isValidIsoDate(dateFrom)) {
      throw new AppError('dateFrom debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (dateTo && !isValidIsoDate(dateTo)) {
      throw new AppError('dateTo debe tener formato YYYY-MM-DD.', 400, 'INVALID_DATE');
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new AppError('dateFrom no puede ser posterior a dateTo.', 400, 'INVALID_DATE_RANGE');
    }

    const queryFilters = {
      tutorId,
      status: SESSION_STATUS.REALIZADA,
    };
    if (dateFrom) queryFilters.dateFrom = dateFrom;
    if (dateTo) queryFilters.dateTo = dateTo;

    const closedInPeriod = await sessionRepository.findAllWithDetails(queryFilters);

    const totalMinutes = closedInPeriod.reduce((acc, s) => acc + (s.durationMinutes || 60), 0);
    const totalHours = Number((totalMinutes / 60).toFixed(1));

    const byCourseMap = new Map();
    closedInPeriod.forEach((s) => {
      const prev = byCourseMap.get(s.courseCode) || {
        courseCode: s.courseCode,
        courseName: s.courseName,
        sessions: 0,
        minutes: 0,
      };
      prev.sessions += 1;
      prev.minutes += s.durationMinutes || 60;
      byCourseMap.set(s.courseCode, prev);
    });

    const byCourse = Array.from(byCourseMap.values())
      .map((item) => ({
        ...item,
        hours: Number((item.minutes / 60).toFixed(1)),
      }))
      .sort((a, b) => b.hours - a.hours);

    const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
    closedInPeriod.forEach((s) => {
      const ym = s.date.slice(0, 7);
      if (!months.includes(ym)) months.push(ym);
    });
    months.sort();

    const monthlySeries = months.map((ym) => {
      const matching = closedInPeriod.filter((s) => s.date.startsWith(ym));
      return {
        monthKey: ym,
        month: getMonthShortLabel(ym),
        sesiones: matching.length,
        horas: Number(
          (matching.reduce((acc, s) => acc + (s.durationMinutes || 60), 0) / 60).toFixed(1)
        ),
      };
    });

    return {
      dateFrom,
      dateTo,
      totalHours,
      totalClosedSessions: closedInPeriod.length,
      byCourse,
      monthlySeries,
    };
  },
};
