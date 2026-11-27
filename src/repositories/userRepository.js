import { Op } from 'sequelize';
import { TutorProfile, User } from '../models/index.js';

/**
 * UserRepository — Única capa autorizada a consultar el modelo User de Sequelize.
 */
export const userRepository = {
  async findById(id, options = {}) {
    return User.findByPk(id, options);
  },

  async findByEmail(email, options = {}) {
    const normalized = email.trim().toLowerCase();
    return User.findOne({
      where: {
        email: { [Op.iLike]: normalized },
      },
      ...options,
    });
  },

  async findByIds(ids = [], options = {}) {
    if (!ids.length) return [];
    return User.findAll({
      where: { id: { [Op.in]: ids } },
      ...options,
    });
  },

  async findAllWithTutorProfile(options = {}) {
    return User.findAll({
      include: [
        {
          model: TutorProfile,
          as: 'tutorProfile',
          required: false,
        },
      ],
      order: [['createdAt', 'DESC']],
      ...options,
    });
  },

  async create(userData, options = {}) {
    return User.create(userData, options);
  },

  async updateById(id, updates, options = {}) {
    const user = await User.findByPk(id, options);
    if (!user) return null;
    return user.update(updates, options);
  },
};
