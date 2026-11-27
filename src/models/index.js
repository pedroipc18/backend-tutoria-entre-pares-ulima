import { sequelize } from '../config/database.js';
import { Course } from './Course.js';
import { CoordinatorInvitation } from './CoordinatorInvitation.js';
import { User } from './User.js';
import { TutorProfile } from './TutorProfile.js';
import { TutorCourse } from './TutorCourse.js';
import { AvailabilityBlock } from './AvailabilityBlock.js';
import { AvailabilityException } from './AvailabilityException.js';
import { Session } from './Session.js';
import { SessionHistory } from './SessionHistory.js';
import { SessionMaterial } from './SessionMaterial.js';
import { Review } from './Review.js';

// ============================================================================
// Asociaciones relacionales (HU-1 a HU-7)
// ============================================================================

// User <-> TutorProfile (1:1)
User.hasOne(TutorProfile, {
  foreignKey: 'userId',
  as: 'tutorProfile',
  onDelete: 'CASCADE',
});
TutorProfile.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

// TutorProfile <-> TutorCourse (1:N) y Course <-> TutorCourse (1:N)
TutorProfile.hasMany(TutorCourse, {
  foreignKey: 'tutorProfileId',
  as: 'courses',
  onDelete: 'CASCADE',
});
TutorCourse.belongsTo(TutorProfile, {
  foreignKey: 'tutorProfileId',
  as: 'tutorProfile',
});
Course.hasMany(TutorCourse, {
  foreignKey: 'courseCode',
  sourceKey: 'code',
  as: 'tutorCourses',
});
TutorCourse.belongsTo(Course, {
  foreignKey: 'courseCode',
  targetKey: 'code',
  as: 'course',
});

// TutorProfile <-> AvailabilityBlock (1:N)
TutorProfile.hasMany(AvailabilityBlock, {
  foreignKey: 'tutorProfileId',
  as: 'weeklyAvailability',
  onDelete: 'CASCADE',
});
AvailabilityBlock.belongsTo(TutorProfile, {
  foreignKey: 'tutorProfileId',
  as: 'tutorProfile',
});

// TutorProfile <-> AvailabilityException (1:N)
TutorProfile.hasMany(AvailabilityException, {
  foreignKey: 'tutorProfileId',
  as: 'exceptions',
  onDelete: 'CASCADE',
});
AvailabilityException.belongsTo(TutorProfile, {
  foreignKey: 'tutorProfileId',
  as: 'tutorProfile',
});

// User <-> Session (como estudiante y como tutor)
User.hasMany(Session, {
  foreignKey: 'studentId',
  as: 'studentSessions',
});
Session.belongsTo(User, {
  foreignKey: 'studentId',
  as: 'student',
});

User.hasMany(Session, {
  foreignKey: 'tutorId',
  as: 'tutorSessions',
});
Session.belongsTo(User, {
  foreignKey: 'tutorId',
  as: 'tutor',
});

Course.hasMany(Session, {
  foreignKey: 'courseCode',
  sourceKey: 'code',
  as: 'sessions',
});
Session.belongsTo(Course, {
  foreignKey: 'courseCode',
  targetKey: 'code',
  as: 'course',
});

// Session <-> SessionHistory (1:N)
Session.hasMany(SessionHistory, {
  foreignKey: 'sessionId',
  as: 'history',
  onDelete: 'CASCADE',
});
SessionHistory.belongsTo(Session, {
  foreignKey: 'sessionId',
  as: 'session',
});

// Session <-> SessionMaterial (1:N)
Session.hasMany(SessionMaterial, {
  foreignKey: 'sessionId',
  as: 'materials',
  onDelete: 'CASCADE',
});
SessionMaterial.belongsTo(Session, {
  foreignKey: 'sessionId',
  as: 'session',
});

// Session <-> Review (1:1 lógico; constraints: false permite reseñas históricas de seedData)
Session.hasOne(Review, {
  foreignKey: 'sessionId',
  as: 'review',
  constraints: false,
});
Review.belongsTo(Session, {
  foreignKey: 'sessionId',
  as: 'session',
  constraints: false,
});

// User <-> Review (como estudiante emisor y tutor evaluado)
User.hasMany(Review, {
  foreignKey: 'studentId',
  as: 'authoredReviews',
});
Review.belongsTo(User, {
  foreignKey: 'studentId',
  as: 'student',
});

User.hasMany(Review, {
  foreignKey: 'tutorId',
  as: 'receivedReviews',
});
Review.belongsTo(User, {
  foreignKey: 'tutorId',
  as: 'tutor',
});

export {
  sequelize,
  Course,
  CoordinatorInvitation,
  User,
  TutorProfile,
  TutorCourse,
  AvailabilityBlock,
  AvailabilityException,
  Session,
  SessionHistory,
  SessionMaterial,
  Review,
};
