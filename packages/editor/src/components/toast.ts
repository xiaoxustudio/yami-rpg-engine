export interface ToastManager {
	show(message: string, type?: string, duration?: number): unknown;
	dismiss(id: number | null | undefined): void;
}

let manager: ToastManager | null = null;
const pending: Array<[string, string?, number?]> = [];

export function registerToastManager(next: ToastManager | null): void {
	manager = next;
	if (!manager) return;
	while (pending.length > 0) {
		const entry = pending.shift()!;
		manager.show(entry[0], entry[1], entry[2]);
	}
}

export const Toast = {
	show(message: string, type?: string, duration?: number): void {
		if (manager) {
			manager.show(message, type ?? 'info', duration ?? 4000);
			return;
		}
		pending.push([message, type ?? 'info', duration ?? 4000]);
	},
	dismiss(id: number | null | undefined): void {
		manager?.dismiss(id);
	},
	error(message: string): void {
		this.show(message, 'error');
	},
	info(message: string): void {
		this.show(message, 'info');
	},
	success(message: string): void {
		this.show(message, 'success');
	}
};

window.addEventListener('yami:error', ((
	event: Event & { detail: { message?: string } | string }
) => {
	const detail = event.detail;
	if (typeof detail === 'string') {
		Toast.error(detail);
	} else {
		// oxlint-disable-next-line no-base-to-string
		Toast.error(detail.message || String(detail));
	}
}) as EventListener);
