// Official School Timetable (8 Periods + 2 Breaks, Sunday-Thursday) & Routing Helpers

export const WORK_DAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'
];

export const VALID_DAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
];

export const SCHOOL_PERIODS = [
  { period: 1, start_time: '08:00', end_time: '08:50', start_minutes: 480, end_minutes: 530, label_en: 'Period 1 (08:00 - 08:50)', label_ar: 'الحصة 1 (08:00 - 08:50)' },
  { period: 2, start_time: '08:50', end_time: '09:40', start_minutes: 530, end_minutes: 580, label_en: 'Period 2 (08:50 - 09:40)', label_ar: 'الحصة 2 (08:50 - 09:40)' },
  { period: 3, start_time: '09:40', end_time: '10:30', start_minutes: 580, end_minutes: 630, label_en: 'Period 3 (09:40 - 10:30)', label_ar: 'الحصة 3 (09:40 - 10:30)' },
  { period: 4, start_time: '11:00', end_time: '11:50', start_minutes: 660, end_minutes: 710, label_en: 'Period 4 (11:00 - 11:50)', label_ar: 'الحصة 4 (11:00 - 11:50)' },
  { period: 5, start_time: '11:50', end_time: '12:40', start_minutes: 710, end_minutes: 760, label_en: 'Period 5 (11:50 - 12:40)', label_ar: 'الحصة 5 (11:50 - 12:40)' },
  { period: 6, start_time: '12:40', end_time: '13:30', start_minutes: 760, end_minutes: 810, label_en: 'Period 6 (12:40 - 13:30)', label_ar: 'الحصة 6 (12:40 - 13:30)' },
  { period: 7, start_time: '13:50', end_time: '14:40', start_minutes: 830, end_minutes: 880, label_en: 'Period 7 (13:50 - 14:40)', label_ar: 'الحصة 7 (13:50 - 14:40)' },
  { period: 8, start_time: '14:40', end_time: '15:30', start_minutes: 880, end_minutes: 930, label_en: 'Period 8 (14:40 - 15:30)', label_ar: 'الحصة 8 (14:40 - 15:30)' }
];

export const SCHOOL_BREAKS = [
  { id: 'break_1', name_en: 'First Break', name_ar: 'الفسحة الأولى', start_time: '10:30', end_time: '11:00', start_minutes: 630, end_minutes: 660, routes_to_period: 4 },
  { id: 'break_2', name_en: 'Second Break', name_ar: 'الفسحة الثانية', start_time: '13:30', end_time: '13:50', start_minutes: 810, end_minutes: 830, routes_to_period: 7 }
];

export const ACTIVITY_SPECIALIZATIONS = ['Drama', 'Art', 'Music'];

/**
 * Return official period definition for period [1..8], or null if invalid.
 */
export function getSchoolPeriodByNumber(periodNumber) {
  const num = parseInt(periodNumber, 10);
  return SCHOOL_PERIODS.find(p => p.period === num) || null;
}

/**
 * Conditional location requirements per subject/specialization.
 * Returns { required, baseAllowed, allowPlaygroundOption, allAllowed }.
 */
export function getSubjectLocationRules(subject) {
  const clean = String(subject || '').trim();
  const map = {
    English: {
      required: true,
      baseAllowed: ['Classroom', 'English Laboratory'],
      allowPlaygroundOption: false,
      allAllowed: ['Classroom', 'English Laboratory']
    },
    Physics: {
      required: true,
      baseAllowed: ['Classroom', 'Physics Laboratory'],
      allowPlaygroundOption: false,
      allAllowed: ['Classroom', 'Physics Laboratory']
    },
    Games: {
      required: true,
      baseAllowed: ['Classroom', 'Playground'],
      allowPlaygroundOption: false,
      allAllowed: ['Classroom', 'Playground']
    },
    Drama: {
      required: true,
      baseAllowed: ['Classroom', 'Drama Laboratory'],
      allowPlaygroundOption: true,
      allAllowed: ['Classroom', 'Drama Laboratory', 'Playground']
    },
    Art: {
      required: true,
      baseAllowed: ['Classroom', 'Art Laboratory'],
      allowPlaygroundOption: true,
      allAllowed: ['Classroom', 'Art Laboratory', 'Playground']
    },
    Music: {
      required: true,
      baseAllowed: ['Classroom', 'Music Laboratory'],
      allowPlaygroundOption: true,
      allAllowed: ['Classroom', 'Music Laboratory', 'Playground']
    }
  };

  return map[clean] || {
    required: false,
    baseAllowed: [],
    allowPlaygroundOption: false,
    allAllowed: []
  };
}

/**
 * Parse 'HH:MM', 'H:MM', 'HH:MM AM/PM', or 'H:MM PM' into integer minutes [0..1439].
 * Returns null if unparseable or out of bounds.
 */
export function parseTimeToMinutes(rawTime) {
  if (!rawTime) return null;
  const clean = String(rawTime).trim().toUpperCase();

  const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const period = match12[3];
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (period === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
    return hours * 60 + minutes;
  }

  const match24 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = parseInt(match24[2], 10);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
}

/**
 * Format integer minutes [0..1439] cleanly as 24h HH:MM.
 */
export function formatMinutesHHMM(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Parse 'YYYY-MM-DD' into day of week ('Sunday'..'Saturday') using UTC calendar math
 * so server timezone never shifts the date.
 */
export function getDayOfWeekFromDate(dateStr) {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return VALID_DAYS[d.getUTCDay()];
}

/**
 * Determine which official Period (1..8) an exit timestamp routes to:
 * - First Break (10:30 - 11:00) -> Period 4 ONLY (11:00 - 11:50)
 * - Second Break (13:30 - 13:50) -> Period 7 ONLY (13:50 - 14:40)
 * - Regular lessons -> matching Period 1..8
 */
export function resolvePeriodFromMinutes(exitMinutes) {
  if (exitMinutes === null || exitMinutes === undefined) return null;

  for (const brk of SCHOOL_BREAKS) {
    if (exitMinutes >= brk.start_minutes && exitMinutes < brk.end_minutes) {
      const target = getSchoolPeriodByNumber(brk.routes_to_period);
      return {
        targetPeriod: brk.routes_to_period,
        periodObj: target,
        isBreak: true,
        breakInfo: brk
      };
    }
  }

  for (const p of SCHOOL_PERIODS) {
    const inside = p.period === 8
      ? (exitMinutes >= p.start_minutes && exitMinutes <= p.end_minutes)
      : (exitMinutes >= p.start_minutes && exitMinutes < p.end_minutes);
    if (inside) {
      return {
        targetPeriod: p.period,
        periodObj: p,
        isBreak: false,
        breakInfo: null
      };
    }
  }

  return null;
}

/**
 * Find teachers and engineers scheduled for classId on the day/time of exitDate & exitTime.
 * Implements Break-Period Routing strictly (First Break -> Period 4, Second Break -> Period 7).
 */
export function findScheduledEmployees(db, classId, exitDate, exitTime) {
  const dayOfWeek = getDayOfWeekFromDate(exitDate);
  const exitMinutes = parseTimeToMinutes(exitTime);

  if (!dayOfWeek || !WORK_DAYS.includes(dayOfWeek) || exitMinutes === null || !classId) {
    return { dayOfWeek, exitMinutes, periodResolution: null, matches: [] };
  }

  const periodResolution = resolvePeriodFromMinutes(exitMinutes);
  let rows = [];

  if (periodResolution?.isBreak) {
    // Break time routes STRICTLY to Period 4 (First Break) or Period 7 (Second Break)
    const tp = periodResolution.periodObj;
    rows = db.prepare(`
      SELECT
        es.id AS schedule_id,
        es.employee_user_id,
        es.employee_id_code,
        es.subject,
        COALESCE(NULLIF(es.location, ''), es.room, '') AS location,
        es.room,
        es.period_number,
        es.start_time,
        es.end_time,
        es.day_of_week,
        u.full_name,
        u.full_name_ar,
        u.role
      FROM employee_schedules es
      JOIN users u ON es.employee_user_id = u.id
      WHERE es.class_id = ?
        AND es.day_of_week = ?
        AND COALESCE(es.assignment_status, 'active') = 'active'
        AND (
          es.period_number = ?
          OR (es.period_number IS NULL AND es.start_minutes = ? AND es.end_minutes = ?)
        )
        AND u.role IN ('Class Teacher', 'Teacher', 'Class Engineers')
        AND (u.account_status IS NULL OR u.account_status = 'active')
      ORDER BY es.start_minutes ASC
    `).all(classId, dayOfWeek, tp.period, tp.start_minutes, tp.end_minutes);
  } else if (periodResolution) {
    const tp = periodResolution.periodObj;
    rows = db.prepare(`
      SELECT
        es.id AS schedule_id,
        es.employee_user_id,
        es.employee_id_code,
        es.subject,
        COALESCE(NULLIF(es.location, ''), es.room, '') AS location,
        es.room,
        es.period_number,
        es.start_time,
        es.end_time,
        es.day_of_week,
        u.full_name,
        u.full_name_ar,
        u.role
      FROM employee_schedules es
      JOIN users u ON es.employee_user_id = u.id
      WHERE es.class_id = ?
        AND es.day_of_week = ?
        AND COALESCE(es.assignment_status, 'active') = 'active'
        AND (
          es.period_number = ?
          OR (es.period_number IS NULL AND es.start_minutes <= ? AND es.end_minutes >= ?)
        )
        AND u.role IN ('Class Teacher', 'Teacher', 'Class Engineers')
        AND (u.account_status IS NULL OR u.account_status = 'active')
      ORDER BY es.start_minutes ASC
    `).all(classId, dayOfWeek, tp.period, exitMinutes, exitMinutes);
  } else {
    // Outside 08:00-15:30 official school hours -> manual Student Affairs review (no guess)
    rows = [];
  }

  // Deduplicate by employee_user_id while preserving matched schedule slot metadata
  const byEmployee = new Map();
  for (const r of rows) {
    if (!byEmployee.has(r.employee_user_id)) {
      byEmployee.set(r.employee_user_id, r);
    }
  }

  return {
    dayOfWeek,
    exitMinutes,
    periodResolution,
    matches: Array.from(byEmployee.values())
  };
}
