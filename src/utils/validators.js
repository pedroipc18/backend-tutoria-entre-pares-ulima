/**
 * Constantes y reglas de validación de servidor compartidas (espejo de src/data/dataContract.js)
 */

export const USER_ROLES = {
  ESTUDIANTE: 'estudiante',
  COORDINADOR: 'coordinador',
};

export const ACCOUNT_STATUS = {
  ACTIVO: 'activo',
  BLOQUEADO: 'bloqueado',
};

export const TUTOR_STATUS = {
  ACTIVO: 'activo',
  EN_REVISION: 'en_revision',
  SUSPENDIDO: 'suspendido',
};

export const MODALITIES = {
  PRESENCIAL: 'presencial',
  REMOTA: 'remota',
  AMBAS: 'ambas',
};

export const SESSION_MODALITIES = [MODALITIES.PRESENCIAL, MODALITIES.REMOTA];

export const COURSE_LEVELS = [
  'Básico',
  'Intermedio',
  'Avanzado',
  'Sobresaliente (tercio superior)',
];

export const SESSION_STATUS = {
  PENDIENTE: 'pendiente',
  HORARIO_PROPUESTO: 'horario_propuesto',
  PROGRAMADA: 'programada',
  REALIZADA: 'realizada',
  NO_ASISTIO: 'no_asistio',
  CANCELADA: 'cancelada',
  RECHAZADA: 'rechazada',
};

export const ACTIVE_BOOKING_STATUSES = [
  SESSION_STATUS.PROGRAMADA,
  SESSION_STATUS.PENDIENTE,
  SESSION_STATUS.HORARIO_PROPUESTO,
];

export const CLOSED_HISTORY_STATUSES = [
  SESSION_STATUS.REALIZADA,
  SESSION_STATUS.NO_ASISTIO,
  SESSION_STATUS.CANCELADA,
  SESSION_STATUS.RECHAZADA,
];

export const WEEK_DAY_KEYS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

export const WEEK_DAYS = [
  { key: 'lun', label: 'Lunes', short: 'Lun', index: 1 },
  { key: 'mar', label: 'Martes', short: 'Mar', index: 2 },
  { key: 'mie', label: 'Miércoles', short: 'Mié', index: 3 },
  { key: 'jue', label: 'Jueves', short: 'Jue', index: 4 },
  { key: 'vie', label: 'Viernes', short: 'Vie', index: 5 },
  { key: 'sab', label: 'Sábado', short: 'Sáb', index: 6 },
];

export const TIME_BLOCKS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
];

export const ULIMA_CAREERS = [
  'Ingeniería Industrial',
  'Ingeniería de Sistemas',
  'Ingeniería Civil',
  'Administración',
  'Economía',
  'Contabilidad',
  'Psicología',
  'Comunicación',
  'Derecho',
  'Arquitectura',
  'Marketing',
  'Negocios Internacionales',
  'Dirección de Bienestar Universitario',
];

export const ULIMA_CAMPUSES = [
  'Campus Monterrico · Pabellón O',
  'Campus Monterrico · Biblioteca Central',
  'Campus Monterrico · Pabellón I',
  'Campus Monterrico · Pabellón J',
  'Solo atención remota',
];

export const ULIMA_CYCLES = [
  '1.º', '2.º', '3.º', '4.º', '5.º',
  '6.º', '7.º', '8.º', '9.º', '10.º',
  'Coordinación',
];

export const STUDENT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@aloe\.ulima\.edu\.pe$/i;
export const COORDINATOR_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@ulima\.edu\.pe$/i;
export const INSTITUTIONAL_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@(aloe\.)?ulima\.edu\.pe$/i;
export const HTTP_URL_REGEX = /^https?:\/\/.+/i;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const HOUR_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const EXCEPTION_RANGE_REGEX = /^(todo_el_dia|([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d)$/;

export function isValidStudentEmail(email = '') {
  return STUDENT_EMAIL_REGEX.test(email.trim());
}

export function isValidCoordinatorEmail(email = '') {
  return COORDINATOR_EMAIL_REGEX.test(email.trim());
}

export function isValidInstitutionalEmail(email = '') {
  return INSTITUTIONAL_EMAIL_REGEX.test(email.trim());
}

export function isValidIsoDate(dateStr = '') {
  if (!ISO_DATE_REGEX.test(String(dateStr).trim())) return false;
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidHour(hourStr = '') {
  return HOUR_REGEX.test(String(hourStr).trim());
}

export function isValidExceptionRange(range = '') {
  const value = String(range).trim();
  if (value === 'todo_el_dia') return true;
  if (!EXCEPTION_RANGE_REGEX.test(value)) return false;
  const [start, end] = value.split('-');
  return start < end;
}

export function isValidRating(val) {
  const num = Number(val);
  return Number.isInteger(num) && num >= 1 && num <= 5;
}
