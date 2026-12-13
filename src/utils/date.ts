const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export function formatDateToLocalStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDateStr(): string {
  return formatDateToLocalStr(new Date());
}

export function parseLocalDateStr(dateStr: string): Date {
  const [yearRaw, monthRaw, dayRaw] = dateStr.split('-');
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const date = parseLocalDateStr(dateStr);
  date.setDate(date.getDate() + deltaDays);
  return formatDateToLocalStr(date);
}

export function getRecentDates(endDateStr: string, days: number): string[] {
  const count = Math.max(0, Math.floor(days));
  if (count === 0) return [];
  const result: string[] = [];
  for (let offset = -(count - 1); offset <= 0; offset += 1) {
    result.push(shiftDateStr(endDateStr, offset));
  }
  return result;
}

export function formatShortDate(dateStr: string): string {
  const date = parseLocalDateStr(dateStr);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function getWeekDateRange(dateStr: string): {
  weekStart: string;
  weekEnd: string;
  label: string;
} {
  const target = parseLocalDateStr(dateStr);
  const day = target.getDay();
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const weekStart = shiftDateStr(dateStr, offsetToMonday);
  const weekEnd = shiftDateStr(weekStart, 6);
  return {
    weekStart,
    weekEnd,
    label: `${formatShortDate(weekStart)} ~ ${formatShortDate(weekEnd)}`
  };
}

export function formatDisplayDate(dateStr: string): string {
  const target = parseLocalDateStr(dateStr);
  const todayStr = getTodayDateStr();
  const yesterdayStr = shiftDateStr(todayStr, -1);
  const tomorrowStr = shiftDateStr(todayStr, 1);

  const currentYear = new Date().getFullYear();
  const month = target.getMonth() + 1;
  const day = target.getDate();
  const datePart =
    target.getFullYear() === currentYear
      ? `${month}月${day}日`
      : `${target.getFullYear()}年${month}月${day}日`;

  if (dateStr === todayStr) {
    return `${datePart} · 今天`;
  }
  if (dateStr === yesterdayStr) {
    return `${datePart} · 昨天`;
  }
  if (dateStr === tomorrowStr) {
    return `${datePart} · 明天`;
  }

  const weekday = WEEKDAY_LABELS[target.getDay()];
  return `${datePart} · ${weekday}`;
}
