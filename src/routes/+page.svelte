<script lang="ts">
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';
	import type {
		ScheduleBlock,
		QuickNote,
		CalendarEvent,
		CalendarEventType,
		Subject,
		SubjectItem
	} from '#lib/types/database';
	import {
		LOCAL_SUBJECTS_KEY,
		LOCAL_SUBJECT_ITEMS_KEY,
		createDemoSubjectsData,
		isMissingColumnError,
		isMissingTableError,
		normalizeSubjectItem
	} from '#lib/utils/subjects';
	import { DEFAULT_SCHEDULE_BLOCKS } from '#lib/utils/defaultBlocks';
	import { supabase } from '#lib/supabaseClient';
	import {
		getTodayString,
		formatDisplayDate,
		shiftDate,
		isToday,
		getDayGroup
	} from '#lib/utils/timeHelpers';

	import ScheduleList from '#lib/components/ScheduleList.svelte';
	import NowSpotlight from '#lib/components/NowSpotlight.svelte';
	import QuickNotes from '#lib/components/QuickNotes.svelte';
	import DiaryEditor from '#lib/components/DiaryEditor.svelte';
	import DayEventsCard from '#lib/components/DayEventsCard.svelte';
	import CalendarEventModal from '#lib/components/CalendarEventModal.svelte';
	import UpcomingMilestonesCard from '#lib/components/UpcomingMilestonesCard.svelte';
	import { auth } from '#lib/auth.svelte';
	import { ui } from '#lib/ui.svelte';
	import { toast } from '#lib/toast.svelte';
	import { page } from '$app/state';

	import {
		ChevronLeft,
		ChevronRight,
		Calendar as CalendarIcon,
		RotateCcw,
		StickyNote,
		BookOpen,
		Loader2
	} from 'lucide-svelte';

	let { data }: PageProps = $props();

	type DayLogSnapshot = {
		completed_blocks: string[];
		custom_adjustments: Record<string, any>;
		diary_content: string;
		mood: string | null;
	};

	let viewingDate = $state(getTodayString());
	let blocks = $state<ScheduleBlock[]>([]);
	let completedBlockIds = $state<string[]>([]);
	let dayCustomAdjustments = $state<Record<string, any>>({});
	let diaryContent = $state<string>('');
	let diaryMood = $state<string | null>(null);
	let dayLogsCache = $state<Record<string, DayLogSnapshot>>({});
	let notes = $state<QuickNote[]>([]);
	let events = $state<CalendarEvent[]>([]);
	let subjects = $state<Subject[]>([]);
	let subjectItems = $state<SubjectItem[]>([]);

	let showEventModal = $state(false);
	let editingEvent = $state<CalendarEvent | null>(null);
	let modalInitialTitle = $state('');
	let modalInitialCategory = $state<CalendarEventType>('examen');
	let convertingNoteId = $state<string | null>(null);

	let isLoading = $state(true);
	let isSwitchingDay = $state(false);
	let hasInitialized = false;
	let lastParamDate: string | null = null;

	let isConfigured = $derived(data.isConfigured);
	let user = $derived(auth.user);

	// Métricas para la barra de resumen y badges móviles
	let autoDayGroup = $derived(getDayGroup(viewingDate));
	let todayBlocks = $derived(
		blocks.filter((b) => b.day_group === 'all' || b.day_group === autoDayGroup)
	);
	let todayCompletedCount = $derived(
		todayBlocks.filter((b) => completedBlockIds.includes(b.id)).length
	);
	let todayBlocksCount = $derived(todayBlocks.length);
	let todayBlocksPercent = $derived(
		todayBlocksCount > 0 ? Math.round((todayCompletedCount / todayBlocksCount) * 100) : 0
	);

	let todayEvents = $derived(events.filter((e) => e.event_date === viewingDate));
	let todaySubjectMilestonesCount = $derived(
		subjectItems.filter(
			(it) =>
				(it.kind === 'task' || it.kind === 'exam') &&
				it.due_date === viewingDate &&
				it.status !== 'done'
		).length
	);
	let pendingExamsCount = $derived(
		todayEvents.filter((e) => e.category === 'examen' && !e.is_completed).length +
			subjectItems.filter(
				(it) => it.kind === 'exam' && it.due_date === viewingDate && it.status !== 'done'
			).length
	);
	let activeNotesCount = $derived(notes.filter((n) => !n.is_archived).length);
	let hasDiary = $derived(diaryContent.trim().length > 0 || Boolean(diaryMood));
	let studySubjectsByBlock = $derived(
		(dayCustomAdjustments?.study_subjects as Record<string, string>) || {}
	);

	const LOCAL_BLOCKS_KEY = 'demo_horario_blocks';
	const LOCAL_LOGS_KEY = 'demo_horario_daily_logs';
	const LOCAL_NOTES_KEY = 'demo_horario_quick_notes';
	const LOCAL_EVENTS_KEY = 'demo_horario_calendar_events';

	$effect(() => {
		const paramDate = page.url.searchParams.get('date');
		if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) && paramDate !== lastParamDate) {
			lastParamDate = paramDate;
			untrack(() => {
				if (paramDate !== viewingDate) {
					if (hasInitialized) {
						void switchDate(paramDate);
					} else {
						viewingDate = paramDate;
					}
				}
			});
		}
	});

	$effect(() => {
		if (auth.loading) return;
		void user;
		const initialDate = untrack(() => viewingDate);
		void loadAllData(initialDate);
	});

	function applyDaySnapshot(snapshot: DayLogSnapshot) {
		completedBlockIds = snapshot.completed_blocks;
		dayCustomAdjustments = snapshot.custom_adjustments || {};
		diaryContent = snapshot.diary_content;
		diaryMood = snapshot.mood;
	}

	// Carga paralela inicial de bloques, notas, eventos y registro del día seleccionado
	async function loadAllData(targetDate: string) {
		isLoading = true;
		try {
			if (isConfigured && user) {
				const [blocksRes, notesRes, logRes, eventsRes, subjectsRes, subjectItemsRes] =
					await Promise.all([
						supabase
							.from('schedule_blocks')
							.select('*')
							.order('sort_order', { ascending: true })
							.order('start_time', { ascending: true }),
						supabase
							.from('quick_notes')
							.select('*')
							.order('created_at', { ascending: false }),
						supabase
							.from('daily_logs')
							.select('*')
							.eq('log_date', targetDate)
							.maybeSingle(),
						supabase
							.from('calendar_events')
							.select('*')
							.order('event_date', { ascending: true })
							.order('event_time', { ascending: true }),
						supabase.from('subjects').select('*').order('created_at', { ascending: false }),
						supabase
							.from('subject_items')
							.select('*')
							.order('sort_order', { ascending: true })
							.order('created_at', { ascending: true })
					]);

				if (blocksRes.error || notesRes.error || logRes.error) {
					toast.error('Error al cargar algunos datos');
				}

				if (blocksRes.data) blocks = blocksRes.data as ScheduleBlock[];
				if (notesRes.data) notes = notesRes.data as QuickNote[];

				if (eventsRes.data) {
					events = eventsRes.data as CalendarEvent[];
				} else {
					const savedEvents = localStorage.getItem(LOCAL_EVENTS_KEY);
					events = savedEvents ? JSON.parse(savedEvents) : [];
				}

				if (subjectsRes.data) {
					subjects = subjectsRes.data as Subject[];
				} else if (subjectsRes.error && isMissingTableError(subjectsRes.error)) {
					subjects = JSON.parse(localStorage.getItem(LOCAL_SUBJECTS_KEY) || '[]');
				}

				if (subjectItemsRes.data) {
					subjectItems = (subjectItemsRes.data as any[]).map(normalizeSubjectItem);
				} else if (subjectItemsRes.error && isMissingTableError(subjectItemsRes.error)) {
					subjectItems = (
						JSON.parse(localStorage.getItem(LOCAL_SUBJECT_ITEMS_KEY) || '[]') as any[]
					).map(normalizeSubjectItem);
				}

				const snapshot: DayLogSnapshot = logRes.data
					? {
							completed_blocks: Array.isArray(logRes.data.completed_blocks)
								? logRes.data.completed_blocks
								: [],
							custom_adjustments:
								logRes.data.custom_adjustments &&
								typeof logRes.data.custom_adjustments === 'object'
									? logRes.data.custom_adjustments
									: {},
							diary_content: logRes.data.diary_content || '',
							mood: logRes.data.mood || null
						}
					: { completed_blocks: [], custom_adjustments: {}, diary_content: '', mood: null };

				dayLogsCache[targetDate] = snapshot;
				if (viewingDate === targetDate) {
					applyDaySnapshot(snapshot);
				}
			} else {
				const savedBlocks = localStorage.getItem(LOCAL_BLOCKS_KEY);
				if (savedBlocks) {
					blocks = JSON.parse(savedBlocks);
				} else {
					const initial = DEFAULT_SCHEDULE_BLOCKS.map((b, i) => ({
						...b,
						id: `demo-block-${i + 1}`,
						user_id: 'demo-user'
					}));
					blocks = initial as ScheduleBlock[];
					localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(blocks));
				}

				const savedEvents = localStorage.getItem(LOCAL_EVENTS_KEY);
				if (savedEvents) {
					events = JSON.parse(savedEvents);
				} else {
					events = [
						{
							id: 'demo-event-1',
							user_id: 'demo-user',
							title: 'Examen de Sistemas Distribuidos',
							category: 'examen',
							event_date: targetDate,
							event_time: '10:00',
							description: 'Temas 1 al 4: microservicios, consistencia y tolerancia a fallos.',
							is_completed: false,
							created_at: new Date().toISOString()
						},
						{
							id: 'demo-event-2',
							user_id: 'demo-user',
							title: 'Entrega de práctica evaluable',
							category: 'tarea',
							event_date: targetDate,
							event_time: '23:59',
							description: 'Subir memoria y enlace al repositorio de GitHub.',
							is_completed: false,
							created_at: new Date().toISOString()
						}
					];
					localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(events));
				}

				const savedNotes = localStorage.getItem(LOCAL_NOTES_KEY);
				if (savedNotes) {
					notes = JSON.parse(savedNotes);
				} else {
					notes = [
						{
							id: 'demo-note-1',
							user_id: 'demo-user',
							content: 'Comprar café tostado ☕',
							is_pinned: true,
							is_archived: false,
							created_at: new Date().toISOString()
						},
						{
							id: 'demo-note-2',
							user_id: 'demo-user',
							content: 'Revisar documentación de SvelteKit',
							is_pinned: false,
							is_archived: false,
							created_at: new Date().toISOString()
						}
					];
					localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
				}

				const savedSubjects = localStorage.getItem(LOCAL_SUBJECTS_KEY);
				const savedSubjectItems = localStorage.getItem(LOCAL_SUBJECT_ITEMS_KEY);
				if (savedSubjects) {
					subjects = JSON.parse(savedSubjects);
					subjectItems = savedSubjectItems
						? (JSON.parse(savedSubjectItems) as any[]).map(normalizeSubjectItem)
						: [];
				} else {
					const demo = createDemoSubjectsData(targetDate);
					subjects = demo.subjects;
					subjectItems = demo.items;
					localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
					localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(subjectItems));
				}

				const logsMap = JSON.parse(localStorage.getItem(LOCAL_LOGS_KEY) || '{}');
				const log = logsMap[targetDate];
				const snapshot: DayLogSnapshot = log
					? {
							completed_blocks: log.completed_blocks || [],
							custom_adjustments:
								log.custom_adjustments && typeof log.custom_adjustments === 'object'
									? log.custom_adjustments
									: {},
							diary_content: log.diary_content || '',
							mood: log.mood || null
						}
					: { completed_blocks: [], custom_adjustments: {}, diary_content: '', mood: null };

				dayLogsCache[targetDate] = snapshot;
				if (viewingDate === targetDate) {
					applyDaySnapshot(snapshot);
				}
			}
			hasInitialized = true;
		} catch (err) {
			console.error('Error al cargar datos:', err);
			toast.error('No se pudieron cargar los datos');
		} finally {
			isLoading = false;
		}
	}

	async function switchDate(newDate: string) {
		if (!newDate || newDate === viewingDate) return;
		viewingDate = newDate;

		const cached = dayLogsCache[newDate];
		if (cached) {
			applyDaySnapshot(cached);
			if (isConfigured && user) {
				void loadDayOnly(newDate, false);
			}
			return;
		}

		isSwitchingDay = true;
		try {
			await loadDayOnly(newDate, true);
		} finally {
			if (viewingDate === newDate) {
				isSwitchingDay = false;
			}
		}
	}

	async function loadDayOnly(targetDate: string, showErrors = true) {
		try {
			let snapshot: DayLogSnapshot;
			if (isConfigured && user) {
				const { data: log, error } = await supabase
					.from('daily_logs')
					.select('*')
					.eq('log_date', targetDate)
					.maybeSingle();

				if (error) {
					if (showErrors) toast.error('No se pudo cargar el registro del día');
					return;
				}

				snapshot = log
					? {
							completed_blocks: Array.isArray(log.completed_blocks) ? log.completed_blocks : [],
							custom_adjustments:
								log.custom_adjustments && typeof log.custom_adjustments === 'object'
									? log.custom_adjustments
									: {},
							diary_content: log.diary_content || '',
							mood: log.mood || null
						}
					: { completed_blocks: [], custom_adjustments: {}, diary_content: '', mood: null };
			} else {
				const logsMap = JSON.parse(localStorage.getItem(LOCAL_LOGS_KEY) || '{}');
				const log = logsMap[targetDate];
				snapshot = log
					? {
							completed_blocks: log.completed_blocks || [],
							custom_adjustments:
								log.custom_adjustments && typeof log.custom_adjustments === 'object'
									? log.custom_adjustments
									: {},
							diary_content: log.diary_content || '',
							mood: log.mood || null
						}
					: { completed_blocks: [], custom_adjustments: {}, diary_content: '', mood: null };
			}

			dayLogsCache[targetDate] = snapshot;
			if (viewingDate === targetDate) {
				applyDaySnapshot(snapshot);
			}
		} catch (err) {
			console.error('Error al cargar el día:', err);
			if (showErrors) toast.error('Error de conexión al cambiar de día');
		}
	}

	// Gestión de bloques del horario
	async function handleToggleComplete(blockId: string) {
		const targetDate = viewingDate;
		const previous = [...completedBlockIds];
		const isCurrentlyCompleted = previous.includes(blockId);
		const updated = isCurrentlyCompleted
			? previous.filter((id) => id !== blockId)
			: [...previous, blockId];

		completedBlockIds = updated;
		dayLogsCache[targetDate] = {
			completed_blocks: updated,
			custom_adjustments: dayCustomAdjustments,
			diary_content: diaryContent,
			mood: diaryMood
		};

		try {
			if (isConfigured && user) {
				const { error } = await supabase.from('daily_logs').upsert(
					{
						user_id: user.id,
						log_date: targetDate,
						completed_blocks: updated,
						custom_adjustments: dayCustomAdjustments,
						diary_content: diaryContent,
						mood: diaryMood,
						updated_at: new Date().toISOString()
					},
					{ onConflict: 'user_id,log_date' }
				);
				if (error) throw error;
			} else {
				const logsMap = JSON.parse(localStorage.getItem(LOCAL_LOGS_KEY) || '{}');
				logsMap[targetDate] = {
					...(logsMap[targetDate] || {}),
					completed_blocks: updated,
					custom_adjustments: dayCustomAdjustments,
					diary_content: diaryContent,
					mood: diaryMood,
					updated_at: new Date().toISOString()
				};
				localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(logsMap));
			}
		} catch (err) {
			console.error('Error al guardar bloque completado:', err);
			if (viewingDate === targetDate) {
				completedBlockIds = previous;
			}
			dayLogsCache[targetDate] = {
				completed_blocks: previous,
				custom_adjustments: dayLogsCache[targetDate]?.custom_adjustments || {},
				diary_content: dayLogsCache[targetDate]?.diary_content || '',
				mood: dayLogsCache[targetDate]?.mood ?? null
			};
			toast.error('No se pudo guardar el progreso del bloque');
		}
	}

	async function handleSelectStudySubject(blockId: string, subjectId: string | null) {
		const targetDate = viewingDate;
		const previousAdjustments = { ...dayCustomAdjustments };
		const prevStudyMap = { ...((previousAdjustments.study_subjects as Record<string, string>) || {}) };

		if (subjectId) {
			prevStudyMap[blockId] = subjectId;
		} else {
			delete prevStudyMap[blockId];
		}

		const nextAdjustments = {
			...previousAdjustments,
			study_subjects: prevStudyMap
		};

		dayCustomAdjustments = nextAdjustments;
		dayLogsCache[targetDate] = {
			completed_blocks: completedBlockIds,
			custom_adjustments: nextAdjustments,
			diary_content: diaryContent,
			mood: diaryMood
		};

		try {
			if (isConfigured && user) {
				const { error } = await supabase.from('daily_logs').upsert(
					{
						user_id: user.id,
						log_date: targetDate,
						completed_blocks: completedBlockIds,
						custom_adjustments: nextAdjustments,
						diary_content: diaryContent,
						mood: diaryMood,
						updated_at: new Date().toISOString()
					},
					{ onConflict: 'user_id,log_date' }
				);
				if (error) throw error;
			} else {
				const logsMap = JSON.parse(localStorage.getItem(LOCAL_LOGS_KEY) || '{}');
				logsMap[targetDate] = {
					...(logsMap[targetDate] || {}),
					completed_blocks: completedBlockIds,
					custom_adjustments: nextAdjustments,
					diary_content: diaryContent,
					mood: diaryMood,
					updated_at: new Date().toISOString()
				};
				localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(logsMap));
			}
		} catch (err) {
			console.error('Error al guardar asignatura del bloque:', err);
			if (viewingDate === targetDate) {
				dayCustomAdjustments = previousAdjustments;
			}
			toast.error('No se pudo guardar la asignatura en estudio');
		}
	}

	async function handleToggleSubjectItem(item: SubjectItem) {
		const nextStatus = item.status === 'done' ? 'pending' : 'done';
		subjectItems = subjectItems.map((it) =>
			it.id === item.id ? { ...it, status: nextStatus } : it
		);

		if (isConfigured && user) {
			const { error } = await supabase
				.from('subject_items')
				.update({ status: nextStatus })
				.eq('id', item.id);
			if (!error) return;
			if (!isMissingTableError(error)) {
				subjectItems = subjectItems.map((it) =>
					it.id === item.id ? { ...it, status: item.status } : it
				);
				toast.error('No se pudo actualizar el hito');
				return;
			}
		}

		localStorage.setItem(LOCAL_SUBJECT_ITEMS_KEY, JSON.stringify(subjectItems));
	}

	async function handleSaveBlock(blockData: Partial<ScheduleBlock>) {
		if (isConfigured && user) {
			if (blockData.id) {
				const { error } = await supabase
					.from('schedule_blocks')
					.update(blockData)
					.eq('id', blockData.id);
				if (error) {
					toast.error('No se pudo actualizar el bloque');
					return;
				}
				blocks = blocks.map((b) => (b.id === blockData.id ? { ...b, ...blockData } : b));
			} else {
				const { data: newBlock, error } = await supabase
					.from('schedule_blocks')
					.insert({
						...blockData,
						user_id: user.id
					})
					.select()
					.single();
				if (error || !newBlock) {
					toast.error('No se pudo crear el bloque');
					return;
				}
				blocks = [...blocks, newBlock as ScheduleBlock];
			}
		} else {
			if (blockData.id) {
				blocks = blocks.map((b) => (b.id === blockData.id ? { ...b, ...blockData } : b));
			} else {
				const newBlock: ScheduleBlock = {
					id: `demo-block-${Date.now()}`,
					user_id: 'demo-user',
					title: blockData.title || '',
					start_time: blockData.start_time || '09:00',
					end_time: blockData.end_time || '10:00',
					category: blockData.category || 'rutina',
					day_group: blockData.day_group || 'weekdays',
					sort_order: blockData.sort_order || blocks.length + 1
				};
				blocks = [...blocks, newBlock];
			}
			localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(blocks));
		}
	}

	async function handleDeleteBlock(blockId: string) {
		const index = blocks.findIndex((b) => b.id === blockId);
		if (index === -1) return;
		const removed = blocks[index];
		blocks = blocks.filter((b) => b.id !== blockId);

		toast.showUndo({
			message: `Bloque "${removed.title}" eliminado`,
			onUndo: () => {
				if (blocks.some((b) => b.id === removed.id)) return;
				const next = [...blocks];
				next.splice(Math.min(index, next.length), 0, removed);
				blocks = next;
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('schedule_blocks').delete().eq('id', blockId);
					if (error) {
						const next = [...blocks];
						next.splice(Math.min(index, next.length), 0, removed);
						blocks = next;
						toast.error('No se pudo eliminar el bloque');
					}
				} else {
					localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(blocks));
				}
			}
		});
	}

	async function handleLoadTemplate() {
		if (isConfigured && user) {
			const toInsert = DEFAULT_SCHEDULE_BLOCKS.map((b) => ({
				...b,
				user_id: user.id
			}));
			const { data: inserted, error } = await supabase
				.from('schedule_blocks')
				.insert(toInsert)
				.select();
			if (error || !inserted) {
				toast.error('No se pudo cargar la rutina inicial');
				return;
			}
			blocks = inserted as ScheduleBlock[];
		} else {
			const template = DEFAULT_SCHEDULE_BLOCKS.map((b, i) => ({
				...b,
				id: `demo-block-${Date.now()}-${i}`,
				user_id: 'demo-user'
			}));
			blocks = template as ScheduleBlock[];
			localStorage.setItem(LOCAL_BLOCKS_KEY, JSON.stringify(blocks));
		}
	}

	// Gestión de notas rápidas
	async function handleAddNote(content: string, subjectId?: string | null) {
		if (isConfigured && user) {
			const payload: Record<string, any> = {
				user_id: user.id,
				content,
				is_pinned: false,
				is_archived: false
			};
			if (subjectId) {
				payload.subject_id = subjectId;
			}

			let { data: newNote, error } = await supabase
				.from('quick_notes')
				.insert(payload)
				.select()
				.single();

			if (error && isMissingColumnError(error) && subjectId) {
				delete payload.subject_id;
				const retry = await supabase.from('quick_notes').insert(payload).select().single();
				newNote = retry.data;
				error = retry.error;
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

	async function handleToggleArchive(noteId: string, currentArchived: boolean) {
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

	// Gestión del diario
	async function handleSaveDiary(content: string, mood: string | null, targetDate = viewingDate) {
		const blocksForDay =
			dayLogsCache[targetDate]?.completed_blocks ??
			(targetDate === viewingDate ? completedBlockIds : []);
		const adjustmentsForDay =
			dayLogsCache[targetDate]?.custom_adjustments ??
			(targetDate === viewingDate ? dayCustomAdjustments : {});

		dayLogsCache[targetDate] = {
			completed_blocks: blocksForDay,
			custom_adjustments: adjustmentsForDay,
			diary_content: content,
			mood
		};

		if (targetDate === viewingDate) {
			diaryContent = content;
			diaryMood = mood;
		}

		if (isConfigured && user) {
			const { error } = await supabase.from('daily_logs').upsert(
				{
					user_id: user.id,
					log_date: targetDate,
					completed_blocks: blocksForDay,
					custom_adjustments: adjustmentsForDay,
					diary_content: content,
					mood: mood,
					updated_at: new Date().toISOString()
				},
				{ onConflict: 'user_id,log_date' }
			);
			if (error) {
				throw error;
			}
		} else {
			const logsMap = JSON.parse(localStorage.getItem(LOCAL_LOGS_KEY) || '{}');
			logsMap[targetDate] = {
				...(logsMap[targetDate] || {}),
				completed_blocks: blocksForDay,
				custom_adjustments: adjustmentsForDay,
				diary_content: content,
				mood: mood,
				updated_at: new Date().toISOString()
			};
			localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(logsMap));
		}
	}

	// Gestión de eventos, exámenes y recordatorios
	function handleOpenAddEventModal() {
		editingEvent = null;
		modalInitialTitle = '';
		modalInitialCategory = 'examen';
		convertingNoteId = null;
		showEventModal = true;
	}

	function handleEditEvent(ev: CalendarEvent) {
		editingEvent = ev;
		modalInitialTitle = '';
		convertingNoteId = null;
		showEventModal = true;
	}

	function handleConvertNoteToEvent(note: QuickNote) {
		editingEvent = null;
		modalInitialTitle = note.content;
		modalInitialCategory = 'tarea';
		convertingNoteId = note.id;
		showEventModal = true;
	}

	async function finishNoteConversionIfNeeded() {
		if (!convertingNoteId) return;
		const noteId = convertingNoteId;
		convertingNoteId = null;
		await handleToggleArchive(noteId, false);
		toast.showUndo({
			message: 'Evento creado · Nota archivada',
			actionLabel: 'Mantener nota',
			onUndo: () => {
				void handleToggleArchive(noteId, true);
			},
			onCommit: () => {}
		});
	}

	async function handleSaveEvent(eventData: Partial<CalendarEvent>) {
		if (isConfigured && user) {
			if (eventData.id) {
				const updatePayload: Record<string, any> = {
					title: eventData.title,
					category: eventData.category,
					event_date: eventData.event_date,
					event_time: eventData.event_time,
					description: eventData.description,
					is_completed: eventData.is_completed,
					subject_id: eventData.subject_id ?? null
				};

				let { error } = await supabase
					.from('calendar_events')
					.update(updatePayload)
					.eq('id', eventData.id);

				if (error && isMissingColumnError(error)) {
					delete updatePayload.subject_id;
					const retry = await supabase
						.from('calendar_events')
						.update(updatePayload)
						.eq('id', eventData.id);
					error = retry.error;
				}

				if (!error) {
					events = events.map((e) =>
						e.id === eventData.id ? ({ ...e, ...eventData } as CalendarEvent) : e
					);
					return;
				}
			} else {
				const insertPayload: Record<string, any> = {
					user_id: user.id,
					title: eventData.title,
					category: eventData.category,
					event_date: eventData.event_date,
					event_time: eventData.event_time,
					description: eventData.description,
					is_completed: eventData.is_completed || false
				};
				if (eventData.subject_id) {
					insertPayload.subject_id = eventData.subject_id;
				}

				let { data: newEv, error } = await supabase
					.from('calendar_events')
					.insert(insertPayload)
					.select()
					.single();

				if (error && isMissingColumnError(error) && insertPayload.subject_id) {
					delete insertPayload.subject_id;
					const retry = await supabase
						.from('calendar_events')
						.insert(insertPayload)
						.select()
						.single();
					newEv = retry.data;
					error = retry.error;
				}

				if (!error && newEv) {
					events = [...events, newEv as CalendarEvent];
					await finishNoteConversionIfNeeded();
					return;
				}
			}
		}

		// Fallback a localStorage para modo demo o si la tabla en Supabase no ha sido migrada aún
		const local = JSON.parse(localStorage.getItem(LOCAL_EVENTS_KEY) || '[]');
		let updatedLocal: CalendarEvent[];
		if (eventData.id) {
			updatedLocal = local.map((e: CalendarEvent) =>
				e.id === eventData.id ? { ...e, ...eventData } : e
			);
		} else {
			const newEv: CalendarEvent = {
				id: `event-${Date.now()}`,
				user_id: user?.id || 'demo-user',
				title: eventData.title || '',
				category: eventData.category || 'evento',
				event_date: eventData.event_date || viewingDate,
				event_time: eventData.event_time || null,
				description: eventData.description || '',
				subject_id: eventData.subject_id ?? null,
				is_completed: false,
				created_at: new Date().toISOString()
			};
			updatedLocal = [...local, newEv];
		}
		events = updatedLocal;
		localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(updatedLocal));
		if (!eventData.id) {
			await finishNoteConversionIfNeeded();
		}
	}

	async function handleToggleCompleteEvent(eventId: string, currentCompleted: boolean) {
		const newStatus = !currentCompleted;
		events = events.map((e) => (e.id === eventId ? { ...e, is_completed: newStatus } : e));

		if (isConfigured && user) {
			const { error } = await supabase
				.from('calendar_events')
				.update({ is_completed: newStatus })
				.eq('id', eventId);
			if (!error) return;
		}

		const local = JSON.parse(localStorage.getItem(LOCAL_EVENTS_KEY) || '[]');
		const updated = local.map((e: CalendarEvent) =>
			e.id === eventId ? { ...e, is_completed: newStatus } : e
		);
		localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(updated));
	}

	async function handleDeleteEvent(eventId: string) {
		const index = events.findIndex((e) => e.id === eventId);
		if (index === -1) return;
		const removed = events[index];
		events = events.filter((e) => e.id !== eventId);

		toast.showUndo({
			message: `Evento "${removed.title}" eliminado`,
			onUndo: () => {
				if (events.some((e) => e.id === removed.id)) return;
				const next = [...events];
				next.splice(Math.min(index, next.length), 0, removed);
				events = next;
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('calendar_events').delete().eq('id', eventId);
					if (!error) return;
				}

				const local = JSON.parse(localStorage.getItem(LOCAL_EVENTS_KEY) || '[]');
				const updated = local.filter((e: CalendarEvent) => e.id !== eventId);
				localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(updated));
			}
		});
	}

	// Atajos de teclado discretos en escritorio
	function handleGlobalKeydown(e: KeyboardEvent) {
		if (showEventModal || e.ctrlKey || e.metaKey || e.altKey) return;

		const target = e.target as HTMLElement | null;
		if (
			target &&
			(target.tagName === 'INPUT' ||
				target.tagName === 'TEXTAREA' ||
				target.tagName === 'SELECT' ||
				target.isContentEditable)
		) {
			return;
		}

		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			void switchDate(shiftDate(viewingDate, -1));
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			void switchDate(shiftDate(viewingDate, 1));
		} else if ((e.key === 't' || e.key === 'T') && !isToday(viewingDate)) {
			e.preventDefault();
			void switchDate(getTodayString());
		} else if (e.key === 'n' || e.key === 'N') {
			e.preventDefault();
			handleOpenAddEventModal();
		}
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="space-y-6 pb-8">
	<!-- Cabecera abierta del Día (en móvil se oculta en Notas para captura inmediata, visible en Hoy y Diario) -->
	<section class="{ui.mobileSection === 'notas' ? 'hidden lg:flex' : 'flex'} flex-col sm:flex-row sm:items-end justify-between gap-4">
		<div class="flex items-start gap-3">
			<div class="relative mt-1">
				<input
					type="date"
					value={viewingDate}
					onchange={(e) => switchDate((e.target as HTMLInputElement).value)}
					class="sr-only"
					id="native-date-picker"
				/>
				<label
					for="native-date-picker"
					class="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-technical)] hover:border-[var(--border-emerald)] cursor-pointer flex items-center justify-center transition-colors"
					title="Elegir fecha"
				>
					<CalendarIcon class="w-4 h-4" />
				</label>
			</div>

			<div class="space-y-1">
				<div class="flex items-center gap-2 flex-wrap">
					<span class="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-dim)] tabular-nums">
						PANEL DIARIO // {viewingDate}
					</span>
					{#if isToday(viewingDate)}
						<span class="badge-live">
							<span class="badge-live__dot"></span>
							HOY
						</span>
					{/if}
					{#if diaryMood}
						<span class="text-sm leading-none" title="Estado de ánimo">{diaryMood}</span>
					{/if}
					{#if isSwitchingDay}
						<Loader2 class="w-3.5 h-3.5 text-[var(--primary)] animate-spin" />
					{/if}
				</div>

				<h1 class="text-2xl sm:text-[1.7rem] font-semibold text-[var(--text-primary)] tracking-[-0.025em] leading-tight capitalize">
					{formatDisplayDate(viewingDate)}
				</h1>

				{#if todayBlocksCount > 0 || todayEvents.length > 0 || todaySubjectMilestonesCount > 0}
					<div class="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px] text-[var(--text-dim)]">
						{#if todayBlocksCount > 0}
							<span>{todayCompletedCount}/{todayBlocksCount} BLOQUES ({todayBlocksPercent}%)</span>
						{/if}
						{#if todayEvents.length + todaySubjectMilestonesCount > 0}
							{@const totalTodayAgenda = todayEvents.length + todaySubjectMilestonesCount}
							<span class="{pendingExamsCount > 0 ? 'text-[var(--danger)] font-medium' : ''}">
								· {totalTodayAgenda} {totalTodayAgenda === 1 ? 'EVENTO' : 'EVENTOS'}
							</span>
						{/if}
					</div>
				{/if}
			</div>
		</div>

		<!-- Selector Ayer / Hoy / Mañana -->
		<div class="flex items-center gap-1 self-start sm:self-end p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] text-xs">
			<button
				type="button"
				onclick={() => switchDate(shiftDate(viewingDate, -1))}
				class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer font-medium"
				title="Día anterior (←)"
			>
				<ChevronLeft class="w-3.5 h-3.5" />
				<span>Ayer</span>
			</button>

			{#if !isToday(viewingDate)}
				<button
					type="button"
					onclick={() => switchDate(getTodayString())}
					class="btn-cta inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
					title="Volver a hoy (T)"
				>
					<RotateCcw class="w-3 h-3 stroke-[2.5]" />
					<span>Hoy</span>
				</button>
			{/if}

			<button
				type="button"
				onclick={() => switchDate(shiftDate(viewingDate, 1))}
				class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer font-medium"
				title="Día siguiente (→)"
			>
				<span>Mañana</span>
				<ChevronRight class="w-3.5 h-3.5" />
			</button>
		</div>
	</section>

	<!-- Vista Principal en 2 Zonas (Escritorio) o Sección Activa (Móvil) -->
	{#if isLoading}
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-pulse">
			<div class="lg:col-span-7 space-y-6">
				<div class="blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)] h-28">
					<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>
				</div>
				<div class="blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)] h-24"></div>
				<div class="blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)] space-y-3">
					<div class="h-4 w-24 bg-[var(--surface-pill)] rounded-[var(--radius-xs)]"></div>
					<div class="h-[2px] w-full bg-[var(--border)]"></div>
					{#each [1, 2, 3, 4] as _}
						<div class="flex items-center gap-3 pt-2">
							<div class="w-10 h-4 bg-[var(--surface-pill)] rounded-[var(--radius-xs)]"></div>
							<div class="w-4 h-4 rounded-full bg-[var(--surface-pill)]"></div>
							<div class="flex-1 h-9 bg-[var(--surface-pill)] rounded-[var(--radius-sm)]"></div>
						</div>
					{/each}
				</div>
			</div>

			<div class="hidden lg:block lg:col-span-5">
				<div class="blueprint-frame bg-[var(--surface-card)] p-[var(--cell-pad)] space-y-4">
					<div class="h-9 w-full bg-[var(--surface-pill)] rounded-[var(--radius-sm)]"></div>
					<div class="h-64 w-full bg-[var(--surface)] rounded-[var(--radius-sm)]"></div>
				</div>
			</div>
		</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
			<!-- ZONA IZQUIERDA (Protagonista): En curso + Agenda + Horario -->
			<div class="lg:col-span-7 space-y-6 {ui.mobileSection === 'hoy' ? 'block' : 'hidden lg:block'}">
				<NowSpotlight
					{blocks}
					{completedBlockIds}
					{events}
					{subjects}
					{studySubjectsByBlock}
					{viewingDate}
					onToggleComplete={handleToggleComplete}
					onSelectStudySubject={handleSelectStudySubject}
				/>

				<DayEventsCard
					{events}
					{subjects}
					{subjectItems}
					{viewingDate}
					onOpenAddModal={handleOpenAddEventModal}
					onToggleComplete={handleToggleCompleteEvent}
					onToggleSubjectItem={handleToggleSubjectItem}
					onEditEvent={handleEditEvent}
					onDeleteEvent={handleDeleteEvent}
				/>

				<ScheduleList
					{blocks}
					{completedBlockIds}
					{viewingDate}
					onToggleComplete={handleToggleComplete}
					onSaveBlock={handleSaveBlock}
					onDeleteBlock={handleDeleteBlock}
					onLoadTemplate={handleLoadTemplate}
				/>

				<div class="lg:hidden">
					<UpcomingMilestonesCard
						{subjects}
						{subjectItems}
						onToggleItemStatus={handleToggleSubjectItem}
					/>
				</div>
			</div>

			<!-- ZONA DERECHA (Escritorio): Panel unificado con pestañas Notas / Diario + Próximos hitos -->
			<div class="hidden lg:block lg:col-span-5 lg:sticky lg:top-[76px] space-y-6">
				<div class="blueprint-frame bg-[var(--surface-card)]">
					<span class="grid-crosshair grid-crosshair--tl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--tr" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--bl" aria-hidden="true"></span>
					<span class="grid-crosshair grid-crosshair--br" aria-hidden="true"></span>

					<!-- Pestañas estructurales del panel lateral -->
					<div class="grid grid-cols-2 border-b border-[var(--border)] bg-[var(--surface)] text-xs">
						<button
							type="button"
							onclick={() => ui.setRightTab('notas')}
							class="inline-flex items-center justify-center gap-2 py-3 px-4 font-medium transition-colors cursor-pointer border-b-2 -mb-px
								{ui.rightTab === 'notas'
									? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--primary)] font-semibold'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'}"
						>
							<StickyNote class="w-3.5 h-3.5 {ui.rightTab === 'notas' ? 'text-[var(--text-technical)]' : ''}" />
							<span>Notas rápidas</span>
							{#if activeNotesCount > 0}
								<span class="pill !py-0 !px-1.5 !text-[10px]">
									{activeNotesCount}
								</span>
							{/if}
						</button>

						<button
							type="button"
							onclick={() => ui.setRightTab('diario')}
							class="inline-flex items-center justify-center gap-2 py-3 px-4 font-medium transition-colors cursor-pointer border-b-2 -mb-px border-l border-l-[var(--border)]
								{ui.rightTab === 'diario'
									? 'bg-[var(--surface-card)] text-[var(--text-primary)] border-b-[var(--primary)] font-semibold'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b-transparent'}"
						>
							<BookOpen class="w-3.5 h-3.5 {ui.rightTab === 'diario' ? 'text-[var(--text-technical)]' : ''}" />
							<span>Diario</span>
							{#if diaryMood}
								<span class="text-xs">{diaryMood}</span>
							{:else if hasDiary}
								<span class="w-1.5 h-1.5 rounded-full bg-[var(--primary)]"></span>
							{/if}
						</button>
					</div>

					<div class="p-[var(--cell-pad)]">
						{#if ui.rightTab === 'notas'}
							<QuickNotes
								embedded={true}
								{notes}
								{subjects}
								onAddNote={handleAddNote}
								onEditNote={handleEditNote}
								onConvertToEvent={handleConvertNoteToEvent}
								onTogglePin={handleTogglePin}
								onToggleArchive={handleToggleArchive}
								onDeleteNote={handleDeleteNote}
							/>
						{:else}
							<DiaryEditor
								embedded={true}
								{diaryContent}
								mood={diaryMood}
								{viewingDate}
								onSaveDiary={handleSaveDiary}
							/>
						{/if}
					</div>
				</div>

				<UpcomingMilestonesCard
					{subjects}
					{subjectItems}
					onToggleItemStatus={handleToggleSubjectItem}
				/>
			</div>

			<!-- VISTAS DEDICADAS EN MÓVIL (controladas desde el dock inferior) -->
			{#if ui.mobileSection === 'notas'}
				<div class="lg:hidden">
					<QuickNotes
						{notes}
						{subjects}
						onAddNote={handleAddNote}
						onEditNote={handleEditNote}
						onConvertToEvent={handleConvertNoteToEvent}
						onTogglePin={handleTogglePin}
						onToggleArchive={handleToggleArchive}
						onDeleteNote={handleDeleteNote}
					/>
				</div>
			{:else if ui.mobileSection === 'diario'}
				<div class="lg:hidden">
					<DiaryEditor
						{diaryContent}
						mood={diaryMood}
						{viewingDate}
						onSaveDiary={handleSaveDiary}
					/>
				</div>
			{/if}
		</div>
	{/if}
</div>

<!-- Modal para añadir o editar evento desde el panel diario -->
<CalendarEventModal
	show={showEventModal}
	initialDate={viewingDate}
	initialTitle={modalInitialTitle}
	initialCategory={modalInitialCategory}
	{editingEvent}
	{subjects}
	onSave={handleSaveEvent}
	onClose={() => {
		showEventModal = false;
		editingEvent = null;
		modalInitialTitle = '';
		convertingNoteId = null;
	}}
/>
