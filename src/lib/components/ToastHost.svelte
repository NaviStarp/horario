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
				class="pointer-events-auto animate-toast-in flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl backdrop-blur-xl shadow-[0_12px_32px_rgba(0,0,0,0.75)] border text-xs
					{item.variant === 'error'
						? 'bg-[#170909]/95 border-[#ef4444]/40 text-[#fecaca]'
						: 'bg-[#0a140f]/95 border-[#10b981]/30 text-[#f3f4f6]'}"
			>
				<div class="flex items-center gap-2.5 min-w-0">
					{#if item.variant === 'error'}
						<AlertCircle class="w-4 h-4 text-[#ef4444] flex-shrink-0" />
					{:else}
						<CheckCircle2 class="w-4 h-4 text-[#10b981] flex-shrink-0" />
					{/if}
					<span class="truncate font-medium">{item.message}</span>
				</div>

				<div class="flex items-center gap-1.5 flex-shrink-0">
					{#if item.actionLabel}
						<button
							type="button"
							onclick={() => toast.undo(item.id)}
							class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10b981]/15 hover:bg-[#10b981] text-[#34d399] hover:text-[#030605] font-semibold transition-colors cursor-pointer"
						>
							<RotateCcw class="w-3 h-3" />
							<span>{item.actionLabel}</span>
						</button>
					{/if}

					<button
						type="button"
						onclick={() => toast.dismiss(item.id)}
						class="p-1 rounded-full text-[#64748b] hover:text-[#f3f4f6] hover:bg-white/[0.06] transition-colors cursor-pointer"
						aria-label="Cerrar aviso"
					>
						<X class="w-3.5 h-3.5" />
					</button>
				</div>
			</div>
		{/each}
	</div>
{/if}
