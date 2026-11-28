import { prisma } from '../config/prisma.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
}

/**
 * CourseRepository — Única capa autorizada a consultar el catálogo de cursos (Course) vía Prisma.
 */
export const courseRepository = {
  async findAll(options = {}) {
    const db = getClient(options);
    return db.course.findMany({
      orderBy: { code: 'asc' },
    });
  },

  async findByCode(code, options = {}) {
    if (!code) return null;
    const db = getClient(options);
    return db.course.findUnique({
      where: { code: code.trim().toUpperCase() },
    });
  },
};
