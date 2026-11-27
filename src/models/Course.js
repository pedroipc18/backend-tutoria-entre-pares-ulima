import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Course = sequelize.define(
  'Course',
  {
    code: {
      type: DataTypes.STRING(20),
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    faculty: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
  },
  {
    tableName: 'courses',
    timestamps: false,
  }
);
