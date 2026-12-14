<script lang="ts">
	import type {
		QuickNote,
		Subject,
		SubjectItem,
		SubjectItemKind,
		SubjectItemStatus
	} from '#lib/types/database';
	import {
		TOPIC_STATUS_META,
		computeSubjectEvaluation,
		formatDueCountdown,
		formatDueShortDate,
		getSubjectBadgeStyle,
		nextTopicStatus,
		toNullableNumber
	} from '#lib/utils/subjects';
	import { getTodayString } from '#lib/utils/timeHelpers';
	import QuickNotes from '#lib/components/QuickNotes.svelte';
	import {
		ArrowLeft,
		Archive,
		ArchiveRestore,
		BookOpen,
		Calculator,
		Calendar,
		Check,
		CheckCircle2,
		Circle,
		Clock,
		Edit3,
		GraduationCap,
		MapPin,
		Plus,
		StickyNote,
		Trash2,
		User,
		ArrowUp,
		ArrowDown,
		AlertTriangle,
		X
	} from 'lucide-svelte';

	type DetailTab = 'temario' | 'entregas' | 'evaluacion' | 'notas';

	let {
		subject,
		items = [],
		notes = [],
		onBack,
		onEditSubject,
		onToggleArchiveSubject,
		onDeleteSubject,
		onAddItem,
		onUpdateItem,
		onDeleteItem,
		onAddNote,
		onEditNote,
		onTogglePin,
		onToggleArchiveNote,
		onDeleteNote
	}: {
		subject: Subject;
		items: SubjectItem[];
		notes: QuickNote[];
		onBack: () => void;
		onEditSubject: (subject: Subject) => void;
		onToggleArchiveSubject: (subject: Subject) => Promise<void>;
		onDeleteSubject: (subject: Subject) => Promise<void>;
		onAddItem: (
			payload: Omit<SubjectItem, 'id' | 'user_id' | 'created_at'>
		) => Promise<void>;
		onUpdateItem: (itemId: string, patch: Partial<SubjectItem>) => Promise<void>;
		onDeleteItem: (itemId: string) => Promise<void>;
		onAddNote: (content: string, subjectId?: string | null) => Promise<void>;
		onEditNote: (noteId: string, newContent: string) => Promise<void>;
		onTogglePin: (noteId: string, currentPinned: boolean) => Promise<void>;
		onToggleArchiveNote: (noteId: string, currentArchived: boolean) => Promise<void>;
		onDeleteNote: (noteId: string) => Promise<void>;
	} = $props();

	let activeTab = $state<DetailTab>('temario');
	let today = $derived(getTodayString());

	// --- Temario ---
	let newTopicTitle = $state('');
	let isAddingTopic = $state(false);
	let editingTopicId = $state<string | null>(null);
	let editingTopicTitle = $state('');

	// --- Entregas y Exámenes ---
	let newMilestoneKind = $state<'task' | 'exam'>('task');
	let newMilestoneTitle = $state('');
	let newMilestoneDue = $state('');
	let newMilestoneWeight = $state('');
	let newMilestoneGrade = $state('');
	let isAddingMilestone = $state(false);
	let milestoneFilter = $state<'all' | 'exam' | 'task'>('all');

	let editingMilestoneId = $state<string | null>(null);
	let editMilestoneKind = $state<'task' | 'exam'>('task');
	let editMilestoneTitle = $state('');
	let editMilestoneDue = $state('');
	let editMilestoneWeight = $state('');
	let editMilestoneGrade = $state('');

	// --- Evaluación edición rápida ---
	let editingEvalId = $state<string | null>(null);
	let evalWeightDraft = $state('');
	let evalGradeDraft = $state('');

	// --- Datos derivados ---
	let subjectItems = $derived(items.filter((it) => it.subject_id === subject.id));

	let topics = $derived(
		subjectItems
			.filter((it) => it.kind === 'topic')
			.sort((a, b) => {
				if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
				return (a.created_at || '').localeCompare(b.created_at || '');
			})
	);

	let topicsDoneCount = $derived(topics.filter((t) => t.status === 'done').length);
	let topicsProgress = $derived(
		topics.length > 0 ? Math.round((topicsDoneCount / topics.length) * 100) : 0
	);

	let milestones = $derived(
		subjectItems
			.filter((it) => it.kind === 'task' || it.kind === 'exam')
			.filter((it) => (milestoneFilter === 'all' ? true : it.kind === milestoneFilter))
			.sort((a, b) => {
				const aDone = a.status === 'done';
				const bDone = b.status === 'done';
				if (aDone !== bDone) return aDone ? 1 : -1;
				if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
				if (a.due_date && !b.due_date) return -1;
				if (!a.due_date && b.due_date) return 1;
				return (a.created_at || '').localeCompare(b.created_at || '');
			})
	);

	let pendingMilestonesCount = $derived(
		subjectItems.filter(
			(it) => (it.kind === 'task' || it.kind === 'exam') && it.status !== 'done'
		).length
	);

	let evaluation = $derived(computeSubjectEvaluation(subjectItems));

	let subjectNotes = $derived(notes.filter((n) => n.subject_id === subject.id));
	let activeSubjectNotesCount = $derived(subjectNotes.filter((n) => !n.is_archived).length);

	function parseBoundedNumber(raw: string, min: number, max: number): number | null {
		const trimmed = String(raw ?? '').trim().replace(',', '.');
		if (!trimmed) return null;
		const parsed = Number(trimmed);
		if (!Number.isFinite(parsed)) return null;
		return Math.min(max, Math.max(min, Math.round(parsed * 100) / 100));
	}

	// --- Acciones de Temario ---
	async function handleAddTopic() {
		const title = newTopicTitle.trim();
		if (!title || isAddingTopic) return;
		isAddingTopic = true;
		try {
			const maxOrder = topics.reduce((m, t) => Math.max(m, t.sort_order || 0), 0);
			await onAddItem({
				subject_id: subject.id,
				kind: 'topic',
				title,
				status: 'pending',
				due_date: null,
				weight: null,
				grade: null,
				sort_order: maxOrder + 1
			});
			newTopicTitle = '';
		} finally {
			isAddingTopic = false;
		}
	}

	async function handleRotateTopicStatus(topic: SubjectItem) {
		const next = nextTopicStatus(topic.status);
		await onUpdateItem(topic.id, { status: next });
	}

	function startEditTopic(topic: SubjectItem) {
		editingTopicId = topic.id;
		editingTopicTitle = topic.title;
	}

	async function saveTopicTitle(topic: SubjectItem) {
		const trimmed = editingTopicTitle.trim();
		if (!trimmed) {
			editingTopicId = null;
			return;
		}
		if (trimmed !== topic.title) {
			await onUpdateItem(topic.id, { title: trimmed });
		}
		editingTopicId = null;
	}

	async function moveTopic(index: number, direction: -1 | 1) {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= topics.length) return;
		const current = topics[index];
		const target = topics[targetIndex];
		const currentOrder = current.sort_order || index + 1;
		const targetOrder = target.sort_order || targetIndex + 1;
		const finalCurrentOrder = targetOrder === currentOrder ? targetIndex + 1 : targetOrder;
		const finalTargetOrder = targetOrder === currentOrder ? index + 1 : currentOrder;
		await Promise.all([
			onUpdateItem(current.id, { sort_order: finalCurrentOrder }),
			onUpdateItem(target.id, { sort_order: finalTargetOrder })
		]);
	}

	// --- Acciones de Entregas y Exámenes ---
	async function handleAddMilestone() {
		const title = newMilestoneTitle.trim();
		if (!title || isAddingMilestone) return;
		isAddingMilestone = true;
		try {
			const weight = parseBoundedNumber(newMilestoneWeight, 0, 100);
			const grade = parseBoundedNumber(newMilestoneGrade, 0, 10);
			const maxOrder = subjectItems.reduce((m, it) => Math.max(m, it.sort_order || 0), 0);
			await onAddItem({
				subject_id: subject.id,
				kind: newMilestoneKind,
				title,
				status: grade !== null ? 'done' : 'pending',
				due_date: newMilestoneDue || null,
				weight,
				grade,
				sort_order: maxOrder + 1
			});
			newMilestoneTitle = '';
			newMilestoneDue = '';
			newMilestoneWeight = '';
			newMilestoneGrade = '';
		} finally {
			isAddingMilestone = false;
		}
	}

	async function handleToggleMilestone(item: SubjectItem) {
		const nextStatus: SubjectItemStatus = item.status === 'done' ? 'pending' : 'done';
		await onUpdateItem(item.id, { status: nextStatus });
	}

	function startEditMilestone(item: SubjectItem) {
		editingMilestoneId = item.id;
		editMilestoneKind = item.kind === 'exam' ? 'exam' : 'task';
		editMilestoneTitle = item.title;
		editMilestoneDue = item.due_date || '';
		editMilestoneWeight = item.weight !== null && item.weight !== undefined ? String(item.weight) : '';
		editMilestoneGrade = item.grade !== null && item.grade !== undefined ? String(item.grade) : '';
	}

	async function saveEditMilestone(item: SubjectItem) {
		const title = editMilestoneTitle.trim();
		if (!title) return;
		const weight = parseBoundedNumber(editMilestoneWeight, 0, 100);
		const grade = parseBoundedNumber(editMilestoneGrade, 0, 10);
		await onUpdateItem(item.id, {
			kind: editMilestoneKind as SubjectItemKind,
			title,
			due_date: editMilestoneDue || null,
			weight,
			grade
		});
		editingMilestoneId = null;
	}

	function startEditEval(item: SubjectItem) {
		editingEvalId = item.id;
		evalWeightDraft = item.weight !== null && item.weight !== undefined ? String(item.weight) : '';
		evalGradeDraft = item.grade !== null && item.grade !== undefined ? String(item.grade) : '';
	}

	async function saveEditEval(item: SubjectItem) {
		const weight = parseBoundedNumber(evalWeightDraft, 0, 100);
		const grade = parseBoundedNumber(evalGradeDraft, 0, 10);
		await onUpdateItem(item.id, { weight, grade });
		editingEvalId = null;
	}
</script>

<div class="space-y-6 pb-8">
	<!-- Cabecera abierta de la asignatura -->
	<section class="space-y-4">
		<div class="flex items-center justify-between gap-3 flex-wrap">
			<button
				type="button"
				onclick={onBack}
				class="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-technical)] transition-colors cursor-pointer"
			>
				<ArrowLeft class="w-3.5 h-3.5" />
				<span>Volver a asignaturas</span>
			</button>

			<div class="flex items-center gap-1.5 flex-wrap">
				<button
					type="button"
					onclick={() => onEditSubject(subject)}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--surface-pill)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
				>
					<Edit3 class="w-3.5 h-3.5" />
					<span>Editar</span>
				</button>

				<button
					type="button"
					onclick={() => onToggleArchiveSubject(subject)}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--surface-pill)] border border-[var(--border)] hover:border-[var(--border-emerald)] text-[var(--text-muted)] hover:text-[var(--text-technical)] transition-colors cursor-pointer"
				>
					{#if subject.is_archived}
						<ArchiveRestore class="w-3.5 h-3.5" />
						<span>Restaurar</span>
					{:else}
						<Archive class="w-3.5 h-3.5" />
						<span>Archivar</span>
					{/if}
				</button>

				<button
					type="button"
					onclick={() => onDeleteSubject(subject)}
					class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] border border-transparent hover:border-[var(--danger-border)] transition-colors cursor-pointer"
					title="Eliminar asignatura"
					aria-label="Eliminar asignatura"
				>
					<Trash2 class="w-3.5 h-3.5" />
				</button>
			</div>
		</div>

		<div class="space-y-2">
			<div class="flex flex-wrap items-center gap-2">
				<span
					class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-primary)]"
					style={getSubjectBadgeStyle(subject.color)}
				>
					<span class="w-1.5 h-1.5 rounded-full" style="background-color: {subject.color};"></span>
					{subject.short_name}
				</span>

				{#if subject.semester}
					<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
						{subject.semester}
					</span>
				{/if}

				{#if subject.is_archived}
					<span class="pill !text-[10px] !border-[var(--warning-border)] !bg-[var(--warning-subtle)] !text-[var(--warning)] uppercase tracking-[0.06em]">
						Archivada
					</span>
				{/if}
			</div>

			<h1 class="text-2xl sm:text-[1.75rem] font-semibold text-[var(--text-primary)] tracking-[-0.025em] leading-tight">
				{subject.name}
			</h1>

			{#if subject.classroom || subject.professor || topics.length > 0 || evaluation.weightedAverage !== null}
				<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]">
					{#if subject.classroom}
						<span class="inline-flex items-center gap-1.5">
							<MapPin class="w-3.5 h-3.5 text-[var(--text-dim)]" />
							<span>{subject.classroom}</span>
						</span>
					{/if}
					{#if subject.professor}
						<span class="inline-flex items-center gap-1.5">
							<User class="w-3.5 h-3.5 text-[var(--text-dim)]" />
							<span>{subject.professor}</span>
						</span>
					{/if}
					{#if topics.length > 0}
						<span class="font-mono text-[11px] tabular-nums text-[var(--text-dim)]">
							TEMARIO {topicsDoneCount}/{topics.length} ({topicsProgress}%)
						</span>
					{/if}
					{#if evaluation.weightedAverage !== null}
						<span class="font-mono text-[11px] tabular-nums text-[var(--text-technical)] font-medium">
							MEDIA {evaluation.weightedAverage.toFixed(2)}
						</span>
					{:else if evaluation.simpleGradedAverage !== null}
						<span class="font-mono text-[11px] tabular-nums text-[var(--text-technical)] font-medium">
							MEDIA {evaluation.simpleGradedAverage.toFixed(2)}
						</span>
					{/if}
				</div>
			{/if}
		</div>
	</section>

	<!-- Marco Blueprint con pestañas internas -->
	<div class="blueprint-frame bg-[var(--surface-card)]">
		<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
		<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

		<!-- Barra de 4 pestañas -->
		<div class="grid grid-cols-2 sm:grid-cols-4 border-b border-[var(--border)] bg-[var(--surface)] text-xs">
			<button
				type="button"
				onclick={() => (activeTab = 'temario')}
				class="inline-flex items-center justify-center gap-2 py-3 px-3 font-medium transition-colors cursor-pointer border-b-2 -mb-px
					{activeTab === 'temario'
						? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--primary)] font-semibold'
						: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'}"
			>
				<BookOpen class="w-3.5 h-3.5 {activeTab === 'temario' ? 'text-[var(--text-technical)]' : ''}" />
				<span>Temario</span>
				{#if topics.length > 0}
					<span class="pill !py-0 !px-1.5 !text-[10px]">{topicsDoneCount}/{topics.length}</span>
				{/if}
			</button>

			<button
				type="button"
				onclick={() => (activeTab = 'entregas')}
				class="inline-flex items-center justify-center gap-2 py-3 px-3 font-medium transition-colors cursor-pointer border-b-2 -mb-px border-l border-l-[var(--border)]
					{activeTab === 'entregas'
						? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-b-[var(--primary)] font-semibold'
						: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b-transparent'}"
			>
				<Calendar class="w-3.5 h-3.5 {activeTab === 'entregas' ? 'text-[var(--text-technical)]' : ''}" />
				<span class="truncate">Entregas y Exámenes</span>
				{#if pendingMilestonesCount > 0}
					<span class="pill !py-0 !px-1.5 !text-[10px]">{pendingMilestonesCount}</span>
				{/if}
			</button>

			<button
				type="button"
				onclick={() => (activeTab = 'evaluacion')}
				class="inline-flex items-center justify-center gap-2 py-3 px-3 font-medium transition-colors cursor-pointer border-b-2 -mb-px border-t sm:border-t-0 border-t-[var(--border)] sm:border-l sm:border-l-[var(--border)]
					{activeTab === 'evaluacion'
						? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-b-[var(--primary)] font-semibold'
						: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b-transparent'}"
			>
				<Calculator class="w-3.5 h-3.5 {activeTab === 'evaluacion' ? 'text-[var(--text-technical)]' : ''}" />
				<span>Evaluación</span>
				{#if evaluation.weightedAverage !== null}
					<span class="pill !py-0 !px-1.5 !text-[10px] !border-[var(--border-emerald)] !bg-[var(--primary-subtle)] !text-[var(--text-technical)]">
						{evaluation.weightedAverage.toFixed(1)}
					</span>
				{/if}
			</button>

			<button
				type="button"
				onclick={() => (activeTab = 'notas')}
				class="inline-flex items-center justify-center gap-2 py-3 px-3 font-medium transition-colors cursor-pointer border-b-2 -mb-px border-t sm:border-t-0 border-t-[var(--border)] border-l border-l-[var(--border)]
					{activeTab === 'notas'
						? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-b-[var(--primary)] font-semibold'
						: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b-transparent'}"
			>
				<StickyNote class="w-3.5 h-3.5 {activeTab === 'notas' ? 'text-[var(--text-technical)]' : ''}" />
				<span>Notas</span>
				{#if activeSubjectNotesCount > 0}
					<span class="pill !py-0 !px-1.5 !text-[10px]">{activeSubjectNotesCount}</span>
				{/if}
			</button>
		</div>

		<div class="p-[var(--cell-pad)]">
			{#if activeTab === 'temario'}
				<div class="space-y-4">
					<!-- Progreso del temario -->
					<div class="space-y-2">
						<div class="flex items-center justify-between text-xs">
							<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
								Progreso del temario
							</span>
							<span class="font-mono text-xs tabular-nums text-[var(--text-primary)]">
								{topicsDoneCount}/{topics.length} temas · {topicsProgress}%
							</span>
						</div>
						<div class="h-1.5 w-full bg-[var(--surface-pill)] overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border-subtle)]">
							<div
								class="h-full transition-all duration-300"
								style="width: {topicsProgress}%; background-color: {subject.color};"
							></div>
						</div>
					</div>

					<!-- Añadir tema rápido -->
					<form
						onsubmit={(e) => {
							e.preventDefault();
							handleAddTopic();
						}}
						class="flex items-center gap-2"
					>
						<input
							type="text"
							bind:value={newTopicTitle}
							placeholder="Nuevo tema (ej: Tema 4 · Programación dinámica)..."
							disabled={isAddingTopic}
							class="input-blueprint flex-1 px-3.5 py-2 text-xs"
						/>
						<button
							type="submit"
							disabled={!newTopicTitle.trim() || isAddingTopic}
							class="btn-cta inline-flex items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-40 cursor-pointer flex-shrink-0"
						>
							<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
							<span>Añadir tema</span>
						</button>
					</form>

					<!-- Lista de temas -->
					{#if topics.length === 0}
						<div class="py-8 px-4 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] text-center space-y-1">
							<p class="text-xs text-[var(--text-muted)]">Aún no hay temas registrados en esta asignatura.</p>
							<p class="font-mono text-[11px] text-[var(--text-dim)]">
								Añade el primer tema arriba y haz clic en su estado para rotar entre Pendiente, En progreso y Completado.
							</p>
						</div>
					{:else}
						<div class="divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-[var(--radius-sm)] bg-[var(--surface)]">
							{#each topics as topic, idx (topic.id)}
								{@const meta = TOPIC_STATUS_META[topic.status] || TOPIC_STATUS_META.pending}
								<div class="group flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-[var(--surface-hover)] transition-colors">
									<div class="flex items-center gap-2.5 flex-1 min-w-0">
										<button
											type="button"
											onclick={() => handleRotateTopicStatus(topic)}
											title="Cambiar estado ({meta.label} → {TOPIC_STATUS_META[nextTopicStatus(topic.status)].label})"
											class="inline-flex items-center gap-1.5 px-2 py-1 rounded-full border font-mono text-[10px] font-medium transition-colors cursor-pointer flex-shrink-0 {meta.pillClass}"
										>
											{#if topic.status === 'done'}
												<CheckCircle2 class="w-3 h-3" />
											{:else if topic.status === 'in_progress'}
												<Clock class="w-3 h-3" />
											{:else}
												<Circle class="w-3 h-3" />
											{/if}
											<span>{meta.label}</span>
										</button>

										{#if editingTopicId === topic.id}
											<form
												onsubmit={(e) => {
													e.preventDefault();
													saveTopicTitle(topic);
												}}
												class="flex-1 flex items-center gap-1.5 min-w-0"
											>
												<input
													type="text"
													bind:value={editingTopicTitle}
													onkeydown={(e) => {
														if (e.key === 'Escape') editingTopicId = null;
													}}
													class="input-blueprint flex-1 px-2.5 py-1 text-xs"
												/>
												<button
													type="submit"
													class="btn-cta px-2.5 py-1 text-[11px] cursor-pointer"
												>
													Guardar
												</button>
												<button
													type="button"
													onclick={() => (editingTopicId = null)}
													class="btn-ghost p-1 cursor-pointer"
												>
													<X class="w-3.5 h-3.5" />
												</button>
											</form>
										{:else}
											<span
												ondblclick={() => startEditTopic(topic)}
												role="button"
												tabindex="0"
												onkeydown={(e) => {
													if (e.key === 'Enter') startEditTopic(topic);
												}}
												title="Doble clic para editar"
												class="text-[13px] flex-1 min-w-0 truncate cursor-text
													{topic.status === 'done'
														? 'line-through text-[var(--text-dim)]'
														: 'text-[var(--text-primary)]'}"
											>
												{topic.title}
											</span>
										{/if}
									</div>

									<div class="touch-actions flex items-center gap-0.5 flex-shrink-0">
										<button
											type="button"
											onclick={() => moveTopic(idx, -1)}
											disabled={idx === 0}
											class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] disabled:opacity-20 cursor-pointer"
											title="Subir"
										>
											<ArrowUp class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											onclick={() => moveTopic(idx, 1)}
											disabled={idx === topics.length - 1}
											class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] disabled:opacity-20 cursor-pointer"
											title="Bajar"
										>
											<ArrowDown class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											onclick={() => startEditTopic(topic)}
											class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] cursor-pointer"
											title="Editar tema"
										>
											<Edit3 class="w-3.5 h-3.5" />
										</button>
										<button
											type="button"
											onclick={() => onDeleteItem(topic.id)}
											class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] cursor-pointer"
											title="Eliminar tema"
										>
											<Trash2 class="w-3.5 h-3.5" />
										</button>
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{:else if activeTab === 'entregas'}
				<div class="space-y-5">
					<!-- Formulario rápido para nueva entrega o examen -->
					<form
						onsubmit={(e) => {
							e.preventDefault();
							handleAddMilestone();
						}}
						class="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] space-y-3 text-xs"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="inline-flex p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)]">
								<button
									type="button"
									onclick={() => (newMilestoneKind = 'task')}
									class="px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-medium transition-colors cursor-pointer
										{newMilestoneKind === 'task'
											? 'bg-[var(--info-subtle)] text-[var(--info)] border border-[var(--info-border)]'
											: 'text-[var(--text-muted)] border border-transparent'}"
								>
									Práctica / Entrega
								</button>
								<button
									type="button"
									onclick={() => (newMilestoneKind = 'exam')}
									class="px-2.5 py-1 rounded-[var(--radius-xs)] text-[11px] font-medium transition-colors cursor-pointer
										{newMilestoneKind === 'exam'
											? 'bg-[var(--danger-subtle)] text-[var(--danger)] border border-[var(--danger-border)]'
											: 'text-[var(--text-muted)] border border-transparent'}"
								>
									Examen
								</button>
							</div>

							<span class="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-dim)]">
								Peso y nota opcionales
							</span>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
							<input
								type="text"
								bind:value={newMilestoneTitle}
								placeholder={newMilestoneKind === 'exam' ? 'Ej: Parcial Temas 1–3...' : 'Ej: Práctica 2 · Grafos...'}
								disabled={isAddingMilestone}
								class="input-blueprint sm:col-span-5 px-3 py-2 text-xs"
							/>
							<input
								type="date"
								bind:value={newMilestoneDue}
								title="Fecha límite"
								class="input-blueprint sm:col-span-3 px-2.5 py-2 text-xs font-mono"
							/>
							<input
								type="number"
								bind:value={newMilestoneWeight}
								min="0"
								max="100"
								step="0.5"
								placeholder="Peso %"
								title="Porcentaje sobre 100"
								class="input-blueprint sm:col-span-2 px-2.5 py-2 text-xs font-mono"
							/>
							<input
								type="number"
								bind:value={newMilestoneGrade}
								min="0"
								max="10"
								step="0.05"
								placeholder="Nota /10"
								title="Nota (0–10)"
								class="input-blueprint sm:col-span-2 px-2.5 py-2 text-xs font-mono"
							/>
						</div>

						<div class="flex justify-end">
							<button
								type="submit"
								disabled={!newMilestoneTitle.trim() || isAddingMilestone}
								class="btn-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs disabled:opacity-40 cursor-pointer"
							>
								<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
								<span>Añadir {newMilestoneKind === 'exam' ? 'examen' : 'entrega'}</span>
							</button>
						</div>
					</form>

					<!-- Filtro rápido -->
					<div class="flex items-center justify-between gap-2 flex-wrap">
						<div class="inline-flex p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] font-mono text-[11px]">
							<button
								type="button"
								onclick={() => (milestoneFilter = 'all')}
								class="px-2.5 py-1 rounded-[var(--radius-xs)] cursor-pointer transition-colors
									{milestoneFilter === 'all' ? 'bg-[var(--surface-card)] text-[var(--text-technical)]' : 'text-[var(--text-muted)]'}"
							>
								Todos
							</button>
							<button
								type="button"
								onclick={() => (milestoneFilter = 'exam')}
								class="px-2.5 py-1 rounded-[var(--radius-xs)] cursor-pointer transition-colors
									{milestoneFilter === 'exam' ? 'bg-[var(--surface-card)] text-[var(--danger)]' : 'text-[var(--text-muted)]'}"
							>
								Exámenes
							</button>
							<button
								type="button"
								onclick={() => (milestoneFilter = 'task')}
								class="px-2.5 py-1 rounded-[var(--radius-xs)] cursor-pointer transition-colors
									{milestoneFilter === 'task' ? 'bg-[var(--surface-card)] text-[var(--info)]' : 'text-[var(--text-muted)]'}"
							>
								Entregas
							</button>
						</div>

						<span class="font-mono text-[11px] text-[var(--text-dim)] tabular-nums">
							{milestones.length} {milestones.length === 1 ? 'elemento' : 'elementos'}
						</span>
					</div>

					<!-- Lista de entregas y exámenes -->
					{#if milestones.length === 0}
						<div class="py-8 px-4 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] text-center">
							<p class="text-xs text-[var(--text-muted)]">
								No hay entregas ni exámenes en este filtro.
							</p>
						</div>
					{:else}
						<div class="divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-[var(--radius-sm)] bg-[var(--surface)]">
							{#each milestones as item (item.id)}
								{@const isDone = item.status === 'done'}
								{@const isExam = item.kind === 'exam'}
								{@const weightNum = toNullableNumber(item.weight)}
								{@const gradeNum = toNullableNumber(item.grade)}
								{@const countdown = item.due_date ? formatDueCountdown(item.due_date, today) : null}

								<div class="group px-3 py-3 hover:bg-[var(--surface-hover)] transition-colors">
									{#if editingMilestoneId === item.id}
										<form
											onsubmit={(e) => {
												e.preventDefault();
												saveEditMilestone(item);
											}}
											class="space-y-2.5 text-xs"
										>
											<div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
												<select
													bind:value={editMilestoneKind}
													class="input-blueprint sm:col-span-2 px-2.5 py-1.5 text-xs"
												>
													<option value="task">Entrega</option>
													<option value="exam">Examen</option>
												</select>
												<input
													type="text"
													bind:value={editMilestoneTitle}
													required
													class="input-blueprint sm:col-span-4 px-2.5 py-1.5 text-xs"
												/>
												<input
													type="date"
													bind:value={editMilestoneDue}
													class="input-blueprint sm:col-span-2 px-2 py-1.5 text-xs font-mono"
												/>
												<input
													type="number"
													bind:value={editMilestoneWeight}
													min="0"
													max="100"
													step="0.5"
													placeholder="Peso %"
													class="input-blueprint sm:col-span-2 px-2 py-1.5 text-xs font-mono"
												/>
												<input
													type="number"
													bind:value={editMilestoneGrade}
													min="0"
													max="10"
													step="0.05"
													placeholder="Nota /10"
													class="input-blueprint sm:col-span-2 px-2 py-1.5 text-xs font-mono"
												/>
											</div>
											<div class="flex items-center justify-end gap-1.5">
												<button
													type="button"
													onclick={() => (editingMilestoneId = null)}
													class="btn-ghost px-2.5 py-1 cursor-pointer"
												>
													Cancelar
												</button>
												<button
													type="submit"
													class="btn-cta inline-flex items-center gap-1 px-3 py-1 cursor-pointer"
												>
													<Check class="w-3 h-3 stroke-[2.5]" />
													<span>Guardar</span>
												</button>
											</div>
										</form>
									{:else}
										<div class="flex items-start justify-between gap-3">
											<div class="flex items-start gap-2.5 flex-1 min-w-0">
												<button
													type="button"
													onclick={() => handleToggleMilestone(item)}
													class="mt-0.5 text-[var(--text-dim)] hover:text-[var(--primary)] transition-colors cursor-pointer flex-shrink-0"
													title={isDone ? 'Marcar como pendiente' : 'Marcar como completado'}
												>
													{#if isDone}
														<CheckCircle2 class="w-4 h-4 text-[var(--primary)]" />
													{:else}
														<Circle class="w-4 h-4" />
													{/if}
												</button>

												<div class="flex-1 min-w-0 space-y-1">
													<div class="flex items-center gap-2 flex-wrap">
														<span
															class="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em]
																{isExam ? 'text-[var(--danger)]' : 'text-[var(--info)]'}"
														>
															{#if isExam}
																<GraduationCap class="w-3 h-3" />
																Examen
															{:else}
																Entrega
															{/if}
														</span>

														{#if item.due_date && countdown}
															<span
																class="font-mono text-[10px] tabular-nums
																	{isDone
																		? 'text-[var(--text-dim)]'
																		: countdown.tone === 'overdue' || countdown.tone === 'today'
																			? 'text-[var(--danger)] font-semibold'
																			: countdown.tone === 'soon'
																				? 'text-[var(--warning)]'
																				: 'text-[var(--text-dim)]'}"
															>
																· {formatDueShortDate(item.due_date)} ({countdown.label})
															</span>
														{/if}
													</div>

													<p
														class="text-[13px] font-medium leading-snug break-words
															{isDone ? 'line-through text-[var(--text-dim)]' : 'text-[var(--text-primary)]'}"
													>
														{item.title}
													</p>
												</div>
											</div>

											<div class="flex items-center gap-2 flex-shrink-0">
												{#if weightNum !== null}
													<span class="pill !py-0.5 !px-2 !text-[10px] tabular-nums">
														{weightNum}%
													</span>
												{/if}

												{#if gradeNum !== null}
													<span
														class="pill !py-0.5 !px-2 !text-[10px] tabular-nums font-semibold
															{gradeNum >= 5
																? '!border-[var(--border-emerald)] !bg-[var(--primary-subtle)] !text-[var(--text-technical)]'
																: '!border-[var(--danger-border)] !bg-[var(--danger-subtle)] !text-[var(--danger)]'}"
													>
														{gradeNum.toFixed(2)}
													</span>
												{/if}

												<div class="touch-actions flex items-center gap-0.5">
													<button
														type="button"
														onclick={() => startEditMilestone(item)}
														class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] cursor-pointer"
														title="Editar"
													>
														<Edit3 class="w-3.5 h-3.5" />
													</button>
													<button
														type="button"
														onclick={() => onDeleteItem(item.id)}
														class="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] cursor-pointer"
														title="Eliminar"
													>
														<Trash2 class="w-3.5 h-3.5" />
													</button>
												</div>
											</div>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{:else if activeTab === 'evaluacion'}
				<div class="space-y-5">
					{#if evaluation.weightedItems.length === 0}
						<div class="py-10 px-4 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border-subtle)] text-center space-y-3">
							<p class="text-xs text-[var(--text-muted)]">
								No hay entregas ni exámenes con porcentaje de peso asignado todavía.
							</p>
							<button
								type="button"
								onclick={() => (activeTab = 'entregas')}
								class="btn-cta inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
							>
								<Plus class="w-3.5 h-3.5" />
								<span>Añadir en Entregas y Exámenes</span>
							</button>
						</div>
					{:else}
						{#if evaluation.totalConfiguredWeight > 100}
							<div class="p-3 rounded-[var(--radius-sm)] bg-[var(--warning-subtle)] border border-[var(--warning-border)] text-xs text-[var(--warning)] flex items-center gap-2">
								<AlertTriangle class="w-4 h-4 flex-shrink-0" />
								<span>
									La suma de pesos configurados es <strong class="font-mono">{evaluation.totalConfiguredWeight}%</strong> (supera el 100%). Revisa los porcentajes.
								</span>
							</div>
						{/if}

						<!-- 3 métricas arquitectónicas -->
						<div class="grid grid-cols-1 sm:grid-cols-3 border border-[var(--border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] bg-[var(--surface)]">
							<div class="p-4 space-y-1">
								<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
									Nota ponderada actual
								</span>
								<div class="text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
									{#if evaluation.weightedAverage !== null}
										<span class={evaluation.weightedAverage >= 5 ? 'text-[var(--text-technical)]' : 'text-[var(--danger)]'}>
											{evaluation.weightedAverage.toFixed(2)}
										</span>
										<span class="text-xs text-[var(--text-dim)] font-normal">/ 10</span>
									{:else}
										<span class="text-[var(--text-dim)]">—</span>
									{/if}
								</div>
								<p class="text-[11px] text-[var(--text-muted)]">
									Sobre el {evaluation.evaluatedWeight}% ya calificado
								</p>
							</div>

							<div class="p-4 space-y-1">
								<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
									Acumulado en acta
								</span>
								<div class="text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
									{evaluation.accumulatedScore.toFixed(2)}
									<span class="text-xs text-[var(--text-dim)] font-normal">pts</span>
								</div>
								<p class="text-[11px] text-[var(--text-muted)]">
									De 10 puntos totales del curso
								</p>
							</div>

							<div class="p-4 space-y-1">
								<span class="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
									Por evaluar
								</span>
								<div class="text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
									{evaluation.remainingTo100Weight}%
								</div>
								<p class="text-[11px] text-[var(--text-muted)]">
									{#if evaluation.remainingTo100Weight === 0}
										Evaluación completa (100%)
									{:else if evaluation.neededForPass !== null && evaluation.neededForPass <= 0}
										Aprobado asegurado (≥ 5.0)
									{:else if evaluation.neededForPass !== null && evaluation.neededForPass > 10}
										Necesitarías {evaluation.neededForPass.toFixed(2)} para llegar a 5.0
									{:else if evaluation.neededForPass !== null}
										Necesitas <span class="font-mono text-[var(--text-primary)]">{evaluation.neededForPass.toFixed(2)}</span> de media para 5.0
									{:else}
										{evaluation.pendingConfiguredWeight}% asignado sin nota
									{/if}
								</p>
							</div>
						</div>

						<!-- Barra segmentada de pesos -->
						<div class="space-y-1.5">
							<div class="flex items-center justify-between font-mono text-[10px] text-[var(--text-dim)] uppercase tracking-[0.06em]">
								<span>Distribución del 100%</span>
								<span class="tabular-nums">
									Calificado {evaluation.evaluatedWeight}% · Pendiente {evaluation.pendingConfiguredWeight}% · Sin asignar {evaluation.unassignedWeight}%
								</span>
							</div>
							<div class="h-2 w-full bg-[var(--surface-pill)] border border-[var(--border)] rounded-[var(--radius-xs)] overflow-hidden flex">
								{#if evaluation.evaluatedWeight > 0}
									<div
										class="h-full transition-all"
										style="width: {Math.min(100, evaluation.evaluatedWeight)}%; background-color: {subject.color};"
										title="Evaluado: {evaluation.evaluatedWeight}%"
									></div>
								{/if}
								{#if evaluation.pendingConfiguredWeight > 0}
									<div
										class="h-full bg-[var(--border-hover)] transition-all"
										style="width: {Math.min(100 - Math.min(100, evaluation.evaluatedWeight), evaluation.pendingConfiguredWeight)}%;"
										title="Pendiente con peso: {evaluation.pendingConfiguredWeight}%"
									></div>
								{/if}
							</div>
						</div>

						<!-- Desglose de ítems con peso -->
						<div class="divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-[var(--radius-sm)] bg-[var(--surface)]">
							{#each evaluation.weightedItems as item (item.id)}
								{@const w = toNullableNumber(item.weight) ?? 0}
								{@const g = toNullableNumber(item.grade)}
								{@const contrib = g !== null ? Math.round(g * (w / 100) * 100) / 100 : null}
								<div class="px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
									<div class="min-w-0 flex-1">
										<div class="flex items-center gap-2">
											<span class="font-mono text-[10px] uppercase tracking-[0.06em] {item.kind === 'exam' ? 'text-[var(--danger)]' : 'text-[var(--info)]'}">
												{item.kind === 'exam' ? 'Examen' : 'Entrega'}
											</span>
											<span class="font-mono text-[10px] text-[var(--text-dim)] tabular-nums">
												· {w}%
											</span>
										</div>
										<p class="text-[13px] font-medium text-[var(--text-primary)] truncate">
											{item.title}
										</p>
									</div>

									{#if editingEvalId === item.id}
										<form
											onsubmit={(e) => {
												e.preventDefault();
												saveEditEval(item);
											}}
											class="flex items-center gap-1.5 text-xs"
										>
											<input
												type="number"
												bind:value={evalWeightDraft}
												min="0"
												max="100"
												step="0.5"
												placeholder="%"
												class="input-blueprint w-16 px-2 py-1 text-xs font-mono"
											/>
											<input
												type="number"
												bind:value={evalGradeDraft}
												min="0"
												max="10"
												step="0.05"
												placeholder="Nota"
												class="input-blueprint w-20 px-2 py-1 text-xs font-mono"
											/>
											<button type="submit" class="btn-cta px-2.5 py-1 text-[11px] cursor-pointer">
												OK
											</button>
											<button
												type="button"
												onclick={() => (editingEvalId = null)}
												class="btn-ghost p-1 cursor-pointer"
											>
												<X class="w-3.5 h-3.5" />
											</button>
										</form>
									{:else}
										<div class="flex items-center gap-2.5">
											{#if contrib !== null}
												<span class="font-mono text-[11px] text-[var(--text-dim)] tabular-nums">
													+{contrib.toFixed(2)} pts
												</span>
											{/if}
											<button
												type="button"
												onclick={() => startEditEval(item)}
												class="pill !py-0.5 !px-2.5 !text-[11px] font-mono tabular-nums cursor-pointer hover:border-[var(--border-emerald)]
													{g !== null
														? g >= 5
															? '!border-[var(--border-emerald)] !bg-[var(--primary-subtle)] !text-[var(--text-technical)] font-semibold'
															: '!border-[var(--danger-border)] !bg-[var(--danger-subtle)] !text-[var(--danger)] font-semibold'
														: 'text-[var(--text-dim)]'}"
												title="Editar peso o nota"
											>
												{g !== null ? `${g.toFixed(2)} / 10` : 'Añadir nota'}
											</button>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{:else}
				<QuickNotes
					embedded={true}
					notes={subjectNotes}
					defaultSubjectId={subject.id}
					onAddNote={(content) => onAddNote(content, subject.id)}
					{onEditNote}
					{onTogglePin}
					onToggleArchive={onToggleArchiveNote}
					{onDeleteNote}
				/>
			{/if}
		</div>
	</div>
</div>
