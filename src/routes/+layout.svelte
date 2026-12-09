<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { supabase, isSupabaseConfigured } from '#lib/supabaseClient';
	import { auth } from '#lib/auth.svelte';
	import { ui, type MobileSection } from '#lib/ui.svelte';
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
		User as UserIcon,
		Download,
		WifiOff
	} from 'lucide-svelte';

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
	<div class="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#10b981] via-[#34d399] to-[#10b981] z-50 animate-pulse shadow-[0_0_8px_#10b981]"></div>
{/if}

<div class="min-h-screen flex flex-col text-[#f3f4f6] font-sans selection:bg-[#10b981]/20 selection:text-[#34d399]">
	<!-- Barra superior minimalista -->
	<header class="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#030605]/75 border-b border-white/[0.06] px-4 sm:px-6 lg:px-10 py-3 transition-colors">
		<div class="max-w-[1520px] mx-auto flex items-center justify-between gap-4">
			<div class="flex items-center gap-6">
				<a href={resolve('/')} class="flex items-center gap-2.5 group">
					<span class="relative flex h-2.5 w-2.5">
						<span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-40"></span>
						<span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10b981]"></span>
					</span>
					<span class="text-sm font-semibold tracking-tight text-[#f3f4f6] group-hover:text-white transition-colors">
						Horario
					</span>
				</a>

				{#if currentUser || auth.isDemo || !data.isConfigured}
					{@const isDashboard = page.url.pathname === resolve('/') || page.url.pathname === resolve('/') + '/'}
					{@const isHistorial = page.url.pathname.includes('/historial')}
					<nav class="hidden lg:flex items-center gap-1 p-1 rounded-full bg-white/[0.03] border border-white/[0.06] text-xs">
						<a
							href={resolve('/')}
							class="px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 font-medium
								{isDashboard
									? 'bg-[#10b981]/15 text-[#34d399]'
									: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
						>
							<Clock class="w-3.5 h-3.5" />
							<span>Hoy</span>
						</a>
						<a
							href={resolve('/historial')}
							class="px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 font-medium
								{isHistorial
									? 'bg-[#10b981]/15 text-[#34d399]'
									: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
						>
							<Calendar class="w-3.5 h-3.5" />
							<span>Calendario</span>
						</a>
					</nav>
				{/if}
			</div>

			<div class="flex items-center gap-2.5">
				{#if deferredInstallPrompt}
					<button
						type="button"
						onclick={promptInstall}
						class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10b981]/15 border border-[#10b981]/30 text-[#34d399] hover:bg-[#10b981] hover:text-[#030605] text-xs font-medium transition-all cursor-pointer"
						title="Instalar aplicación"
					>
						<Download class="w-3.5 h-3.5" />
						<span class="hidden sm:inline">Instalar</span>
					</button>
				{/if}

				{#if currentUser}
					<div class="flex items-center gap-2">
						<span class="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.06] text-xs text-[#9ca3af]">
							<UserIcon class="w-3 h-3 text-[#10b981]" />
							<span class="max-w-[150px] truncate">{currentUser.email}</span>
						</span>

						<button
							type="button"
							onclick={handleLogout}
							class="p-2 rounded-full text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-all cursor-pointer"
							title="Cerrar sesión"
							aria-label="Cerrar sesión"
						>
							<LogOut class="w-4 h-4" />
						</button>
					</div>
				{:else if auth.isDemo}
					<div class="flex items-center gap-2">
						<span class="px-2.5 py-1 rounded-full bg-[#f59e0b]/10 text-[#f59e0b] text-[11px] font-medium">Demo</span>
						<button
							type="button"
							onclick={handleLogout}
							class="p-2 rounded-full text-[#64748b] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-all cursor-pointer"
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
	<main class="flex-1 max-w-[1520px] w-full mx-auto px-3 sm:px-6 lg:px-10 py-5 sm:py-7 pb-24 lg:pb-10">
		{#if isOffline}
			<div class="mb-4 px-3.5 py-2 rounded-full bg-[#f59e0b]/10 border border-[#f59e0b]/25 text-[#fbbf24] text-xs flex items-center justify-center gap-2">
				<WifiOff class="w-3.5 h-3.5 flex-shrink-0" />
				<span>Sin conexión — los cambios en la nube podrían no sincronizarse hasta recuperar red</span>
			</div>
		{/if}

		{#if auth.loading}
			<div class="min-h-[50vh] flex flex-col items-center justify-center text-[#64748b] gap-3">
				<div class="w-7 h-7 rounded-full border-2 border-[#10b981]/20 border-t-[#10b981] animate-spin"></div>
				<p class="text-xs">Cargando tu espacio...</p>
			</div>
		{:else}
			{@render children()}
		{/if}
	</main>

	<!-- Dock flotante inferior único para móvil y tablet -->
	{#if currentUser || auth.isDemo || !data.isConfigured}
		{@const isDashboard = page.url.pathname === resolve('/') || page.url.pathname === resolve('/') + '/'}
		{@const isHistorial = page.url.pathname.includes('/historial')}
		<nav aria-label="Navegación móvil inferior" class="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 p-1.5 rounded-full bg-[#0a120e]/92 backdrop-blur-xl border border-white/[0.1] shadow-[0_10px_35px_rgba(0,0,0,0.8)] max-w-[calc(100vw-24px)]">
			<button
				type="button"
				onclick={() => navigateMobileSection('hoy')}
				class="flex items-center gap-1.5 py-2 px-3.5 sm:px-4 rounded-full text-xs font-medium transition-all cursor-pointer
					{isDashboard && ui.mobileSection === 'hoy'
						? 'bg-[#10b981] text-[#030605] font-semibold shadow-[0_0_15px_rgba(16,185,129,0.3)]'
						: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
			>
				<Clock class="w-4 h-4 flex-shrink-0" />
				<span>Hoy</span>
			</button>

			<button
				type="button"
				onclick={() => navigateMobileSection('notas')}
				class="flex items-center gap-1.5 py-2 px-3.5 sm:px-4 rounded-full text-xs font-medium transition-all cursor-pointer
					{isDashboard && ui.mobileSection === 'notas'
						? 'bg-[#10b981] text-[#030605] font-semibold shadow-[0_0_15px_rgba(16,185,129,0.3)]'
						: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
			>
				<StickyNote class="w-4 h-4 flex-shrink-0" />
				<span>Notas</span>
			</button>

			<button
				type="button"
				onclick={() => navigateMobileSection('diario')}
				class="flex items-center gap-1.5 py-2 px-3.5 sm:px-4 rounded-full text-xs font-medium transition-all cursor-pointer
					{isDashboard && ui.mobileSection === 'diario'
						? 'bg-[#10b981] text-[#030605] font-semibold shadow-[0_0_15px_rgba(16,185,129,0.3)]'
						: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
			>
				<BookOpen class="w-4 h-4 flex-shrink-0" />
				<span>Diario</span>
			</button>

			<a
				href={resolve('/historial')}
				class="flex items-center gap-1.5 py-2 px-3.5 sm:px-4 rounded-full text-xs font-medium transition-all
					{isHistorial
						? 'bg-[#10b981] text-[#030605] font-semibold shadow-[0_0_15px_rgba(16,185,129,0.3)]'
						: 'text-[#9ca3af] hover:text-[#f3f4f6]'}"
			>
				<Calendar class="w-4 h-4 flex-shrink-0" />
				<span>Calendario</span>
			</a>
		</nav>
	{/if}

	<ToastHost />
</div>
