import type { Subject, SubjectItem, SubjectItemStatus } from '#lib/types/database';
import { getTodayString, shiftDate } from '#lib/utils/timeHelpers';

export const LOCAL_SUBJECTS_KEY = 'demo_horario_subjects';
export const LOCAL_SUBJECT_ITEMS_KEY = 'demo_horario_subject_items';

export const SUBJECT_COLORS: Array<{ hex: string; label: string }> = [
	{ hex: '#10b981', label: 'Esmeralda' },
	{ hex: '#0ea5e9', label: 'Cielo' },
	{ hex: '#f59e0b', label: 'Ámbar' },
	{ hex: '#ef4444', label: 'Carmesí' },
	{ hex: '#6366f1', label: 'Índigo' },
	{ hex: '#8b5cf6', label: 'Violeta' },
	{ hex: '#14b8a6', label: 'Turquesa' },
	{ hex: '#ec4899', label: 'Magenta' },
	{ hex: '#84cc16', label: 'Lima' },
	{ hex: '#737373', label: 'Grafito' }
];

export const TOPIC_STATUS_META: Record<
	SubjectItemStatus,
	{ label: string; pillClass: string; textClass: string }
> = {
	pending: {
		label: 'Pendiente',
		pillClass: 'bg-[var(--surface-pill)] text-[var(--text-muted)] border-[var(--border)]',
		textClass: 'text-[var(--text-muted)]'
	},
	in_progress: {
		label: 'En progreso',
		pillClass: 'bg-[var(--info-subtle)] text-[var(--info)] border-[var(--info-border)]',
		textClass: 'text-[var(--info)]'
	},
	done: {
		label: 'Completado',
		pillClass:
			'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)]',
		textClass: 'text-[var(--text-technical)]'
	}
};

export function nextTopicStatus(status: SubjectItemStatus): SubjectItemStatus {
	if (status === 'pending') return 'in_progress';
	if (status === 'in_progress') return 'done';
	return 'pending';
}

export function getSubjectBadgeStyle(color: string): string {
	const safeColor = color && /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#10b981';
	return `background-color: color-mix(in srgb, ${safeColor} 14%, transparent); border-color: color-mix(in srgb, ${safeColor} 38%, transparent);`;
}

export function isMissingTableError(err: unknown): boolean {
	if (!err || typeof err !== 'object') return false;
	const code = (err as { code?: string }).code;
	return code === '42P01' || code === 'PGRST205';
}

export function isMissingColumnError(err: unknown): boolean {
	if (!err || typeof err !== 'object') return false;
	const code = (err as { code?: string }).code;
	return code === '42703' || code === 'PGRST204';
}

export function toNullableNumber(val: unknown): number | null {
	if (val === null || val === undefined || val === '') return null;
	const n = typeof val === 'number' ? val : Number(val);
	return Number.isFinite(n) ? n : null;
}

export function normalizeSubjectItem(raw: any): SubjectItem {
	return {
		...raw,
		weight: toNullableNumber(raw?.weight),
		grade: toNullableNumber(raw?.grade),
		sort_order: typeof raw?.sort_order === 'number' ? raw.sort_order : Number(raw?.sort_order || 0)
	} as SubjectItem;
}

function parseLocalDate(dateStr: string): Date {
	const [y, m, d] = dateStr.split('-').map(Number);
	return new Date(y, (m || 1) - 1, d || 1);
}

export function getDaysUntil(dueDate: string, fromDate = getTodayString()): number {
	const target = parseLocalDate(dueDate).getTime();
	const origin = parseLocalDate(fromDate).getTime();
	return Math.round((target - origin) / (1000 * 60 * 60 * 24));
}

export function formatDueCountdown(
	dueDate: string,
	fromDate = getTodayString()
): { label: string; tone: 'overdue' | 'today' | 'soon' | 'normal' } {
	const diff = getDaysUntil(dueDate, fromDate);
	if (diff < -1) return { label: `Hace ${Math.abs(diff)} días`, tone: 'overdue' };
	if (diff === -1) return { label: 'Ayer', tone: 'overdue' };
	if (diff === 0) return { label: 'Hoy', tone: 'today' };
	if (diff === 1) return { label: 'Mañana', tone: 'soon' };
	if (diff <= 4) return { label: `En ${diff} días`, tone: 'soon' };
	return { label: `En ${diff} días`, tone: 'normal' };
}

const SHORT_MONTHS_ES = [
	'ene',
	'feb',
	'mar',
	'abr',
	'may',
	'jun',
	'jul',
	'ago',
	'sep',
	'oct',
	'nov',
	'dic'
];

export function formatDueShortDate(dueDate: string): string {
	const [, m, d] = dueDate.split('-').map(Number);
	if (!m || !d) return dueDate;
	return `${d} ${SHORT_MONTHS_ES[m - 1] ?? ''}`;
}

export type SubjectEvaluationSummary = {
	weightedItems: SubjectItem[];
	totalConfiguredWeight: number;
	evaluatedWeight: number;
	pendingConfiguredWeight: number;
	remainingTo100Weight: number;
	unassignedWeight: number;
	weightedAverage: number | null;
	accumulatedScore: number;
	neededForPass: number | null;
	simpleGradedAverage: number | null;
	gradedCount: number;
};

export function computeSubjectEvaluation(items: SubjectItem[]): SubjectEvaluationSummary {
	const evaluable = items.filter((it) => it.kind === 'task' || it.kind === 'exam');
	const weightedItems = evaluable.filter((it) => {
		const w = toNullableNumber(it.weight);
		return w !== null && w > 0;
	});

	let totalConfiguredWeight = 0;
	let evaluatedWeight = 0;
	let weightedScoreSum = 0;

	for (const item of weightedItems) {
		const w = toNullableNumber(item.weight) ?? 0;
		const g = toNullableNumber(item.grade);
		totalConfiguredWeight += w;
		if (g !== null) {
			evaluatedWeight += w;
			weightedScoreSum += g * (w / 100);
		}
	}

	const round2 = (n: number) => Math.round(n * 100) / 100;

	totalConfiguredWeight = round2(totalConfiguredWeight);
	evaluatedWeight = round2(evaluatedWeight);
	const pendingConfiguredWeight = round2(Math.max(0, totalConfiguredWeight - evaluatedWeight));
	const remainingTo100Weight = round2(Math.max(0, 100 - evaluatedWeight));
	const unassignedWeight = round2(Math.max(0, 100 - totalConfiguredWeight));

	const weightedAverage =
		evaluatedWeight > 0 ? round2((weightedScoreSum / evaluatedWeight) * 100) : null;
	const accumulatedScore = round2(weightedScoreSum);

	let neededForPass: number | null = null;
	if (remainingTo100Weight > 0) {
		const rawNeeded = ((5 - accumulatedScore) / remainingTo100Weight) * 100;
		neededForPass = round2(Math.max(0, rawNeeded));
	}

	const gradedItems = evaluable.filter((it) => toNullableNumber(it.grade) !== null);
	const simpleGradedAverage =
		gradedItems.length > 0
			? round2(
					gradedItems.reduce((acc, it) => acc + (toNullableNumber(it.grade) ?? 0), 0) /
						gradedItems.length
				)
			: null;

	return {
		weightedItems,
		totalConfiguredWeight,
		evaluatedWeight,
		pendingConfiguredWeight,
		remainingTo100Weight,
		unassignedWeight,
		weightedAverage,
		accumulatedScore,
		neededForPass,
		simpleGradedAverage,
		gradedCount: gradedItems.length
	};
}

export function getNextSubjectMilestone(
	items: SubjectItem[],
	today = getTodayString()
): SubjectItem | null {
	const dated = items
		.filter(
			(it) =>
				(it.kind === 'task' || it.kind === 'exam') &&
				it.status !== 'done' &&
				Boolean(it.due_date)
		)
		.sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));

	if (dated.length === 0) return null;
	const upcoming = dated.find((it) => (it.due_date || '') >= today);
	return upcoming ?? dated[0];
}

export function createDemoSubjectsData(today = getTodayString()): {
	subjects: Subject[];
	items: SubjectItem[];
} {
	const nowIso = new Date().toISOString();
	const subjects: Subject[] = [
		{
			id: 'demo-subj-eda',
			user_id: 'demo-user',
			name: 'Estructuras de Datos y Algoritmos',
			short_name: 'EDA',
			color: '#10b981',
			classroom: 'Aula 2.4',
			professor: 'Dr. Martín',
			semester: '2026 · Q1',
			is_archived: false,
			created_at: nowIso
		},
		{
			id: 'demo-subj-so',
			user_id: 'demo-user',
			name: 'Sistemas Operativos',
			short_name: 'SO',
			color: '#0ea5e9',
			classroom: 'Lab 1.2',
			professor: 'Dra. Navarro',
			semester: '2026 · Q1',
			is_archived: false,
			created_at: nowIso
		},
		{
			id: 'demo-subj-bd',
			user_id: 'demo-user',
			name: 'Bases de Datos',
			short_name: 'BD',
			color: '#f59e0b',
			classroom: 'Aula 3.1',
			professor: 'Prof. Ortega',
			semester: '2026 · Q1',
			is_archived: false,
			created_at: nowIso
		}
	];

	const items: SubjectItem[] = [
		{
			id: 'demo-item-1',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'topic',
			title: 'Tema 1 · Complejidad asintótica y recurrencias',
			status: 'done',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 1,
			created_at: nowIso
		},
		{
			id: 'demo-item-2',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'topic',
			title: 'Tema 2 · Árboles equilibrados (AVL y Rojo-Negro)',
			status: 'done',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 2,
			created_at: nowIso
		},
		{
			id: 'demo-item-3',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'topic',
			title: 'Tema 3 · Grafos y caminos mínimos',
			status: 'in_progress',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 3,
			created_at: nowIso
		},
		{
			id: 'demo-item-4',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'topic',
			title: 'Tema 4 · Programación dinámica',
			status: 'pending',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 4,
			created_at: nowIso
		},
		{
			id: 'demo-item-5',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'task',
			title: 'Práctica 1 · Implementación de árbol AVL',
			status: 'done',
			due_date: shiftDate(today, -5),
			weight: 20,
			grade: 8.8,
			sort_order: 5,
			created_at: nowIso
		},
		{
			id: 'demo-item-6',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'task',
			title: 'Práctica 2 · Rutas mínimas con Dijkstra',
			status: 'pending',
			due_date: shiftDate(today, 2),
			weight: 20,
			grade: null,
			sort_order: 6,
			created_at: nowIso
		},
		{
			id: 'demo-item-7',
			user_id: 'demo-user',
			subject_id: 'demo-subj-eda',
			kind: 'exam',
			title: 'Parcial Temas 1–3',
			status: 'pending',
			due_date: shiftDate(today, 6),
			weight: 30,
			grade: null,
			sort_order: 7,
			created_at: nowIso
		},
		{
			id: 'demo-item-8',
			user_id: 'demo-user',
			subject_id: 'demo-subj-so',
			kind: 'topic',
			title: 'Tema 1 · Gestión de procesos e hilos',
			status: 'done',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 1,
			created_at: nowIso
		},
		{
			id: 'demo-item-9',
			user_id: 'demo-user',
			subject_id: 'demo-subj-so',
			kind: 'topic',
			title: 'Tema 2 · Sincronización y semáforos',
			status: 'in_progress',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 2,
			created_at: nowIso
		},
		{
			id: 'demo-item-10',
			user_id: 'demo-user',
			subject_id: 'demo-subj-so',
			kind: 'exam',
			title: 'Control de laboratorio · Concurrencia',
			status: 'pending',
			due_date: shiftDate(today, 1),
			weight: 25,
			grade: null,
			sort_order: 3,
			created_at: nowIso
		},
		{
			id: 'demo-item-11',
			user_id: 'demo-user',
			subject_id: 'demo-subj-bd',
			kind: 'topic',
			title: 'Tema 1 · Modelo Relacional y Álgebra',
			status: 'done',
			due_date: null,
			weight: null,
			grade: null,
			sort_order: 1,
			created_at: nowIso
		},
		{
			id: 'demo-item-12',
			user_id: 'demo-user',
			subject_id: 'demo-subj-bd',
			kind: 'task',
			title: 'Entrega diseño E/R y normalización',
			status: 'done',
			due_date: shiftDate(today, -3),
			weight: 30,
			grade: 7.9,
			sort_order: 2,
			created_at: nowIso
		},
		{
			id: 'demo-item-13',
			user_id: 'demo-user',
			subject_id: 'demo-subj-bd',
			kind: 'task',
			title: 'Consultas SQL avanzadas y vistas',
			status: 'pending',
			due_date: shiftDate(today, 10),
			weight: 20,
			grade: null,
			sort_order: 3,
			created_at: nowIso
		}
	];

	return { subjects, items };
}
