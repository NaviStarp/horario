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
		<div class="glass-panel p-7 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.75)] transition-all">
			<div class="text-center mb-7">
				<div class="inline-flex p-3 rounded-2xl bg-[#10b981]/10 text-[#34d399] mb-3">
					<Lock class="w-5 h-5" />
				</div>
				<h1 class="text-xl font-bold tracking-tight text-[#f3f4f6]">
					Iniciar sesión
				</h1>
				<p class="text-xs text-[#64748b] mt-1">
					Accede a tu espacio diario
				</p>
			</div>

			{#if errorMessage}
				<div class="mb-5 p-3 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 flex items-start gap-2.5 text-xs text-[#ef4444]">
					<AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" />
					<span>{errorMessage}</span>
				</div>
			{/if}

			<form onsubmit={(e) => { e.preventDefault(); handleLogin(); }} class="space-y-4 text-xs">
				<div>
					<label for="email" class="block text-[#9ca3af] mb-1.5 font-medium">
						Correo electrónico
					</label>
					<div class="relative">
						<div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#64748b]">
							<Mail class="w-4 h-4" />
						</div>
						<input
							id="email"
							type="email"
							bind:value={email}
							required
							autocomplete="email"
							placeholder="tu@correo.com"
							class="w-full pl-10 pr-3.5 py-2.5 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] placeholder-[#64748b] focus:outline-none transition-all"
						/>
					</div>
				</div>

				<div>
					<label for="password" class="block text-[#9ca3af] mb-1.5 font-medium">
						Contraseña
					</label>
					<div class="relative">
						<div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#64748b]">
							<Key class="w-4 h-4" />
						</div>
						<input
							id="password"
							type="password"
							bind:value={password}
							required
							autocomplete="current-password"
							placeholder="••••••••••••"
							class="w-full pl-10 pr-3.5 py-2.5 bg-white/[0.03] border border-white/[0.08] focus:border-[#10b981] rounded-xl text-[#f3f4f6] placeholder-[#64748b] focus:outline-none transition-all"
						/>
					</div>
				</div>

				<button
					type="submit"
					disabled={isLoading}
					class="w-full mt-2 py-2.5 px-4 rounded-full font-semibold text-xs text-[#030605] bg-[#10b981] hover:bg-[#34d399] disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
				>
					{#if isLoading}
						<span class="w-3.5 h-3.5 border-2 border-[#030605]/30 border-t-[#030605] rounded-full animate-spin"></span>
						<span>Entrando...</span>
					{:else}
						<span>Entrar</span>
						<ArrowRight class="w-3.5 h-3.5" />
					{/if}
				</button>
			</form>
		</div>

		<div class="mt-4 text-center">
			<button
				type="button"
				onclick={handleDemoAccess}
				class="text-xs text-[#64748b] hover:text-[#34d399] transition-colors cursor-pointer"
			>
				Probar en modo local
			</button>
		</div>
	</div>
</div>
