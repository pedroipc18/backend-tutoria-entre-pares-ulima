import { Op } from 'sequelize';
import { CoordinatorInvitation } from '../models/index.js';

/**
 * InvitationRepository — Única capa autorizada a consultar CoordinatorInvitation.
 */
export const invitationRepository = {
  async findActiveByCode(code, options = {}) {
    return CoordinatorInvitation.findOne({
      where: {
        code: { [Op.iLike]: code.trim() },
        used: false,
      },
      ...options,
    });
  },

  async markAsUsed(invitation, options = {}) {
    return invitation.update(
      {
        used: true,
        usedAt: new Date(),
      },
      options
    );
  },
};
