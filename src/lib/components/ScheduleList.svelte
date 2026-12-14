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

<div class="blueprint-frame bg-[var(--surface-card)]">
	<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

	<!-- Encabezado estructural -->
	<div class="px-[var(--cell-pad)] py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3">
		<div class="flex items-center gap-2.5">
			<h2 class="font-semibold text-[15px] text-[var(--text-primary)] tracking-[-0.015em]">
				Horario
			</h2>
			{#if totalInView > 0}
				<span class="pill !py-0 !px-1.5 !text-[10px] tabular-nums">
					{completedInView}/{totalInView}
				</span>
			{/if}
		</div>

		<div class="flex items-center gap-1.5">
			{#if completedInView > 0 && !isEditing}
				<button
					type="button"
					onclick={() => ui.setHideCompleted(!hideCompleted)}
					class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer
						{hideCompleted
							? 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)]'
							: 'border-transparent text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'}"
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
				class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer
					{isEditing
						? 'btn-cta'
						: 'btn-ghost bg-[var(--surface-pill)] border border-[var(--border)]'}"
			>
				<Edit3 class="w-3.5 h-3.5" />
				<span>{isEditing ? 'Listo' : 'Editar'}</span>
			</button>
		</div>
	</div>

	<!-- Barra de progreso ultra fina -->
	<div class="w-full bg-[var(--border-subtle)] h-[2px] overflow-hidden">
		<div
			class="bg-[var(--primary)] h-full transition-all duration-500"
			style="width: {percentCompleted}%"
		></div>
	</div>

	<!-- Filtro compacto -->
	<div class="px-[var(--cell-pad)] py-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface)] flex items-center gap-1 overflow-x-auto font-mono text-[11px]">
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('auto')}
			class="px-2.5 py-1 rounded-[var(--radius-xs)] whitespace-nowrap transition-colors cursor-pointer border {filterGroup === 'auto' ? 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)] font-medium' : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text-primary)]'}"
		>
			Auto ({autoGroup === 'weekend' ? 'Finde' : 'Semana'})
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('weekdays')}
			class="px-2.5 py-1 rounded-[var(--radius-xs)] whitespace-nowrap transition-colors cursor-pointer border {filterGroup === 'weekdays' ? 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)] font-medium' : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text-primary)]'}"
		>
			L-V
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('weekend')}
			class="px-2.5 py-1 rounded-[var(--radius-xs)] whitespace-nowrap transition-colors cursor-pointer border {filterGroup === 'weekend' ? 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)] font-medium' : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text-primary)]'}"
		>
			Finde
		</button>
		<button
			type="button"
			onclick={() => ui.setScheduleFilter('all')}
			class="px-2.5 py-1 rounded-[var(--radius-xs)] whitespace-nowrap transition-colors cursor-pointer border {filterGroup === 'all' ? 'bg-[var(--primary-subtle)] text-[var(--text-technical)] border-[var(--border-emerald)] font-medium' : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text-primary)]'}"
		>
			Todos
		</button>
	</div>

	<div class="p-[var(--cell-pad)]">
		<!-- Modo Edición: Formulario Añadir Bloque -->
		{#if isEditing}
			<div class="mb-5 p-3.5 bg-[var(--surface)] rounded-[var(--radius-md)] border border-dashed border-[var(--border-emerald)]">
				{#if !showNewForm}
					<div class="flex flex-wrap items-center justify-between gap-2">
						<button
							type="button"
							onclick={() => showNewForm = true}
							class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-technical)] bg-[var(--primary-subtle)] border border-[var(--border-emerald)] rounded-[var(--radius-sm)] hover:bg-[var(--primary)] hover:text-[var(--primary-fg)] transition-colors cursor-pointer"
						>
							<Plus class="w-3.5 h-3.5" />
							Añadir bloque
						</button>

						{#if blocks.length === 0}
							<button
								type="button"
								onclick={onLoadTemplate}
								class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-technical)] transition-colors cursor-pointer"
							>
								<Sparkles class="w-3.5 h-3.5" />
								Cargar rutina recomendada
							</button>
						{/if}
					</div>
				{:else}
					<form onsubmit={(e) => { e.preventDefault(); handleCreateNew(); }} class="space-y-3 text-xs">
						<div class="flex items-center justify-between">
							<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-technical)] font-medium">Nuevo bloque</span>
							<button
								type="button"
								onclick={() => showNewForm = false}
								class="text-[var(--text-dim)] hover:text-[var(--text-primary)] cursor-pointer"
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
							class="input-blueprint w-full px-3 py-2 text-xs"
						/>

						<div class="grid grid-cols-2 gap-2.5">
							<div>
								<label class="block text-[var(--text-dim)] mb-1 font-mono text-[11px]" for="new-start">Inicio</label>
								<input
									id="new-start"
									type="time"
									bind:value={newStartTime}
									required
									class="input-blueprint w-full px-3 py-1.5 font-mono text-xs"
								/>
							</div>
							<div>
								<label class="block text-[var(--text-dim)] mb-1 font-mono text-[11px]" for="new-end">Fin</label>
								<input
									id="new-end"
									type="time"
									bind:value={newEndTime}
									required
									class="input-blueprint w-full px-3 py-1.5 font-mono text-xs"
								/>
							</div>
						</div>

						<div class="grid grid-cols-2 gap-2.5">
							<div>
								<label class="block text-[var(--text-dim)] mb-1 font-mono text-[11px]" for="new-cat">Categoría</label>
								<select
									id="new-cat"
									bind:value={newCategory}
									class="input-blueprint w-full px-3 py-1.5 text-xs"
								>
									{#each Object.entries(CATEGORIES) as [catKey, cat]}
										<option value={catKey}>{cat.label}</option>
									{/each}
								</select>
							</div>
							<div>
								<label class="block text-[var(--text-dim)] mb-1 font-mono text-[11px]" for="new-group">Días</label>
								<select
									id="new-group"
									bind:value={newDayGroup}
									class="input-blueprint w-full px-3 py-1.5 text-xs"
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
								class="btn-ghost px-3 py-1.5 cursor-pointer"
							>
								Cancelar
							</button>
							<button
								type="submit"
								disabled={isSavingNew}
								class="btn-cta px-4 py-1.5 text-xs cursor-pointer"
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
				<p class="text-sm text-[var(--text-muted)] mb-1">Sin bloques para hoy</p>
				<p class="text-xs text-[var(--text-dim)] mb-4">
					Pulsa en "Editar" para añadir bloques o carga una plantilla.
				</p>
				<button
					type="button"
					onclick={onLoadTemplate}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--text-technical)] bg-[var(--primary-subtle)] border border-[var(--border-emerald)] rounded-[var(--radius-sm)] hover:bg-[var(--primary)] hover:text-[var(--primary-fg)] transition-colors cursor-pointer"
				>
					<Sparkles class="w-3.5 h-3.5" />
					Cargar rutina inicial
				</button>
			</div>
		{:else if visibleBlocks.length === 0}
			<div class="text-center py-8 px-4 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)]">
				<p class="text-xs text-[var(--text-muted)] mb-2">
					Todos los bloques de hoy están completados.
				</p>
				<button
					type="button"
					onclick={() => ui.setHideCompleted(false)}
					class="font-mono text-xs font-medium text-[var(--text-technical)] hover:underline cursor-pointer"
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
						<div class="my-2 p-3.5 bg-[var(--surface)] rounded-[var(--radius-md)] border border-[var(--border-emerald)] space-y-2.5 text-xs">
							<div class="flex items-center justify-between text-[var(--text-technical)]">
								<span class="font-mono text-[11px] uppercase tracking-[0.08em] font-medium">Editar bloque</span>
								<button type="button" onclick={cancelInlineEdit} class="text-[var(--text-dim)] hover:text-[var(--text-primary)] cursor-pointer">
									<X class="w-4 h-4" />
								</button>
							</div>

							<input
								type="text"
								bind:value={editTitle}
								class="input-blueprint w-full px-3 py-1.5 text-xs"
							/>

							<div class="grid grid-cols-2 gap-2">
								<div>
									<span class="text-[var(--text-dim)] font-mono text-[11px] block mb-0.5">Inicio</span>
									<input
										type="time"
										bind:value={editStartTime}
										class="input-blueprint w-full px-2.5 py-1 font-mono text-xs"
									/>
								</div>
								<div>
									<span class="text-[var(--text-dim)] font-mono text-[11px] block mb-0.5">Fin</span>
									<input
										type="time"
										bind:value={editEndTime}
										class="input-blueprint w-full px-2.5 py-1 font-mono text-xs"
									/>
								</div>
							</div>

							<div class="grid grid-cols-2 gap-2">
								<div>
									<span class="text-[var(--text-dim)] font-mono text-[11px] block mb-0.5">Categoría</span>
									<select
										bind:value={editCategory}
										class="input-blueprint w-full px-2.5 py-1 text-xs"
									>
										{#each Object.entries(CATEGORIES) as [k, cat]}
											<option value={k}>{cat.label}</option>
										{/each}
									</select>
								</div>
								<div>
									<span class="text-[var(--text-dim)] font-mono text-[11px] block mb-0.5">Días</span>
									<select
										bind:value={editDayGroup}
										class="input-blueprint w-full px-2.5 py-1 text-xs"
									>
										<option value="weekdays">Lunes a Viernes</option>
										<option value="weekend">Fin de semana</option>
										<option value="all">Todos los días</option>
									</select>
								</div>
							</div>

							<div class="flex justify-end gap-2 pt-1">
								<button type="button" onclick={cancelInlineEdit} class="btn-ghost px-3 py-1 cursor-pointer">
									Cancelar
								</button>
								<button
									type="button"
									onclick={() => saveInlineEdit(block)}
									class="btn-cta px-3.5 py-1 text-xs cursor-pointer"
								>
									Guardar
								</button>
							</div>
						</div>
					{:else}
						<!-- Fila de Línea Temporal -->
						<div id="schedule-block-{block.id}" class="group relative flex items-stretch gap-3">
							<!-- Columna Hora -->
							<div class="w-11 sm:w-12 flex-shrink-0 pt-2.5 text-right font-mono tabular-nums leading-tight">
								<div class="text-xs font-medium {isCurrent ? 'text-[var(--text-technical)]' : isCompleted || isPast ? 'text-[var(--text-dim)]' : 'text-[var(--text-muted)]'}">
									{formatTimeDisplay(block.start_time)}
								</div>
								<div class="text-[10px] text-[var(--text-dim)] opacity-75">
									{formatTimeDisplay(block.end_time)}
								</div>
							</div>

							<!-- Rail Vertical + Nodo -->
							<div class="relative flex flex-col items-center flex-shrink-0 w-5">
								{#if !isLast}
									<div class="absolute top-6 bottom-0 w-px {isCompleted ? 'bg-[var(--border-emerald)]' : 'bg-[var(--border)]'}"></div>
								{/if}

								<button
									type="button"
									onclick={() => onToggleComplete(block.id)}
									class="relative z-10 mt-2.5 w-5 h-5 rounded-full flex items-center justify-center transition-all cursor-pointer
										{isCompleted
											? 'bg-[var(--primary)] text-[var(--primary-fg)]'
											: isCurrent
												? 'bg-[var(--surface-card)] border-2 border-[var(--primary)] ring-4 ring-[var(--primary-subtle)]'
												: 'bg-[var(--surface-card)] border border-[var(--border-hover)] hover:border-[var(--primary)] text-transparent'}"
									aria-label="Completar bloque"
								>
									{#if isCompleted}
										<Check class="w-3 h-3 stroke-[3]" />
									{:else if isCurrent}
										<span class="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse"></span>
									{/if}
								</button>
							</div>

							<!-- Contenido del Bloque -->
							<div
								class="flex-1 min-w-0 mb-1.5 px-3 py-2 rounded-[var(--radius-sm)] transition-colors flex items-center justify-between gap-2
									{ui.highlightedBlockId === block.id ? 'block-flash' : ''}
									{isCurrent
										? 'bg-[var(--primary-subtle)] border border-[var(--border-emerald)]'
										: isCompleted
											? 'opacity-50 hover:opacity-80'
											: 'hover:bg-[var(--surface-hover)]'}"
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
										<p class="text-sm font-medium truncate {isCompleted ? 'line-through text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}">
											{block.title}
										</p>
										{#if isCurrent}
											<span class="badge-live !py-0 !px-1.5 !text-[9px] flex-shrink-0">
												Ahora
											</span>
										{/if}
									</div>

									<div class="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-dim)]">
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
											class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] disabled:opacity-20 cursor-pointer"
											title="Subir"
										>
											<ArrowUp class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											disabled={index === filteredBlocks.length - 1}
											onclick={() => moveBlock(index, 'down')}
											class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] disabled:opacity-20 cursor-pointer"
											title="Bajar"
										>
											<ArrowDown class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											onclick={() => startEditBlock(block)}
											class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-technical)] hover:bg-[var(--primary-subtle)] cursor-pointer"
											title="Editar"
										>
											<Edit3 class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											onclick={() => onDeleteBlock(block.id)}
											class="p-1.5 rounded-[var(--radius-xs)] text-[var(--danger)] hover:bg-[var(--danger-subtle)] cursor-pointer"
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
</div>
