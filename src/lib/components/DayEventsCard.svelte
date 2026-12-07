<script lang="ts">
	import type { CalendarEvent, CalendarEventType } from '#lib/types/database';
	import { EVENT_CATEGORIES } from '#lib/types/database';
	import {
		Plus,
		CheckCircle2,
		Circle,
		Trash2,
		Edit3
	} from 'lucide-svelte';

	let {
		events = [],
		viewingDate,
		onOpenAddModal,
		onToggleComplete,
		onEditEvent,
		onDeleteEvent
	}: {
		events: CalendarEvent[];
		viewingDate: string;
		onOpenAddModal: () => void;
		onToggleComplete: (eventId: string, currentCompleted: boolean) => Promise<void>;
		onEditEvent: (event: CalendarEvent) => void;
		onDeleteEvent: (eventId: string) => Promise<void>;
	} = $props();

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

	let examsCount = $derived(dayEvents.filter((e) => e.category === 'examen' && !e.is_completed).length);
</script>

<div class="glass-panel p-5 sm:p-6 transition-all">
	<!-- Encabezado limpio -->
	<div class="flex items-center justify-between mb-4">
		<div class="flex items-center gap-2.5">
			<h2 class="font-semibold text-base text-[#f3f4f6] tracking-tight">
				Agenda
			</h2>
			{#if dayEvents.length > 0}
				<span class="text-xs font-mono px-2 py-0.5 rounded-full bg-white/[0.04] text-[#9ca3af]">
					{dayEvents.length}
				</span>
			{/if}
			{#if examsCount > 0}
				<span class="px-2 py-0.5 rounded-full bg-[#ef4444]/15 text-[11px] font-medium text-[#ef4444]">
					{examsCount} {examsCount === 1 ? 'examen' : 'exámenes'}
				</span>
			{/if}
		</div>

		<button
			type="button"
			onclick={onOpenAddModal}
			class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#030605] bg-[#10b981] hover:bg-[#34d399] rounded-full transition-all cursor-pointer"
		>
			<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
			<span>Añadir</span>
		</button>
	</div>

	<!-- Lista de Eventos del Día -->
	{#if dayEvents.length === 0}
		<div class="py-5 px-3 flex items-center justify-between rounded-xl bg-white/[0.02]">
			<p class="text-xs text-[#64748b]">
				Sin exámenes ni tareas para este día.
			</p>
			<button
				type="button"
				onclick={onOpenAddModal}
				class="text-xs font-medium text-[#34d399] hover:underline cursor-pointer flex-shrink-0 ml-2"
			>
				+ Programar
			</button>
		</div>
	{:else}
		<div class="space-y-1.5">
			{#each dayEvents as event (event.id)}
				{@const meta = EVENT_CATEGORIES[event.category as CalendarEventType] || EVENT_CATEGORIES.evento}
				<div
					class="group relative pl-3.5 pr-2.5 py-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 overflow-hidden
						{event.is_completed
							? 'opacity-50'
							: 'bg-white/[0.02] hover:bg-white/[0.04]'}"
				>
					<!-- Barra lateral de color según categoría -->
					<span class="absolute left-0 top-2 bottom-2 w-[3px] rounded-full {meta.dotClass}"></span>

					<div class="flex items-start gap-2.5 flex-1 min-w-0">
						<button
							type="button"
							onclick={() => onToggleComplete(event.id, event.is_completed)}
							class="mt-0.5 text-[#64748b] hover:text-[#10b981] transition-colors cursor-pointer flex-shrink-0"
							title={event.is_completed ? 'Marcar como pendiente' : 'Marcar como completado'}
						>
							{#if event.is_completed}
								<CheckCircle2 class="w-4 h-4 text-[#10b981]" />
							{:else}
								<Circle class="w-4 h-4 hover:text-[#10b981]" />
							{/if}
						</button>

						<div class="flex-1 min-w-0">
							<div class="flex items-center gap-2 text-[11px] mb-0.5">
								<span class="font-medium {meta.textClass}">
									{meta.label}
								</span>
								{#if event.event_time}
									<span class="text-[#64748b] font-mono">
										· {event.event_time.slice(0, 5)}
									</span>
								{/if}
							</div>

							<p
								class="text-sm font-medium leading-snug break-words
									{event.is_completed ? 'line-through text-[#64748b]' : 'text-[#f3f4f6]'}"
							>
								{event.title}
							</p>

							{#if event.description}
								<p class="text-xs text-[#9ca3af] mt-1 leading-relaxed whitespace-pre-line">
									{event.description}
								</p>
							{/if}
						</div>
					</div>

					<!-- Acciones -->
					<div class="flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex-shrink-0">
						<button
							type="button"
							onclick={() => onEditEvent(event)}
							class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] transition-colors cursor-pointer"
							title="Editar evento"
						>
							<Edit3 class="w-3.5 h-3.5" />
						</button>

						<button
							type="button"
							onclick={() => onDeleteEvent(event.id)}
							class="p-1.5 rounded-lg text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors cursor-pointer"
							title="Eliminar evento"
						>
							<Trash2 class="w-3.5 h-3.5" />
						</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
