<script lang="ts">
	import type { QuickNote, Subject } from '#lib/types/database';
	import { getSubjectBadgeStyle } from '#lib/utils/subjects';
	import {
		Pin,
		Check,
		Trash2,
		Plus,
		RotateCcw,
		ChevronDown,
		ChevronUp,
		Edit3,
		CalendarPlus,
		X
	} from 'lucide-svelte';

	let {
		notes = [],
		subjects = [],
		defaultSubjectId = null,
		embedded = false,
		onAddNote,
		onEditNote,
		onConvertToEvent,
		onTogglePin,
		onToggleArchive,
		onDeleteNote
	}: {
		notes: QuickNote[];
		subjects?: Subject[];
		defaultSubjectId?: string | null;
		embedded?: boolean;
		onAddNote: (content: string, subjectId?: string | null) => Promise<void>;
		onEditNote?: (noteId: string, newContent: string) => Promise<void>;
		onConvertToEvent?: (note: QuickNote) => void;
		onTogglePin: (noteId: string, currentPinned: boolean) => Promise<void>;
		onToggleArchive: (noteId: string, currentArchived: boolean) => Promise<void>;
		onDeleteNote: (noteId: string) => Promise<void>;
	} = $props();

	let newNoteContent = $state('');
	let selectedSubjectId = $state<string>('');
	let isAdding = $state(false);
	let showArchived = $state(false);
	let editingNoteId = $state<string | null>(null);
	let editingText = $state('');
	let isSavingEdit = $state(false);
	let editTextareaEl = $state<HTMLTextAreaElement | null>(null);

	function startEditingNote(note: QuickNote) {
		editingNoteId = note.id;
		editingText = note.content;
		setTimeout(() => {
			if (editTextareaEl) {
				editTextareaEl.focus();
				const len = editTextareaEl.value.length;
				editTextareaEl.setSelectionRange(len, len);
			}
		}, 0);
	}

	function cancelEditingNote() {
		editingNoteId = null;
		editingText = '';
	}

	async function saveEditingNote(note: QuickNote) {
		const trimmed = editingText.trim();
		if (!trimmed || isSavingEdit) return;
		if (trimmed === note.content.trim()) {
			cancelEditingNote();
			return;
		}
		if (!onEditNote) {
			cancelEditingNote();
			return;
		}
		isSavingEdit = true;
		try {
			await onEditNote(note.id, trimmed);
			cancelEditingNote();
		} finally {
			isSavingEdit = false;
		}
	}

	let activeNotes = $derived(
		notes
			.filter((n) => !n.is_archived)
			.sort((a, b) => {
				if (a.is_pinned !== b.is_pinned) {
					return a.is_pinned ? -1 : 1;
				}
				return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
			})
	);

	let archivedNotes = $derived(
		notes
			.filter((n) => n.is_archived)
			.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
	);

	let activeSubjects = $derived(subjects.filter((s) => !s.is_archived));
	let subjectMap = $derived.by(() => {
		const map: Record<string, Subject> = {};
		for (const s of subjects) map[s.id] = s;
		return map;
	});

	async function handleSubmit() {
		const text = newNoteContent.trim();
		if (!text || isAdding) return;
		isAdding = true;
		try {
			const effectiveSubjectId = defaultSubjectId ?? (selectedSubjectId || null);
			await onAddNote(text, effectiveSubjectId);
			newNoteContent = '';
			if (!defaultSubjectId) {
				selectedSubjectId = '';
			}
		} finally {
			isAdding = false;
		}
	}

	function formatNoteTime(dateStr: string): string {
		try {
			const d = new Date(dateStr);
			return d.toLocaleDateString('es-ES', {
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return '';
		}
	}
</script>

<div class="{embedded ? '' : 'blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)]'}">
	{#if !embedded}
		<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

		<div class="flex items-center justify-between mb-4">
			<div class="flex items-center gap-2.5">
				<h2 class="font-semibold text-[15px] text-[var(--text-primary)] tracking-[-0.015em]">
					Notas rápidas
				</h2>
				{#if activeNotes.length > 0}
					<span class="pill !py-0 !px-1.5 !text-[10px]">
						{activeNotes.length}
					</span>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Input de Captura Rápida -->
	<form onsubmit={(e) => { e.preventDefault(); handleSubmit(); }} class="mb-4 space-y-2">
		<div class="relative flex items-center">
			<input
				type="text"
				bind:value={newNoteContent}
				placeholder="Anota una idea rápida..."
				disabled={isAdding}
				class="input-blueprint w-full pl-3.5 pr-10 py-2 text-xs"
			/>
			<button
				type="submit"
				disabled={!newNoteContent.trim() || isAdding}
				class="absolute right-1.5 p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-technical)] disabled:opacity-25 cursor-pointer transition-colors"
				title="Guardar nota"
				aria-label="Guardar nota"
			>
				<Plus class="w-4 h-4" />
			</button>
		</div>
		{#if !defaultSubjectId && activeSubjects.length > 0 && newNoteContent.trim().length > 0}
			<div class="flex items-center justify-end gap-2">
				<label for="quick-note-subject" class="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-dim)]">
					Asignatura:
				</label>
				<select
					id="quick-note-subject"
					bind:value={selectedSubjectId}
					class="input-blueprint px-2 py-1 text-[11px] font-mono max-w-[190px]"
				>
					<option value="">General</option>
					{#each activeSubjects as subj (subj.id)}
						<option value={subj.id}>{subj.short_name} · {subj.name}</option>
					{/each}
				</select>
			</div>
		{/if}
	</form>

	<!-- Lista de Notas Activas -->
	{#if activeNotes.length === 0}
		<div class="py-5 px-3 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] text-center">
			<p class="text-xs text-[var(--text-dim)]">
				Bandeja limpia. Escribe arriba para guardar una nota.
			</p>
		</div>
	{:else}
		<div class="divide-y divide-[var(--border-subtle)]">
			{#each activeNotes as note (note.id)}
				<div
					class="group flex items-start justify-between gap-2.5 py-2.5 px-2.5 -mx-2 rounded-[var(--radius-sm)] transition-colors
						{note.is_pinned ? 'bg-[var(--primary-subtle)] border-l-2 border-l-[var(--primary)]' : 'hover:bg-[var(--surface-hover)]'}"
				>
					{#if editingNoteId === note.id}
						<div class="flex-1 min-w-0 space-y-2">
							<textarea
								bind:this={editTextareaEl}
								bind:value={editingText}
								rows="2"
								onkeydown={(e) => {
									if (e.key === 'Enter' && !e.shiftKey) {
										e.preventDefault();
										saveEditingNote(note);
									} else if (e.key === 'Escape') {
										e.preventDefault();
										cancelEditingNote();
									}
								}}
								class="input-blueprint w-full p-2.5 text-[13px] !border-[var(--border-emerald)] leading-relaxed resize-y"
							></textarea>
							<div class="flex items-center justify-end gap-1.5 text-xs">
								<button
									type="button"
									onclick={cancelEditingNote}
									disabled={isSavingEdit}
									class="btn-ghost inline-flex items-center gap-1 px-2.5 py-1 cursor-pointer"
								>
									<X class="w-3 h-3" />
									<span>Cancelar</span>
								</button>
								<button
									type="button"
									onclick={() => saveEditingNote(note)}
									disabled={!editingText.trim() || isSavingEdit}
									class="btn-cta inline-flex items-center gap-1 px-3 py-1 disabled:opacity-40 cursor-pointer"
								>
									<Check class="w-3 h-3 stroke-[2.5]" />
									<span>Guardar</span>
								</button>
							</div>
						</div>
					{:else}
						<div class="flex-1 min-w-0">
							<div class="flex items-start gap-2">
								{#if note.is_pinned}
									<Pin class="w-3 h-3 text-[var(--text-technical)] fill-current mt-1 flex-shrink-0" />
								{/if}
								<p
									ondblclick={() => onEditNote && startEditingNote(note)}
									title={onEditNote ? 'Doble clic para editar' : undefined}
									class="text-[13px] text-[var(--text-primary)] break-words whitespace-pre-wrap leading-relaxed"
								>
									{note.content}
								</p>
							</div>
							<div class="flex items-center gap-2 mt-1 flex-wrap">
								{#if note.subject_id && subjectMap[note.subject_id] && !defaultSubjectId}
									{@const subj = subjectMap[note.subject_id]}
									<span
										class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-[var(--text-primary)]"
										style={getSubjectBadgeStyle(subj.color)}
									>
										<span class="w-1.5 h-1.5 rounded-full" style="background-color: {subj.color};"></span>
										{subj.short_name}
									</span>
								{/if}
								<span class="font-mono text-[10px] text-[var(--text-dim)]">
									{formatNoteTime(note.created_at)}
								</span>
							</div>
						</div>

						<div class="touch-actions flex items-center gap-0.5 flex-shrink-0 {note.is_pinned ? '!opacity-100' : ''}">
							{#if onEditNote}
								<button
									type="button"
									onclick={() => startEditingNote(note)}
									class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] cursor-pointer transition-colors"
									title="Editar nota"
								>
									<Edit3 class="w-3.5 h-3.5" />
								</button>
							{/if}

							{#if onConvertToEvent}
								<button
									type="button"
									onclick={() => onConvertToEvent(note)}
									class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--info)] hover:bg-[var(--info-subtle)] cursor-pointer transition-colors"
									title="Convertir en evento o tarea"
								>
									<CalendarPlus class="w-3.5 h-3.5" />
								</button>
							{/if}

							<button
								type="button"
								onclick={() => onTogglePin(note.id, note.is_pinned)}
								class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-technical)] hover:bg-[var(--surface-pill)] cursor-pointer transition-colors
									{note.is_pinned ? '!text-[var(--text-technical)]' : ''}"
								title={note.is_pinned ? 'Desfijar' : 'Fijar arriba'}
							>
								<Pin class="w-3.5 h-3.5 {note.is_pinned ? 'fill-current' : ''}" />
							</button>

							<button
								type="button"
								onclick={() => onToggleArchive(note.id, false)}
								class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-technical)] hover:bg-[var(--primary-subtle)] cursor-pointer transition-colors"
								title="Archivar"
							>
								<Check class="w-3.5 h-3.5 stroke-[2.5]" />
							</button>

							<button
								type="button"
								onclick={() => onDeleteNote(note.id)}
								class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] cursor-pointer transition-colors"
								title="Eliminar"
							>
								<Trash2 class="w-3.5 h-3.5" />
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<!-- Archivo de Notas Colapsable -->
	{#if archivedNotes.length > 0}
		<div class="mt-3 pt-3 border-t border-[var(--border)]">
			<button
				type="button"
				onclick={() => showArchived = !showArchived}
				class="w-full flex items-center justify-between font-mono text-[11px] text-[var(--text-dim)] hover:text-[var(--text-primary)] py-1 transition-colors cursor-pointer"
			>
				<span class="uppercase tracking-[0.06em]">
					Archivadas ({archivedNotes.length})
				</span>
				{#if showArchived}
					<ChevronUp class="w-3.5 h-3.5" />
				{:else}
					<ChevronDown class="w-3.5 h-3.5" />
				{/if}
			</button>

			{#if showArchived}
				<div class="space-y-1 mt-2">
					{#each archivedNotes as note (note.id)}
						<div class="flex items-center justify-between gap-2 py-1.5 px-2 rounded-[var(--radius-xs)] text-xs opacity-60 hover:opacity-100 hover:bg-[var(--surface-hover)] transition-all">
							<span class="text-[var(--text-muted)] line-through truncate flex-1">
								{note.content}
							</span>
							<div class="flex items-center gap-0.5">
								<button
									type="button"
									onclick={() => onToggleArchive(note.id, true)}
									class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-technical)] cursor-pointer"
									title="Restaurar"
								>
									<RotateCcw class="w-3 h-3" />
								</button>
								<button
									type="button"
									onclick={() => onDeleteNote(note.id)}
									class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--danger)] cursor-pointer"
									title="Eliminar"
								>
									<Trash2 class="w-3 h-3" />
								</button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>
