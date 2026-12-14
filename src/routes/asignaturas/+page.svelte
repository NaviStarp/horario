<script lang="ts">
	import type { PageProps } from './$types';
	import type { QuickNote, Subject, SubjectItem } from '#lib/types/database';
	import { supabase } from '#lib/supabaseClient';
	import { auth } from '#lib/auth.svelte';
	import { toast } from '#lib/toast.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getTodayString } from '#lib/utils/timeHelpers';
	import {
		LOCAL_SUBJECTS_KEY,
		LOCAL_SUBJECT_ITEMS_KEY,
		computeSubjectEvaluation,
		createDemoSubjectsData,
		formatDueCountdown,
		getNextSubjectMilestone,
		getSubjectBadgeStyle,
		isMissingColumnError,
		isMissingTableError,
		normalizeSubjectItem
	} from '#lib/utils/subjects';
	import SubjectModal from '#lib/components/SubjectModal.svelte';
	import SubjectDetailView from '#lib/components/SubjectDetailView.svelte';
	import {
		Plus,
		GraduationCap,
		MapPin,
		Calendar,
		ArrowRight,
		BookOpen
	} from 'lucide-svelte';

	const LOCAL_NOTES_KEY = 'demo_horario_quick_notes';

	let { data }: PageProps = $props();

	let subjects = $state<Subject[]>([]);
	let items = $state<SubjectItem[]>([]);
	let notes = $state<QuickNote[]>([]);
	let isLoading = $state(true);

	let statusFilter = $state<'active' | 'archived'>('active');
	let showSubjectModal = $state(false);
	let editingSubject = $state<Subject | null>(null);

	let isConfigured = $derived(data.isConfigured);
	let user = $derived(auth.user);
	let today = $derived(getTodayString());

	let selectedSubjectId = $derived(page.url.searchParams.get('id'));
	let selectedSubject = $derived(
		selectedSubjectId ? subjects.find((s) => s.id === selectedSubjectId) ?? null : null
	);

	let activeSubjects = $derived(subjects.filter((s) => !s.is_archived));
	let archivedSubjects = $derived(subjects.filter((s) => s.is_archived));
	let visibleSubjects = $derived(statusFilter === 'active' ? activeSubjects : archivedSubjects);

	$effect(() => {
		if (auth.loading) return;
		void user;
		void loadSubjectsData();
	});

	async function loadSubjectsData() {
		isLoading = true;
		try {
			if (isConfigured && user) {
				const [subjectsRes, itemsRes, notesRes] = await Promise.all([
					supabase.from('subjects').select('*').order('created_at', { ascending: false }),
					supabase
						.from('subject_items')
						.select('*')
						.order('sort_order', { ascending: true })
						.order('created_at', { ascending: true }),
					supabase.from('quick_notes').select('*').order('created_at', { ascending: false })
				]);

				if (subjectsRes.data) {
					subjects = subjectsRes.data as Subject[];
				} else if (subjectsRes.error && isMissingTableError(subjectsRes.error)) {
					subjects = JSON.parse(localStorage.getItem(LOCAL_SUBJECTS_KEY) || '[]');
				} else if (subjectsRes.error) {
					toast.error('Error al cargar asignaturas');
				}

				if (itemsRes.data) {
					items = (itemsRes.data as any[]).map(normalizeSubjectItem);
				} else if (itemsRes.error && isMissingTableError(itemsRes.error)) {
					items = (JSON.parse(localStorage.getItem(LOCAL_SUBJECT_ITEMS_KEY) || '[]') as any[]).map(
						normalizeSubjectItem
					);
				}

				if (notesRes.data) {
					notes = notesRes.data as QuickNote[];
				}
			} else {
				const savedSubjects = localStorage.getItem(LOCAL_SUBJECTS_KEY);
				const savedItems = localStorage.getItem(LOCAL_SUBJECT_ITEMS_KEY);

				if (savedSubjects) {
					subjects = JSON.parse(savedSubjects);
					items = savedItems ? (JSON.parse(savedItems) as any[]).map(normalizeSubjectItem) : [];
				} else {
					const demo = createDemoSubjectsData(getTodayString());
					subjects = demo.subjects;
					items = demo.items;
					localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
					localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(items));
				}

				const savedNotes = localStorage.getItem(LOCAL_NOTES_KEY);
				notes = savedNotes ? JSON.parse(savedNotes) : [];
			}
		} catch (err) {
			console.error('Error cargando módulo de asignaturas:', err);
			toast.error('No se pudieron cargar las asignaturas');
		} finally {
			isLoading = false;
		}
	}

	function openSubjectDetail(subjectId: string) {
		void goto(`${resolve('/asignaturas')}?id=${encodeURIComponent(subjectId)}`);
	}

	function closeSubjectDetail() {
		void goto(resolve('/asignaturas'));
	}

	function openNewSubjectModal() {
		editingSubject = null;
		showSubjectModal = true;
	}

	function openEditSubjectModal(subj: Subject) {
		editingSubject = subj;
		showSubjectModal = true;
	}

	async function handleSaveSubject(subjectData: Partial<Subject>) {
		if (isConfigured && user) {
			if (subjectData.id) {
				const { error } = await supabase
					.from('subjects')
					.update({
						name: subjectData.name,
						short_name: subjectData.short_name,
						color: subjectData.color,
						classroom: subjectData.classroom ?? null,
						professor: subjectData.professor ?? null,
						semester: subjectData.semester ?? null,
						is_archived: subjectData.is_archived ?? false
					})
					.eq('id', subjectData.id);

				if (!error) {
					subjects = subjects.map((s) =>
						s.id === subjectData.id ? ({ ...s, ...subjectData } as Subject) : s
					);
					return;
				}
				if (!isMissingTableError(error)) {
					throw new Error('No se pudo actualizar la asignatura en Supabase');
				}
			} else {
				const { data: created, error } = await supabase
					.from('subjects')
					.insert({
						user_id: user.id,
						name: subjectData.name,
						short_name: subjectData.short_name,
						color: subjectData.color || '#10b981',
						classroom: subjectData.classroom ?? null,
						professor: subjectData.professor ?? null,
						semester: subjectData.semester ?? null,
						is_archived: false
					})
					.select()
					.single();

				if (!error && created) {
					subjects = [created as Subject, ...subjects];
					return;
				}
				if (error && !isMissingTableError(error)) {
					throw new Error('No se pudo crear la asignatura en Supabase');
				}
			}
		}

		// Demo o fallback localStorage si falta la tabla en Supabase
		if (subjectData.id) {
			subjects = subjects.map((s) =>
				s.id === subjectData.id ? ({ ...s, ...subjectData } as Subject) : s
			);
		} else {
			const created: Subject = {
				id: `subj-${Date.now()}`,
				user_id: user?.id || 'demo-user',
				name: subjectData.name || '',
				short_name: subjectData.short_name || '',
				color: subjectData.color || '#10b981',
				classroom: subjectData.classroom ?? null,
				professor: subjectData.professor ?? null,
				semester: subjectData.semester ?? null,
				is_archived: false,
				created_at: new Date().toISOString()
			};
			subjects = [created, ...subjects];
		}
		localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
	}

	async function handleToggleArchiveSubject(subject: Subject) {
		const nextArchived = !subject.is_archived;
		subjects = subjects.map((s) =>
			s.id === subject.id ? { ...s, is_archived: nextArchived } : s
		);

		if (isConfigured && user) {
			const { error } = await supabase
				.from('subjects')
				.update({ is_archived: nextArchived })
				.eq('id', subject.id);
			if (!error) {
				toast.info(nextArchived ? 'Asignatura archivada' : 'Asignatura restaurada');
				return;
			}
			if (!isMissingTableError(error)) {
				subjects = subjects.map((s) =>
					s.id === subject.id ? { ...s, is_archived: subject.is_archived } : s
				);
				toast.error('No se pudo actualizar el estado de la asignatura');
				return;
			}
		}

		localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
		toast.info(nextArchived ? 'Asignatura archivada' : 'Asignatura restaurada');
	}

	async function handleDeleteSubject(subject: Subject) {
		const subjIdx = subjects.findIndex((s) => s.id === subject.id);
		if (subjIdx === -1) return;

		const removedSubj = subjects[subjIdx];
		const removedItems = items.filter((it) => it.subject_id === subject.id);
		const wasSelected = selectedSubjectId === subject.id;

		subjects = subjects.filter((s) => s.id !== subject.id);
		items = items.filter((it) => it.subject_id !== subject.id);

		if (wasSelected) {
			closeSubjectDetail();
		}

		toast.showUndo({
			message: `Asignatura "${removedSubj.short_name}" eliminada`,
			onUndo: () => {
				if (!subjects.some((s) => s.id === removedSubj.id)) {
					const next = [...subjects];
					next.splice(Math.min(subjIdx, next.length), 0, removedSubj);
					subjects = next;
				}
				items = [...items, ...removedItems];
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('subjects').delete().eq('id', removedSubj.id);
					if (!error) return;
					if (!isMissingTableError(error)) {
						subjects = [...subjects, removedSubj];
						items = [...items, ...removedItems];
						toast.error('No se pudo eliminar la asignatura');
						return;
					}
				}
				localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
				localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(items));
			}
		});
	}

	// --- CRUD de subject_items ---
	async function handleAddItem(payload: Omit<SubjectItem, 'id' | 'user_id' | 'created_at'>) {
		if (isConfigured && user) {
			const { data: created, error } = await supabase
				.from('subject_items')
				.insert({
					user_id: user.id,
					subject_id: payload.subject_id,
					kind: payload.kind,
					title: payload.title,
					status: payload.status,
					due_date: payload.due_date ?? null,
					weight: payload.weight ?? null,
					grade: payload.grade ?? null,
					sort_order: payload.sort_order
				})
				.select()
				.single();

			if (!error && created) {
				items = [...items, normalizeSubjectItem(created)];
				return;
			}
			if (error && !isMissingTableError(error)) {
				toast.error('No se pudo guardar el elemento');
				return;
			}
		}

		const created: SubjectItem = {
			...payload,
			id: `subj-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
			user_id: user?.id || 'demo-user',
			created_at: new Date().toISOString()
		};
		items = [...items, created];
		localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(items));
	}

	async function handleUpdateItem(itemId: string, patch: Partial<SubjectItem>) {
		const prev = items.find((it) => it.id === itemId);
		if (!prev) return;

		items = items.map((it) => (it.id === itemId ? { ...it, ...patch } : it));

		if (isConfigured && user) {
			const { error } = await supabase.from('subject_items').update(patch).eq('id', itemId);
			if (!error) return;
			if (!isMissingTableError(error)) {
				items = items.map((it) => (it.id === itemId ? prev : it));
				toast.error('No se pudo actualizar el elemento');
				return;
			}
		}

		localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(items));
	}

	async function handleDeleteItem(itemId: string) {
		const index = items.findIndex((it) => it.id === itemId);
		if (index === -1) return;
		const removed = items[index];
		items = items.filter((it) => it.id !== itemId);

		toast.showUndo({
			message: `"${removed.title}" eliminado`,
			onUndo: () => {
				if (items.some((it) => it.id === removed.id)) return;
				const next = [...items];
				next.splice(Math.min(index, next.length), 0, removed);
				items = next;
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('subject_items').delete().eq('id', itemId);
					if (!error) return;
					if (!isMissingTableError(error)) {
						const next = [...items];
						next.splice(Math.min(index, next.length), 0, removed);
						items = next;
						toast.error('No se pudo eliminar el elemento');
						return;
					}
				}
				localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(items));
			}
		});
	}

	// --- Notas rápidas vinculadas ---
	async function handleAddNote(content: string, subjectId?: string | null) {
		if (isConfigured && user) {
			const insertPayload: Record<string, any> = {
				user_id: user.id,
				content,
				is_pinned: false,
				is_archived: false
			};
			if (subjectId) insertPayload.subject_id = subjectId;

			let { data: newNote, error } = await supabase
				.from('quick_notes')
				.insert(insertPayload)
				.select()
				.single();

			if (error && isMissingColumnError(error) && subjectId) {
				toast.error('Ejecuta la migración SQL para vincular notas a asignaturas');
				return;
			}

			if (error || !newNote) {
				toast.error('No se pudo guardar la nota');
				return;
			}
			notes = [newNote as QuickNote, ...notes];
		} else {
			const newNote: QuickNote = {
				id: `demo-note-${Date.now()}`,
				user_id: 'demo-user',
				content,
				is_pinned: false,
				is_archived: false,
				subject_id: subjectId ?? null,
				created_at: new Date().toISOString()
			};
			notes = [newNote, ...notes];
			localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
		}
	}

	async function handleEditNote(noteId: string, newContent: string) {
		const prev = notes.find((n) => n.id === noteId);
		if (!prev) return;
		notes = notes.map((n) => (n.id === noteId ? { ...n, content: newContent } : n));
		if (isConfigured && user) {
			const { error } = await supabase
				.from('quick_notes')
				.update({ content: newContent })
				.eq('id', noteId);
			if (error) {
				notes = notes.map((n) => (n.id === noteId ? prev : n));
				toast.error('No se pudo editar la nota');
			}
		} else {
			localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
		}
	}

	async function handleTogglePin(noteId: string, currentPinned: boolean) {
		const newPinned = !currentPinned;
		notes = notes.map((n) => (n.id === noteId ? { ...n, is_pinned: newPinned } : n));
		if (isConfigured && user) {
			const { error } = await supabase
				.from('quick_notes')
				.update({ is_pinned: newPinned })
				.eq('id', noteId);
			if (error) {
				notes = notes.map((n) => (n.id === noteId ? { ...n, is_pinned: currentPinned } : n));
				toast.error('No se pudo fijar la nota');
			}
		} else {
			localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
		}
	}

	async function handleToggleArchiveNote(noteId: string, currentArchived: boolean) {
		const newArchived = !currentArchived;
		notes = notes.map((n) => (n.id === noteId ? { ...n, is_archived: newArchived } : n));
		if (isConfigured && user) {
			const { error } = await supabase
				.from('quick_notes')
				.update({ is_archived: newArchived })
				.eq('id', noteId);
			if (error) {
				notes = notes.map((n) => (n.id === noteId ? { ...n, is_archived: currentArchived } : n));
				toast.error('No se pudo actualizar la nota');
			}
		} else {
			localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
		}
	}

	async function handleDeleteNote(noteId: string) {
		const index = notes.findIndex((n) => n.id === noteId);
		if (index === -1) return;
		const removed = notes[index];
		notes = notes.filter((n) => n.id !== noteId);

		toast.showUndo({
			message: 'Nota eliminada',
			onUndo: () => {
				if (notes.some((n) => n.id === removed.id)) return;
				const next = [...notes];
				next.splice(Math.min(index, next.length), 0, removed);
				notes = next;
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('quick_notes').delete().eq('id', noteId);
					if (error) {
						const next = [...notes];
						next.splice(Math.min(index, next.length), 0, removed);
						notes = next;
						toast.error('No se pudo eliminar la nota');
					}
				} else {
					localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
				}
			}
		});
	}
</script>

{#if isLoading}
	<div class="space-y-6 pb-8 animate-pulse">
		<div class="space-y-2">
			<div class="h-3 w-36 bg-[var(--surface-pill)] rounded-[var(--radius-xs)]"></div>
			<div class="h-7 w-52 bg-[var(--surface-pill)] rounded-[var(--radius-sm)]"></div>
		</div>
		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
			{#each [1, 2, 3] as _}
				<div class="blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)] h-48">
					<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>
				</div>
			{/each}
		</div>
	</div>
{:else if selectedSubject}
	<SubjectDetailView
		subject={selectedSubject}
		{items}
		{notes}
		onBack={closeSubjectDetail}
		onEditSubject={openEditSubjectModal}
		onToggleArchiveSubject={handleToggleArchiveSubject}
		onDeleteSubject={handleDeleteSubject}
		onAddItem={handleAddItem}
		onUpdateItem={handleUpdateItem}
		onDeleteItem={handleDeleteItem}
		onAddNote={handleAddNote}
		onEditNote={handleEditNote}
		onTogglePin={handleTogglePin}
		onToggleArchiveNote={handleToggleArchiveNote}
		onDeleteNote={handleDeleteNote}
	/>
{:else}
	<div class="space-y-6 pb-8">
		<!-- Cabecera abierta -->
		<section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
			<div class="space-y-1">
				<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
					ACADEMIA // ASIGNATURAS
				</span>
				<div class="flex flex-wrap items-center gap-2.5">
					<h1 class="text-2xl sm:text-[1.7rem] font-semibold text-[var(--text-primary)] tracking-[-0.025em] leading-tight">
						Asignaturas
					</h1>
					<span class="pill !py-0 !px-2 !text-[10px]">
						{activeSubjects.length} {activeSubjects.length === 1 ? 'activa' : 'activas'}
					</span>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-2.5 self-start sm:self-end text-xs">
				<!-- Filtro Activas / Archivadas -->
				<div class="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] font-mono text-[11px]">
					<button
						type="button"
						onclick={() => (statusFilter = 'active')}
						class="px-3 py-1 rounded-[var(--radius-xs)] font-medium transition-colors cursor-pointer border
							{statusFilter === 'active'
								? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
								: 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
					>
						Activas ({activeSubjects.length})
					</button>
					<button
						type="button"
						onclick={() => (statusFilter = 'archived')}
						class="px-3 py-1 rounded-[var(--radius-xs)] font-medium transition-colors cursor-pointer border
							{statusFilter === 'archived'
								? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
								: 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
					>
						Archivadas ({archivedSubjects.length})
					</button>
				</div>

				<button
					type="button"
					onclick={openNewSubjectModal}
					class="btn-cta inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
				>
					<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
					<span>Nueva asignatura</span>
				</button>
			</div>
		</section>

		<!-- Grid de asignaturas -->
		{#if visibleSubjects.length === 0}
			<div class="blueprint-frame bg-[var(--surface-card)] p-8 sm:p-10 text-center space-y-3">
				<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
				<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
				<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
				<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

				<div class="w-10 h-10 mx-auto rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] flex items-center justify-center text-[var(--text-dim)]">
					<GraduationCap class="w-5 h-5" />
				</div>

				<div class="space-y-1">
					<h2 class="text-sm font-semibold text-[var(--text-primary)]">
						{statusFilter === 'active'
							? 'No tienes asignaturas activas'
							: 'No hay asignaturas archivadas'}
					</h2>
					<p class="text-xs text-[var(--text-muted)] max-w-md mx-auto">
						{statusFilter === 'active'
							? 'Crea tu primera asignatura para organizar temario, entregas, exámenes y calcular tu media.'
							: 'Cuando finalices un cuatrimestre podrás archivar sus asignaturas aquí.'}
					</p>
				</div>

				{#if statusFilter === 'active'}
					<button
						type="button"
						onclick={openNewSubjectModal}
						class="btn-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
					>
						<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
						<span>Nueva asignatura</span>
					</button>
				{/if}
			</div>
		{:else}
			<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
				{#each visibleSubjects as subj (subj.id)}
					{@const subjItems = items.filter((it) => it.subject_id === subj.id)}
					{@const topics = subjItems.filter((it) => it.kind === 'topic')}
					{@const topicsDone = topics.filter((it) => it.status === 'done').length}
					{@const topicPercent = topics.length > 0 ? Math.round((topicsDone / topics.length) * 100) : 0}
					{@const nextMilestone = getNextSubjectMilestone(subjItems, today)}
					{@const evaluation = computeSubjectEvaluation(subjItems)}
					{@const currentGrade = evaluation.weightedAverage ?? evaluation.simpleGradedAverage}

					<button
						type="button"
						onclick={() => openSubjectDetail(subj.id)}
						class="group blueprint-frame blueprint-cell--interactive bg-[var(--surface-card)] text-left flex flex-col justify-between transition-colors cursor-pointer"
					>
						<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
						<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
						<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
						<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

						<!-- Acento superior de color -->
						<div class="h-[2px] w-full" style="background-color: {subj.color};"></div>

						<div class="p-[var(--cell-pad)] space-y-4 flex-1 flex flex-col justify-between">
							<div class="space-y-3">
								<!-- Siglas + cuatrimestre + media -->
								<div class="flex items-center justify-between gap-2">
									<div class="flex items-center gap-2 min-w-0">
										<span
											class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-primary)]"
											style={getSubjectBadgeStyle(subj.color)}
										>
											<span class="w-1.5 h-1.5 rounded-full" style="background-color: {subj.color};"></span>
											{subj.short_name}
										</span>
										{#if subj.semester}
											<span class="font-mono text-[10px] text-[var(--text-dim)] truncate">
												{subj.semester}
											</span>
										{/if}
									</div>

									{#if currentGrade !== null}
										<span
											class="pill !py-0.5 !px-2 !text-[10px] font-mono tabular-nums font-semibold
												{currentGrade >= 5
													? '!border-[var(--border-emerald)] !bg-[var(--primary-subtle)] !text-[var(--text-technical)]'
													: '!border-[var(--danger-border)] !bg-[var(--danger-subtle)] !text-[var(--danger)]'}"
										>
											{currentGrade.toFixed(2)}
										</span>
									{/if}
								</div>

								<!-- Nombre y aula -->
								<div class="space-y-1">
									<h2 class="text-[15px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--text-technical)] transition-colors tracking-[-0.015em] leading-snug line-clamp-2">
										{subj.name}
									</h2>
									{#if subj.classroom}
										<p class="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
											<MapPin class="w-3 h-3 text-[var(--text-dim)]" />
											<span>{subj.classroom}</span>
										</p>
									{/if}
								</div>

								<!-- Progreso del temario -->
								<div class="space-y-1.5 pt-1">
									<div class="flex items-center justify-between font-mono text-[10px] text-[var(--text-dim)]">
										<span class="inline-flex items-center gap-1 uppercase tracking-[0.06em]">
											<BookOpen class="w-3 h-3" />
											Temario
										</span>
										<span class="tabular-nums text-[var(--text-muted)]">
											{topicsDone}/{topics.length} temas
										</span>
									</div>
									<div class="h-1.5 w-full bg-[var(--surface-pill)] rounded-[var(--radius-xs)] overflow-hidden">
										<div
											class="h-full transition-all duration-300"
											style="width: {topicPercent}%; background-color: {subj.color};"
										></div>
									</div>
								</div>
							</div>

							<!-- Próxima entrega/examen o acceso -->
							<div class="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
								{#if nextMilestone && nextMilestone.due_date}
									{@const countdown = formatDueCountdown(nextMilestone.due_date, today)}
									<div class="flex items-center gap-1.5 min-w-0 flex-1">
										<Calendar class="w-3.5 h-3.5 flex-shrink-0 {nextMilestone.kind === 'exam' ? 'text-[var(--danger)]' : 'text-[var(--info)]'}" />
										<span class="truncate text-[var(--text-muted)]">
											{nextMilestone.title}
										</span>
									</div>
									<span
										class="font-mono text-[10px] tabular-nums flex-shrink-0
											{countdown.tone === 'overdue' || countdown.tone === 'today'
												? 'text-[var(--danger)] font-semibold'
												: countdown.tone === 'soon'
													? 'text-[var(--warning)]'
													: 'text-[var(--text-dim)]'}"
									>
										{countdown.label}
									</span>
								{:else}
									<span class="font-mono text-[10px] text-[var(--text-dim)] uppercase tracking-[0.06em]">
										Sin entregas próximas
									</span>
									<ArrowRight class="w-3.5 h-3.5 text-[var(--text-dim)] group-hover:text-[var(--text-technical)] group-hover:translate-x-0.5 transition-all" />
								{/if}
							</div>
						</div>
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}

<SubjectModal
	show={showSubjectModal}
	{editingSubject}
	onSave={handleSaveSubject}
	onClose={() => {
		showSubjectModal = false;
		editingSubject = null;
	}}
/>
