import {
  AvailabilityBlock,
  AvailabilityException,
  TutorCourse,
  TutorProfile,
  User,
} from '../models/index.js';

const FULL_PROFILE_INCLUDES = [
  {
    model: User,
    as: 'user',
    attributes: {
      exclude: ['passwordHash', 'resetToken', 'resetTokenExpiresAt', 'failedLoginAttempts', 'lockedUntil'],
    },
  },
  {
    model: TutorCourse,
    as: 'courses',
  },
  {
    model: AvailabilityBlock,
    as: 'weeklyAvailability',
  },
  {
    model: AvailabilityException,
    as: 'exceptions',
  },
];

/**
 * TutorProfileRepository — Única capa autorizada a consultar TutorProfile,
 * TutorCourse, AvailabilityBlock y AvailabilityException.
 */
export const tutorProfileRepository = {
  async findByUserId(userId, options = {}) {
    return TutorProfile.findOne({
      where: { userId },
      include: FULL_PROFILE_INCLUDES,
      order: [
        [{ model: TutorCourse, as: 'courses' }, 'courseCode', 'ASC'],
        [{ model: AvailabilityException, as: 'exceptions' }, 'date', 'ASC'],
      ],
      ...options,
    });
  },

  async findById(id, options = {}) {
    return TutorProfile.findByPk(id, {
      include: FULL_PROFILE_INCLUDES,
      ...options,
    });
  },

  async findAllWithDetails(options = {}) {
    return TutorProfile.findAll({
      include: FULL_PROFILE_INCLUDES,
      order: [
        ['createdAt', 'ASC'],
        [{ model: TutorCourse, as: 'courses' }, 'courseCode', 'ASC'],
        [{ model: AvailabilityException, as: 'exceptions' }, 'date', 'ASC'],
      ],
      ...options,
    });
  },

  async create(profileData, options = {}) {
    return TutorProfile.create(profileData, options);
  },

  async update(profile, updates, options = {}) {
    return profile.update(updates, options);
  },

  // --- TutorCourse ---
  async findTutorCourse(tutorProfileId, courseCode, options = {}) {
    return TutorCourse.findOne({
      where: { tutorProfileId, courseCode },
      ...options,
    });
  },

  async findCoursesByProfileId(tutorProfileId, options = {}) {
    return TutorCourse.findAll({
      where: { tutorProfileId },
      order: [['courseCode', 'ASC']],
      ...options,
    });
  },

  async createTutorCourse(data, options = {}) {
    return TutorCourse.create(data, options);
  },

  async updateTutorCourse(tutorCourse, updates, options = {}) {
    return tutorCourse.update(updates, options);
  },

  async deleteTutorCourse(tutorProfileId, courseCode, options = {}) {
    return TutorCourse.destroy({
      where: { tutorProfileId, courseCode },
      ...options,
    });
  },

  // --- AvailabilityBlock ---
  async findAvailabilityByProfileId(tutorProfileId, options = {}) {
    return AvailabilityBlock.findAll({
      where: { tutorProfileId },
      order: [
        ['day', 'ASC'],
        ['hour', 'ASC'],
      ],
      ...options,
    });
  },

  async replaceWeeklyAvailability(tutorProfileId, blocks, options = {}) {
    await AvailabilityBlock.destroy({
      where: { tutorProfileId },
      ...options,
    });
    if (!blocks.length) return [];
    return AvailabilityBlock.bulkCreate(blocks, options);
  },

  // --- AvailabilityException ---
  async findExceptionsByProfileId(tutorProfileId, options = {}) {
    return AvailabilityException.findAll({
      where: { tutorProfileId },
      order: [['date', 'ASC']],
      ...options,
    });
  },

  async findExceptionById(exceptionId, tutorProfileId, options = {}) {
    return AvailabilityException.findOne({
      where: { id: exceptionId, tutorProfileId },
      ...options,
    });
  },

  async findDuplicateException(tutorProfileId, date, range, options = {}) {
    return AvailabilityException.findOne({
      where: { tutorProfileId, date, range },
      ...options,
    });
  },

  async createException(data, options = {}) {
    return AvailabilityException.create(data, options);
  },

  async deleteException(exceptionId, tutorProfileId, options = {}) {
    return AvailabilityException.destroy({
      where: { id: exceptionId, tutorProfileId },
      ...options,
    });
  },
};
