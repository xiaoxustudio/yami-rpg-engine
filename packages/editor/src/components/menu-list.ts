import type { MenuItem, MenuOptions } from '@open-yami/ui-kit';

interface MenuManager {
	readonly state: string;
	popup(options: MenuOptions, items: MenuItem[]): void;
	close(): void;
}

let manager: MenuManager | null = null;
const pending: Array<[MenuOptions, MenuItem[]]> = [];

export function registerMenuManager(next: MenuManager | null): void {
	manager = next;
	if (!manager) return;
	while (pending.length > 0) {
		const entry = pending.shift()!;
		manager.popup(entry[0], entry[1]);
	}
}

export const Menu = {
	get state(): string {
		return manager?.state ?? 'closed';
	},
	popup(options: MenuOptions, items: MenuItem[]): void {
		if (manager) manager.popup(options, items);
		else pending.push([options, items]);
	},
	close(): void {
		manager?.close();
	}
};
