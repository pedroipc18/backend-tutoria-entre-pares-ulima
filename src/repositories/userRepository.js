import { prisma } from '../config/prisma.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
}

/**
 * UserRepository — Única capa autorizada a consultar el modelo User vía Prisma.
 */
export const userRepository = {
  async findById(id, options = {}) {
    const db = getClient(options);
    return db.user.findUnique({
      where: { id },
    });
  },

  async findByEmail(email, options = {}) {
    const db = getClient(options);
    const normalized = email.trim().toLowerCase();
    return db.user.findFirst({
      where: {
        email: { equals: normalized, mode: 'insensitive' },
      },
    });
  },

  async findByIds(ids = [], options = {}) {
    if (!ids.length) return [];
    const db = getClient(options);
    return db.user.findMany({
      where: { id: { in: ids } },
    });
  },

  async findAllWithTutorProfile(options = {}) {
    const db = getClient(options);
    return db.user.findMany({
      include: {
        tutorProfile: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async create(userData, options = {}) {
    const db = getClient(options);
    return db.user.create({
      data: {
        ...userData,
        email: userData.email.trim().toLowerCase(),
      },
    });
  },

  async updateById(id, updates, options = {}) {
    const db = getClient(options);
    const existing = await db.user.findUnique({ where: { id } });
    if (!existing) return null;
    return db.user.update({
      where: { id },
      data: updates,
    });
  },
};
