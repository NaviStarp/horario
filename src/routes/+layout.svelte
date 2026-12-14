<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { supabase, isSupabaseConfigured } from '#lib/supabaseClient';
	import { auth } from '#lib/auth.svelte';
	import { ui, type MobileSection, type ThemeMode } from '#lib/ui.svelte';
	import { toast } from '#lib/toast.svelte';
	import ToastHost from '#lib/components/ToastHost.svelte';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import {
		Calendar,
		LogOut,
		Clock,
		StickyNote,
		BookOpen,
		GraduationCap,
		User as UserIcon,
		Download,
		WifiOff,
		Sun,
		Moon,
		Contrast
	} from 'lucide-svelte';

	const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
		{ id: 'dark', label: 'Dark' },
		{ id: 'light', label: 'Light' },
		{ id: 'oled', label: 'True OLED' }
	];

	let { data, children }: LayoutProps = $props();

	let deferredInstallPrompt = $state<any>(null);
	let isOffline = $state(false);
	let currentUser = $derived(auth.user);

	$effect(() => {
		if (auth.loading) return;

		const pathname = page.url.pathname;
		const isLoginPage = pathname.endsWith('/login') || pathname.endsWith('/login/');

		if (!auth.user && !auth.isDemo && !isLoginPage) {
			goto(resolve('/login'), { replaceState: true });
		} else if ((auth.user || auth.isDemo) && isLoginPage) {
			goto(resolve('/'), { replaceState: true });
		}
	});

	onMount(() => {
		ui.hydrateFromStorage();

		if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
			const swPath = resolve('/').replace(/\/$/, '') + '/service-worker.js';
			navigator.serviceWorker.register(swPath).catch(() => {});
		}

		isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

		const handleOnline = () => {
			isOffline = false;
		};
		const handleOffline = () => {
			isOffline = true;
		};
		const handleBeforeUnload = () => {
			toast.flushPendingCommits();
		};
		const handlePrompt = (e: Event) => {
			e.preventDefault();
			deferredInstallPrompt = e;
		};

		window.addEventListener('online', handleOnline);
		window.addEventListener('offline', handleOffline);
		window.addEventListener('beforeunload', handleBeforeUnload);
		window.addEventListener('beforeinstallprompt', handlePrompt);
		return () => {
			window.removeEventListener('online', handleOnline);
			window.removeEventListener('offline', handleOffline);
			window.removeEventListener('beforeunload', handleBeforeUnload);
			window.removeEventListener('beforeinstallprompt', handlePrompt);
		};
	});

	async function promptInstall() {
		if (!deferredInstallPrompt) return;
		deferredInstallPrompt.prompt();
		const { outcome } = await deferredInstallPrompt.userChoice;
		if (outcome === 'accepted') {
			deferredInstallPrompt = null;
		}
	}

	async function handleLogout() {
		try {
			if (isSupabaseConfigured()) {
				await supabase.auth.signOut();
			}
		} catch (e) {
			console.error(e);
		} finally {
			auth.user = null;
			auth.session = null;
			auth.isDemo = false;
			if (typeof localStorage !== 'undefined') {
				localStorage.removeItem('demo_user');
			}
			document.cookie = 'demo_user=; path=/; max-age=0';
			goto(resolve('/login'));
		}
	}

	function navigateMobileSection(section: MobileSection) {
		ui.setMobileSection(section);
		const onHome = page.url.pathname === resolve('/') || page.url.pathname === resolve('/') + '/';
		if (!onHome) {
			goto(resolve('/'));
		}
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Horario & Diario Personal</title>
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
</svelte:head>

<!-- Indicador de navegación superior -->
{#if navigating.to}
	<div class="fixed top-0 left-0 right-0 h-[2px] bg-[var(--primary)] z-50 animate-pulse"></div>
{/if}

<div class="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] font-sans selection:bg-[var(--primary-subtle)] selection:text-[var(--text-technical)]">
	<!-- Barra superior sticky de borde a borde -->
	<header class="sticky top-0 z-40 h-14 w-full backdrop-blur-xl bg-[var(--surface-glass)] border-b border-[var(--border)] transition-colors">
		<div class="blueprint-canvas h-full flex items-center justify-between gap-3">
			<div class="flex items-center gap-5">
				<a href={resolve('/')} class="flex items-center gap-2.5 group">
					<span class="badge-live__dot"></span>
					<span class="font-mono text-xs flex items-center gap-1.5 tracking-tight">
						<span class="text-[var(--text-dim)] hidden sm:inline">navistarp</span>
						<span class="text-[var(--text-dim)] hidden sm:inline">/</span>
						<span class="font-semibold text-[var(--text-primary)] group-hover:text-[var(--text-technical)] transition-colors">horario</span>
					</span>
				</a>

				{#if currentUser || auth.isDemo || !data.isConfigured}
					{@const isDashboard = page.url.pathname === resolve('/') || page.url.pathname === resolve('/') + '/'}
					{@const isHistorial = page.url.pathname.includes('/historial')}
					{@const isAsignaturas = page.url.pathname.includes('/asignaturas')}
					<nav class="hidden lg:flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)] text-xs">
						<a
							href={resolve('/')}
							class="px-3 py-1 rounded-[var(--radius-xs)] transition-colors flex items-center gap-1.5 font-medium border
								{isDashboard
									? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'}"
						>
							<Clock class="w-3.5 h-3.5" />
							<span>Hoy</span>
						</a>
						<a
							href={resolve('/historial')}
							class="px-3 py-1 rounded-[var(--radius-xs)] transition-colors flex items-center gap-1.5 font-medium border
								{isHistorial
									? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'}"
						>
							<Calendar class="w-3.5 h-3.5" />
							<span>Calendario</span>
						</a>
						<a
							href={resolve('/asignaturas')}
							class="px-3 py-1 rounded-[var(--radius-xs)] transition-colors flex items-center gap-1.5 font-medium border
								{isAsignaturas
									? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
									: 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'}"
						>
							<GraduationCap class="w-3.5 h-3.5" />
							<span>Asignaturas</span>
						</a>
					</nav>
				{/if}
			</div>

			<div class="flex items-center gap-2">
				<!-- Selector de 3 modos acromáticos -->
				<div
					role="group"
					aria-label="Modo de color"
					class="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-pill)] border border-[var(--border)]"
				>
					{#each THEME_OPTIONS as mode}
						{@const isActive = ui.theme === mode.id}
						<button
							type="button"
							onclick={() => ui.setTheme(mode.id)}
							aria-pressed={isActive}
							title={mode.label}
							aria-label={mode.label}
							class="p-1.5 rounded-[var(--radius-xs)] transition-colors cursor-pointer border
								{isActive
									? 'bg-[var(--surface-card)] text-[var(--text-technical)] border-[var(--border-emerald)]'
									: 'text-[var(--text-dim)] hover:text-[var(--text-primary)] border-transparent'}"
						>
							{#if mode.id === 'dark'}
								<Moon class="w-3.5 h-3.5" />
							{:else if mode.id === 'light'}
								<Sun class="w-3.5 h-3.5" />
							{:else}
								<Contrast class="w-3.5 h-3.5" />
							{/if}
						</button>
					{/each}
				</div>

				{#if deferredInstallPrompt}
					<button
						type="button"
						onclick={promptInstall}
						class="btn-cta inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
						title="Instalar aplicación"
					>
						<Download class="w-3.5 h-3.5" />
						<span class="hidden sm:inline">Instalar</span>
					</button>
				{/if}

				{#if currentUser}
					<div class="flex items-center gap-1.5">
						<span class="pill hidden md:inline-flex">
							<UserIcon class="w-3 h-3 text-[var(--primary)]" />
							<span class="max-w-[150px] truncate">{currentUser.email}</span>
						</span>

						<button
							type="button"
							onclick={handleLogout}
							class="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors cursor-pointer"
							title="Cerrar sesión"
							aria-label="Cerrar sesión"
						>
							<LogOut class="w-4 h-4" />
						</button>
					</div>
				{:else if auth.isDemo}
					<div class="flex items-center gap-1.5">
						<span class="pill !border-[var(--warning-border)] !bg-[var(--warning-subtle)] !text-[var(--warning)] uppercase tracking-[0.06em]">
							Demo
						</span>
						<button
							type="button"
							onclick={handleLogout}
							class="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors cursor-pointer"
							title="Salir del modo demo"
							aria-label="Salir del modo demo"
						>
							<LogOut class="w-4 h-4" />
						</button>
					</div>
				{/if}
			</div>
		</div>
	</header>

	<!-- Contenido -->
	<main class="blueprint-canvas flex-1 w-full pt-[var(--page-pad-top)] pb-24 lg:pb-[var(--page-pad-bottom)]">
		{#if isOffline}
			<div class="mb-5 px-3.5 py-2 rounded-[var(--radius-sm)] bg-[var(--warning-subtle)] border border-[var(--warning-border)] text-[var(--warning)] text-xs font-mono flex items-center justify-center gap-2">
				<WifiOff class="w-3.5 h-3.5 flex-shrink-0" />
				<span>Sin conexión — los cambios en la nube podrían no sincronizarse hasta recuperar red</span>
			</div>
		{/if}

		{#if auth.loading}
			<div class="min-h-[50vh] flex flex-col items-center justify-center text-[var(--text-dim)] gap-3">
				<div class="w-6 h-6 rounded-full border-2 border-[var(--border-emerald)] border-t-[var(--primary)] animate-spin"></div>
				<p class="font-mono text-[11px] uppercase tracking-[0.08em]">Cargando tu espacio...</p>
			</div>
		{:else}
			{@render children()}
		{/if}
	</main>

	<!-- Dock flotante inferior único para móvil y tablet -->
	{#if currentUser || auth.isDemo || !data.isConfigured}
		{@const isDashboard = page.url.pathname === resolve('/') || page.url.pathname === resolve('/') + '/'}
		{@const isHistorial = page.url.pathname.includes('/historial')}
		{@const isAsignaturas = page.url.pathname.includes('/asignaturas')}
		<nav aria-label="Navegación móvil inferior" class="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)]">
			<div class="cad-corners flex items-center gap-0.5 sm:gap-1 p-1 rounded-[var(--radius-lg)] bg-[var(--surface-glass)] backdrop-blur-xl border border-[var(--border-hover)] shadow-[var(--shadow-float)]">
				<button
					type="button"
					onclick={() => navigateMobileSection('hoy')}
					class="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-2.5 sm:px-3.5 rounded-[var(--radius-sm)] text-[10px] sm:text-xs font-medium transition-colors cursor-pointer
						{isDashboard && ui.mobileSection === 'hoy'
							? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
							: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
				>
					<Clock class="w-4 h-4 flex-shrink-0" />
					<span>Hoy</span>
				</button>

				<button
					type="button"
					onclick={() => navigateMobileSection('notas')}
					class="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-2.5 sm:px-3.5 rounded-[var(--radius-sm)] text-[10px] sm:text-xs font-medium transition-colors cursor-pointer
						{isDashboard && ui.mobileSection === 'notas'
							? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
							: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
				>
					<StickyNote class="w-4 h-4 flex-shrink-0" />
					<span>Notas</span>
				</button>

				<button
					type="button"
					onclick={() => navigateMobileSection('diario')}
					class="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-2.5 sm:px-3.5 rounded-[var(--radius-sm)] text-[10px] sm:text-xs font-medium transition-colors cursor-pointer
						{isDashboard && ui.mobileSection === 'diario'
							? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
							: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
				>
					<BookOpen class="w-4 h-4 flex-shrink-0" />
					<span>Diario</span>
				</button>

				<a
					href={resolve('/historial')}
					class="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-2.5 sm:px-3.5 rounded-[var(--radius-sm)] text-[10px] sm:text-xs font-medium transition-colors
						{isHistorial
							? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
							: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
				>
					<Calendar class="w-4 h-4 flex-shrink-0" />
					<span>Calendario</span>
				</a>

				<a
					href={resolve('/asignaturas')}
					class="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-2.5 sm:px-3.5 rounded-[var(--radius-sm)] text-[10px] sm:text-xs font-medium transition-colors
						{isAsignaturas
							? 'bg-[var(--cta-bg)] text-[var(--cta-fg)] font-semibold'
							: 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
				>
					<GraduationCap class="w-4 h-4 flex-shrink-0" />
					<span>Asignaturas</span>
				</a>
			</div>
		</nav>
	{/if}

	<ToastHost />
</div>
