import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const AvailabilityException = sequelize.define(
  'AvailabilityException',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    tutorProfileId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    range: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'todo_el_dia',
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
  },
  {
    tableName: 'availability_exceptions',
    timestamps: true,
  }
);
