export type ScheduleBlock = {
	id: string;
	user_id: string;
	day_group: 'weekdays' | 'weekend' | 'all' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday' | string;
	start_time: string; // 'HH:MM' or 'HH:MM:SS'
	end_time: string;   // 'HH:MM' or 'HH:MM:SS'
	title: string;
	category: 'rutina' | 'estudio' | 'trabajo' | 'entreno' | 'ocio' | string;
	sort_order: number;
};

export type DailyLog = {
	id: string;
	user_id: string;
	log_date: string; // 'YYYY-MM-DD'
	completed_blocks: string[]; // IDs of schedule_blocks
	custom_adjustments?: Record<string, any>;
	diary_content: string;
	mood?: string | null;
	updated_at?: string;
};

export type QuickNote = {
	id: string;
	user_id: string;
	content: string;
	is_pinned: boolean;
	is_archived: boolean;
	subject_id?: string | null;
	created_at: string;
};

export type CategoryMeta = {
	id: string;
	label: string;
	bgClass: string;
	textClass: string;
	borderClass: string;
	dotClass: string;
};

export const CATEGORIES: Record<string, CategoryMeta> = {
	rutina: {
		id: 'rutina',
		label: 'Rutina',
		bgClass: 'bg-[var(--primary-subtle)]',
		textClass: 'text-[var(--text-technical)]',
		borderClass: 'border-[var(--border-emerald)]',
		dotClass: 'bg-[var(--primary)]'
	},
	estudio: {
		id: 'estudio',
		label: 'Estudio',
		bgClass: 'bg-[var(--info-subtle)]',
		textClass: 'text-[var(--info)]',
		borderClass: 'border-[var(--info-border)]',
		dotClass: 'bg-[var(--info)]'
	},
	trabajo: {
		id: 'trabajo',
		label: 'Trabajo',
		bgClass: 'bg-[var(--warning-subtle)]',
		textClass: 'text-[var(--warning)]',
		borderClass: 'border-[var(--warning-border)]',
		dotClass: 'bg-[var(--warning)]'
	},
	entreno: {
		id: 'entreno',
		label: 'Entrenamiento',
		bgClass: 'bg-[var(--danger-subtle)]',
		textClass: 'text-[var(--danger)]',
		borderClass: 'border-[var(--danger-border)]',
		dotClass: 'bg-[var(--danger)]'
	},
	ocio: {
		id: 'ocio',
		label: 'Ocio',
		bgClass: 'bg-[var(--surface-pill)]',
		textClass: 'text-[var(--text-muted)]',
		borderClass: 'border-[var(--border-hover)]',
		dotClass: 'bg-[var(--text-muted)]'
	}
};

export type CalendarEventType = 'examen' | 'tarea' | 'recordatorio' | 'evento';

export type CalendarEvent = {
	id: string;
	user_id: string;
	title: string;
	event_date: string; // 'YYYY-MM-DD'
	event_time?: string | null; // 'HH:MM'
	category: CalendarEventType | string;
	description?: string;
	is_completed: boolean;
	subject_id?: string | null;
	created_at?: string;
};

export type Subject = {
	id: string;
	user_id: string;
	name: string;
	short_name: string;
	color: string;
	classroom?: string | null;
	professor?: string | null;
	semester?: string | null;
	is_archived: boolean;
	created_at?: string;
};

export type SubjectItemKind = 'topic' | 'task' | 'exam';
export type SubjectItemStatus = 'pending' | 'in_progress' | 'done';

export type SubjectItem = {
	id: string;
	user_id: string;
	subject_id: string;
	kind: SubjectItemKind;
	title: string;
	status: SubjectItemStatus;
	due_date?: string | null; // 'YYYY-MM-DD'
	weight?: number | null; // 0..100
	grade?: number | null; // 0..10
	sort_order: number;
	created_at?: string;
};

export type EventCategoryMeta = {
	id: CalendarEventType;
	label: string;
	badgeClass: string;
	borderClass: string;
	textClass: string;
	bgClass: string;
	dotClass: string;
	iconName: 'GraduationCap' | 'CheckSquare' | 'Bell' | 'Calendar';
};

export const EVENT_CATEGORIES: Record<CalendarEventType, EventCategoryMeta> = {
	examen: {
		id: 'examen',
		label: 'Examen / Prueba',
		badgeClass: 'bg-[var(--danger-subtle)] text-[var(--danger)] border-[var(--danger-border)]',
		borderClass: 'border-[var(--danger-border)]',
		textClass: 'text-[var(--danger)]',
		bgClass: 'bg-[var(--danger-subtle)]',
		dotClass: 'bg-[var(--danger)]',
		iconName: 'GraduationCap'
	},
	tarea: {
		id: 'tarea',
		label: 'Tarea / Entrega',
		badgeClass: 'bg-[var(--info-subtle)] text-[var(--info)] border-[var(--info-border)]',
		borderClass: 'border-[var(--info-border)]',
		textClass: 'text-[var(--info)]',
		bgClass: 'bg-[var(--info-subtle)]',
		dotClass: 'bg-[var(--info)]',
		iconName: 'CheckSquare'
	},
	recordatorio: {
		id: 'recordatorio',
		label: 'Recordatorio',
		badgeClass: 'bg-[var(--warning-subtle)] text-[var(--warning)] border-[var(--warning-border)]',
		borderClass: 'border-[var(--warning-border)]',
		textClass: 'text-[var(--warning)]',
		bgClass: 'bg-[var(--warning-subtle)]',
		dotClass: 'bg-[var(--warning)]',
		iconName: 'Bell'
	},
	evento: {
		id: 'evento',
		label: 'Evento / Cita',
		badgeClass: 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)]',
		borderClass: 'border-[var(--border-emerald)]',
		textClass: 'text-[var(--text-technical)]',
		bgClass: 'bg-[var(--primary-subtle)]',
		dotClass: 'bg-[var(--primary)]',
		iconName: 'Calendar'
	}
};
