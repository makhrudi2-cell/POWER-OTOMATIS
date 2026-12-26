import type {
  ScheduleFrequency,
  ShutdownSchedule,
  WakeSchedule,
  WeeklyRule,
} from '../types/power';

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatClockTime(value: Date): string {
  return value.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function formatIndonesianDate(value: Date): string {
  return value.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatHumanDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours} jam ${minutes} menit`;
  if (minutes > 0) return `${minutes} menit`;
  return `${safe} detik`;
}

export function formatShortDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatOccurrenceLabel(date: Date, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diffDays === 0) return `Hari ini, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
  if (diffDays === 1) return `Besok, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
  return date.toLocaleString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function scheduleMatchesFrequency(date: Date, frequency: ScheduleFrequency, targetDate?: string): boolean {
  if (frequency === 'once') {
    return targetDate ? date.toISOString().slice(0, 10) === targetDate : false;
  }
  const day = date.getDay();
  if (frequency === 'daily') return true;
  if (frequency === 'weekdays') return day >= 1 && day <= 5;
  if (frequency === 'weekends') return day === 0 || day === 6;
  return false;
}

export function computeNextOccurrenceForSchedule(
  time: string,
  frequency: ScheduleFrequency,
  now: Date,
  targetDate?: string
): Date | null {
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;

  for (let offset = 0; offset < 370; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(hours, minutes, 0, 0);
    if (candidate < now) continue;
    if (scheduleMatchesFrequency(candidate, frequency, targetDate)) return candidate;
  }
  return null;
}

export function findNextShutdownEvent(
  schedules: ShutdownSchedule[],
  weeklyRules: WeeklyRule[],
  now: Date
): { date: Date; label: string; action: string; secondsRemaining: number } | null {
  const candidates: Array<{ date: Date; label: string; action: string }> = [];

  for (const schedule of schedules) {
    if (!schedule.enabled) continue;
    const date = computeNextOccurrenceForSchedule(schedule.time, schedule.frequency, now, schedule.targetDate);
    if (date) candidates.push({ date, label: schedule.label, action: schedule.action });
  }

  for (const rule of weeklyRules) {
    if (!rule.shutdownEnabled) continue;
    for (let offset = 0; offset < 14; offset += 1) {
      const date = new Date(now);
      date.setDate(now.getDate() + offset);
      if (date.getDay() !== rule.jsDayIndex) continue;
      const [hours, minutes] = rule.shutdownTime.split(':').map(Number);
      date.setHours(hours, minutes, 0, 0);
      if (date >= now) {
        candidates.push({ date, label: `Jadwal mingguan ${rule.label}`, action: rule.shutdownAction });
        break;
      }
    }
  }

  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  const next = candidates[0];
  return next
    ? { ...next, secondsRemaining: Math.max(0, Math.floor((next.date.getTime() - now.getTime()) / 1000)) }
    : null;
}

export function findNextWakeEvent(
  schedules: WakeSchedule[],
  weeklyRules: WeeklyRule[],
  now: Date
): { date: Date; label: string; secondsRemaining: number } | null {
  const candidates: Array<{ date: Date; label: string }> = [];

  for (const schedule of schedules) {
    if (!schedule.enabled) continue;
    const date = computeNextOccurrenceForSchedule(schedule.time, schedule.frequency, now);
    if (date) candidates.push({ date, label: schedule.label });
  }

  for (const rule of weeklyRules) {
    if (!rule.wakeEnabled) continue;
    for (let offset = 0; offset < 14; offset += 1) {
      const date = new Date(now);
      date.setDate(now.getDate() + offset);
      if (date.getDay() !== rule.jsDayIndex) continue;
      const [hours, minutes] = rule.wakeTime.split(':').map(Number);
      date.setHours(hours, minutes, 0, 0);
      if (date >= now) {
        candidates.push({ date, label: `Wake timer mingguan ${rule.label}` });
        break;
      }
    }
  }

  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  const next = candidates[0];
  return next
    ? { ...next, secondsRemaining: Math.max(0, Math.floor((next.date.getTime() - now.getTime()) / 1000)) }
    : null;
}
