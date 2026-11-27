import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { MODALITIES, SESSION_STATUS } from '../utils/validators.js';

export const Session = sequelize.define(
  'Session',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
    },
    studentId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    tutorId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    courseCode: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    courseName: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    topic: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    modality: {
      type: DataTypes.ENUM(MODALITIES.PRESENCIAL, MODALITIES.REMOTA),
      allowNull: false,
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    startHour: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    endHour: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    durationMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 60,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(SESSION_STATUS)),
      allowNull: false,
      defaultValue: SESSION_STATUS.PENDIENTE,
    },
    meetingUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    location: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    proposedSlot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    rejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    cancellationReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    studentAttended: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    tutorAttended: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    workedOn: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '',
    },
    pendingTopics: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '',
    },
    closedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    closureIsDraft: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: 'sessions',
    timestamps: true,
  }
);
