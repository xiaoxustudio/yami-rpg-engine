export interface SettingsNavItem {
	id: string;
	label: string;
}

export interface SettingsNavGroup {
	id: string;
	label?: string;
	items: SettingsNavItem[];
}
