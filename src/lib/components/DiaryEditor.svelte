<script lang="ts">
	import { onDestroy } from 'svelte';
	import { marked } from 'marked';
	import { toast } from '#lib/toast.svelte';
	import {
		Eye,
		Edit3,
		Check,
		Loader2,
		Bold,
		Italic,
		List,
		ListTodo,
		Heading,
		Quote
	} from 'lucide-svelte';

	let {
		diaryContent = '',
		mood = null,
		viewingDate,
		embedded = false,
		onSaveDiary
	}: {
		diaryContent: string;
		mood: string | null;
		viewingDate: string;
		embedded?: boolean;
		onSaveDiary: (content: string, mood: string | null, targetDate: string) => Promise<void>;
	} = $props();

	let content = $state('');
	let selectedMood = $state<string | null>(null);
	let activeTab = $state<'write' | 'preview'>('write');
	let saveStatus = $state<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');
	let isDirty = $state(false);
	let textareaEl = $state<HTMLTextAreaElement | null>(null);

	let activeDate = '';
	let debounceTimer: ReturnType<typeof setTimeout> | null = null;

	$effect(() => {
		const incomingDate = viewingDate;
		const incomingContent = diaryContent;
		const incomingMood = mood;

		if (!activeDate) {
			activeDate = incomingDate;
			content = incomingContent;
			selectedMood = incomingMood;
			isDirty = false;
			saveStatus = 'idle';
			return;
		}

		if (incomingDate !== activeDate) {
			const previousDate = activeDate;
			if (isDirty) {
				if (debounceTimer) clearTimeout(debounceTimer);
				const pendingContent = content;
				const pendingMood = selectedMood;
				void onSaveDiary(pendingContent, pendingMood, previousDate).catch(() => {
					toast.error('No se pudo guardar el diario del día anterior');
				});
			}
			activeDate = incomingDate;
			content = incomingContent;
			selectedMood = incomingMood;
			isDirty = false;
			saveStatus = 'idle';
		} else if (!isDirty) {
			content = incomingContent;
			selectedMood = incomingMood;
		}
	});

	onDestroy(() => {
		if (debounceTimer) clearTimeout(debounceTimer);
		if (isDirty && activeDate) {
			void onSaveDiary(content, selectedMood, activeDate).catch(() => {
				toast.error('No se pudieron guardar los últimos cambios del diario');
			});
		}
	});

	const MOOD_OPTIONS = [
		{ emoji: '🚀', label: 'Productivo' },
		{ emoji: '🎯', label: 'Enfocado' },
		{ emoji: '😊', label: 'Bien' },
		{ emoji: '🧘', label: 'Relajado' },
		{ emoji: '🤔', label: 'Reflexivo' },
		{ emoji: '😴', label: 'Cansado' },
		{ emoji: '😓', label: 'Estresado' }
	];

	function triggerAutosave() {
		isDirty = true;
		saveStatus = 'pending';
		if (debounceTimer) clearTimeout(debounceTimer);
		const targetDate = activeDate || viewingDate;

		debounceTimer = setTimeout(async () => {
			await executeSave(targetDate);
		}, 1500);
	}

	async function executeSave(dateToSave = activeDate || viewingDate) {
		if (debounceTimer) clearTimeout(debounceTimer);
		saveStatus = 'saving';
		const savedContent = content;
		const savedMood = selectedMood;
		try {
			await onSaveDiary(savedContent, savedMood, dateToSave);
			if (content === savedContent && selectedMood === savedMood) {
				isDirty = false;
			}
			saveStatus = 'saved';
			setTimeout(() => {
				if (saveStatus === 'saved') saveStatus = 'idle';
			}, 3000);
		} catch (err) {
			console.error('Error al guardar diario:', err);
			saveStatus = 'error';
			toast.error('Error al guardar el diario');
		}
	}

	function handleContentChange(e: Event) {
		const target = e.target as HTMLTextAreaElement;
		content = target.value;
		triggerAutosave();
	}

	function handleMoodSelect(emoji: string) {
		if (selectedMood === emoji) {
			selectedMood = null;
		} else {
			selectedMood = emoji;
		}
		triggerAutosave();
	}

	function insertMarkdown(prefix: string, suffix: string = '') {
		if (!textareaEl) return;
		const start = textareaEl.selectionStart;
		const end = textareaEl.selectionEnd;
		const text = textareaEl.value;
		const selectedText = text.substring(start, end);

		const replacement = prefix + selectedText + suffix;
		content = text.substring(0, start) + replacement + text.substring(end);

		triggerAutosave();

		setTimeout(() => {
			if (textareaEl) {
				textareaEl.focus();
				const newCursorPos = start + prefix.length + selectedText.length;
				textareaEl.setSelectionRange(newCursorPos, newCursorPos);
			}
		}, 0);
	}

	let renderedHtml = $derived.by(() => {
		if (!content.trim()) {
			return '<p class="text-[#64748b] text-xs italic">No hay notas escritas para este día. Empieza a escribir en la pestaña "Escribir".</p>';
		}
		try {
			return marked.parse(content, { async: false, breaks: true }) as string;
		} catch {
			return '<p class="text-[#ef4444] text-xs">Error al procesar Markdown</p>';
		}
	});

	let wordCount = $derived(
		content.trim() ? content.trim().split(/\s+/).filter(Boolean).length : 0
	);
	let selectedMoodLabel = $derived(
		MOOD_OPTIONS.find((m) => m.emoji === selectedMood)?.label || null
	);
</script>

<div class="{embedded ? '' : 'glass-panel p-5 sm:p-6'} transition-all flex flex-col">
	<!-- Encabezado limpio -->
	<div class="flex flex-wrap items-center justify-between gap-2 mb-4">
		<div class="flex items-center gap-2.5">
			{#if !embedded}
				<h2 class="font-semibold text-base text-[#f3f4f6] tracking-tight">
					Diario
				</h2>
			{/if}

			{#if saveStatus === 'pending'}
				<span class="inline-flex items-center gap-1.5 text-[11px] text-[#f59e0b]">
					<span class="w-1.5 h-1.5 rounded-full bg-[#f59e0b] animate-pulse"></span>
					Escribiendo...
				</span>
			{:else if saveStatus === 'saving'}
				<span class="inline-flex items-center gap-1 text-[11px] text-[#34d399]">
					<Loader2 class="w-3 h-3 animate-spin" />
					Guardando
				</span>
			{:else if saveStatus === 'saved'}
				<span class="inline-flex items-center gap-1 text-[11px] text-[#34d399]">
					<Check class="w-3 h-3 stroke-[3]" />
					Guardado
				</span>
			{:else if saveStatus === 'error'}
				<span class="text-[11px] text-[#ef4444]">
					Error al guardar
				</span>
			{/if}
		</div>

		<!-- Selector Escribir / Vista Previa -->
		<div class="flex items-center bg-white/[0.03] p-0.5 rounded-full border border-white/[0.06] text-xs">
			<button
				type="button"
				onclick={() => activeTab = 'write'}
				class="inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium transition-all cursor-pointer {activeTab === 'write' ? 'bg-[#10b981]/15 text-[#34d399]' : 'text-[#64748b] hover:text-[#f3f4f6]'}"
			>
				<Edit3 class="w-3 h-3" />
				<span>Escribir</span>
			</button>
			<button
				type="button"
				onclick={() => activeTab = 'preview'}
				class="inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium transition-all cursor-pointer {activeTab === 'preview' ? 'bg-[#10b981]/15 text-[#34d399]' : 'text-[#64748b] hover:text-[#f3f4f6]'}"
			>
				<Eye class="w-3 h-3" />
				<span>Leer</span>
			</button>
		</div>
	</div>

	<!-- Selector Compacto de Estado de Ánimo -->
	<div class="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-white/[0.05]">
		<div class="flex items-center gap-1 overflow-x-auto">
			{#each MOOD_OPTIONS as item}
				<button
					type="button"
					onclick={() => handleMoodSelect(item.emoji)}
					title={item.label}
					aria-label={item.label}
					class="w-8 h-8 rounded-full flex items-center justify-center text-sm transition-all cursor-pointer flex-shrink-0
						{selectedMood === item.emoji
							? 'bg-[#10b981]/20 ring-1 ring-[#10b981] scale-105'
							: 'opacity-60 hover:opacity-100 hover:bg-white/[0.05]'}"
				>
					{item.emoji}
				</button>
			{/each}
		</div>

		{#if selectedMoodLabel}
			<span class="text-[11px] font-medium text-[#34d399] bg-[#10b981]/10 px-2.5 py-0.5 rounded-full flex-shrink-0">
				{selectedMoodLabel}
			</span>
		{/if}
	</div>

	<!-- Modo Edición -->
	{#if activeTab === 'write'}
		<div class="flex items-center gap-0.5 mb-2 text-[#64748b]">
			<button
				type="button"
				onclick={() => insertMarkdown('**', '**')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Negrita"
			>
				<Bold class="w-3.5 h-3.5" />
			</button>
			<button
				type="button"
				onclick={() => insertMarkdown('*', '*')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Cursiva"
			>
				<Italic class="w-3.5 h-3.5" />
			</button>
			<button
				type="button"
				onclick={() => insertMarkdown('### ')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Título"
			>
				<Heading class="w-3.5 h-3.5" />
			</button>
			<button
				type="button"
				onclick={() => insertMarkdown('- ')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Lista"
			>
				<List class="w-3.5 h-3.5" />
			</button>
			<button
				type="button"
				onclick={() => insertMarkdown('- [ ] ')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Tarea"
			>
				<ListTodo class="w-3.5 h-3.5" />
			</button>
			<button
				type="button"
				onclick={() => insertMarkdown('> ')}
				class="p-1.5 rounded-lg hover:bg-white/[0.05] hover:text-[#f3f4f6] cursor-pointer transition-colors"
				title="Cita"
			>
				<Quote class="w-3.5 h-3.5" />
			</button>
			<div class="flex-1"></div>
			<button
				type="button"
				onclick={() => executeSave()}
				class="px-2.5 py-1 text-[11px] font-medium text-[#34d399] hover:bg-[#10b981]/10 rounded-full transition-colors cursor-pointer"
			>
				Guardar
			</button>
		</div>

		<textarea
			bind:this={textareaEl}
			value={content}
			oninput={handleContentChange}
			placeholder="¿Cómo ha ido el día? Escribe libremente..."
			rows="12"
			class="w-full p-3.5 text-[13.5px] bg-white/[0.02] border border-white/[0.05] focus:border-[#10b981]/40 focus:bg-white/[0.03] rounded-xl text-[#e5e7eb] placeholder-[#64748b] leading-relaxed resize-y focus:outline-none transition-all font-sans"
		></textarea>
	{:else}
		<div class="min-h-[296px] p-4 bg-white/[0.02] border border-white/[0.05] rounded-xl overflow-y-auto">
			<div class="diary-prose text-[13.5px] leading-relaxed">
				{@html renderedHtml}
			</div>
		</div>
	{/if}

	<!-- Pie discreto -->
	<div class="flex items-center justify-between mt-3 text-[11px] text-[#64748b]">
		<span>{wordCount} {wordCount === 1 ? 'palabra' : 'palabras'}</span>
		<span>Autoguardado</span>
	</div>
</div>
