import { Course } from '../models/index.js';

/**
 * CourseRepository — Única capa autorizada a consultar el catálogo de cursos (Course).
 */
export const courseRepository = {
  async findAll(options = {}) {
    return Course.findAll({
      order: [['code', 'ASC']],
      ...options,
    });
  },

  async findByCode(code, options = {}) {
    if (!code) return null;
    return Course.findByPk(code.trim().toUpperCase(), options);
  },
};
