<script lang="ts">
	import type { CalendarEvent, CalendarEventType } from '#lib/types/database';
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
		onSave,
		onClose
	}: {
		show: boolean;
		initialDate: string;
		initialTitle?: string;
		initialCategory?: CalendarEventType;
		editingEvent?: CalendarEvent | null;
		onSave: (eventData: Partial<CalendarEvent>) => Promise<void>;
		onClose: () => void;
	} = $props();

	let title = $state('');
	let category = $state<CalendarEventType>('evento');
	let eventDate = $state('');
	let eventTime = $state('');
	let description = $state('');
	let isSaving = $state(false);
	let errorMessage = $state<string | null>(null);

	// Sincronizar formulario al abrir o cambiar de evento a editar
	$effect(() => {
		if (show) {
			if (editingEvent) {
				title = editingEvent.title;
				category = (editingEvent.category as CalendarEventType) || 'evento';
				eventDate = editingEvent.event_date;
				eventTime = editingEvent.event_time ? editingEvent.event_time.slice(0, 5) : '';
				description = editingEvent.description || '';
			} else {
				title = initialTitle || '';
				category = initialCategory || 'examen';
				eventDate = initialDate || new Date().toISOString().slice(0, 10);
				eventTime = '';
				description = '';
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
		class="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
		role="dialog"
		aria-modal="true"
	>
		<div
			class="w-full max-w-lg bg-[#080e0b] border border-white/[0.1] rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] p-5 sm:p-6 space-y-5 my-8"
		>
			<!-- Cabecera -->
			<div class="flex items-center justify-between">
				<h2 class="text-base font-semibold text-[#f3f4f6] tracking-tight">
					{editingEvent ? 'Editar evento' : 'Nuevo evento'}
				</h2>

				<button
					type="button"
					onclick={onClose}
					class="p-1.5 rounded-full text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.06] transition-colors cursor-pointer"
					title="Cerrar (Esc)"
				>
					<X class="w-4 h-4" />
				</button>
			</div>

			{#if errorMessage}
				<div class="p-3 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 text-xs text-[#ef4444]">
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
							class="px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer
								{isSelected
								? `${meta.bgClass} ${meta.borderClass}`
								: 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.15] text-[#9ca3af]'}"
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
							<span class="font-medium text-xs {isSelected ? meta.textClass : 'text-[#f3f4f6]'}">
								{catKey.charAt(0).toUpperCase() + catKey.slice(1)}
							</span>
						</button>
					{/each}
				</div>

				<!-- Título -->
				<div>
					<label class="block text-[#9ca3af] mb-1.5 font-medium" for="event-title">
						Título
					</label>
					<input
						id="event-title"
						type="text"
						bind:value={title}
						placeholder="Ej: Examen de Álgebra, Entrega proyecto..."
						required
						class="w-full px-3.5 py-2.5 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] placeholder-[#64748b] focus:outline-none transition-all text-xs"
					/>
				</div>

				<!-- Fecha y Hora -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<div>
						<label class="block text-[#9ca3af] mb-1.5 font-medium" for="event-date">
							Fecha
						</label>
						<input
							id="event-date"
							type="date"
							bind:value={eventDate}
							required
							class="w-full px-3.5 py-2 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] focus:outline-none transition-all text-xs font-mono"
						/>
					</div>

					<div>
						<label class="block text-[#9ca3af] mb-1.5 font-medium" for="event-time">
							Hora (opcional)
						</label>
						<input
							id="event-time"
							type="time"
							bind:value={eventTime}
							placeholder="HH:MM"
							class="w-full px-3.5 py-2 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] focus:outline-none transition-all text-xs font-mono"
						/>
					</div>
				</div>

				<!-- Descripción o Notas -->
				<div>
					<label class="block text-[#9ca3af] mb-1.5 font-medium" for="event-description">
						Notas (opcional)
					</label>
					<textarea
						id="event-description"
						bind:value={description}
						rows="3"
						placeholder="Temas, detalles o recordatorio..."
						class="w-full p-3 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] placeholder-[#64748b] leading-relaxed resize-y focus:outline-none transition-all text-xs"
					></textarea>
				</div>

				<!-- Botones de Acción -->
				<div class="flex items-center justify-end gap-2 pt-2">
					<button
						type="button"
						onclick={onClose}
						disabled={isSaving}
						class="px-4 py-2 rounded-full text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-white/[0.05] transition-colors cursor-pointer"
					>
						Cancelar
					</button>

					<button
						type="submit"
						disabled={isSaving}
						class="inline-flex items-center gap-1.5 px-5 py-2 rounded-full font-semibold text-xs text-[#030605] bg-[#10b981] hover:bg-[#34d399] disabled:opacity-50 transition-all cursor-pointer"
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
