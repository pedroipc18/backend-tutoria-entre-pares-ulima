import { prisma } from '../config/prisma.js';

function getClient(options = {}) {
  return options.tx || options.transaction || prisma;
}

/**
 * InvitationRepository — Única capa autorizada a consultar CoordinatorInvitation vía Prisma.
 */
export const invitationRepository = {
  async findActiveByCode(code, options = {}) {
    const db = getClient(options);
    return db.coordinatorInvitation.findFirst({
      where: {
        code: { equals: code.trim(), mode: 'insensitive' },
        used: false,
      },
    });
  },

  async markAsUsed(invitation, options = {}) {
    const db = getClient(options);
    return db.coordinatorInvitation.update({
      where: { id: invitation.id },
      data: {
        used: true,
        usedAt: new Date(),
      },
    });
  },
};
