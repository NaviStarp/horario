export type MobileSection = 'hoy' | 'notas' | 'diario';
export type RightPanelTab = 'notas' | 'diario';
export type ScheduleFilter = 'auto' | 'weekdays' | 'weekend' | 'all';

const PREFS_STORAGE_KEY = 'horario_ui_prefs_v1';

class UiState {
	mobileSection = $state<MobileSection>('hoy');
	rightTab = $state<RightPanelTab>('notas');
	hideCompleted = $state<boolean>(false);
	scheduleFilter = $state<ScheduleFilter>('auto');
	highlightedBlockId = $state<string | null>(null);
	private highlightTimer: ReturnType<typeof setTimeout> | null = null;

	hydrateFromStorage() {
		if (typeof localStorage === 'undefined') return;
		try {
			const raw = localStorage.getItem(PREFS_STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (parsed.rightTab === 'notas' || parsed.rightTab === 'diario') {
				this.rightTab = parsed.rightTab;
			}
			if (typeof parsed.hideCompleted === 'boolean') {
				this.hideCompleted = parsed.hideCompleted;
			}
			if (
				parsed.scheduleFilter === 'auto' ||
				parsed.scheduleFilter === 'weekdays' ||
				parsed.scheduleFilter === 'weekend' ||
				parsed.scheduleFilter === 'all'
			) {
				this.scheduleFilter = parsed.scheduleFilter;
			}
		} catch {
			// Ignorar preferencias corruptas en almacenamiento local
		}
	}

	private savePrefs() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(
				PREFS_STORAGE_KEY,
				JSON.stringify({
					rightTab: this.rightTab,
					hideCompleted: this.hideCompleted,
					scheduleFilter: this.scheduleFilter
				})
			);
		} catch {
			// Ignorar errores de cuota en modo privado
		}
	}

	setMobileSection(section: MobileSection) {
		this.mobileSection = section;
		if (section === 'notas' || section === 'diario') {
			this.setRightTab(section);
		}
	}

	setRightTab(tab: RightPanelTab) {
		this.rightTab = tab;
		this.savePrefs();
	}

	setHideCompleted(val: boolean) {
		this.hideCompleted = val;
		this.savePrefs();
	}

	setScheduleFilter(filter: ScheduleFilter) {
		this.scheduleFilter = filter;
		this.savePrefs();
	}

	jumpToBlock(blockId: string) {
		if (typeof document === 'undefined') return;

		const scrollAndFlash = () => {
			const el = document.getElementById(`schedule-block-${blockId}`);
			if (!el) return;
			el.scrollIntoView({ behavior: 'smooth', block: 'center' });
			this.highlightedBlockId = blockId;
			if (this.highlightTimer) clearTimeout(this.highlightTimer);
			this.highlightTimer = setTimeout(() => {
				if (this.highlightedBlockId === blockId) {
					this.highlightedBlockId = null;
				}
			}, 1600);
		};

		const existing = document.getElementById(`schedule-block-${blockId}`);
		if (!existing && this.hideCompleted) {
			this.setHideCompleted(false);
			setTimeout(scrollAndFlash, 50);
			return;
		}
		scrollAndFlash();
	}
}

export const ui = new UiState();
