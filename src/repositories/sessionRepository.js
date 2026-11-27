import { Op } from 'sequelize';
import {
  Review,
  Session,
  SessionHistory,
  SessionMaterial,
  TutorProfile,
  User,
} from '../models/index.js';
import { ACTIVE_BOOKING_STATUSES } from '../utils/validators.js';

const SAFE_USER_ATTRS = [
  'id',
  'firstName',
  'lastName',
  'email',
  'studentCode',
  'career',
  'cycle',
  'phone',
  'photoUrl',
  'role',
  'isTutor',
  'accountStatus',
];

const SESSION_DETAIL_INCLUDES = [
  {
    model: User,
    as: 'student',
    attributes: SAFE_USER_ATTRS,
  },
  {
    model: User,
    as: 'tutor',
    attributes: SAFE_USER_ATTRS,
    include: [
      {
        model: TutorProfile,
        as: 'tutorProfile',
        attributes: ['id', 'campus', 'modality', 'status', 'isActive'],
        required: false,
      },
    ],
  },
  {
    model: SessionMaterial,
    as: 'materials',
  },
  {
    model: SessionHistory,
    as: 'history',
  },
  {
    model: Review,
    as: 'review',
    required: false,
  },
];

/**
 * SessionRepository — Única capa autorizada a consultar Session,
 * SessionHistory y SessionMaterial.
 */
export const sessionRepository = {
  async findById(id, options = {}) {
    return Session.findByPk(id, {
      include: SESSION_DETAIL_INCLUDES,
      order: [
        [{ model: SessionHistory, as: 'history' }, 'timestamp', 'ASC'],
        [{ model: SessionMaterial, as: 'materials' }, 'createdAt', 'DESC'],
      ],
      ...options,
    });
  },

  async findPlainById(id, options = {}) {
    return Session.findByPk(id, options);
  },

  async findAllWithDetails(where = {}, options = {}) {
    return Session.findAll({
      where,
      include: SESSION_DETAIL_INCLUDES,
      order: [
        ['date', 'DESC'],
        ['startHour', 'DESC'],
        [{ model: SessionHistory, as: 'history' }, 'timestamp', 'ASC'],
        [{ model: SessionMaterial, as: 'materials' }, 'createdAt', 'DESC'],
      ],
      ...options,
    });
  },

  async findByTutorId(tutorId, extraWhere = {}, options = {}) {
    return Session.findAll({
      where: { tutorId, ...extraWhere },
      include: SESSION_DETAIL_INCLUDES,
      order: [
        ['date', 'DESC'],
        ['startHour', 'DESC'],
        [{ model: SessionHistory, as: 'history' }, 'timestamp', 'ASC'],
      ],
      ...options,
    });
  },

  async findActiveByDateAndParticipants({ studentId, tutorId, date, excludeSessionId = null }, options = {}) {
    const participantClauses = [];
    if (studentId) {
      participantClauses.push({ studentId });
      // También evita que un estudiante-tutor se solape con una sesión que dicta como tutor
      participantClauses.push({ tutorId: studentId });
    }
    if (tutorId) {
      participantClauses.push({ tutorId });
      participantClauses.push({ studentId: tutorId });
    }

    const where = {
      date,
      status: { [Op.in]: ACTIVE_BOOKING_STATUSES },
      [Op.or]: participantClauses,
    };

    if (excludeSessionId) {
      where.id = { [Op.ne]: excludeSessionId };
    }

    return Session.findAll({
      where,
      include: [
        { model: User, as: 'student', attributes: ['id', 'firstName', 'lastName'] },
        { model: User, as: 'tutor', attributes: ['id', 'firstName', 'lastName'] },
      ],
      ...options,
    });
  },

  async findScheduledByTutorAndDate(tutorId, date, options = {}) {
    return Session.findAll({
      where: {
        tutorId,
        date,
        status: 'programada',
      },
      ...options,
    });
  },

  async countAll(options = {}) {
    return Session.count(options);
  },

  async create(sessionData, options = {}) {
    return Session.create(sessionData, options);
  },

  async update(session, updates, options = {}) {
    return session.update(updates, options);
  },

  // --- SessionHistory ---
  async addHistory(historyData, options = {}) {
    return SessionHistory.create(historyData, options);
  },

  // --- SessionMaterial ---
  async findMaterialsBySessionId(sessionId, options = {}) {
    return SessionMaterial.findAll({
      where: { sessionId },
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  async findMaterialById(materialId, sessionId, options = {}) {
    return SessionMaterial.findOne({
      where: { id: materialId, sessionId },
      ...options,
    });
  },

  async createMaterial(data, options = {}) {
    return SessionMaterial.create(data, options);
  },

  async updateMaterial(material, updates, options = {}) {
    return material.update(updates, options);
  },

  async deleteMaterial(material, options = {}) {
    return material.destroy(options);
  },
};
