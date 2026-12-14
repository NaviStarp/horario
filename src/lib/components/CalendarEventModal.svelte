<script lang="ts">
	import type { CalendarEvent, CalendarEventType, Subject } from '#lib/types/database';
	import { EVENT_CATEGORIES } from '#lib/types/database';
	import {
		X,
		GraduationCap,
		CheckCircle2,
		Bell,
		Calendar as CalendarIcon,
		Save,
		Loader2
	} from 'lucide-svelte';

	let {
		show = false,
		initialDate = '',
		initialTitle = '',
		initialCategory = 'examen' as CalendarEventType,
		editingEvent = null,
		subjects = [],
		onSave,
		onClose
	}: {
		show: boolean;
		initialDate: string;
		initialTitle?: string;
		initialCategory?: CalendarEventType;
		editingEvent?: CalendarEvent | null;
		subjects?: Subject[];
		onSave: (eventData: Partial<CalendarEvent>) => Promise<void>;
		onClose: () => void;
	} = $props();

	let title = $state('');
	let category = $state<CalendarEventType>('evento');
	let eventDate = $state('');
	let eventTime = $state('');
	let description = $state('');
	let selectedSubjectId = $state('');
	let isSaving = $state(false);
	let errorMessage = $state<string | null>(null);

	let selectableSubjects = $derived(
		subjects.filter((s) => !s.is_archived || s.id === editingEvent?.subject_id)
	);

	// Sincronizar formulario al abrir o cambiar de evento a editar
	$effect(() => {
		if (show) {
			if (editingEvent) {
				title = editingEvent.title;
				category = (editingEvent.category as CalendarEventType) || 'evento';
				eventDate = editingEvent.event_date;
				eventTime = editingEvent.event_time ? editingEvent.event_time.slice(0, 5) : '';
				description = editingEvent.description || '';
				selectedSubjectId = editingEvent.subject_id || '';
			} else {
				title = initialTitle || '';
				category = initialCategory || 'examen';
				eventDate = initialDate || new Date().toISOString().slice(0, 10);
				eventTime = '';
				description = '';
				selectedSubjectId = '';
			}
			errorMessage = null;
		}
	});

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && show) {
			onClose();
		}
	}

	async function handleSubmit() {
		if (!title.trim()) {
			errorMessage = 'Por favor escribe un título para el evento.';
			return;
		}
		if (!eventDate) {
			errorMessage = 'Selecciona una fecha válida.';
			return;
		}

		isSaving = true;
		errorMessage = null;
		try {
			await onSave({
				id: editingEvent ? editingEvent.id : undefined,
				title: title.trim(),
				category,
				event_date: eventDate,
				event_time: eventTime.trim() ? eventTime.trim() : null,
				description: description.trim(),
				subject_id: selectedSubjectId || null,
				is_completed: editingEvent ? editingEvent.is_completed : false
			});
			onClose();
		} catch (err: any) {
			console.error('Error al guardar evento:', err);
			errorMessage = err?.message || 'Error al guardar el evento.';
		} finally {
			isSaving = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if show}
	<div
		class="fixed inset-0 z-50 bg-[var(--backdrop-scrim)] backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
		role="dialog"
		aria-modal="true"
	>
		<div
			class="cad-corners w-full max-w-lg bg-[var(--surface-card)] border border-[var(--border-hover)] rounded-[var(--radius-lg)] shadow-[var(--shadow-float)] p-5 sm:p-6 space-y-5 my-8"
		>
			<!-- Cabecera -->
			<div class="flex items-center justify-between">
				<h2 class="text-base font-semibold text-[var(--text-primary)] tracking-[-0.015em]">
					{editingEvent ? 'Editar evento' : 'Nuevo evento'}
				</h2>

				<div class="flex items-center gap-2">
					<kbd class="kbd-key hidden sm:inline-flex">ESC</kbd>
					<button
						type="button"
						onclick={onClose}
						class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] transition-colors cursor-pointer"
						title="Cerrar (Esc)"
					>
						<X class="w-4 h-4" />
					</button>
				</div>
			</div>

			{#if errorMessage}
				<div class="p-3 rounded-[var(--radius-sm)] bg-[var(--danger-subtle)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
					{errorMessage}
				</div>
			{/if}

			<form
				onsubmit={(e) => {
					e.preventDefault();
					handleSubmit();
				}}
				class="space-y-4 text-xs"
			>
				<!-- Selector de Categoría / Tipo -->
				<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
					{#each Object.entries(EVENT_CATEGORIES) as [catKey, meta]}
						{@const isSelected = category === catKey}
						<button
							type="button"
							onclick={() => (category = catKey as CalendarEventType)}
							class="px-3 py-2.5 rounded-[var(--radius-sm)] border text-left flex items-center gap-2 transition-colors cursor-pointer
								{isSelected
								? `${meta.bgClass} ${meta.borderClass}`
								: 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-muted)]'}"
						>
							{#if catKey === 'examen'}
								<GraduationCap class="w-3.5 h-3.5 {meta.textClass} flex-shrink-0" />
							{:else if catKey === 'tarea'}
								<CheckCircle2 class="w-3.5 h-3.5 {meta.textClass} flex-shrink-0" />
							{:else if catKey === 'recordatorio'}
								<Bell class="w-3.5 h-3.5 {meta.textClass} flex-shrink-0" />
							{:else}
								<CalendarIcon class="w-3.5 h-3.5 {meta.textClass} flex-shrink-0" />
							{/if}
							<span class="font-medium text-xs {isSelected ? meta.textClass : 'text-[var(--text-primary)]'}">
								{catKey.charAt(0).toUpperCase() + catKey.slice(1)}
							</span>
						</button>
					{/each}
				</div>

				<!-- Título -->
				<div>
					<label class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium" for="event-title">
						Título
					</label>
					<input
						id="event-title"
						type="text"
						bind:value={title}
						placeholder="Ej: Examen de Álgebra, Entrega proyecto..."
						required
						class="input-blueprint w-full px-3.5 py-2 text-xs"
					/>
				</div>

				<!-- Fecha y Hora -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<div>
						<label class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium" for="event-date">
							Fecha
						</label>
						<input
							id="event-date"
							type="date"
							bind:value={eventDate}
							required
							class="input-blueprint w-full px-3.5 py-2 text-xs font-mono"
						/>
					</div>

					<div>
						<label class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium" for="event-time">
							Hora (opcional)
						</label>
						<input
							id="event-time"
							type="time"
							bind:value={eventTime}
							placeholder="HH:MM"
							class="input-blueprint w-full px-3.5 py-2 text-xs font-mono"
						/>
					</div>
				</div>

				<!-- Asignatura opcional -->
				{#if selectableSubjects.length > 0}
					<div>
						<label class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium" for="event-subject">
							Asignatura (opcional)
						</label>
						<select
							id="event-subject"
							bind:value={selectedSubjectId}
							class="input-blueprint w-full px-3.5 py-2 text-xs"
						>
							<option value="">Sin asignatura</option>
							{#each selectableSubjects as subj (subj.id)}
								<option value={subj.id}>{subj.short_name} · {subj.name}</option>
							{/each}
						</select>
					</div>
				{/if}

				<!-- Descripción o Notas -->
				<div>
					<label class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium" for="event-description">
						Notas (opcional)
					</label>
					<textarea
						id="event-description"
						bind:value={description}
						rows="3"
						placeholder="Temas, detalles o recordatorio..."
						class="input-blueprint w-full p-3 leading-relaxed resize-y text-xs"
					></textarea>
				</div>

				<!-- Botones de Acción -->
				<div class="flex items-center justify-end gap-2 pt-2">
					<button
						type="button"
						onclick={onClose}
						disabled={isSaving}
						class="btn-ghost px-4 py-2 cursor-pointer"
					>
						Cancelar
					</button>

					<button
						type="submit"
						disabled={isSaving}
						class="btn-cta inline-flex items-center gap-1.5 px-5 py-2 text-xs disabled:opacity-50 cursor-pointer"
					>
						{#if isSaving}
							<Loader2 class="w-3.5 h-3.5 animate-spin" />
							<span>Guardando...</span>
						{:else}
							<Save class="w-3.5 h-3.5" />
							<span>{editingEvent ? 'Guardar' : 'Añadir'}</span>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
