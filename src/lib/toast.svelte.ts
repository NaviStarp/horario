export type ToastVariant = 'info' | 'error' | 'undo';

export type ToastItem = {
	id: string;
	message: string;
	variant: ToastVariant;
	actionLabel?: string;
};

class ToastStore {
	items = $state<ToastItem[]>([]);
	private pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
	private pendingCommits = new Map<string, () => Promise<void> | void>();
	private pendingUndos = new Map<string, () => void>();
	private seq = 0;

	private nextId(): string {
		this.seq += 1;
		return `toast-${Date.now()}-${this.seq}`;
	}

	private removeItem(id: string) {
		this.items = this.items.filter((t) => t.id !== id);
	}

	private clearTimer(id: string) {
		const timer = this.pendingTimers.get(id);
		if (timer) {
			clearTimeout(timer);
			this.pendingTimers.delete(id);
		}
	}

	private enforceMaxToasts() {
		while (this.items.length >= 3) {
			const oldest = this.items[0];
			if (!oldest) break;
			this.commit(oldest.id);
		}
	}

	private commit(id: string) {
		this.clearTimer(id);
		const onCommit = this.pendingCommits.get(id);
		this.pendingCommits.delete(id);
		this.pendingUndos.delete(id);
		this.removeItem(id);

		if (onCommit) {
			Promise.resolve(onCommit()).catch((err) => {
				console.error('Error al confirmar acción diferida:', err);
			});
		}
	}

	showUndo(options: {
		message: string;
		onUndo: () => void;
		onCommit: () => Promise<void> | void;
		durationMs?: number;
		actionLabel?: string;
	}): string {
		const {
			message,
			onUndo,
			onCommit,
			durationMs = 5000,
			actionLabel = 'Deshacer'
		} = options;

		this.enforceMaxToasts();

		const id = this.nextId();
		this.pendingCommits.set(id, onCommit);
		this.pendingUndos.set(id, onUndo);
		this.items = [...this.items, { id, message, variant: 'undo', actionLabel }];

		const timer = setTimeout(() => {
			this.commit(id);
		}, durationMs);
		this.pendingTimers.set(id, timer);

		return id;
	}

	undo(id: string) {
		this.clearTimer(id);
		this.pendingCommits.delete(id);
		const onUndo = this.pendingUndos.get(id);
		this.pendingUndos.delete(id);
		this.removeItem(id);

		if (onUndo) {
			onUndo();
		}
	}

	dismiss(id: string) {
		if (this.pendingCommits.has(id)) {
			this.commit(id);
			return;
		}
		this.clearTimer(id);
		this.pendingUndos.delete(id);
		this.removeItem(id);
	}

	flushPendingCommits() {
		const ids = Array.from(this.pendingCommits.keys());
		for (const id of ids) {
			this.clearTimer(id);
			const onCommit = this.pendingCommits.get(id);
			this.pendingCommits.delete(id);
			this.pendingUndos.delete(id);
			if (onCommit) {
				try {
					void onCommit();
				} catch (err) {
					console.error('Error en flush pendiente:', err);
				}
			}
		}
		this.items = [];
	}

	error(message: string, durationMs = 5000): string {
		this.enforceMaxToasts();
		const id = this.nextId();
		this.items = [...this.items, { id, message, variant: 'error' }];

		const timer = setTimeout(() => {
			this.dismiss(id);
		}, durationMs);
		this.pendingTimers.set(id, timer);
		return id;
	}

	info(message: string, durationMs = 3500): string {
		this.enforceMaxToasts();
		const id = this.nextId();
		this.items = [...this.items, { id, message, variant: 'info' }];

		const timer = setTimeout(() => {
			this.dismiss(id);
		}, durationMs);
		this.pendingTimers.set(id, timer);
		return id;
	}
}

export const toast = new ToastStore();
