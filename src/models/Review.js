import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Review = sequelize.define(
  'Review',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    sessionId: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    tutorId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    studentId: {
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
    overallRating: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, max: 5 },
    },
    clarity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, max: 5 },
    },
    punctuality: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, max: 5 },
    },
    mastery: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1, max: 5 },
    },
    comment: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  },
  {
    tableName: 'reviews',
    timestamps: true,
  }
);
