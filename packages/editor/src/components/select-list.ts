import type { SelectTarget } from '@open-yami/ui-kit';

interface SelectListManager {
	open(target: SelectTarget): void;
	close(): void;
	read(): unknown;
	write(value: unknown): void;
	readonly target: SelectTarget | null;
}

let manager: SelectListManager | null = null;
let pendingTarget: SelectTarget | null = null;

export function registerSelectListManager(next: SelectListManager | null): void {
	manager = next;
	if (!manager || !pendingTarget) return;
	const target = pendingTarget;
	pendingTarget = null;
	manager.open(target);
}

export const Select = {
	get target(): HTMLElement | null {
		return manager?.target ?? null;
	},
	open(target: HTMLElement): void {
		const typed = target as SelectTarget;
		if (manager) manager.open(typed);
		else pendingTarget = typed;
	},
	close(): void {
		manager?.close();
	},
	read(): unknown {
		return manager?.read();
	},
	write(value: unknown): void {
		manager?.write(value);
	}
};
