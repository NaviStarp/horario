/**
 * Helpers para gestión de fechas, horas y detección en tiempo real de bloques horarios.
 */

export function getTodayString(): string {
	const now = new Date();
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, '0');
	const day = String(now.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function isToday(dateStr: string): boolean {
	return dateStr === getTodayString();
}

export function shiftDate(dateStr: string, deltaDays: number): string {
	const [year, month, day] = dateStr.split('-').map(Number);
	const date = new Date(year, month - 1, day);
	date.setDate(date.getDate() + deltaDays);

	const newYear = date.getFullYear();
	const newMonth = String(date.getMonth() + 1).padStart(2, '0');
	const newDay = String(date.getDate()).padStart(2, '0');
	return `${newYear}-${newMonth}-${newDay}`;
}

const SPANISH_DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const SPANISH_MONTHS = [
	'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
	'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export function formatDisplayDate(dateStr: string): string {
	const [year, month, day] = dateStr.split('-').map(Number);
	const date = new Date(year, month - 1, day);
	const dayName = SPANISH_DAYS[date.getDay()];
	const monthName = SPANISH_MONTHS[date.getMonth()];
	return `${dayName}, ${day} de ${monthName}`;
}

export function formatShortDate(dateStr: string): string {
	const [year, month, day] = dateStr.split('-').map(Number);
	const date = new Date(year, month - 1, day);
	const dayName = SPANISH_DAYS[date.getDay()].slice(0, 3);
	return `${dayName} ${day}`;
}

export function getDayGroup(dateStr: string): 'weekdays' | 'weekend' {
	const [year, month, day] = dateStr.split('-').map(Number);
	const date = new Date(year, month - 1, day);
	const dayOfWeek = date.getDay(); // 0 is Sunday, 6 is Saturday
	return (dayOfWeek === 0 || dayOfWeek === 6) ? 'weekend' : 'weekdays';
}

export function formatTimeDisplay(timeStr: string): string {
	if (!timeStr) return '';
	const parts = timeStr.split(':');
	if (parts.length >= 2) {
		return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
	}
	return timeStr;
}

export function timeToMinutes(timeStr: string): number {
	if (!timeStr) return 0;
	const parts = timeStr.split(':');
	const hours = parseInt(parts[0] || '0', 10);
	const minutes = parseInt(parts[1] || '0', 10);
	return hours * 60 + minutes;
}

/**
 * Comprueba si la hora actual cae dentro del bloque de horario indicado.
 * Solo aplica si la fecha visualizada es hoy.
 */
export function isCurrentTimeBlock(startTime: string, endTime: string, viewingDate: string): boolean {
	if (!isToday(viewingDate)) return false;

	const now = new Date();
	const currentMinutes = now.getHours() * 60 + now.getMinutes();

	const startMinutes = timeToMinutes(startTime);
	let endMinutes = timeToMinutes(endTime);

	// Si el bloque cruza la medianoche (ej: 23:00 a 01:00)
	if (endMinutes < startMinutes) {
		return currentMinutes >= startMinutes || currentMinutes < endMinutes;
	}

	return currentMinutes >= startMinutes && currentMinutes < endMinutes;
}

/**
 * Indica si el bloque horario ya pasó hoy.
 */
export function isPastBlock(endTime: string, viewingDate: string): boolean {
	if (!isToday(viewingDate)) {
		return viewingDate < getTodayString();
	}
	const now = new Date();
	const currentMinutes = now.getHours() * 60 + now.getMinutes();
	return timeToMinutes(endTime) <= currentMinutes;
}

/**
 * Devuelve minutos restantes y porcentaje de avance del bloque en curso.
 */
export function getBlockTiming(startTime: string, endTime: string): {
	remainingMinutes: number;
	progressPercent: number;
} {
	const now = new Date();
	let currentMinutes = now.getHours() * 60 + now.getMinutes();
	const start = timeToMinutes(startTime);
	let end = timeToMinutes(endTime);

	if (end < start) {
		end += 24 * 60;
		if (currentMinutes < start) currentMinutes += 24 * 60;
	}

	const total = Math.max(1, end - start);
	const elapsed = Math.max(0, Math.min(total, currentMinutes - start));
	const remainingMinutes = Math.max(0, end - currentMinutes);
	const progressPercent = Math.round((elapsed / total) * 100);

	return { remainingMinutes, progressPercent };
}

export function formatMinutesLabel(minutes: number): string {
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m > 0 ? `${h} h ${m} min` : `${h} h`;
}
