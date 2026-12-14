<script lang="ts">
	import type { Subject } from '#lib/types/database';
	import { SUBJECT_COLORS, getSubjectBadgeStyle } from '#lib/utils/subjects';
	import { X, Save, Loader2, Check } from 'lucide-svelte';

	let {
		show = false,
		editingSubject = null,
		onSave,
		onClose
	}: {
		show: boolean;
		editingSubject?: Subject | null;
		onSave: (subjectData: Partial<Subject>) => Promise<void>;
		onClose: () => void;
	} = $props();

	let name = $state('');
	let shortName = $state('');
	let color = $state(SUBJECT_COLORS[0].hex);
	let classroom = $state('');
	let professor = $state('');
	let semester = $state('');
	let isSaving = $state(false);
	let errorMessage = $state<string | null>(null);

	$effect(() => {
		if (show) {
			if (editingSubject) {
				name = editingSubject.name;
				shortName = editingSubject.short_name;
				color = editingSubject.color || SUBJECT_COLORS[0].hex;
				classroom = editingSubject.classroom || '';
				professor = editingSubject.professor || '';
				semester = editingSubject.semester || '';
			} else {
				name = '';
				shortName = '';
				color = SUBJECT_COLORS[0].hex;
				classroom = '';
				professor = '';
				semester = '';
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
		const trimmedName = name.trim();
		const trimmedShort = shortName.trim().toUpperCase();

		if (!trimmedName) {
			errorMessage = 'Escribe el nombre completo de la asignatura.';
			return;
		}
		if (!trimmedShort) {
			errorMessage = 'Escribe unas siglas cortas (ej. EDA, SO).';
			return;
		}

		isSaving = true;
		errorMessage = null;
		try {
			await onSave({
				id: editingSubject ? editingSubject.id : undefined,
				name: trimmedName,
				short_name: trimmedShort.slice(0, 10),
				color,
				classroom: classroom.trim() || null,
				professor: professor.trim() || null,
				semester: semester.trim() || null,
				is_archived: editingSubject ? editingSubject.is_archived : false
			});
			onClose();
		} catch (err: any) {
			console.error('Error al guardar asignatura:', err);
			errorMessage = err?.message || 'No se pudo guardar la asignatura.';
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
				<div class="flex items-center gap-2.5">
					<h2 class="text-base font-semibold text-[var(--text-primary)] tracking-[-0.015em]">
						{editingSubject ? 'Editar asignatura' : 'Nueva asignatura'}
					</h2>
					{#if shortName.trim()}
						<span
							class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-primary)]"
							style={getSubjectBadgeStyle(color)}
						>
							<span class="w-1.5 h-1.5 rounded-full" style="background-color: {color};"></span>
							{shortName.trim().toUpperCase().slice(0, 10)}
						</span>
					{/if}
				</div>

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
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div class="sm:col-span-2">
						<label
							class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium"
							for="subject-name"
						>
							Nombre
						</label>
						<input
							id="subject-name"
							type="text"
							bind:value={name}
							placeholder="Ej: Estructuras de Datos y Algoritmos"
							required
							class="input-blueprint w-full px-3.5 py-2 text-xs"
						/>
					</div>

					<div>
						<label
							class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium"
							for="subject-short"
						>
							Siglas
						</label>
						<input
							id="subject-short"
							type="text"
							bind:value={shortName}
							maxlength={10}
							placeholder="EDA"
							required
							class="input-blueprint w-full px-3.5 py-2 text-xs font-mono uppercase"
						/>
					</div>
				</div>

				<!-- Selector de paleta -->
				<div>
					<span class="block text-[var(--text-muted)] font-mono text-[11px] mb-2 font-medium">
						Color identificativo
					</span>
					<div class="flex flex-wrap items-center gap-2">
						{#each SUBJECT_COLORS as swatch (swatch.hex)}
							{@const selected = color.toLowerCase() === swatch.hex.toLowerCase()}
							<button
								type="button"
								onclick={() => (color = swatch.hex)}
								title={swatch.label}
								aria-label={swatch.label}
								aria-pressed={selected}
								class="w-7 h-7 rounded-[var(--radius-sm)] border flex items-center justify-center transition-all cursor-pointer
									{selected
										? 'border-[var(--text-primary)] scale-105'
										: 'border-[var(--border)] hover:border-[var(--border-hover)]'}"
								style="background-color: color-mix(in srgb, {swatch.hex} 20%, var(--surface-pill));"
							>
								<span
									class="w-3.5 h-3.5 rounded-full flex items-center justify-center"
									style="background-color: {swatch.hex};"
								>
									{#if selected}
										<Check class="w-2.5 h-2.5 text-white stroke-[3]" />
									{/if}
								</span>
							</button>
						{/each}
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div>
						<label
							class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium"
							for="subject-classroom"
						>
							Aula (opcional)
						</label>
						<input
							id="subject-classroom"
							type="text"
							bind:value={classroom}
							placeholder="Ej: Aula 2.4"
							class="input-blueprint w-full px-3 py-2 text-xs"
						/>
					</div>

					<div>
						<label
							class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium"
							for="subject-professor"
						>
							Profesor (opcional)
						</label>
						<input
							id="subject-professor"
							type="text"
							bind:value={professor}
							placeholder="Ej: Dr. Martín"
							class="input-blueprint w-full px-3 py-2 text-xs"
						/>
					</div>

					<div>
						<label
							class="block text-[var(--text-muted)] font-mono text-[11px] mb-1.5 font-medium"
							for="subject-semester"
						>
							Cuatrimestre (opc.)
						</label>
						<input
							id="subject-semester"
							type="text"
							bind:value={semester}
							placeholder="Ej: 2026 · Q1"
							class="input-blueprint w-full px-3 py-2 text-xs font-mono"
						/>
					</div>
				</div>

				<!-- Botones -->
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
							<span>{editingSubject ? 'Guardar cambios' : 'Crear asignatura'}</span>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
