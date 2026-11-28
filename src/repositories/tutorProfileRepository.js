import { prisma } from '../config/prisma.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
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
  createdAt: true,
  updatedAt: true,
};

const FULL_PROFILE_INCLUDE = {
  user: { select: SAFE_USER_SELECT },
  courses: { orderBy: { courseCode: 'asc' } },
  weeklyAvailability: { orderBy: [{ day: 'asc' }, { hour: 'asc' }] },
  exceptions: { orderBy: { date: 'asc' } },
};

/**
 * TutorProfileRepository — Única capa autorizada a consultar TutorProfile,
 * TutorCourse, AvailabilityBlock y AvailabilityException vía Prisma.
 */
export const tutorProfileRepository = {
  async findByUserId(userId, options = {}) {
    const db = getClient(options);
    return db.tutorProfile.findUnique({
      where: { userId },
      include: FULL_PROFILE_INCLUDE,
    });
  },

  async findById(id, options = {}) {
    const db = getClient(options);
    return db.tutorProfile.findUnique({
      where: { id },
      include: FULL_PROFILE_INCLUDE,
    });
  },

  async findAllWithDetails(options = {}) {
    const db = getClient(options);
    return db.tutorProfile.findMany({
      include: FULL_PROFILE_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  },

  async create(profileData, options = {}) {
    const db = getClient(options);
    return db.tutorProfile.create({
      data: profileData,
    });
  },

  async update(profile, updates, options = {}) {
    const db = getClient(options);
    return db.tutorProfile.update({
      where: { id: profile.id },
      data: updates,
    });
  },

  // --- TutorCourse ---
  async findTutorCourse(tutorProfileId, courseCode, options = {}) {
    const db = getClient(options);
    return db.tutorCourse.findUnique({
      where: {
        tutorProfileId_courseCode: {
          tutorProfileId,
          courseCode,
        },
      },
    });
  },

  async findCoursesByProfileId(tutorProfileId, options = {}) {
    const db = getClient(options);
    return db.tutorCourse.findMany({
      where: { tutorProfileId },
      orderBy: { courseCode: 'asc' },
    });
  },

  async createTutorCourse(data, options = {}) {
    const db = getClient(options);
    return db.tutorCourse.create({ data });
  },

  async updateTutorCourse(tutorCourse, updates, options = {}) {
    const db = getClient(options);
    return db.tutorCourse.update({
      where: { id: tutorCourse.id },
      data: updates,
    });
  },

  async deleteTutorCourse(tutorProfileId, courseCode, options = {}) {
    const db = getClient(options);
    const result = await db.tutorCourse.deleteMany({
      where: { tutorProfileId, courseCode },
    });
    return result.count;
  },

  // --- AvailabilityBlock ---
  async findAvailabilityByProfileId(tutorProfileId, options = {}) {
    const db = getClient(options);
    return db.availabilityBlock.findMany({
      where: { tutorProfileId },
      orderBy: [{ day: 'asc' }, { hour: 'asc' }],
    });
  },

  async replaceWeeklyAvailability(tutorProfileId, blocks, options = {}) {
    const db = getClient(options);
    await db.availabilityBlock.deleteMany({
      where: { tutorProfileId },
    });
    if (!blocks.length) return [];
    await db.availabilityBlock.createMany({
      data: blocks,
    });
    return db.availabilityBlock.findMany({
      where: { tutorProfileId },
      orderBy: [{ day: 'asc' }, { hour: 'asc' }],
    });
  },

  // --- AvailabilityException ---
  async findExceptionsByProfileId(tutorProfileId, options = {}) {
    const db = getClient(options);
    return db.availabilityException.findMany({
      where: { tutorProfileId },
      orderBy: { date: 'asc' },
    });
  },

  async findExceptionById(exceptionId, tutorProfileId, options = {}) {
    const db = getClient(options);
    return db.availabilityException.findFirst({
      where: { id: exceptionId, tutorProfileId },
    });
  },

  async findDuplicateException(tutorProfileId, date, range, options = {}) {
    const db = getClient(options);
    return db.availabilityException.findFirst({
      where: { tutorProfileId, date, range },
    });
  },

  async createException(data, options = {}) {
    const db = getClient(options);
    return db.availabilityException.create({ data });
  },

  async deleteException(exceptionId, tutorProfileId, options = {}) {
    const db = getClient(options);
    const result = await db.availabilityException.deleteMany({
      where: { id: exceptionId, tutorProfileId },
    });
    return result.count;
  },
};
