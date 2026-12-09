<script lang="ts">
	import type { PageProps } from './$types';
	import type { DailyLog, ScheduleBlock, CalendarEvent, CalendarEventType } from '#lib/types/database';
	import { EVENT_CATEGORIES } from '#lib/types/database';
	import { supabase, isSupabaseConfigured } from '#lib/supabaseClient';
	import { getTodayString, formatDisplayDate } from '#lib/utils/timeHelpers';
	import { resolve } from '$app/paths';
	import { auth } from '#lib/auth.svelte';
	import { toast } from '#lib/toast.svelte';
	import CalendarEventModal from '#lib/components/CalendarEventModal.svelte';
	import {
		ChevronLeft,
		ChevronRight,
		Calendar,
		CheckCircle2,
		Circle,
		ArrowRight,
		Plus,
		GraduationCap,
		Bell,
		Trash2,
		Edit3,
		BookOpen
	} from 'lucide-svelte';

	let { data }: PageProps = $props();

	let currentYear = $state(new Date().getFullYear());
	let currentMonth = $state(new Date().getMonth());
	let selectedDate = $state(getTodayString());
	let sideTab = $state<'dia' | 'mes'>('dia');

	let monthLogs = $state<Record<string, DailyLog>>({});
	let monthEvents = $state<CalendarEvent[]>([]);
	let totalScheduleBlocksCount = $state<number>(0);
	let isLoading = $state(true);

	// Modal para añadir/editar evento
	let showEventModal = $state(false);
	let modalInitialDate = $state(getTodayString());
	let editingEvent = $state<CalendarEvent | null>(null);

	// Filtro de categoría en la lista de eventos del mes
	let categoryFilter = $state<string>('todos');

	const MONTH_NAMES = [
		'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
		'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
	];
	const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

	let isConfigured = $derived(data.isConfigured);
	let user = $derived(auth.user);

	$effect(() => {
		if (auth.loading) return;
		void user;
		loadMonthData();
	});

	async function loadMonthData() {
		isLoading = true;
		try {
			const startOfMonth = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
			const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
			const endOfMonth = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

			if (isConfigured && user) {
				const [logsRes, blocksRes, eventsRes] = await Promise.all([
					supabase
						.from('daily_logs')
						.select('*')
						.gte('log_date', startOfMonth)
						.lte('log_date', endOfMonth),
					supabase
						.from('schedule_blocks')
						.select('id'),
					supabase
						.from('calendar_events')
						.select('*')
						.gte('event_date', startOfMonth)
						.lte('event_date', endOfMonth)
						.order('event_date', { ascending: true })
						.order('event_time', { ascending: true })
				]);

				if (logsRes.data) {
					const map: Record<string, DailyLog> = {};
					for (const log of logsRes.data as DailyLog[]) {
						map[log.log_date] = log;
					}
					monthLogs = map;
				}
				if (blocksRes.data) {
					totalScheduleBlocksCount = blocksRes.data.length;
				}

				if (eventsRes.data) {
					monthEvents = eventsRes.data as CalendarEvent[];
				} else {
					// Si la tabla aún no se ha creado en Supabase, leer de localStorage sin fallar
					const localEvents = JSON.parse(localStorage.getItem('demo_horario_calendar_events') || '[]');
					monthEvents = localEvents.filter(
						(e: CalendarEvent) => e.event_date >= startOfMonth && e.event_date <= endOfMonth
					);
				}
			} else {
				// Modo Demo con localStorage
				const savedLogs = JSON.parse(localStorage.getItem('demo_horario_daily_logs') || '{}');
				monthLogs = savedLogs;
				const savedBlocks = JSON.parse(localStorage.getItem('demo_horario_blocks') || '[]');
				totalScheduleBlocksCount = savedBlocks.length;

				const localEvents = JSON.parse(localStorage.getItem('demo_horario_calendar_events') || '[]');
				monthEvents = localEvents.filter(
					(e: CalendarEvent) => e.event_date >= startOfMonth && e.event_date <= endOfMonth
				);
			}
		} catch (err) {
			console.error('Error al cargar historial y eventos:', err);
		} finally {
			isLoading = false;
		}
	}

	function syncSelectedDateForMonth() {
		const today = new Date();
		if (currentYear === today.getFullYear() && currentMonth === today.getMonth()) {
			selectedDate = getTodayString();
		} else {
			selectedDate = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
		}
	}

	function goToPreviousMonth() {
		if (currentMonth === 0) {
			currentMonth = 11;
			currentYear--;
		} else {
			currentMonth--;
		}
		syncSelectedDateForMonth();
		loadMonthData();
	}

	function goToNextMonth() {
		if (currentMonth === 11) {
			currentMonth = 0;
			currentYear++;
		} else {
			currentMonth++;
		}
		syncSelectedDateForMonth();
		loadMonthData();
	}

	function goToCurrentMonth() {
		const now = new Date();
		currentYear = now.getFullYear();
		currentMonth = now.getMonth();
		selectedDate = getTodayString();
		loadMonthData();
	}

	// Agrupar eventos por fecha para visualización rápida en las celdas
	let eventsByDate = $derived.by(() => {
		const map: Record<string, CalendarEvent[]> = {};
		for (const ev of monthEvents) {
			if (!map[ev.event_date]) {
				map[ev.event_date] = [];
			}
			map[ev.event_date].push(ev);
		}
		return map;
	});

	// Conteo de exámenes del mes actual
	let totalMonthExams = $derived(monthEvents.filter((e) => e.category === 'examen').length);
	let pendingMonthTasks = $derived(monthEvents.filter((e) => e.category === 'tarea' && !e.is_completed).length);

	// Eventos filtrados para la lista inferior
	let filteredMonthEvents = $derived(
		monthEvents.filter((e) => {
			if (categoryFilter === 'todos') return true;
			return e.category === categoryFilter;
		})
	);

	let selectedDayLog = $derived(monthLogs[selectedDate] || null);
	let selectedDayEvents = $derived(eventsByDate[selectedDate] || []);

	let calendarDays = $derived.by(() => {
		const days: Array<{
			dateStr: string;
			dayNumber: number;
			isCurrentMonth: boolean;
			isToday: boolean;
			log: DailyLog | null;
			events: CalendarEvent[];
		}> = [];

		const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
		const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);

		let firstDayIndex = firstDayOfMonth.getDay() - 1;
		if (firstDayIndex === -1) firstDayIndex = 6;

		const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();
		for (let i = firstDayIndex - 1; i >= 0; i--) {
			const d = prevMonthLastDay - i;
			const m = currentMonth === 0 ? 12 : currentMonth;
			const y = currentMonth === 0 ? currentYear - 1 : currentYear;
			const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
			days.push({
				dateStr,
				dayNumber: d,
				isCurrentMonth: false,
				isToday: dateStr === getTodayString(),
				log: monthLogs[dateStr] || null,
				events: eventsByDate[dateStr] || []
			});
		}

		for (let d = 1; d <= lastDayOfMonth.getDate(); d++) {
			const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
			days.push({
				dateStr,
				dayNumber: d,
				isCurrentMonth: true,
				isToday: dateStr === getTodayString(),
				log: monthLogs[dateStr] || null,
				events: eventsByDate[dateStr] || []
			});
		}

		const remaining = 7 - (days.length % 7);
		if (remaining < 7) {
			for (let d = 1; d <= remaining; d++) {
				const m = currentMonth === 11 ? 1 : currentMonth + 2;
				const y = currentMonth === 11 ? currentYear + 1 : currentYear;
				const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
				days.push({
					dateStr,
					dayNumber: d,
					isCurrentMonth: false,
					isToday: dateStr === getTodayString(),
					log: monthLogs[dateStr] || null,
					events: eventsByDate[dateStr] || []
				});
			}
		}

		return days;
	});

	// Apertura y gestión de eventos
	function openAddModal(dateStr?: string) {
		modalInitialDate = dateStr || getTodayString();
		editingEvent = null;
		showEventModal = true;
	}

	function openEditModal(event: CalendarEvent) {
		editingEvent = event;
		modalInitialDate = event.event_date;
		showEventModal = true;
	}

	async function handleSaveEvent(eventData: Partial<CalendarEvent>) {
		if (isConfigured && user) {
			if (eventData.id) {
				const { error } = await supabase
					.from('calendar_events')
					.update({
						title: eventData.title,
						category: eventData.category,
						event_date: eventData.event_date,
						event_time: eventData.event_time,
						description: eventData.description,
						is_completed: eventData.is_completed
					})
					.eq('id', eventData.id);

				if (!error) {
					monthEvents = monthEvents.map((e) =>
						e.id === eventData.id ? ({ ...e, ...eventData } as CalendarEvent) : e
					);
					return;
				}
				if (error.code !== '42P01' && error.code !== 'PGRST205') {
					toast.error('No se pudo actualizar el evento');
					return;
				}
			} else {
				const { data: newEv, error } = await supabase
					.from('calendar_events')
					.insert({
						user_id: user.id,
						title: eventData.title,
						category: eventData.category,
						event_date: eventData.event_date,
						event_time: eventData.event_time,
						description: eventData.description,
						is_completed: eventData.is_completed || false
					})
					.select()
					.single();

				if (!error && newEv) {
					monthEvents = [...monthEvents, newEv as CalendarEvent];
					return;
				}
				if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
					toast.error('No se pudo guardar el evento');
					return;
				}
			}
		}

		// Almacenamiento local para modo demo o si la tabla en Supabase no ha sido migrada aún
		const local = JSON.parse(localStorage.getItem('demo_horario_calendar_events') || '[]');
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
				event_date: eventData.event_date || getTodayString(),
				event_time: eventData.event_time || null,
				description: eventData.description || '',
				is_completed: false,
				created_at: new Date().toISOString()
			};
			updatedLocal = [...local, newEv];
		}
		localStorage.setItem('demo_horario_calendar_events', JSON.stringify(updatedLocal));
		await loadMonthData();
	}

	async function handleToggleComplete(eventId: string, currentCompleted: boolean) {
		const newStatus = !currentCompleted;
		monthEvents = monthEvents.map((e) => (e.id === eventId ? { ...e, is_completed: newStatus } : e));

		if (isConfigured && user) {
			const { error } = await supabase
				.from('calendar_events')
				.update({ is_completed: newStatus })
				.eq('id', eventId);
			if (!error) return;
			if (error.code !== '42P01' && error.code !== 'PGRST205') {
				monthEvents = monthEvents.map((e) =>
					e.id === eventId ? { ...e, is_completed: currentCompleted } : e
				);
				toast.error('No se pudo actualizar el evento');
				return;
			}
		}

		const local = JSON.parse(localStorage.getItem('demo_horario_calendar_events') || '[]');
		const updated = local.map((e: CalendarEvent) =>
			e.id === eventId ? { ...e, is_completed: newStatus } : e
		);
		localStorage.setItem('demo_horario_calendar_events', JSON.stringify(updated));
	}

	async function handleDeleteEvent(eventId: string) {
		const index = monthEvents.findIndex((e) => e.id === eventId);
		if (index === -1) return;
		const removed = monthEvents[index];
		monthEvents = monthEvents.filter((e) => e.id !== eventId);

		toast.showUndo({
			message: `Evento "${removed.title}" eliminado`,
			onUndo: () => {
				if (monthEvents.some((e) => e.id === removed.id)) return;
				const next = [...monthEvents];
				next.splice(Math.min(index, next.length), 0, removed);
				monthEvents = next;
			},
			onCommit: async () => {
				if (isConfigured && user) {
					const { error } = await supabase.from('calendar_events').delete().eq('id', eventId);
					if (!error) return;
					if (error.code !== '42P01' && error.code !== 'PGRST205') {
						const next = [...monthEvents];
						next.splice(Math.min(index, next.length), 0, removed);
						monthEvents = next;
						toast.error('No se pudo eliminar el evento');
						return;
					}
				}

				const local = JSON.parse(localStorage.getItem('demo_horario_calendar_events') || '[]');
				const updated = local.filter((e: CalendarEvent) => e.id !== eventId);
				localStorage.setItem('demo_horario_calendar_events', JSON.stringify(updated));
			}
		});
	}
</script>

<div class="space-y-6 pb-8 font-sans">
	<!-- Encabezado limpio -->
	<div class="flex flex-col md:flex-row md:items-center justify-between gap-4 px-1">
		<div>
			<div class="flex flex-wrap items-center gap-2.5">
				<h1 class="text-xl sm:text-2xl font-bold text-[#f3f4f6] tracking-tight">
					{MONTH_NAMES[currentMonth]} {currentYear}
				</h1>
				{#if totalMonthExams > 0}
					<span class="px-2.5 py-0.5 rounded-full bg-[#ef4444]/15 text-[11px] font-medium text-[#ef4444]">
						{totalMonthExams} {totalMonthExams === 1 ? 'examen' : 'exámenes'}
					</span>
				{/if}
				{#if pendingMonthTasks > 0}
					<span class="px-2.5 py-0.5 rounded-full bg-[#38bdf8]/15 text-[11px] font-medium text-[#38bdf8]">
						{pendingMonthTasks} {pendingMonthTasks === 1 ? 'tarea' : 'tareas'}
					</span>
				{/if}
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-2 self-start md:self-center text-xs">
			<button
				type="button"
				onclick={() => openAddModal()}
				class="inline-flex items-center gap-1.5 px-3.5 py-2 font-medium text-xs text-[#030605] bg-[#10b981] hover:bg-[#34d399] rounded-full transition-all cursor-pointer"
			>
				<Plus class="w-3.5 h-3.5 stroke-[2.5]" />
				<span>Añadir evento</span>
			</button>

			<div class="flex items-center bg-white/[0.03] rounded-full border border-white/[0.06] p-1">
				<button
					type="button"
					onclick={goToPreviousMonth}
					class="p-1.5 rounded-full text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-white/[0.05] transition-all cursor-pointer"
					title="Mes anterior"
					aria-label="Mes anterior"
				>
					<ChevronLeft class="w-4 h-4" />
				</button>

				<button
					type="button"
					onclick={goToCurrentMonth}
					class="px-3 py-1 rounded-full font-medium text-[#9ca3af] hover:text-[#34d399] transition-colors cursor-pointer"
				>
					Hoy
				</button>

				<button
					type="button"
					onclick={goToNextMonth}
					class="p-1.5 rounded-full text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-white/[0.05] transition-all cursor-pointer"
					title="Mes siguiente"
					aria-label="Mes siguiente"
				>
					<ChevronRight class="w-4 h-4" />
				</button>
			</div>
		</div>
	</div>

	<!-- Rejilla de 2 Zonas: Calendario a la izquierda + Panel de Día/Mes a la derecha -->
	<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
		<!-- ZONA IZQUIERDA: Cuadrícula Mensual -->
		<div class="lg:col-span-7 glass-panel overflow-hidden">
			<div class="grid grid-cols-7 border-b border-white/[0.06] text-center text-[11px] font-medium text-[#64748b] py-2.5">
				{#each DAY_NAMES as day}
					<div>{day}</div>
				{/each}
			</div>

			<div class="grid grid-cols-7 divide-x divide-y divide-white/[0.05]">
				{#each calendarDays as cell (cell.dateStr)}
					{@const hasDiary = Boolean(cell.log?.diary_content && cell.log.diary_content.trim())}
					{@const completedCount = cell.log?.completed_blocks?.length || 0}
					{@const mood = cell.log?.mood}
					{@const cellEvents = cell.events}
					{@const isSelected = cell.dateStr === selectedDate}

					<div
						role="button"
						tabindex="0"
						onclick={() => {
							selectedDate = cell.dateStr;
							sideTab = 'dia';
						}}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								selectedDate = cell.dateStr;
								sideTab = 'dia';
							}
						}}
						class="group min-h-[72px] sm:min-h-[104px] p-1.5 sm:p-2 flex flex-col justify-between transition-colors relative cursor-pointer text-left
							{cell.isCurrentMonth ? 'hover:bg-white/[0.025]' : 'opacity-35 hover:opacity-75'}
							{isSelected ? 'bg-[#10b981]/[0.1] ring-1 ring-inset ring-[#10b981]/60' : cell.isToday ? 'bg-[#10b981]/[0.05]' : ''}"
					>
						<!-- Número de día + ánimo + botón rápido -->
						<div class="flex items-center justify-between mb-1">
							<span
								class="text-xs font-medium {cell.isToday
									? 'w-6 h-6 rounded-full bg-[#10b981] text-[#030605] flex items-center justify-center font-bold'
									: isSelected
										? 'text-[#34d399] font-semibold'
										: 'text-[#e5e7eb]'}"
							>
								{cell.dayNumber}
							</span>

							<div class="flex items-center gap-1">
								{#if mood}
									<span class="text-xs hidden sm:inline" title="Estado de ánimo">{mood}</span>
								{/if}

								<button
									type="button"
									onclick={(e) => {
										e.stopPropagation();
										openAddModal(cell.dateStr);
									}}
									class="opacity-0 group-hover:opacity-100 p-0.5 rounded-full text-[#64748b] hover:text-[#34d399] hover:bg-white/[0.05] transition-all cursor-pointer hidden sm:inline-flex"
									title="Añadir evento en {cell.dateStr}"
								>
									<Plus class="w-3.5 h-3.5" />
								</button>
							</div>
						</div>

						<!-- Eventos del día -->
						<div class="flex-1 overflow-hidden my-0.5">
							{#if cellEvents.length > 0}
								<div class="flex sm:hidden flex-wrap gap-1 pt-0.5">
									{#each cellEvents.slice(0, 4) as ev (ev.id)}
										{@const meta = EVENT_CATEGORIES[ev.category as CalendarEventType] || EVENT_CATEGORIES.evento}
										<span class="w-1.5 h-1.5 rounded-full {meta.dotClass} {ev.is_completed ? 'opacity-40' : ''}"></span>
									{/each}
								</div>

								<div class="hidden sm:block space-y-1">
									{#each cellEvents.slice(0, 2) as ev (ev.id)}
										{@const meta = EVENT_CATEGORIES[ev.category as CalendarEventType] || EVENT_CATEGORIES.evento}
										<button
											type="button"
											onclick={(e) => {
												e.stopPropagation();
												openEditModal(ev);
											}}
											class="w-full text-left flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate transition-all cursor-pointer
												{ev.is_completed
												? 'text-[#64748b] line-through'
												: `${meta.bgClass} ${meta.textClass} hover:brightness-125`}"
											title="{meta.label}: {ev.title} {ev.event_time ? `(${ev.event_time.slice(0, 5)})` : ''}"
										>
											<span class="w-1.5 h-1.5 rounded-full {meta.dotClass} flex-shrink-0"></span>
											<span class="truncate">{ev.title}</span>
										</button>
									{/each}

									{#if cellEvents.length > 2}
										<span class="text-[10px] text-[#64748b] pl-1 block">
											+{cellEvents.length - 2} más
										</span>
									{/if}
								</div>
							{/if}
						</div>

						<!-- Indicadores de rutina/diario -->
						<div class="flex items-center gap-1.5 text-[10px] pt-1">
							{#if completedCount > 0}
								<span class="inline-flex items-center gap-1 text-[#34d399]" title="{completedCount} bloques completados">
									<span class="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span>
									<span class="hidden sm:inline">{completedCount}</span>
								</span>
							{/if}

							{#if hasDiary}
								<span class="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" title="Diario escrito"></span>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</div>

		<!-- ZONA DERECHA: Panel unificado (Día seleccionado | Eventos del mes) -->
		<div class="lg:col-span-5 lg:sticky lg:top-20 glass-panel p-5 sm:p-6 space-y-5">
			<!-- Pestañas Día / Mes -->
			<div class="flex items-center gap-1 p-1 rounded-full bg-white/[0.03] border border-white/[0.06] text-xs">
				<button
					type="button"
					onclick={() => (sideTab = 'dia')}
					class="flex-1 py-2 px-4 rounded-full font-medium transition-all cursor-pointer
						{sideTab === 'dia' ? 'bg-[#10b981]/15 text-[#34d399] font-semibold' : 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
				>
					Día seleccionado
				</button>
				<button
					type="button"
					onclick={() => (sideTab = 'mes')}
					class="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-full font-medium transition-all cursor-pointer
						{sideTab === 'mes' ? 'bg-[#10b981]/15 text-[#34d399] font-semibold' : 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
				>
					<span>Todo el mes</span>
					<span class="px-1.5 rounded-full text-[10px] font-mono bg-white/[0.06] text-[#d1d5db]">
						{monthEvents.length}
					</span>
				</button>
			</div>

			{#if sideTab === 'dia'}
				<!-- DETALLE DEL DÍA SELECCIONADO -->
				<div class="space-y-4">
					<div class="flex items-start justify-between gap-3">
						<div>
							<h2 class="text-base font-semibold text-[#f3f4f6] capitalize tracking-tight">
								{formatDisplayDate(selectedDate)}
							</h2>
							<div class="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#64748b]">
								{#if selectedDayLog?.mood}
									<span>Ánimo: {selectedDayLog.mood}</span>
								{/if}
								{#if selectedDayLog?.completed_blocks?.length}
									<span class="text-[#34d399]">
										· {selectedDayLog.completed_blocks.length}{#if totalScheduleBlocksCount > 0}/{totalScheduleBlocksCount}{/if} bloques
									</span>
								{:else}
									<span>Sin bloques completados</span>
								{/if}
							</div>
						</div>

						<a
							href="{resolve('/')}?date={selectedDate}"
							class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.05] hover:bg-[#10b981] text-[#e5e7eb] hover:text-[#030605] transition-all flex-shrink-0"
						>
							<span>Abrir en Hoy</span>
							<ArrowRight class="w-3.5 h-3.5" />
						</a>
					</div>

					<!-- Extracto del diario si existe -->
					{#if selectedDayLog?.diary_content && selectedDayLog.diary_content.trim()}
						<div class="p-3.5 rounded-xl bg-white/[0.025] border border-white/[0.05] space-y-1.5">
							<div class="flex items-center gap-1.5 text-[11px] font-medium text-[#38bdf8]">
								<BookOpen class="w-3.5 h-3.5" />
								<span>Diario del día</span>
							</div>
							<p class="text-xs text-[#d1d5db] leading-relaxed line-clamp-3 whitespace-pre-line">
								{selectedDayLog.diary_content.trim()}
							</p>
						</div>
					{/if}

					<!-- Eventos del día seleccionado -->
					<div class="space-y-2.5">
						<div class="flex items-center justify-between">
							<h3 class="text-xs font-medium text-[#9ca3af]">
								Eventos del día ({selectedDayEvents.length})
							</h3>
							<button
								type="button"
								onclick={() => openAddModal(selectedDate)}
								class="inline-flex items-center gap-1 text-xs font-medium text-[#34d399] hover:underline cursor-pointer"
							>
								<Plus class="w-3.5 h-3.5" />
								<span>Añadir aquí</span>
							</button>
						</div>

						{#if selectedDayEvents.length === 0}
							<div class="py-5 px-3 rounded-xl bg-white/[0.02] text-center">
								<p class="text-xs text-[#64748b]">No hay eventos para este día.</p>
							</div>
						{:else}
							<div class="space-y-2">
								{#each selectedDayEvents as ev (ev.id)}
									{@const meta = EVENT_CATEGORIES[ev.category as CalendarEventType] || EVENT_CATEGORIES.evento}
									<div
										class="relative pl-3.5 pr-2.5 py-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 group overflow-hidden
											{ev.is_completed ? 'opacity-50' : 'bg-white/[0.025] hover:bg-white/[0.04]'}"
									>
										<span class="absolute left-0 top-2 bottom-2 w-[3px] rounded-full {meta.dotClass}"></span>

										<div class="flex items-start gap-2.5 flex-1 min-w-0">
											<button
												type="button"
												onclick={() => handleToggleComplete(ev.id, ev.is_completed)}
												class="mt-0.5 text-[#64748b] hover:text-[#10b981] transition-colors cursor-pointer flex-shrink-0"
												title={ev.is_completed ? 'Marcar como pendiente' : 'Marcar como completado'}
											>
												{#if ev.is_completed}
													<CheckCircle2 class="w-4 h-4 text-[#10b981]" />
												{:else}
													<Circle class="w-4 h-4 hover:text-[#10b981]" />
												{/if}
											</button>

											<div class="flex-1 min-w-0">
												<div class="flex items-center gap-2 text-[11px] mb-0.5">
													<span class="font-medium {meta.textClass}">{meta.label}</span>
													{#if ev.event_time}
														<span class="text-[#64748b] font-mono">· {ev.event_time.slice(0, 5)}</span>
													{/if}
												</div>
												<p class="text-sm font-medium leading-snug break-words {ev.is_completed ? 'line-through text-[#64748b]' : 'text-[#f3f4f6]'}">
													{ev.title}
												</p>
												{#if ev.description}
													<p class="text-xs text-[#9ca3af] mt-1 leading-relaxed whitespace-pre-line">
														{ev.description}
													</p>
												{/if}
											</div>
										</div>

										<div class="touch-actions flex items-center gap-0.5 flex-shrink-0">
											<button
												type="button"
												onclick={() => openEditModal(ev)}
												class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] cursor-pointer"
												title="Editar"
											>
												<Edit3 class="w-3.5 h-3.5" />
											</button>
											<button
												type="button"
												onclick={() => handleDeleteEvent(ev.id)}
												class="p-1.5 rounded-lg text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 cursor-pointer"
												title="Eliminar"
											>
												<Trash2 class="w-3.5 h-3.5" />
											</button>
										</div>
									</div>
								{/each}
							</div>
						{/if}
					</div>
				</div>
			{:else}
				<!-- LISTA COMPLETA DE EVENTOS DEL MES -->
				<div class="space-y-4">
					<div class="flex flex-wrap items-center gap-1 bg-white/[0.03] p-1 rounded-full border border-white/[0.06] text-xs">
						<button
							type="button"
							onclick={() => (categoryFilter = 'todos')}
							class="px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer
								{categoryFilter === 'todos' ? 'bg-[#10b981] text-[#030605] font-semibold' : 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
						>
							Todos
						</button>
						<button
							type="button"
							onclick={() => (categoryFilter = 'examen')}
							class="px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer
								{categoryFilter === 'examen' ? 'bg-[#ef4444] text-[#030605] font-semibold' : 'text-[#ef4444] hover:bg-[#ef4444]/10'}"
						>
							Exámenes
						</button>
						<button
							type="button"
							onclick={() => (categoryFilter = 'tarea')}
							class="px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer
								{categoryFilter === 'tarea' ? 'bg-[#38bdf8] text-[#030605] font-semibold' : 'text-[#38bdf8] hover:bg-[#38bdf8]/10'}"
						>
							Tareas
						</button>
						<button
							type="button"
							onclick={() => (categoryFilter = 'recordatorio')}
							class="px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer
								{categoryFilter === 'recordatorio' ? 'bg-[#f59e0b] text-[#030605] font-semibold' : 'text-[#f59e0b] hover:bg-[#f59e0b]/10'}"
						>
							Avisos
						</button>
					</div>

					{#if filteredMonthEvents.length === 0}
						<div class="py-6 text-center rounded-xl bg-white/[0.02]">
							<p class="text-xs text-[#64748b] mb-2">
								No hay eventos {categoryFilter !== 'todos' ? `de tipo ${categoryFilter}` : ''} en {MONTH_NAMES[currentMonth]}.
							</p>
							<button
								type="button"
								onclick={() => openAddModal()}
								class="text-xs font-medium text-[#34d399] hover:underline cursor-pointer"
							>
								+ Añadir evento
							</button>
						</div>
					{:else}
						<div class="space-y-2 max-h-[520px] overflow-y-auto pr-1">
							{#each filteredMonthEvents as ev (ev.id)}
								{@const meta = EVENT_CATEGORIES[ev.category as CalendarEventType] || EVENT_CATEGORIES.evento}
								<div
									class="relative pl-3.5 pr-2.5 py-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 group overflow-hidden
										{ev.is_completed ? 'opacity-50' : 'bg-white/[0.02] hover:bg-white/[0.04]'}"
								>
									<span class="absolute left-0 top-2 bottom-2 w-[3px] rounded-full {meta.dotClass}"></span>

									<div class="flex items-start gap-2.5 flex-1 min-w-0">
										<button
											type="button"
											onclick={() => handleToggleComplete(ev.id, ev.is_completed)}
											class="mt-0.5 text-[#64748b] hover:text-[#10b981] transition-colors cursor-pointer flex-shrink-0"
											title={ev.is_completed ? 'Marcar como pendiente' : 'Marcar como completado'}
										>
											{#if ev.is_completed}
												<CheckCircle2 class="w-4 h-4 text-[#10b981]" />
											{:else}
												<Circle class="w-4 h-4 hover:text-[#10b981]" />
											{/if}
										</button>

										<div class="flex-1 min-w-0">
											<div class="flex flex-wrap items-center gap-2 text-[11px] mb-0.5">
												<button
													type="button"
													onclick={() => {
														selectedDate = ev.event_date;
														sideTab = 'dia';
													}}
													class="font-mono text-[#9ca3af] hover:text-[#34d399] transition-colors cursor-pointer"
												>
													{ev.event_date}
												</button>
												<span class="font-medium {meta.textClass} inline-flex items-center gap-1">
													{#if ev.category === 'examen'}
														<GraduationCap class="w-3 h-3" />
													{:else if ev.category === 'tarea'}
														<CheckCircle2 class="w-3 h-3" />
													{:else if ev.category === 'recordatorio'}
														<Bell class="w-3 h-3" />
													{:else}
														<Calendar class="w-3 h-3" />
													{/if}
													{meta.label}
												</span>
												{#if ev.event_time}
													<span class="text-[#64748b] font-mono">
														· {ev.event_time.slice(0, 5)}
													</span>
												{/if}
											</div>

											<p class="text-sm font-medium leading-snug break-words {ev.is_completed ? 'line-through text-[#64748b]' : 'text-[#f3f4f6]'}">
												{ev.title}
											</p>

											{#if ev.description}
												<p class="text-xs text-[#9ca3af] mt-1 leading-relaxed whitespace-pre-line">
													{ev.description}
												</p>
											{/if}
										</div>
									</div>

									<div class="touch-actions flex items-center gap-0.5 flex-shrink-0">
										<button
											type="button"
											onclick={() => openEditModal(ev)}
											class="p-1.5 rounded-lg text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.05] cursor-pointer"
											title="Editar"
										>
											<Edit3 class="w-3.5 h-3.5" />
										</button>

										<button
											type="button"
											onclick={() => handleDeleteEvent(ev.id)}
											class="p-1.5 rounded-lg text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 cursor-pointer"
											title="Eliminar"
										>
											<Trash2 class="w-3.5 h-3.5" />
										</button>
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>

<!-- Modal para Añadir / Editar Evento -->
<CalendarEventModal
	show={showEventModal}
	initialDate={modalInitialDate}
	{editingEvent}
	onSave={handleSaveEvent}
	onClose={() => {
		showEventModal = false;
		editingEvent = null;
	}}
/>
