<script lang="ts">
	import type { CalendarEvent, CalendarEventType, Subject, SubjectItem } from '#lib/types/database';
	import { EVENT_CATEGORIES } from '#lib/types/database';
	import { getSubjectBadgeStyle, toNullableNumber } from '#lib/utils/subjects';
	import { resolve } from '$app/paths';
	import {
		Plus,
		CheckCircle2,
		Circle,
		Trash2,
		Edit3
	} from 'lucide-svelte';

	let {
		events = [],
		subjects = [],
		subjectItems = [],
		viewingDate,
		onOpenAddModal,
		onToggleComplete,
		onToggleSubjectItem,
		onEditEvent,
		onDeleteEvent
	}: {
		events: CalendarEvent[];
		subjects?: Subject[];
		subjectItems?: SubjectItem[];
		viewingDate: string;
		onOpenAddModal: () => void;
		onToggleComplete: (eventId: string, currentCompleted: boolean) => Promise<void>;
		onToggleSubjectItem?: (item: SubjectItem) => Promise<void>;
		onEditEvent: (event: CalendarEvent) => void;
		onDeleteEvent: (eventId: string) => Promise<void>;
	} = $props();

	let subjectMap = $derived.by(() => {
		const map: Record<string, Subject> = {};
		for (const s of subjects) map[s.id] = s;
		return map;
	});

	// Filtrar y ordenar eventos del día seleccionado:
	// No completados primero, luego por hora, luego completados
	let dayEvents = $derived(
		events
			.filter((e) => e.event_date === viewingDate)
			.sort((a, b) => {
				if (a.is_completed !== b.is_completed) {
					return a.is_completed ? 1 : -1;
				}
				if (a.event_time && b.event_time) {
					return a.event_time.localeCompare(b.event_time);
				}
				if (a.event_time && !b.event_time) return -1;
				if (!a.event_time && b.event_time) return 1;
				return 0;
			})
	);

	// Entregas y exámenes de asignaturas cuya fecha límite coincide con viewingDate
	let daySubjectItems = $derived(
		subjectItems
			.filter(
				(it) =>
					(it.kind === 'task' || it.kind === 'exam') &&
					it.due_date === viewingDate &&
					!subjectMap[it.subject_id]?.is_archived
			)
			.sort((a, b) => {
				const aDone = a.status === 'done';
				const bDone = b.status === 'done';
				if (aDone !== bDone) return aDone ? 1 : -1;
				if (a.kind !== b.kind) return a.kind === 'exam' ? -1 : 1;
				return 0;
			})
	);

	let totalAgendaCount = $derived(dayEvents.length + daySubjectItems.length);
	let examsCount = $derived(
		dayEvents.filter((e) => e.category === 'examen' && !e.is_completed).length +
			daySubjectItems.filter((it) => it.kind === 'exam' && it.status !== 'done').length
	);
</script>

<div class="blueprint-frame bg-[var(--surface-card)]">
	<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

	<!-- Encabezado estructural -->
	<div class="px-[var(--cell-pad)] py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3">
		<div class="flex items-center gap-2.5 flex-wrap">
			<h2 class="font-semibold text-[15px] text-[var(--text-primary)] tracking-[-0.015em]">
				Agenda
			</h2>
			{#if totalAgendaCount > 0}
				<span class="pill !py-0 !px-1.5 !text-[10px]">
					{totalAgendaCount}
				</span>
			{/if}
			{#if examsCount > 0}
				<span class="pill !py-0.5 !px-2 !text-[10px] !border-[var(--danger-border)] !bg-[var(--danger-subtle)] !text-[var(--danger)]">
					{examsCount} {examsCount === 1 ? 'examen' : 'exámenes'}
				</span>
			{/if}
		</div>

		<button
			type="button"
			onclick={onOpenAddModal}
			class="btn-cta inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
		>
			<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
			<span>Añadir</span>
		</button>
	</div>

	<!-- Lista de Eventos del Día -->
	<div class="p-[var(--cell-pad)]">
		{#if totalAgendaCount === 0}
			<div class="py-4 px-3.5 flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)]">
				<p class="text-xs text-[var(--text-dim)]">
					Sin exámenes ni tareas para este día.
				</p>
				<button
					type="button"
					onclick={onOpenAddModal}
					class="font-mono text-xs font-medium text-[var(--text-technical)] hover:underline cursor-pointer flex-shrink-0 ml-2"
				>
					+ Programar
				</button>
			</div>
		{:else}
			<div class="divide-y divide-[var(--border-subtle)] -mx-2">
				{#each dayEvents as event (event.id)}
					{@const meta = EVENT_CATEGORIES[event.category as CalendarEventType] || EVENT_CATEGORIES.evento}
					{@const eventSubj = event.subject_id ? subjectMap[event.subject_id] : null}
					<div
						class="group relative pl-4 pr-2 py-2.5 rounded-[var(--radius-sm)] transition-colors flex items-start justify-between gap-2.5
							{event.is_completed
								? 'opacity-50'
								: 'hover:bg-[var(--surface-hover)]'}"
					>
						<!-- Barra lateral de color según categoría -->
						<span class="absolute left-1 top-2.5 bottom-2.5 w-[2px] {meta.dotClass}"></span>

						<div class="flex items-start gap-2.5 flex-1 min-w-0">
							<button
								type="button"
								onclick={() => onToggleComplete(event.id, event.is_completed)}
								class="mt-0.5 text-[var(--text-dim)] hover:text-[var(--primary)] transition-colors cursor-pointer flex-shrink-0"
								title={event.is_completed ? 'Marcar como pendiente' : 'Marcar como completado'}
							>
								{#if event.is_completed}
									<CheckCircle2 class="w-4 h-4 text-[var(--primary)]" />
								{:else}
									<Circle class="w-4 h-4 hover:text-[var(--primary)]" />
								{/if}
							</button>

							<div class="flex-1 min-w-0">
								<div class="flex items-center gap-2 text-[11px] mb-0.5 flex-wrap">
									<span class="font-mono font-medium {meta.textClass}">
										{meta.label}
									</span>
									{#if eventSubj}
										<a
											href="{resolve('/asignaturas')}?id={encodeURIComponent(eventSubj.id)}"
											class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-[var(--text-primary)] hover:opacity-85"
											style={getSubjectBadgeStyle(eventSubj.color)}
										>
											<span class="w-1.5 h-1.5 rounded-full" style="background-color: {eventSubj.color};"></span>
											{eventSubj.short_name}
										</a>
									{/if}
									{#if event.event_time}
										<span class="text-[var(--text-dim)] font-mono tabular-nums">
											· {event.event_time.slice(0, 5)}
										</span>
									{/if}
								</div>

								<p
									class="text-sm font-medium leading-snug break-words
										{event.is_completed ? 'line-through text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}"
								>
									{event.title}
								</p>

								{#if event.description}
									<p class="text-xs text-[var(--text-muted)] mt-1 leading-relaxed whitespace-pre-line">
										{event.description}
									</p>
								{/if}
							</div>
						</div>

						<!-- Acciones -->
						<div class="touch-actions flex items-center gap-0.5 flex-shrink-0">
							<button
								type="button"
								onclick={() => onEditEvent(event)}
								class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] transition-colors cursor-pointer"
								title="Editar evento"
							>
								<Edit3 class="w-3.5 h-3.5" />
							</button>

							<button
								type="button"
								onclick={() => onDeleteEvent(event.id)}
								class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors cursor-pointer"
								title="Eliminar evento"
							>
								<Trash2 class="w-3.5 h-3.5" />
							</button>
						</div>
					</div>
				{/each}

				{#each daySubjectItems as item (item.id)}
					{@const subj = subjectMap[item.subject_id]}
					{@const isDone = item.status === 'done'}
					{@const isExam = item.kind === 'exam'}
					{@const weightNum = toNullableNumber(item.weight)}
					<div
						class="group relative pl-4 pr-2 py-2.5 rounded-[var(--radius-sm)] transition-colors flex items-start justify-between gap-2.5
							{isDone ? 'opacity-50' : 'hover:bg-[var(--surface-hover)]'}"
					>
						<span
							class="absolute left-1 top-2.5 bottom-2.5 w-[2px]"
							style="background-color: {subj?.color || 'var(--primary)'};"
						></span>

						<div class="flex items-start gap-2.5 flex-1 min-w-0">
							<button
								type="button"
								onclick={() => onToggleSubjectItem && onToggleSubjectItem(item)}
								class="mt-0.5 text-[var(--text-dim)] hover:text-[var(--primary)] transition-colors cursor-pointer flex-shrink-0"
								title={isDone ? 'Marcar como pendiente' : 'Marcar como completado'}
							>
								{#if isDone}
									<CheckCircle2 class="w-4 h-4 text-[var(--primary)]" />
								{:else}
									<Circle class="w-4 h-4 hover:text-[var(--primary)]" />
								{/if}
							</button>

							<div class="flex-1 min-w-0">
								<div class="flex items-center gap-2 text-[11px] mb-0.5 flex-wrap">
									{#if subj}
										<a
											href="{resolve('/asignaturas')}?id={encodeURIComponent(subj.id)}"
											class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-[var(--text-primary)] hover:opacity-85"
											style={getSubjectBadgeStyle(subj.color)}
										>
											<span class="w-1.5 h-1.5 rounded-full" style="background-color: {subj.color};"></span>
											{subj.short_name}
										</a>
									{/if}
									<span class="font-mono font-medium {isExam ? 'text-[var(--danger)]' : 'text-[var(--info)]'}">
										{isExam ? 'Examen' : 'Entrega'}
									</span>
									{#if weightNum !== null}
										<span class="text-[var(--text-dim)] font-mono tabular-nums">
											· {weightNum}%
										</span>
									{/if}
								</div>

								<p
									class="text-sm font-medium leading-snug break-words
										{isDone ? 'line-through text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}"
								>
									{item.title}
								</p>
							</div>
						</div>

						{#if subj}
							<a
								href="{resolve('/asignaturas')}?id={encodeURIComponent(subj.id)}"
								class="font-mono text-[10px] text-[var(--text-dim)] hover:text-[var(--text-technical)] px-1.5 py-1 flex-shrink-0"
								title="Abrir asignatura"
							>
								Ver
							</a>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>
