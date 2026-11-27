import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { WEEK_DAY_KEYS } from '../utils/validators.js';

export const AvailabilityBlock = sequelize.define(
  'AvailabilityBlock',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    tutorProfileId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    day: {
      type: DataTypes.ENUM(...WEEK_DAY_KEYS),
      allowNull: false,
    },
    hour: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
  },
  {
    tableName: 'availability_blocks',
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ['tutorProfileId', 'day', 'hour'],
      },
    ],
  }
);
