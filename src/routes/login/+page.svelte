<script lang="ts">
	import { supabase, isSupabaseConfigured } from '#lib/supabaseClient';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/auth.svelte';
	import { Lock, Mail, Key, AlertCircle, ArrowRight } from 'lucide-svelte';

	let email = $state('');
	let password = $state('');
	let isLoading = $state(false);
	let errorMessage = $state<string | null>(null);

	const configured = isSupabaseConfigured();

	async function handleLogin() {
		if (!email.trim() || !password) {
			errorMessage = 'Por favor completa todos los campos.';
			return;
		}

		isLoading = true;
		errorMessage = null;

		try {
			if (!configured) {
				localStorage.setItem('demo_user', 'true');
				document.cookie = 'demo_user=true; path=/; max-age=86400';
				auth.isDemo = true;
				auth.loading = false;
				goto(resolve('/'));
				return;
			}

			const { data, error } = await supabase.auth.signInWithPassword({
				email: email.trim(),
				password
			});

			if (error) {
				errorMessage = error.message === 'Invalid login credentials'
					? 'Correo o contraseña incorrectos. Verifica que el usuario haya sido creado en el panel de Supabase.'
					: error.message;
				return;
			}

			if (data?.session) {
				auth.session = data.session;
				auth.user = data.session.user;
				auth.loading = false;
				goto(resolve('/'));
			}
		} catch (err: any) {
			errorMessage = err?.message || 'Error al conectar con el servidor de autenticación.';
		} finally {
			isLoading = false;
		}
	}

	function handleDemoAccess() {
		localStorage.setItem('demo_user', 'true');
		document.cookie = 'demo_user=true; path=/; max-age=86400';
		auth.isDemo = true;
		auth.loading = false;
		goto(resolve('/'));
	}
</script>

<div class="min-h-[80vh] flex items-center justify-center p-4">
	<div class="w-full max-w-sm">
		<div class="blueprint-frame border-[var(--border-emerald)] bg-[var(--surface-card)]">
			<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--tl" aria-hidden="true"></span>
			<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--tr" aria-hidden="true"></span>
			<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--bl" aria-hidden="true"></span>
			<span class="grid-crosshair grid-crosshair--emerald grid-crosshair--br" aria-hidden="true"></span>

			<div class="cell-tech-grid cell-ambient-emerald p-7 sm:p-8">
				<div class="text-center mb-7">
					<div class="inline-flex p-2.5 rounded-[var(--radius-sm)] bg-[var(--primary-subtle)] border border-[var(--border-emerald)] text-[var(--text-technical)] mb-3">
						<Lock class="w-4 h-4" />
					</div>
					<span class="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-dim)] mb-1">
						ACCESO // HORARIO
					</span>
					<h1 class="text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
						Iniciar sesión
					</h1>
					<p class="text-xs text-[var(--text-muted)] mt-1">
						Accede a tu espacio diario
					</p>
				</div>

				{#if errorMessage}
					<div class="mb-5 p-3 rounded-[var(--radius-sm)] bg-[var(--danger-subtle)] border border-[var(--danger-border)] flex items-start gap-2.5 text-xs text-[var(--danger)]">
						<AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" />
						<span>{errorMessage}</span>
					</div>
				{/if}

				<form onsubmit={(e) => { e.preventDefault(); handleLogin(); }} class="space-y-4 text-xs">
					<div>
						<label for="email" class="block font-mono text-[11px] text-[var(--text-muted)] mb-1.5 font-medium">
							Correo electrónico
						</label>
						<div class="relative">
							<div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-dim)]">
								<Mail class="w-3.5 h-3.5" />
							</div>
							<input
								id="email"
								type="email"
								bind:value={email}
								required
								autocomplete="email"
								placeholder="tu@correo.com"
								class="input-blueprint w-full pl-9 pr-3.5 py-2 text-xs"
							/>
						</div>
					</div>

					<div>
						<label for="password" class="block font-mono text-[11px] text-[var(--text-muted)] mb-1.5 font-medium">
							Contraseña
						</label>
						<div class="relative">
							<div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-dim)]">
								<Key class="w-3.5 h-3.5" />
							</div>
							<input
								id="password"
								type="password"
								bind:value={password}
								required
								autocomplete="current-password"
								placeholder="••••••••••••"
								class="input-blueprint w-full pl-9 pr-3.5 py-2 text-xs"
							/>
						</div>
					</div>

					<button
						type="submit"
						disabled={isLoading}
						class="btn-cta w-full mt-2 py-2.5 px-4 text-xs disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
					>
						{#if isLoading}
							<span class="w-3.5 h-3.5 border-2 border-[var(--cta-fg)]/30 border-t-[var(--cta-fg)] rounded-full animate-spin"></span>
							<span>Entrando...</span>
						{:else}
							<span>Entrar</span>
							<ArrowRight class="w-3.5 h-3.5" />
						{/if}
					</button>
				</form>
			</div>
		</div>

		<div class="mt-4 text-center">
			<button
				type="button"
				onclick={handleDemoAccess}
				class="font-mono text-xs text-[var(--text-dim)] hover:text-[var(--text-technical)] transition-colors cursor-pointer"
			>
				Probar en modo local
			</button>
		</div>
	</div>
</div>
