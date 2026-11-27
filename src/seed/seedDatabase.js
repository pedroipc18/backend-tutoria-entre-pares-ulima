import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import {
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
} from '../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_JSON_PATH = path.join(__dirname, 'seedData.json');
const BCRYPT_ROUNDS = 10;

async function runSeed() {
  console.log('[SEED] Leyendo datos semilla desde:', SEED_JSON_PATH);
  const raw = fs.readFileSync(SEED_JSON_PATH, 'utf-8');
  const seed = JSON.parse(raw);

  await sequelize.authenticate();
  console.log('[SEED] Conexión a PostgreSQL verificada.');

  // Reinicia y crea todas las tablas definidas en Sequelize
  await sequelize.sync({ force: true });
  console.log('[SEED] Esquema relacional sincronizado (tablas creadas).');

  // 1. Catálogo de cursos
  await Course.bulkCreate(seed.coursesCatalog || []);

  // 2. Invitaciones de coordinador
  await CoordinatorInvitation.bulkCreate(
    (seed.coordinatorInvitations || []).map((inv) => ({
      code: inv.code,
      email: inv.email || null,
      used: Boolean(inv.used),
      usedAt: inv.used ? new Date() : null,
    }))
  );

  // 3. Usuarios (contraseñas cifradas con bcrypt)
  const usersToInsert = await Promise.all(
    (seed.users || []).map(async (u) => {
      const passwordHash = await bcrypt.hash(u.password, BCRYPT_ROUNDS);
      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email.toLowerCase(),
        passwordHash,
        studentCode: u.studentCode || null,
        career: u.career || '',
        cycle: u.cycle || '',
        phone: u.phone || '',
        photoUrl: u.photoUrl || '',
        role: u.role,
        isTutor: Boolean(u.isTutor),
        accountStatus: u.accountStatus || 'activo',
        failedLoginAttempts: u.failedLoginAttempts || 0,
        lockedUntil: u.lockedUntil ? new Date(u.lockedUntil) : null,
        createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
        updatedAt: u.createdAt ? new Date(u.createdAt) : new Date(),
      };
    })
  );
  await User.bulkCreate(usersToInsert);

  // 4. Perfiles de tutor, cursos declarados, disponibilidad semanal y excepciones
  const tutorProfilesToInsert = [];
  const tutorCoursesToInsert = [];
  const blocksToInsert = [];
  const exceptionsToInsert = [];

  for (const tp of seed.tutorProfiles || []) {
    tutorProfilesToInsert.push({
      id: tp.id,
      userId: tp.userId,
      bio: tp.bio || '',
      modality: tp.modality || 'remota',
      campus: tp.campus || 'Solo atención remota',
      isActive: Boolean(tp.isActive),
      status: tp.status || 'activo',
      suspensionReason: tp.suspensionReason || null,
      suspensionNote: tp.suspensionNote || null,
      suspendedAt: tp.suspendedAt ? new Date(tp.suspendedAt) : null,
      publishedAt: tp.publishedAt || null,
    });

    (tp.courses || []).forEach((c, idx) => {
      tutorCoursesToInsert.push({
        id: `tc-${tp.id}-${idx + 1}`,
        tutorProfileId: tp.id,
        courseCode: c.courseCode,
        courseName: c.courseName,
        level: c.level,
        experience: c.experience || '',
      });
    });

    (tp.weeklyAvailability || []).forEach((b, idx) => {
      blocksToInsert.push({
        id: `blk-${tp.id}-${idx + 1}`,
        tutorProfileId: tp.id,
        day: b.day,
        hour: b.hour,
      });
    });

    (tp.exceptions || []).forEach((ex, idx) => {
      exceptionsToInsert.push({
        id: ex.id || `exc-${tp.id}-${idx + 1}`,
        tutorProfileId: tp.id,
        date: ex.date,
        range: ex.range || 'todo_el_dia',
        reason: ex.reason || '',
      });
    });
  }

  await TutorProfile.bulkCreate(tutorProfilesToInsert);
  await TutorCourse.bulkCreate(tutorCoursesToInsert);
  await AvailabilityBlock.bulkCreate(blocksToInsert);
  await AvailabilityException.bulkCreate(exceptionsToInsert);

  // 5. Sesiones, trazabilidad (history) y material compartido (materials)
  const sessionsToInsert = [];
  const historyToInsert = [];
  const materialsToInsert = [];

  for (const s of seed.sessions || []) {
    sessionsToInsert.push({
      id: s.id,
      code: s.code,
      studentId: s.studentId,
      tutorId: s.tutorId,
      courseCode: s.courseCode,
      courseName: s.courseName,
      topic: s.topic,
      modality: s.modality,
      date: s.date,
      startHour: s.startHour,
      endHour: s.endHour,
      durationMinutes: s.durationMinutes || 60,
      status: s.status,
      meetingUrl: s.meetingUrl || null,
      location: s.location || null,
      proposedSlot: s.proposedSlot || null,
      rejectionReason: s.rejectionReason || null,
      cancellationReason: s.cancellationReason || null,
      studentAttended: s.attendance?.studentAttended ?? null,
      tutorAttended: s.attendance?.tutorAttended ?? null,
      workedOn: s.closureNotes?.workedOn || '',
      pendingTopics: s.closureNotes?.pendingTopics || '',
      closedAt: s.closureNotes?.closedAt ? new Date(s.closureNotes.closedAt) : null,
      closureIsDraft: Boolean(s.closureNotes?.isDraft),
      createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
      updatedAt: s.createdAt ? new Date(s.createdAt) : new Date(),
    });

    (s.history || []).forEach((h, idx) => {
      historyToInsert.push({
        id: `hist-${s.id}-${idx + 1}`,
        sessionId: s.id,
        action: h.action,
        timestamp: h.timestamp ? new Date(h.timestamp) : new Date(),
        actorName: h.actorName || 'Sistema',
        note: h.note || '',
      });
    });

    (s.materials || []).forEach((m, idx) => {
      materialsToInsert.push({
        id: m.id || `mat-${s.id}-${idx + 1}`,
        sessionId: s.id,
        title: m.title,
        description: m.description || '',
        url: m.url,
        createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
        updatedAt: m.createdAt ? new Date(m.createdAt) : new Date(),
      });
    });
  }

  await Session.bulkCreate(sessionsToInsert);
  await SessionHistory.bulkCreate(historyToInsert);
  await SessionMaterial.bulkCreate(materialsToInsert);

  // 6. Valoraciones (Reviews)
  const reviewsToInsert = (seed.reviews || []).map((r) => ({
    id: r.id,
    sessionId: r.sessionId,
    tutorId: r.tutorId,
    studentId: r.studentId,
    courseCode: r.courseCode,
    courseName: r.courseName,
    overallRating: r.overallRating,
    clarity: r.aspects?.clarity ?? r.overallRating,
    punctuality: r.aspects?.punctuality ?? r.overallRating,
    mastery: r.aspects?.mastery ?? r.overallRating,
    comment: r.comment,
    createdAt: r.createdAt ? new Date(r.createdAt) : new Date(),
    updatedAt: r.updatedAt ? new Date(r.updatedAt) : r.createdAt ? new Date(r.createdAt) : new Date(),
  }));
  await Review.bulkCreate(reviewsToInsert);

  console.log('[SEED] Base de datos poblada exitosamente:');
  console.log(`  - Cursos:                ${(seed.coursesCatalog || []).length}`);
  console.log(`  - Invitaciones coord.:   ${(seed.coordinatorInvitations || []).length}`);
  console.log(`  - Usuarios (bcrypt):     ${usersToInsert.length}`);
  console.log(`  - Perfiles de tutor:     ${tutorProfilesToInsert.length}`);
  console.log(`  - Cursos por tutor:      ${tutorCoursesToInsert.length}`);
  console.log(`  - Bloques horarios:      ${blocksToInsert.length}`);
  console.log(`  - Excepciones fecha:     ${exceptionsToInsert.length}`);
  console.log(`  - Sesiones:              ${sessionsToInsert.length}`);
  console.log(`  - Historial sesiones:    ${historyToInsert.length}`);
  console.log(`  - Materiales:            ${materialsToInsert.length}`);
  console.log(`  - Reseñas:               ${reviewsToInsert.length}`);
}

runSeed()
  .then(async () => {
    await sequelize.close();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[SEED] Error al ejecutar el seed:', err.message);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
