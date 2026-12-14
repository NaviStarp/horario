<script lang="ts">
	import type { Subject, SubjectItem } from '#lib/types/database';
	import { formatDueCountdown, getSubjectBadgeStyle } from '#lib/utils/subjects';
	import { getTodayString, shiftDate } from '#lib/utils/timeHelpers';
	import { resolve } from '$app/paths';
	import {
		ArrowRight,
		CheckCircle2,
		Circle,
		GraduationCap,
		CalendarClock
	} from 'lucide-svelte';

	let {
		subjects = [],
		subjectItems = [],
		onToggleItemStatus
	}: {
		subjects: Subject[];
		subjectItems: SubjectItem[];
		onToggleItemStatus: (item: SubjectItem) => Promise<void>;
	} = $props();

	let today = $derived(getTodayString());
	let horizonDate = $derived(shiftDate(today, 14));

	let subjectMap = $derived.by(() => {
		const map: Record<string, Subject> = {};
		for (const s of subjects) map[s.id] = s;
		return map;
	});

	let upcomingItems = $derived.by(() => {
		return subjectItems
			.filter((it) => {
				if (it.kind !== 'task' && it.kind !== 'exam') return false;
				if (!it.due_date) return false;
				const subj = subjectMap[it.subject_id];
				if (subj?.is_archived) return false;
				return it.due_date >= today && it.due_date <= horizonDate;
			})
			.sort((a, b) => {
				const dateCmp = (a.due_date || '').localeCompare(b.due_date || '');
				if (dateCmp !== 0) return dateCmp;
				const aDone = a.status === 'done';
				const bDone = b.status === 'done';
				if (aDone !== bDone) return aDone ? 1 : -1;
				return a.kind === 'exam' && b.kind !== 'exam' ? -1 : 0;
			});
	});

	let pendingCount = $derived(upcomingItems.filter((it) => it.status !== 'done').length);
</script>

<section class="blueprint-frame bg-[var(--surface-card)]">
	<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
	<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

	<div class="px-[var(--cell-pad)] py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
		<div class="flex items-center gap-2 min-w-0">
			<CalendarClock class="w-3.5 h-3.5 text-[var(--text-technical)] flex-shrink-0" />
			<h2 class="font-semibold text-[14px] text-[var(--text-primary)] tracking-[-0.015em] truncate">
				Próximos hitos
			</h2>
			{#if pendingCount > 0}
				<span class="pill !py-0 !px-1.5 !text-[10px]">
					{pendingCount}
				</span>
			{/if}
		</div>

		<a
			href={resolve('/asignaturas')}
			class="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-technical)] transition-colors flex-shrink-0"
		>
			<span>Asignaturas</span>
			<ArrowRight class="w-3 h-3" />
		</a>
	</div>

	<div class="p-[var(--cell-pad)]">
		{#if upcomingItems.length === 0}
			<div class="py-3.5 px-3 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
				<p class="text-xs text-[var(--text-dim)]">
					Sin entregas ni exámenes en los próximos 14 días.
				</p>
				<a
					href={resolve('/asignaturas')}
					class="font-mono text-[11px] text-[var(--text-technical)] hover:underline flex-shrink-0"
				>
					Ver todo
				</a>
			</div>
		{:else}
			<div class="divide-y divide-[var(--border-subtle)] -mx-1.5">
				{#each upcomingItems.slice(0, 6) as item (item.id)}
					{@const subj = subjectMap[item.subject_id]}
					{@const isDone = item.status === 'done'}
					{@const countdown = formatDueCountdown(item.due_date || today, today)}

					<div
						class="flex items-center justify-between gap-2.5 py-2 px-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)] transition-colors
							{isDone ? 'opacity-50' : ''}"
					>
						<div class="flex items-center gap-2 flex-1 min-w-0">
							<button
								type="button"
								onclick={() => onToggleItemStatus(item)}
								class="text-[var(--text-dim)] hover:text-[var(--primary)] transition-colors cursor-pointer flex-shrink-0"
								title={isDone ? 'Marcar como pendiente' : 'Completar hito'}
							>
								{#if isDone}
									<CheckCircle2 class="w-4 h-4 text-[var(--primary)]" />
								{:else}
									<Circle class="w-4 h-4" />
								{/if}
							</button>

							{#if subj}
								<a
									href="{resolve('/asignaturas')}?id={encodeURIComponent(subj.id)}"
									class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-[var(--text-primary)] hover:opacity-85 flex-shrink-0"
									style={getSubjectBadgeStyle(subj.color)}
									title={subj.name}
								>
									<span class="w-1.5 h-1.5 rounded-full" style="background-color: {subj.color};"></span>
									{subj.short_name}
								</a>
							{/if}

							{#if item.kind === 'exam'}
								<GraduationCap class="w-3.5 h-3.5 text-[var(--danger)] flex-shrink-0" />
							{/if}

							<span
								class="text-xs font-medium truncate
									{isDone ? 'line-through text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}"
								title={item.title}
							>
								{item.title}
							</span>
						</div>

						<span
							class="font-mono text-[10px] tabular-nums flex-shrink-0
								{isDone
									? 'text-[var(--text-dim)]'
									: countdown.tone === 'today' || countdown.tone === 'overdue'
										? 'text-[var(--danger)] font-semibold'
										: countdown.tone === 'soon'
											? 'text-[var(--warning)] font-medium'
											: 'text-[var(--text-muted)]'}"
						>
							{countdown.label}
						</span>
					</div>
				{/each}
			</div>

			{#if upcomingItems.length > 6}
				<div class="pt-2.5 mt-1 border-t border-[var(--border-subtle)] flex justify-end">
					<a
						href={resolve('/asignaturas')}
						class="font-mono text-[11px] text-[var(--text-technical)] hover:underline"
					>
						+{upcomingItems.length - 6} hitos más en Asignaturas
					</a>
				</div>
			{/if}
		{/if}
	</div>
</section>
