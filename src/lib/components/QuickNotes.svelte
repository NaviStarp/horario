<script lang="ts">
	import type { QuickNote } from '#lib/types/database';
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
		embedded = false,
		onAddNote,
		onEditNote,
		onConvertToEvent,
		onTogglePin,
		onToggleArchive,
		onDeleteNote
	}: {
		notes: QuickNote[];
		embedded?: boolean;
		onAddNote: (content: string) => Promise<void>;
		onEditNote?: (noteId: string, newContent: string) => Promise<void>;
		onConvertToEvent?: (note: QuickNote) => void;
		onTogglePin: (noteId: string, currentPinned: boolean) => Promise<void>;
		onToggleArchive: (noteId: string, currentArchived: boolean) => Promise<void>;
		onDeleteNote: (noteId: string) => Promise<void>;
	} = $props();

	let newNoteContent = $state('');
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

	async function handleSubmit() {
		const text = newNoteContent.trim();
		if (!text || isAdding) return;
		isAdding = true;
		try {
			await onAddNote(text);
			newNoteContent = '';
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

<div class="{embedded ? '' : 'glass-panel p-5 sm:p-6'} transition-all">
	{#if !embedded}
		<div class="flex items-center justify-between mb-4">
			<div class="flex items-center gap-2.5">
				<h2 class="font-semibold text-base text-[#f3f4f6] tracking-tight">
					Notas rápidas
				</h2>
				{#if activeNotes.length > 0}
					<span class="text-xs font-mono px-2 py-0.5 rounded-full bg-white/[0.04] text-[#9ca3af]">
						{activeNotes.length}
					</span>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Input de Captura Rápida -->
	<form onsubmit={(e) => { e.preventDefault(); handleSubmit(); }} class="mb-4">
		<div class="relative flex items-center">
			<input
				type="text"
				bind:value={newNoteContent}
				placeholder="Anota una idea rápida..."
				disabled={isAdding}
				class="w-full pl-3.5 pr-10 py-2.5 text-xs bg-white/[0.03] border border-white/[0.07] focus:border-[#10b981]/60 focus:bg-white/[0.05] rounded-xl text-[#f3f4f6] placeholder-[#64748b] focus:outline-none transition-all"
			/>
			<button
				type="submit"
				disabled={!newNoteContent.trim() || isAdding}
				class="absolute right-2 p-1.5 rounded-lg text-[#64748b] hover:text-[#34d399] disabled:opacity-25 cursor-pointer transition-colors"
				title="Guardar nota"
				aria-label="Guardar nota"
			>
				<Plus class="w-4 h-4" />
			</button>
		</div>
	</form>

	<!-- Lista de Notas Activas -->
	{#if activeNotes.length === 0}
		<div class="py-5 px-3 rounded-xl bg-white/[0.02] text-center">
			<p class="text-xs text-[#64748b]">
				Bandeja limpia. Escribe arriba para guardar una nota.
			</p>
		</div>
	{:else}
		<div class="divide-y divide-white/[0.05]">
			{#each activeNotes as note (note.id)}
				<div
					class="group flex items-start justify-between gap-2.5 py-2.5 px-2 -mx-2 rounded-xl transition-colors
						{note.is_pinned ? 'bg-[#10b981]/[0.06]' : 'hover:bg-white/[0.02]'}"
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
								class="w-full p-2.5 text-[13px] bg-white/[0.04] border border-[#10b981]/50 rounded-xl text-[#f3f4f6] focus:outline-none leading-relaxed resize-y"
							></textarea>
							<div class="flex items-center justify-end gap-1.5 text-xs">
								<button
									type="button"
									onclick={cancelEditingNote}
									disabled={isSavingEdit}
									class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-white/[0.05] cursor-pointer"
								>
									<X class="w-3 h-3" />
									<span>Cancelar</span>
								</button>
								<button
									type="button"
									onclick={() => saveEditingNote(note)}
									disabled={!editingText.trim() || isSavingEdit}
									class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#10b981] text-[#030605] font-semibold hover:bg-[#34d399] disabled:opacity-40 cursor-pointer"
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
									<Pin class="w-3 h-3 text-[#34d399] fill-current mt-1 flex-shrink-0" />
								{/if}
								<p
									ondblclick={() => onEditNote && startEditingNote(note)}
									title={onEditNote ? 'Doble clic para editar' : undefined}
									class="text-[13px] text-[#e5e7eb] break-words whitespace-pre-wrap leading-relaxed"
								>
									{note.content}
								</p>
							</div>
							<span class="text-[10px] text-[#64748b] mt-1 block">
								{formatNoteTime(note.created_at)}
							</span>
						</div>

						<div class="touch-actions flex items-center gap-0.5 flex-shrink-0 {note.is_pinned ? '!opacity-100' : ''}">
							{#if onEditNote}
								<button
									type="button"
									onclick={() => startEditingNote(note)}
									class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] cursor-pointer transition-colors"
									title="Editar nota"
								>
									<Edit3 class="w-3.5 h-3.5" />
								</button>
							{/if}

							{#if onConvertToEvent}
								<button
									type="button"
									onclick={() => onConvertToEvent(note)}
									class="p-1.5 rounded-lg text-[#64748b] hover:text-[#38bdf8] hover:bg-[#38bdf8]/10 cursor-pointer transition-colors"
									title="Convertir en evento o tarea"
								>
									<CalendarPlus class="w-3.5 h-3.5" />
								</button>
							{/if}

							<button
								type="button"
								onclick={() => onTogglePin(note.id, note.is_pinned)}
								class="p-1.5 rounded-lg text-[#64748b] hover:text-[#34d399] hover:bg-white/[0.05] cursor-pointer transition-colors
									{note.is_pinned ? 'text-[#34d399]' : ''}"
								title={note.is_pinned ? 'Desfijar' : 'Fijar arriba'}
							>
								<Pin class="w-3.5 h-3.5 {note.is_pinned ? 'fill-current' : ''}" />
							</button>

							<button
								type="button"
								onclick={() => onToggleArchive(note.id, false)}
								class="p-1.5 rounded-lg text-[#64748b] hover:text-[#34d399] hover:bg-[#10b981]/10 cursor-pointer transition-colors"
								title="Archivar"
							>
								<Check class="w-3.5 h-3.5 stroke-[2.5]" />
							</button>

							<button
								type="button"
								onclick={() => onDeleteNote(note.id)}
								class="p-1.5 rounded-lg text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 cursor-pointer transition-colors"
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
		<div class="mt-3 pt-3 border-t border-white/[0.05]">
			<button
				type="button"
				onclick={() => showArchived = !showArchived}
				class="w-full flex items-center justify-between text-xs text-[#64748b] hover:text-[#9ca3af] py-1 transition-colors cursor-pointer"
			>
				<span class="font-medium">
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
						<div class="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg text-xs opacity-60 hover:opacity-100 hover:bg-white/[0.02] transition-all">
							<span class="text-[#9ca3af] line-through truncate flex-1">
								{note.content}
							</span>
							<div class="flex items-center gap-0.5">
								<button
									type="button"
									onclick={() => onToggleArchive(note.id, true)}
									class="p-1 rounded text-[#64748b] hover:text-[#34d399] cursor-pointer"
									title="Restaurar"
								>
									<RotateCcw class="w-3 h-3" />
								</button>
								<button
									type="button"
									onclick={() => onDeleteNote(note.id)}
									class="p-1 rounded text-[#64748b] hover:text-[#ef4444] cursor-pointer"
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
