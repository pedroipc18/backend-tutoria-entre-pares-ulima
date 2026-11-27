import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const TutorCourse = sequelize.define(
  'TutorCourse',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    tutorProfileId: {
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
    level: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    experience: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '',
    },
  },
  {
    tableName: 'tutor_courses',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['tutorProfileId', 'courseCode'],
      },
    ],
  }
);
