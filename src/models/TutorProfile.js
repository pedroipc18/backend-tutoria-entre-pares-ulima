import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { MODALITIES, TUTOR_STATUS } from '../utils/validators.js';

export const TutorProfile = sequelize.define(
  'TutorProfile',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    userId: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    bio: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '',
    },
    modality: {
      type: DataTypes.ENUM(MODALITIES.PRESENCIAL, MODALITIES.REMOTA, MODALITIES.AMBAS),
      allowNull: false,
      defaultValue: MODALITIES.REMOTA,
    },
    campus: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: 'Solo atención remota',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    status: {
      type: DataTypes.ENUM(
        TUTOR_STATUS.ACTIVO,
        TUTOR_STATUS.EN_REVISION,
        TUTOR_STATUS.SUSPENDIDO
      ),
      allowNull: false,
      defaultValue: TUTOR_STATUS.ACTIVO,
    },
    suspensionReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    suspensionNote: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    suspendedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    publishedAt: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
  },
  {
    tableName: 'tutor_profiles',
    timestamps: true,
  }
);
