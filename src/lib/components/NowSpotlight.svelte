<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { ScheduleBlock, CalendarEvent, Subject } from '#lib/types/database';
	import { CATEGORIES } from '#lib/types/database';
	import { resolve } from '$app/paths';
	import {
		formatTimeDisplay,
		getDayGroup,
		isToday,
		isCurrentTimeBlock,
		timeToMinutes,
		getBlockTiming,
		formatMinutesLabel
	} from '#lib/utils/timeHelpers';
	import { ui } from '#lib/ui.svelte';
	import { ArrowDown, ArrowUpRight, BookOpen, Check, Clock, GraduationCap, Sparkles } from 'lucide-svelte';

	let {
		blocks = [],
		completedBlockIds = [],
		events = [],
		subjects = [],
		studySubjectsByBlock = {},
		viewingDate,
		onToggleComplete,
		onSelectStudySubject
	}: {
		blocks: ScheduleBlock[];
		completedBlockIds: string[];
		events: CalendarEvent[];
		subjects?: Subject[];
		studySubjectsByBlock?: Record<string, string>;
		viewingDate: string;
		onToggleComplete: (blockId: string) => void;
		onSelectStudySubject?: (blockId: string, subjectId: string | null) => void | Promise<void>;
	} = $props();

	let activeSubjects = $derived(subjects.filter((s) => !s.is_archived));

	function isStudyBlock(block: ScheduleBlock): boolean {
		return (
			block.category.toLowerCase() === 'estudio' ||
			block.title.toLowerCase().includes('estudio')
		);
	}

	let clockTicker = $state(Date.now());
	let tickerInterval: ReturnType<typeof setInterval> | null = null;

	onMount(() => {
		tickerInterval = setInterval(() => {
			clockTicker = Date.now();
		}, 15000);
	});

	onDestroy(() => {
		if (tickerInterval) clearInterval(tickerInterval);
	});

	let autoGroup = $derived(getDayGroup(viewingDate));

	let dayBlocks = $derived.by(() => {
		return blocks
			.filter((b) => b.day_group === 'all' || b.day_group === autoGroup)
			.sort((a, b) => {
				if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
				return a.start_time.localeCompare(b.start_time);
			});
	});

	let spotlight = $derived.by(() => {
		void clockTicker;
		const today = isToday(viewingDate);
		const now = new Date();
		const nowMinutes = now.getHours() * 60 + now.getMinutes();

		if (dayBlocks.length === 0) {
			return { mode: 'empty' as const, block: null, timing: null, startsInMinutes: 0 };
		}

		if (today) {
			const current = dayBlocks.find((b) =>
				isCurrentTimeBlock(b.start_time, b.end_time, viewingDate)
			);
			if (current) {
				return {
					mode: 'current' as const,
					block: current,
					timing: getBlockTiming(current.start_time, current.end_time),
					startsInMinutes: 0
				};
			}

			const upcoming = dayBlocks.find(
				(b) => timeToMinutes(b.start_time) > nowMinutes && !completedBlockIds.includes(b.id)
			);
			if (upcoming) {
				return {
					mode: 'next' as const,
					block: upcoming,
					timing: null,
					startsInMinutes: Math.max(1, timeToMinutes(upcoming.start_time) - nowMinutes)
				};
			}

			const pending = dayBlocks.find((b) => !completedBlockIds.includes(b.id));
			if (pending) {
				return { mode: 'pending' as const, block: pending, timing: null, startsInMinutes: 0 };
			}

			return { mode: 'done' as const, block: null, timing: null, startsInMinutes: 0 };
		}

		// Día pasado o futuro
		const completedCount = dayBlocks.filter((b) => completedBlockIds.includes(b.id)).length;
		if (completedCount === dayBlocks.length) {
			return { mode: 'done' as const, block: null, timing: null, startsInMinutes: 0 };
		}
		return {
			mode: 'planned' as const,
			block: dayBlocks[0],
			timing: null,
			startsInMinutes: 0
		};
	});

	let urgentExams = $derived(
		events.filter(
			(e) => e.event_date === viewingDate && e.category === 'examen' && !e.is_completed
		)
	);

	let completedCount = $derived(
		dayBlocks.filter((b) => completedBlockIds.includes(b.id)).length
	);

	let mouseX = $state('50%');
	let mouseY = $state('50%');

	function handleMouseMove(e: MouseEvent) {
		const target = e.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		mouseX = `${e.clientX - rect.left}px`;
		mouseY = `${e.clientY - rect.top}px`;
	}
</script>

<section class="blueprint-frame border-[var(--border-emerald)] bg-[var(--surface-card)]">
	<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--tl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--tr" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--bl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--br" aria-hidden="true"></span>

	<div
		role="presentation"
		onmousemove={handleMouseMove}
		style="--mouse-x: {mouseX}; --mouse-y: {mouseY};"
		class="cell-dot-matrix cell-ambient-emerald cell-spotlight p-[var(--cell-pad)]"
	>
		{#if spotlight.mode === 'current' && spotlight.block}
			{@const b = spotlight.block}
			{@const isCompleted = completedBlockIds.includes(b.id)}
			{@const cat = CATEGORIES[b.category] || CATEGORIES['rutina']}

			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div class="space-y-2 min-w-0">
					<div class="flex flex-wrap items-center gap-2 text-xs">
						<span class="badge-live">
							<span class="badge-live__dot animate-pulse"></span>
							En curso
						</span>
						<span class="font-mono tabular-nums text-[var(--text-muted)]">
							{formatTimeDisplay(b.start_time)} – {formatTimeDisplay(b.end_time)}
						</span>
						{#if spotlight.timing}
							<span class="font-mono tabular-nums text-[var(--text-technical)] font-medium">
								· Quedan {formatMinutesLabel(spotlight.timing.remainingMinutes)}
							</span>
						{/if}
					</div>

					<button
						type="button"
						onclick={() => ui.jumpToBlock(b.id)}
						class="group/jump flex items-center gap-2 text-left max-w-full cursor-pointer"
						title="Ir a este bloque en el horario"
					>
						<h2 class="text-lg sm:text-xl font-semibold text-[var(--text-primary)] group-hover/jump:text-[var(--text-technical)] transition-colors tracking-[-0.015em] truncate {isCompleted ? 'line-through text-[var(--text-dim)]' : ''}">
							{b.title}
						</h2>
						<ArrowDown class="w-3.5 h-3.5 text-[var(--text-dim)] group-hover/jump:text-[var(--text-technical)] transition-colors flex-shrink-0" />
					</button>

					<div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
						<span class="w-1.5 h-1.5 rounded-full {cat.dotClass}"></span>
						<span>{cat.label}</span>
						{#if urgentExams.length > 0}
							<span class="inline-flex items-center gap-1 text-[var(--danger)] font-medium ml-1">
								<GraduationCap class="w-3.5 h-3.5" />
								{urgentExams[0].title}
							</span>
						{/if}
					</div>

					{#if isStudyBlock(b) && activeSubjects.length > 0 && onSelectStudySubject}
						{@const selectedSubjectId = studySubjectsByBlock[b.id] || ''}
						{@const selectedSubject = activeSubjects.find((s) => s.id === selectedSubjectId) ?? null}
						<div class="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
							<span class="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-dim)]">
								<BookOpen class="w-3 h-3" />
								Estudiando:
							</span>

							{#if selectedSubject}
								<span
									class="w-2 h-2 rounded-full flex-shrink-0"
									style="background-color: {selectedSubject.color};"
								></span>
							{/if}

							<select
								aria-label="Asignatura en estudio"
								value={selectedSubjectId}
								onchange={(e) => {
									const val = (e.target as HTMLSelectElement).value;
									onSelectStudySubject(b.id, val || null);
								}}
								class="input-blueprint px-2 py-1 text-[11px] font-mono max-w-[220px]"
							>
								<option value="">Sin especificar</option>
								{#each activeSubjects as subj (subj.id)}
									<option value={subj.id}>{subj.short_name} · {subj.name}</option>
								{/each}
							</select>

							{#if selectedSubject}
								<a
									href="{resolve('/asignaturas')}?id={encodeURIComponent(selectedSubject.id)}"
									class="inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--text-technical)] hover:underline"
									title="Abrir {selectedSubject.name}"
								>
									<span>Abrir</span>
									<ArrowUpRight class="w-3 h-3" />
								</a>
							{/if}
						</div>
					{/if}
				</div>

				<button
					type="button"
					onclick={() => onToggleComplete(b.id)}
					class="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex-shrink-0
						{isCompleted
							? 'rounded-[var(--radius-sm)] bg-[var(--primary-subtle)] text-[var(--text-technical)] border border-[var(--border-emerald)]'
							: 'btn-cta'}"
				>
					<Check class="w-3.5 h-3.5 stroke-[2.5]" />
					<span>{isCompleted ? 'Completada' : 'Completar'}</span>
				</button>
			</div>

			{#if spotlight.timing}
				<div class="mt-4 h-[2px] w-full bg-[var(--border)] overflow-hidden">
					<div
						class="h-full bg-[var(--primary)] transition-all duration-500"
						style="width: {spotlight.timing.progressPercent}%"
					></div>
				</div>
			{/if}
		{:else if spotlight.mode === 'next' && spotlight.block}
			{@const b = spotlight.block}
			{@const cat = CATEGORIES[b.category] || CATEGORIES['rutina']}

			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div class="space-y-2 min-w-0">
					<div class="flex flex-wrap items-center gap-2 text-xs">
						<span class="pill">
							<Clock class="w-3 h-3 text-[var(--text-technical)]" />
							<span>Siguiente</span>
						</span>
						<span class="font-mono tabular-nums text-[var(--text-technical)]">
							{formatTimeDisplay(b.start_time)}
						</span>
						<span class="font-mono tabular-nums text-[var(--text-muted)]">
							· En {formatMinutesLabel(spotlight.startsInMinutes)}
						</span>
					</div>

					<button
						type="button"
						onclick={() => ui.jumpToBlock(b.id)}
						class="group/jump flex items-center gap-2 text-left max-w-full cursor-pointer"
						title="Ir a este bloque en el horario"
					>
						<h2 class="text-lg sm:text-xl font-semibold text-[var(--text-primary)] group-hover/jump:text-[var(--text-technical)] transition-colors tracking-[-0.015em] truncate">
							{b.title}
						</h2>
						<ArrowDown class="w-3.5 h-3.5 text-[var(--text-dim)] group-hover/jump:text-[var(--text-technical)] transition-colors flex-shrink-0" />
					</button>

					<div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
						<span class="w-1.5 h-1.5 rounded-full {cat.dotClass}"></span>
						<span>{cat.label}</span>
						{#if urgentExams.length > 0}
							<span class="inline-flex items-center gap-1 text-[var(--danger)] font-medium ml-1">
								<GraduationCap class="w-3.5 h-3.5" />
								{urgentExams[0].title}
							</span>
						{/if}
					</div>

					{#if isStudyBlock(b) && activeSubjects.length > 0 && onSelectStudySubject}
						{@const selectedSubjectId = studySubjectsByBlock[b.id] || ''}
						{@const selectedSubject = activeSubjects.find((s) => s.id === selectedSubjectId) ?? null}
						<div class="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
							<span class="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-dim)]">
								<BookOpen class="w-3 h-3" />
								Estudiando:
							</span>

							{#if selectedSubject}
								<span
									class="w-2 h-2 rounded-full flex-shrink-0"
									style="background-color: {selectedSubject.color};"
								></span>
							{/if}

							<select
								aria-label="Asignatura en estudio"
								value={selectedSubjectId}
								onchange={(e) => {
									const val = (e.target as HTMLSelectElement).value;
									onSelectStudySubject(b.id, val || null);
								}}
								class="input-blueprint px-2 py-1 text-[11px] font-mono max-w-[220px]"
							>
								<option value="">Sin especificar</option>
								{#each activeSubjects as subj (subj.id)}
									<option value={subj.id}>{subj.short_name} · {subj.name}</option>
								{/each}
							</select>

							{#if selectedSubject}
								<a
									href="{resolve('/asignaturas')}?id={encodeURIComponent(selectedSubject.id)}"
									class="inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--text-technical)] hover:underline"
									title="Abrir {selectedSubject.name}"
								>
									<span>Abrir</span>
									<ArrowUpRight class="w-3 h-3" />
								</a>
							{/if}
						</div>
					{/if}
				</div>

				<button
					type="button"
					onclick={() => onToggleComplete(b.id)}
					class="self-start sm:self-center inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--surface-pill)] hover:bg-[var(--primary-subtle)] text-[var(--text-primary)] hover:text-[var(--text-technical)] border border-[var(--border)] hover:border-[var(--border-emerald)] transition-colors cursor-pointer flex-shrink-0"
				>
					<Check class="w-3.5 h-3.5" />
					<span>Adelantar</span>
				</button>
			</div>
		{:else if spotlight.mode === 'done'}
			<div class="flex items-center justify-between gap-4">
				<div class="space-y-1.5">
					<div class="badge-live">
						<Sparkles class="w-3 h-3" />
						<span>Todo completado</span>
					</div>
					<h2 class="text-base sm:text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
						Has completado <span class="font-mono tabular-nums">{completedCount}</span> de <span class="font-mono tabular-nums">{dayBlocks.length}</span> bloques
					</h2>
				</div>
				<div class="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--primary-subtle)] border border-[var(--border-emerald)] text-[var(--text-technical)] flex items-center justify-center flex-shrink-0">
					<Check class="w-4 h-4 stroke-[2.5]" />
				</div>
			</div>
		{:else if spotlight.mode === 'pending' && spotlight.block}
			{@const b = spotlight.block}
			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div class="space-y-1.5 min-w-0">
					<span class="pill !border-[var(--warning-border)] !bg-[var(--warning-subtle)] !text-[var(--warning)] uppercase tracking-[0.06em]">
						Pendiente de hoy
					</span>
					<button
						type="button"
						onclick={() => ui.jumpToBlock(b.id)}
						class="group/jump flex items-center gap-2 text-left max-w-full cursor-pointer"
						title="Ir a este bloque en el horario"
					>
						<h2 class="text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)] group-hover/jump:text-[var(--text-technical)] transition-colors truncate">{b.title}</h2>
						<ArrowDown class="w-3.5 h-3.5 text-[var(--text-dim)] group-hover/jump:text-[var(--text-technical)] transition-colors flex-shrink-0" />
					</button>
					<p class="text-xs text-[var(--text-dim)] font-mono tabular-nums">
						{formatTimeDisplay(b.start_time)} – {formatTimeDisplay(b.end_time)}
					</p>
				</div>
				<button
					type="button"
					onclick={() => onToggleComplete(b.id)}
					class="btn-cta self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 text-xs cursor-pointer flex-shrink-0"
				>
					<Check class="w-3.5 h-3.5 stroke-[2.5]" />
					<span>Completar</span>
				</button>
			</div>
		{:else if spotlight.mode === 'planned' && spotlight.block}
			<div class="flex items-center justify-between gap-4">
				<div class="space-y-1">
					<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-dim)]">Resumen del día</span>
					<h2 class="text-base sm:text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
						<span class="font-mono tabular-nums">{completedCount}</span> de <span class="font-mono tabular-nums">{dayBlocks.length}</span> bloques completados
					</h2>
					{#if urgentExams.length > 0}
						<p class="inline-flex items-center gap-1.5 text-xs text-[var(--danger)] font-medium pt-0.5">
							<GraduationCap class="w-3.5 h-3.5" />
							Examen: {urgentExams[0].title}
						</p>
					{/if}
				</div>
				<span class="text-base font-mono tabular-nums font-semibold text-[var(--text-technical)]">
					{dayBlocks.length > 0 ? Math.round((completedCount / dayBlocks.length) * 100) : 0}%
				</span>
			</div>
		{:else}
			<div class="flex items-center justify-between gap-4">
				<div class="space-y-1">
					<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-dim)]">Sin bloques programados</span>
					<h2 class="text-base font-medium tracking-[-0.015em] text-[var(--text-primary)]">
						Añade tu rutina en el Horario o carga la plantilla inicial
					</h2>
				</div>
			</div>
		{/if}
	</div>
</section>
