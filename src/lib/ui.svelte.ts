export type MobileSection = 'hoy' | 'notas' | 'diario';
export type RightPanelTab = 'notas' | 'diario';

class UiState {
	mobileSection = $state<MobileSection>('hoy');
	rightTab = $state<RightPanelTab>('notas');

	setMobileSection(section: MobileSection) {
		this.mobileSection = section;
		if (section === 'notas' || section === 'diario') {
			this.rightTab = section;
		}
	}

	setRightTab(tab: RightPanelTab) {
		this.rightTab = tab;
	}
}

export const ui = new UiState();
