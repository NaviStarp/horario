<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { ScheduleBlock, CalendarEvent } from '#lib/types/database';
	import { CATEGORIES } from '#lib/types/database';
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
	import { ArrowDown, Check, Clock, GraduationCap, Sparkles } from 'lucide-svelte';

	let {
		blocks = [],
		completedBlockIds = [],
		events = [],
		viewingDate,
		onToggleComplete
	}: {
		blocks: ScheduleBlock[];
		completedBlockIds: string[];
		events: CalendarEvent[];
		viewingDate: string;
		onToggleComplete: (blockId: string) => void;
	} = $props();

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
</script>

<section class="relative overflow-hidden rounded-2xl border border-[#10b981]/25 bg-gradient-to-br from-[#0c1a13] via-[#080f0c] to-[#060a08] p-5 sm:p-6 transition-all">
	<!-- Halo decorativo sutil -->
	<div class="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-[#10b981]/10 blur-3xl"></div>

	{#if spotlight.mode === 'current' && spotlight.block}
		{@const b = spotlight.block}
		{@const isCompleted = completedBlockIds.includes(b.id)}
		{@const cat = CATEGORIES[b.category] || CATEGORIES['rutina']}

		<div class="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
			<div class="space-y-1.5 min-w-0">
				<div class="flex flex-wrap items-center gap-2 text-xs">
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10b981]/15 text-[#34d399] font-medium">
						<span class="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse"></span>
						En curso
					</span>
					<span class="font-mono text-[#9ca3af]">
						{formatTimeDisplay(b.start_time)} – {formatTimeDisplay(b.end_time)}
					</span>
					{#if spotlight.timing}
						<span class="text-[#34d399] font-medium">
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
					<h2 class="text-lg sm:text-xl font-semibold text-[#f3f4f6] group-hover/jump:text-[#34d399] transition-colors tracking-tight truncate {isCompleted ? 'line-through text-[#64748b]' : ''}">
						{b.title}
					</h2>
					<ArrowDown class="w-3.5 h-3.5 text-[#64748b] group-hover/jump:text-[#34d399] transition-colors flex-shrink-0" />
				</button>

				<div class="flex items-center gap-2 text-xs text-[#9ca3af]">
					<span class="w-1.5 h-1.5 rounded-full {cat.dotClass}"></span>
					<span>{cat.label}</span>
					{#if urgentExams.length > 0}
						<span class="inline-flex items-center gap-1 text-[#ef4444] font-medium ml-2">
							<GraduationCap class="w-3.5 h-3.5" />
							{urgentExams[0].title}
						</span>
					{/if}
				</div>
			</div>

			<button
				type="button"
				onclick={() => onToggleComplete(b.id)}
				class="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex-shrink-0
					{isCompleted
						? 'bg-white/[0.06] text-[#34d399] border border-[#10b981]/30'
						: 'bg-[#10b981] text-[#030605] hover:bg-[#34d399] shadow-[0_0_20px_rgba(16,185,129,0.25)]'}"
			>
				<Check class="w-4 h-4 stroke-[2.6]" />
				<span>{isCompleted ? 'Completada' : 'Completar'}</span>
			</button>
		</div>

		{#if spotlight.timing}
			<div class="mt-4 h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
				<div
					class="h-full rounded-full bg-[#10b981] transition-all duration-500"
					style="width: {spotlight.timing.progressPercent}%"
				></div>
			</div>
		{/if}
	{:else if spotlight.mode === 'next' && spotlight.block}
		{@const b = spotlight.block}
		{@const cat = CATEGORIES[b.category] || CATEGORIES['rutina']}

		<div class="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
			<div class="space-y-1.5 min-w-0">
				<div class="flex flex-wrap items-center gap-2 text-xs">
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[#d1d5db] font-medium">
						<Clock class="w-3 h-3 text-[#34d399]" />
						Siguiente
					</span>
					<span class="font-mono text-[#34d399]">
						{formatTimeDisplay(b.start_time)}
					</span>
					<span class="text-[#9ca3af]">
						· En {formatMinutesLabel(spotlight.startsInMinutes)}
					</span>
				</div>

				<button
					type="button"
					onclick={() => ui.jumpToBlock(b.id)}
					class="group/jump flex items-center gap-2 text-left max-w-full cursor-pointer"
					title="Ir a este bloque en el horario"
				>
					<h2 class="text-lg sm:text-xl font-semibold text-[#f3f4f6] group-hover/jump:text-[#34d399] transition-colors tracking-tight truncate">
						{b.title}
					</h2>
					<ArrowDown class="w-3.5 h-3.5 text-[#64748b] group-hover/jump:text-[#34d399] transition-colors flex-shrink-0" />
				</button>

				<div class="flex items-center gap-2 text-xs text-[#9ca3af]">
					<span class="w-1.5 h-1.5 rounded-full {cat.dotClass}"></span>
					<span>{cat.label}</span>
					{#if urgentExams.length > 0}
						<span class="inline-flex items-center gap-1 text-[#ef4444] font-medium ml-2">
							<GraduationCap class="w-3.5 h-3.5" />
							{urgentExams[0].title}
						</span>
					{/if}
				</div>
			</div>

			<button
				type="button"
				onclick={() => onToggleComplete(b.id)}
				class="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-white/[0.05] hover:bg-[#10b981]/15 text-[#e5e7eb] hover:text-[#34d399] border border-white/[0.08] hover:border-[#10b981]/30 transition-all cursor-pointer flex-shrink-0"
			>
				<Check class="w-3.5 h-3.5" />
				<span>Adelantar</span>
			</button>
		</div>
	{:else if spotlight.mode === 'done'}
		<div class="flex items-center justify-between gap-4">
			<div class="space-y-1">
				<div class="inline-flex items-center gap-1.5 text-xs text-[#34d399] font-medium">
					<Sparkles class="w-3.5 h-3.5" />
					<span>Todo completado</span>
				</div>
				<h2 class="text-base sm:text-lg font-semibold text-[#f3f4f6]">
					Has completado {completedCount} de {dayBlocks.length} bloques
				</h2>
			</div>
			<div class="w-10 h-10 rounded-full bg-[#10b981]/15 text-[#34d399] flex items-center justify-center flex-shrink-0">
				<Check class="w-5 h-5 stroke-[2.5]" />
			</div>
		</div>
	{:else if spotlight.mode === 'pending' && spotlight.block}
		{@const b = spotlight.block}
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
			<div class="space-y-1 min-w-0">
				<span class="text-xs text-[#f59e0b] font-medium">Pendiente de hoy</span>
				<button
					type="button"
					onclick={() => ui.jumpToBlock(b.id)}
					class="group/jump flex items-center gap-2 text-left max-w-full cursor-pointer"
					title="Ir a este bloque en el horario"
				>
					<h2 class="text-lg font-semibold text-[#f3f4f6] group-hover/jump:text-[#34d399] transition-colors truncate">{b.title}</h2>
					<ArrowDown class="w-3.5 h-3.5 text-[#64748b] group-hover/jump:text-[#34d399] transition-colors flex-shrink-0" />
				</button>
				<p class="text-xs text-[#64748b] font-mono">
					{formatTimeDisplay(b.start_time)} – {formatTimeDisplay(b.end_time)}
				</p>
			</div>
			<button
				type="button"
				onclick={() => onToggleComplete(b.id)}
				class="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[#10b981] text-[#030605] hover:bg-[#34d399] transition-all cursor-pointer flex-shrink-0"
			>
				<Check class="w-3.5 h-3.5 stroke-[2.5]" />
				<span>Completar</span>
			</button>
		</div>
	{:else if spotlight.mode === 'planned' && spotlight.block}
		<div class="flex items-center justify-between gap-4">
			<div class="space-y-1">
				<span class="text-xs text-[#9ca3af]">Resumen del día</span>
				<h2 class="text-base sm:text-lg font-semibold text-[#f3f4f6]">
					{completedCount} de {dayBlocks.length} bloques completados
				</h2>
				{#if urgentExams.length > 0}
					<p class="inline-flex items-center gap-1.5 text-xs text-[#ef4444] font-medium pt-0.5">
						<GraduationCap class="w-3.5 h-3.5" />
						Examen: {urgentExams[0].title}
					</p>
				{/if}
			</div>
			<span class="text-sm font-mono font-semibold text-[#34d399]">
				{dayBlocks.length > 0 ? Math.round((completedCount / dayBlocks.length) * 100) : 0}%
			</span>
		</div>
	{:else}
		<div class="flex items-center justify-between gap-4">
			<div>
				<span class="text-xs text-[#64748b]">Sin bloques programados</span>
				<h2 class="text-base font-medium text-[#e5e7eb] mt-0.5">
					Añade tu rutina en el Horario o carga la plantilla inicial
				</h2>
			</div>
		</div>
	{/if}
</section>
