import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ACTIVE_BOOKING_STATUSES } from '../utils/validators.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
}

function normalizeJsonFields(data) {
  if (!data || !Object.prototype.hasOwnProperty.call(data, 'proposedSlot')) {
    return data;
  }
  return {
    ...data,
    proposedSlot: data.proposedSlot === null ? Prisma.DbNull : data.proposedSlot,
  };
}

const SAFE_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  studentCode: true,
  career: true,
  cycle: true,
  phone: true,
  photoUrl: true,
  role: true,
  isTutor: true,
  accountStatus: true,
};

const SESSION_DETAIL_INCLUDE = {
  student: { select: SAFE_USER_SELECT },
  tutor: {
    select: {
      ...SAFE_USER_SELECT,
      tutorProfile: {
        select: { id: true, campus: true, modality: true, status: true, isActive: true },
      },
    },
  },
  materials: { orderBy: { createdAt: 'desc' } },
  history: { orderBy: { timestamp: 'asc' } },
  review: {
    include: {
      student: { select: { id: true, firstName: true, lastName: true, photoUrl: true } },
      tutor: { select: { id: true, firstName: true, lastName: true, photoUrl: true } },
    },
  },
};

function buildSessionWhere(filters = {}) {
  const where = {};
  if (filters.studentId) where.studentId = filters.studentId;
  if (filters.tutorId) where.tutorId = filters.tutorId;
  if (filters.status) {
    where.status = filters.status;
  } else if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
    where.status = { in: filters.statuses };
  }
  if (filters.courseCode) where.courseCode = filters.courseCode;
  if (filters.dateFrom || filters.dateTo) {
    where.date = {};
    if (filters.dateFrom) where.date.gte = filters.dateFrom;
    if (filters.dateTo) where.date.lte = filters.dateTo;
  }
  return where;
}

/**
 * SessionRepository — Única capa autorizada a consultar Session,
 * SessionHistory y SessionMaterial vía Prisma.
 */
export const sessionRepository = {
  async findById(id, options = {}) {
    const db = getClient(options);
    return db.session.findUnique({
      where: { id },
      include: SESSION_DETAIL_INCLUDE,
    });
  },

  async findPlainById(id, options = {}) {
    const db = getClient(options);
    return db.session.findUnique({
      where: { id },
    });
  },

  async findAllWithDetails(filters = {}, options = {}) {
    const db = getClient(options);
    return db.session.findMany({
      where: buildSessionWhere(filters),
      include: SESSION_DETAIL_INCLUDE,
      orderBy: [{ date: 'desc' }, { startHour: 'desc' }],
    });
  },

  async findByTutorId(tutorId, extraFilters = {}, options = {}) {
    const db = getClient(options);
    return db.session.findMany({
      where: buildSessionWhere({ ...extraFilters, tutorId }),
      include: SESSION_DETAIL_INCLUDE,
      orderBy: [{ date: 'desc' }, { startHour: 'desc' }],
    });
  },

  async findActiveByDateAndParticipants(
    { studentId, tutorId, date, excludeSessionId = null },
    options = {}
  ) {
    const db = getClient(options);
    const participantClauses = [];
    if (studentId) {
      participantClauses.push({ studentId });
      participantClauses.push({ tutorId: studentId });
    }
    if (tutorId) {
      participantClauses.push({ tutorId });
      participantClauses.push({ studentId: tutorId });
    }

    const where = {
      date,
      status: { in: ACTIVE_BOOKING_STATUSES },
      OR: participantClauses,
    };

    if (excludeSessionId) {
      where.id = { not: excludeSessionId };
    }

    return db.session.findMany({
      where,
      include: {
        student: { select: { id: true, firstName: true, lastName: true } },
        tutor: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  },

  async findScheduledByTutorAndDate(tutorId, date, options = {}) {
    const db = getClient(options);
    return db.session.findMany({
      where: {
        tutorId,
        date,
        status: 'programada',
      },
    });
  },

  async countAll(options = {}) {
    const db = getClient(options);
    return db.session.count();
  },

  async findAllCodes(options = {}) {
    const db = getClient(options);
    const rows = await db.session.findMany({
      select: { code: true },
    });
    return rows.map((r) => r.code);
  },

  async create(sessionData, options = {}) {
    const db = getClient(options);
    return db.session.create({
      data: normalizeJsonFields(sessionData),
    });
  },

  async update(session, updates, options = {}) {
    const db = getClient(options);
    return db.session.update({
      where: { id: session.id },
      data: normalizeJsonFields(updates),
    });
  },

  // --- SessionHistory ---
  async addHistory(historyData, options = {}) {
    const db = getClient(options);
    return db.sessionHistory.create({
      data: historyData,
    });
  },

  // --- SessionMaterial ---
  async findMaterialsBySessionId(sessionId, options = {}) {
    const db = getClient(options);
    return db.sessionMaterial.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
    });
  },

  async findMaterialById(materialId, sessionId, options = {}) {
    const db = getClient(options);
    return db.sessionMaterial.findFirst({
      where: { id: materialId, sessionId },
    });
  },

  async createMaterial(data, options = {}) {
    const db = getClient(options);
    return db.sessionMaterial.create({ data });
  },

  async updateMaterial(material, updates, options = {}) {
    const db = getClient(options);
    return db.sessionMaterial.update({
      where: { id: material.id },
      data: updates,
    });
  },

  async deleteMaterial(material, options = {}) {
    const db = getClient(options);
    return db.sessionMaterial.delete({
      where: { id: material.id },
    });
  },
};
