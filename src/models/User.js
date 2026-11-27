import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { ACCOUNT_STATUS, USER_ROLES } from '../utils/validators.js';

export const User = sequelize.define(
  'User',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    firstName: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    lastName: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(160),
      allowNull: false,
      unique: true,
    },
    passwordHash: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    studentCode: {
      type: DataTypes.STRING(32),
      allowNull: true,
    },
    career: {
      type: DataTypes.STRING(140),
      allowNull: false,
      defaultValue: '',
    },
    cycle: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: '',
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
      defaultValue: '',
    },
    photoUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
    role: {
      type: DataTypes.ENUM(USER_ROLES.ESTUDIANTE, USER_ROLES.COORDINADOR),
      allowNull: false,
      defaultValue: USER_ROLES.ESTUDIANTE,
    },
    isTutor: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    accountStatus: {
      type: DataTypes.ENUM(ACCOUNT_STATUS.ACTIVO, ACCOUNT_STATUS.BLOQUEADO),
      allowNull: false,
      defaultValue: ACCOUNT_STATUS.ACTIVO,
    },
    failedLoginAttempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lockedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    resetToken: {
      type: DataTypes.STRING(128),
      allowNull: true,
    },
    resetTokenExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'users',
    timestamps: true,
  }
);
