<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { ScheduleBlock } from '#lib/types/database';
	import { CATEGORIES } from '#lib/types/database';
	import { ui } from '#lib/ui.svelte';
	import {
		formatTimeDisplay,
		isCurrentTimeBlock,
		isPastBlock,
		getDayGroup
	} from '#lib/utils/timeHelpers';
	import {
		Check,
		Edit3,
		Plus,
		Trash2,
		ArrowUp,
		ArrowDown,
		X,
		Sparkles,
		Eye,
		EyeOff
	} from 'lucide-svelte';

	let {
		blocks = [],
		completedBlockIds = [],
		viewingDate,
		onToggleComplete,
		onSaveBlock,
		onDeleteBlock,
		onLoadTemplate
	}: {
		blocks: ScheduleBlock[];
		completedBlockIds: string[];
		viewingDate: string;
		onToggleComplete: (blockId: string) => void;
		onSaveBlock: (block: Partial<ScheduleBlock>) => Promise<void>;
		onDeleteBlock: (blockId: string) => Promise<void>;
		onLoadTemplate: () => Promise<void>;
	} = $props();

	let isEditing = $state(false);
	let hideCompleted = $derived(ui.hideCompleted);
	let filterGroup = $derived(ui.scheduleFilter);
	let clockTicker = $state(Date.now());
	let tickerInterval: any;

	// Formulario para nuevo bloque
	let showNewForm = $state(false);
	let newTitle = $state('');
	let newStartTime = $state('09:00');
	let newEndTime = $state('10:00');
	let newCategory = $state('rutina');
	let newDayGroup = $state<'weekdays' | 'weekend' | 'all'>('weekdays');
	let isSavingNew = $state(false);

	// Bloque en edición inline
	let editingBlockId = $state<string | null>(null);
	let editTitle = $state('');
	let editStartTime = $state('');
	let editEndTime = $state('');
	let editCategory = $state('');
	let editDayGroup = $state('');

	onMount(() => {
		tickerInterval = setInterval(() => {
			clockTicker = Date.now();
		}, 10000);
	});

	onDestroy(() => {
		if (tickerInterval) clearInterval(tickerInterval);
	});

	let autoGroup = $derived(getDayGroup(viewingDate));
	let effectiveFilter = $derived(
		filterGroup === 'auto' ? autoGroup : filterGroup
	);

	let filteredBlocks = $derived.by(() => {
		void clockTicker;
		let list = blocks.filter((b) => {
			if (filterGroup === 'all') return true;
			if (b.day_group === 'all') return true;
			return b.day_group === effectiveFilter;
		});

		return [...list].sort((a, b) => {
			if (a.sort_order !== b.sort_order) {
				return a.sort_order - b.sort_order;
			}
			return a.start_time.localeCompare(b.start_time);
		});
	});

	let totalInView = $derived(filteredBlocks.length);
	let completedInView = $derived(
		filteredBlocks.filter((b) => completedBlockIds.includes(b.id)).length
	);
	let percentCompleted = $derived(
		totalInView > 0 ? Math.round((completedInView / totalInView) * 100) : 0
	);
	let visibleBlocks = $derived(
		hideCompleted && !isEditing
			? filteredBlocks.filter((b) => !completedBlockIds.includes(b.id))
			: filteredBlocks
	);

	function startEditBlock(b: ScheduleBlock) {
		editingBlockId = b.id;
		editTitle = b.title;
		editStartTime = b.start_time.slice(0, 5);
		editEndTime = b.end_time.slice(0, 5);
		editCategory = b.category;
		editDayGroup = b.day_group;
	}

	function cancelInlineEdit() {
		editingBlockId = null;
	}

	async function saveInlineEdit(original: ScheduleBlock) {
		if (!editTitle.trim()) return;
		await onSaveBlock({
			id: original.id,
			title: editTitle.trim(),
			start_time: editStartTime,
			end_time: editEndTime,
			category: editCategory,
			day_group: editDayGroup,
			sort_order: original.sort_order
		});
		editingBlockId = null;
	}

	async function handleCreateNew() {
		if (!newTitle.trim()) return;
		isSavingNew = true;
		try {
			await onSaveBlock({
				title: newTitle.trim(),
				start_time: newStartTime,
				end_time: newEndTime,
				category: newCategory,
				day_group: newDayGroup,
				sort_order: blocks.length + 1
			});
			newTitle = '';
			showNewForm = false;
		} finally {
			isSavingNew = false;
		}
	}

	async function moveBlock(index: number, direction: 'up' | 'down') {
		const targetIndex = direction === 'up' ? index - 1 : index + 1;
		if (targetIndex < 0 || targetIndex >= filteredBlocks.length) return;

		const current = filteredBlocks[index];
		const swap = filteredBlocks[targetIndex];

		const oldCurrentOrder = current.sort_order;
		const oldSwapOrder = swap.sort_order;

		await onSaveBlock({ id: current.id, sort_order: oldSwapOrder });
		await onSaveBlock({ id: swap.id, sort_order: oldCurrentOrder });
	}
</script>

<div class="glass-panel p-5 sm:p-6 transition-all">
	<!-- Encabezado limpio -->
	<div class="flex items-center justify-between gap-3 mb-3">
		<div class="flex items-center gap-2.5">
			<h2 class="font-semibold text-base text-[#f3f4f6] tracking-tight">
				Horario
			</h2>
			{#if totalInView > 0}
				<span class="text-xs font-mono px-2 py-0.5 rounded-full bg-white/[0.04] text-[#9ca3af]">
					{completedInView}/{totalInView}
				</span>
			{/if}
		</div>

		<div class="flex items-center gap-1.5">
			{#if completedInView > 0 && !isEditing}
				<button
					type="button"
					onclick={() => ui.setHideCompleted(!hideCompleted)}
					class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-full transition-all cursor-pointer
						{hideCompleted
							? 'bg-[#10b981]/15 text-[#34d399]'
							: 'text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05]'}"
					title={hideCompleted ? 'Mostrar bloques completados' : 'Ocultar bloques completados'}
				>
					{#if hideCompleted}
						<Eye class="w-3.5 h-3.5" />
						<span class="hidden sm:inline">Mostrar ({completedInView})</span>
					{:else}
						<EyeOff class="w-3.5 h-3.5" />
						<span class="hidden sm:inline">Ocultar hechos</span>
					{/if}
				</button>
			{/if}

			<button
				type="button"
				onclick={() => isEditing = !isEditing}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-all cursor-pointer
					{isEditing
						? 'bg-[#10b981] text-[#030605] font-semibold'
						: 'bg-white/[0.04] text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-white/[0.08]'}"
			>
				<Edit3 class="w-3.5 h-3.5" />
				<span>{isEditing ? 'Listo' : 'Editar'}</span>
			</button>
		</div>
	</div>

	<!-- Barra de progreso ultra fina -->
	<div class="w-full bg-white/[0.05] rounded-full h-[3px] mb-4 overflow-hidden">
		<div
			class="bg-[#10b981] h-full rounded-full transition-all duration-500"
			style="width: {percentCompleted}%"
		></div>
	</div>

	<!-- Filtro compacto -->
	<div class="flex items-center gap-1 mb-5 overflow-x-auto text-xs pb-1">
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('auto')}
			class="px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer {filterGroup === 'auto' ? 'bg-[#10b981]/15 text-[#34d399] font-medium' : 'text-[#64748b] hover:text-[#9ca3af]'}"
		>
			Auto ({autoGroup === 'weekend' ? 'Finde' : 'Semana'})
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('weekdays')}
			class="px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer {filterGroup === 'weekdays' ? 'bg-[#10b981]/15 text-[#34d399] font-medium' : 'text-[#64748b] hover:text-[#9ca3af]'}"
		>
			L-V
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('weekend')}
			class="px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer {filterGroup === 'weekend' ? 'bg-[#10b981]/15 text-[#34d399] font-medium' : 'text-[#64748b] hover:text-[#9ca3af]'}"
		>
			Finde
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('all')}
			class="px-2.5 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer {filterGroup === 'all' ? 'bg-[#10b981]/15 text-[#34d399] font-medium' : 'text-[#64748b] hover:text-[#9ca3af]'}"
		>
			Todos
		</button>
	</div>

	<!-- Modo Edición: Formulario Añadir Bloque -->
	{#if isEditing}
		<div class="mb-5 p-3.5 bg-white/[0.02] rounded-xl border border-dashed border-[#10b981]/30">
			{#if !showNewForm}
				<div class="flex flex-wrap items-center justify-between gap-2">
					<button
						type="button"
						onclick={() => showNewForm = true}
						class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#34d399] bg-[#10b981]/10 rounded-full hover:bg-[#10b981]/20 transition-all cursor-pointer"
					>
						<Plus class="w-3.5 h-3.5" />
						Añadir bloque
					</button>

					{#if blocks.length === 0}
						<button
							type="button"
							onclick={onLoadTemplate}
							class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9ca3af] hover:text-[#34d399] transition-all cursor-pointer"
						>
							<Sparkles class="w-3.5 h-3.5" />
							Cargar rutina recomendada
						</button>
					{/if}
				</div>
			{:else}
				<form onsubmit={(e) => { e.preventDefault(); handleCreateNew(); }} class="space-y-3 text-xs">
					<div class="flex items-center justify-between">
						<span class="text-[#34d399] font-medium">Nuevo bloque</span>
						<button
							type="button"
							onclick={() => showNewForm = false}
							class="text-[#64748b] hover:text-[#f3f4f6] cursor-pointer"
						>
							<X class="w-4 h-4" />
						</button>
					</div>

					<input
						id="new-title"
						type="text"
						bind:value={newTitle}
						placeholder="Ej: Estudio intensivo, Gimnasio..."
						required
						class="w-full px-3 py-2 bg-[#030605]/80 border border-white/[0.08] focus:border-[#10b981] rounded-lg text-[#f3f4f6] placeholder-[#64748b] focus:outline-none"
					/>

					<div class="grid grid-cols-2 gap-2.5">
						<div>
							<label class="block text-[#64748b] mb-1" for="new-start">Inicio</label>
							<input
								id="new-start"
								type="time"
								bind:value={newStartTime}
								required
								class="w-full px-3 py-1.5 bg-[#030605]/80 border border-white/[0.08] focus:border-[#10b981] rounded-lg text-[#f3f4f6] font-mono focus:outline-none"
							/>
						</div>
						<div>
							<label class="block text-[#64748b] mb-1" for="new-end">Fin</label>
							<input
								id="new-end"
								type="time"
								bind:value={newEndTime}
								required
								class="w-full px-3 py-1.5 bg-[#030605]/80 border border-white/[0.08] focus:border-[#10b981] rounded-lg text-[#f3f4f6] font-mono focus:outline-none"
							/>
						</div>
					</div>

					<div class="grid grid-cols-2 gap-2.5">
						<div>
							<label class="block text-[#64748b] mb-1" for="new-cat">Categoría</label>
							<select
								id="new-cat"
								bind:value={newCategory}
								class="w-full px-3 py-1.5 bg-[#030605]/80 border border-white/[0.08] focus:border-[#10b981] rounded-lg text-[#f3f4f6] focus:outline-none"
							>
								{#each Object.entries(CATEGORIES) as [catKey, cat]}
									<option value={catKey}>{cat.label}</option>
								{/each}
							</select>
						</div>
						<div>
							<label class="block text-[#64748b] mb-1" for="new-group">Días</label>
							<select
								id="new-group"
								bind:value={newDayGroup}
								class="w-full px-3 py-1.5 bg-[#030605]/80 border border-white/[0.08] focus:border-[#10b981] rounded-lg text-[#f3f4f6] focus:outline-none"
							>
								<option value="weekdays">Lunes a Viernes</option>
								<option value="weekend">Sábado y Domingo</option>
								<option value="all">Todos los días</option>
							</select>
						</div>
					</div>

					<div class="flex justify-end gap-2 pt-1">
						<button
							type="button"
							onclick={() => showNewForm = false}
							class="px-3 py-1.5 text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer"
						>
							Cancelar
						</button>
						<button
							type="submit"
							disabled={isSavingNew}
							class="px-4 py-1.5 text-[#030605] font-semibold bg-[#10b981] hover:bg-[#34d399] rounded-full cursor-pointer"
						>
							{isSavingNew ? 'Guardando...' : 'Crear'}
						</button>
					</div>
				</form>
			{/if}
		</div>
	{/if}

	<!-- Línea de Tiempo -->
	{#if filteredBlocks.length === 0}
		<div class="text-center py-10 px-4">
			<p class="text-sm text-[#9ca3af] mb-1">Sin bloques para hoy</p>
			<p class="text-xs text-[#64748b] mb-4">
				Pulsa en "Editar" para añadir bloques o carga una plantilla.
			</p>
			<button
				type="button"
				onclick={onLoadTemplate}
				class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#34d399] bg-[#10b981]/10 rounded-full hover:bg-[#10b981]/20 transition-all cursor-pointer"
			>
				<Sparkles class="w-3.5 h-3.5" />
				Cargar rutina inicial
			</button>
		</div>
	{:else if visibleBlocks.length === 0}
		<div class="text-center py-8 px-4 rounded-xl bg-white/[0.02]">
			<p class="text-xs text-[#9ca3af] mb-2">
				Todos los bloques de hoy están completados.
			</p>
			<button
				type="button"
				onclick={() => ui.setHideCompleted(false)}
				class="text-xs font-medium text-[#34d399] hover:underline cursor-pointer"
			>
				Mostrar completados ({completedInView})
			</button>
		</div>
	{:else}
		<div class="relative">
			{#each visibleBlocks as block, index (block.id)}
				{@const isCompleted = completedBlockIds.includes(block.id)}
				{@const isCurrent = isCurrentTimeBlock(block.start_time, block.end_time, viewingDate)}
				{@const isPast = isPastBlock(block.end_time, viewingDate)}
				{@const categoryMeta = CATEGORIES[block.category] || CATEGORIES['rutina']}
				{@const isInlineEditing = editingBlockId === block.id}
				{@const isLast = index === visibleBlocks.length - 1}

				{#if isInlineEditing}
					<!-- Formulario de Modificación Inline -->
					<div class="my-2 p-3.5 bg-[#0d1612] rounded-xl border border-[#10b981]/40 space-y-2.5 text-xs">
						<div class="flex items-center justify-between text-[#34d399]">
							<span class="font-medium">Editar bloque</span>
							<button type="button" onclick={cancelInlineEdit} class="text-[#64748b] hover:text-[#f3f4f6] cursor-pointer">
								<X class="w-4 h-4" />
							</button>
						</div>

						<input
							type="text"
							bind:value={editTitle}
							class="w-full px-3 py-1.5 bg-[#030605]/80 border border-white/[0.08] rounded-lg text-[#f3f4f6]"
						/>

						<div class="grid grid-cols-2 gap-2">
							<div>
								<span class="text-[#64748b] block mb-0.5">Inicio</span>
								<input
									type="time"
									bind:value={editStartTime}
									class="w-full px-2.5 py-1 bg-[#030605]/80 border border-white/[0.08] rounded-lg text-[#f3f4f6] font-mono"
								/>
							</div>
							<div>
								<span class="text-[#64748b] block mb-0.5">Fin</span>
								<input
									type="time"
									bind:value={editEndTime}
									class="w-full px-2.5 py-1 bg-[#030605]/80 border border-white/[0.08] rounded-lg text-[#f3f4f6] font-mono"
								/>
							</div>
						</div>

						<div class="grid grid-cols-2 gap-2">
							<div>
								<span class="text-[#64748b] block mb-0.5">Categoría</span>
								<select
									bind:value={editCategory}
									class="w-full px-2.5 py-1 bg-[#030605]/80 border border-white/[0.08] rounded-lg text-[#f3f4f6]"
								>
									{#each Object.entries(CATEGORIES) as [k, cat]}
										<option value={k}>{cat.label}</option>
									{/each}
								</select>
							</div>
							<div>
								<span class="text-[#64748b] block mb-0.5">Días</span>
								<select
									bind:value={editDayGroup}
									class="w-full px-2.5 py-1 bg-[#030605]/80 border border-white/[0.08] rounded-lg text-[#f3f4f6]"
								>
									<option value="weekdays">Lunes a Viernes</option>
									<option value="weekend">Fin de semana</option>
									<option value="all">Todos los días</option>
								</select>
							</div>
						</div>

						<div class="flex justify-end gap-2 pt-1">
							<button type="button" onclick={cancelInlineEdit} class="px-3 py-1 text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer">
								Cancelar
							</button>
							<button
								type="button"
								onclick={() => saveInlineEdit(block)}
								class="px-3.5 py-1 font-semibold text-[#030605] bg-[#10b981] rounded-full cursor-pointer"
							>
								Guardar
							</button>
						</div>
					</div>
				{:else}
					<!-- Fila de Línea Temporal -->
					<div id="schedule-block-{block.id}" class="group relative flex items-stretch gap-3">
						<!-- Columna Hora -->
						<div class="w-11 sm:w-12 flex-shrink-0 pt-2.5 text-right font-mono leading-tight">
							<div class="text-xs font-medium {isCurrent ? 'text-[#34d399]' : isCompleted || isPast ? 'text-[#64748b]' : 'text-[#9ca3af]'}">
								{formatTimeDisplay(block.start_time)}
							</div>
							<div class="text-[10px] text-[#64748b]/70">
								{formatTimeDisplay(block.end_time)}
							</div>
						</div>

						<!-- Rail Vertical + Nodo -->
						<div class="relative flex flex-col items-center flex-shrink-0 w-5">
							{#if !isLast}
								<div class="absolute top-6 bottom-0 w-px {isCompleted ? 'bg-[#10b981]/30' : 'bg-white/[0.07]'}"></div>
							{/if}

							<button
								type="button"
								onclick={() => onToggleComplete(block.id)}
								class="relative z-10 mt-2.5 w-5 h-5 rounded-full flex items-center justify-center transition-all cursor-pointer
									{isCompleted
										? 'bg-[#10b981] text-[#030605] shadow-[0_0_10px_rgba(16,185,129,0.35)]'
										: isCurrent
											? 'bg-[#080e0b] border-2 border-[#10b981] ring-4 ring-[#10b981]/15'
											: 'bg-[#080e0b] border border-white/20 hover:border-[#10b981] text-transparent'}"
								aria-label="Completar bloque"
							>
								{#if isCompleted}
									<Check class="w-3 h-3 stroke-[3]" />
								{:else if isCurrent}
									<span class="w-2 h-2 rounded-full bg-[#10b981] animate-pulse"></span>
								{/if}
							</button>
						</div>

						<!-- Contenido del Bloque -->
						<div
							class="flex-1 min-w-0 mb-1.5 px-3 py-2 rounded-xl transition-all flex items-center justify-between gap-2
								{ui.highlightedBlockId === block.id ? 'block-flash' : ''}
								{isCurrent
									? 'bg-[#10b981]/[0.08] border border-[#10b981]/25'
									: isCompleted
										? 'opacity-50 hover:opacity-80'
										: 'hover:bg-white/[0.03]'}"
						>
							<div
								class="flex-1 min-w-0 cursor-pointer"
								role="button"
								tabindex="0"
								onclick={() => !isEditing && onToggleComplete(block.id)}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										if (!isEditing) onToggleComplete(block.id);
									}
								}}
							>
								<div class="flex items-center gap-2">
									<p class="text-sm font-medium truncate transition-all {isCompleted ? 'line-through text-[#64748b]' : 'text-[#f3f4f6]'}">
										{block.title}
									</p>
									{#if isCurrent}
										<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#10b981]/20 text-[#34d399] flex-shrink-0">
											Ahora
										</span>
									{/if}
								</div>

								<div class="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#64748b]">
									<span class="w-1.5 h-1.5 rounded-full {categoryMeta.dotClass}"></span>
									<span>{categoryMeta.label}</span>
								</div>
							</div>

							<!-- Acciones en Modo Edición -->
							{#if isEditing}
								<div class="flex items-center gap-0.5 flex-shrink-0">
									<button
										type="button"
										disabled={index === 0}
										onclick={() => moveBlock(index, 'up')}
										class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] disabled:opacity-20 cursor-pointer"
										title="Subir"
									>
										<ArrowUp class="w-3.5 h-3.5" />
									</button>
									<button
										type="button"
										disabled={index === filteredBlocks.length - 1}
										onclick={() => moveBlock(index, 'down')}
										class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] disabled:opacity-20 cursor-pointer"
										title="Bajar"
									>
										<ArrowDown class="w-3.5 h-3.5" />
									</button>
									<button
										type="button"
										onclick={() => startEditBlock(block)}
										class="p-1.5 rounded-lg text-[#34d399] hover:bg-[#10b981]/10 cursor-pointer"
										title="Editar"
									>
										<Edit3 class="w-3.5 h-3.5" />
									</button>
									<button
										type="button"
										onclick={() => onDeleteBlock(block.id)}
										class="p-1.5 rounded-lg text-[#ef4444] hover:bg-[#ef4444]/10 cursor-pointer"
										title="Eliminar"
									>
										<Trash2 class="w-3.5 h-3.5" />
									</button>
								</div>
							{/if}
						</div>
					</div>
				{/if}
			{/each}
		</div>
	{/if}
</div>
