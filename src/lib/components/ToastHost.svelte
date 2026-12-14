<script lang="ts">
	import { toast } from '#lib/toast.svelte';
	import { AlertCircle, CheckCircle2, RotateCcw, X } from 'lucide-svelte';
</script>

{#if toast.items.length > 0}
	<div
		aria-live="polite"
		class="fixed z-50 pointer-events-none bottom-20 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm lg:bottom-6 lg:right-6 flex flex-col gap-2"
	>
		{#each toast.items as item (item.id)}
			<div
				role={item.variant === 'error' ? 'alert' : 'status'}
				class="cad-corners pointer-events-auto animate-toast-in flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-lg)] bg-[var(--surface-card)] backdrop-blur-xl shadow-[var(--shadow-float)] border text-xs
					{item.variant === 'error'
						? 'border-[var(--danger-border)] text-[var(--danger)]'
						: 'border-[var(--border-emerald)] text-[var(--text-primary)]'}"
			>
				<div class="flex items-center gap-2.5 min-w-0">
					{#if item.variant === 'error'}
						<AlertCircle class="w-4 h-4 text-[var(--danger)] flex-shrink-0" />
					{:else}
						<CheckCircle2 class="w-4 h-4 text-[var(--primary)] flex-shrink-0" />
					{/if}
					<span class="truncate font-medium">{item.message}</span>
				</div>

				<div class="flex items-center gap-1.5 flex-shrink-0">
					{#if item.actionLabel}
						<button
							type="button"
							onclick={() => toast.undo(item.id)}
							class="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-xs)] font-mono bg-[var(--primary-subtle)] border border-[var(--border-emerald)] hover:bg-[var(--primary)] text-[var(--text-technical)] hover:text-[var(--primary-fg)] font-semibold transition-colors cursor-pointer"
						>
							<RotateCcw class="w-3 h-3" />
							<span>{item.actionLabel}</span>
						</button>
					{/if}

					<button
						type="button"
						onclick={() => toast.dismiss(item.id)}
						class="p-1 rounded-[var(--radius-xs)] text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-pill)] transition-colors cursor-pointer"
						aria-label="Cerrar aviso"
					>
						<X class="w-3.5 h-3.5" />
					</button>
				</div>
			</div>
		{/each}
	</div>
{/if}
