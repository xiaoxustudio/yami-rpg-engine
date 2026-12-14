let spacePressed = false;

export function setSpacePressed(value: boolean): void {
	spacePressed = value;
}

/** 拖拽修饰键：空格或 Alt（原 `Event.prototype.dragKey` 访问器的等价函数）。 */
export function isDragKey(event: { altKey?: boolean } | null | undefined): boolean {
	return spacePressed || event?.altKey === true;
}

export function macRedoKey(e: KeyboardEvent): boolean {
	return process.platform === 'darwin' ? e.metaKey && e.shiftKey && e.code === 'KeyZ' : false;
}

export const ctrl =
	process.platform === 'darwin'
		? function (keyName: string): string {
				return '⌘+' + keyName;
			}
		: function (keyName: string): string {
				return 'Ctrl+' + keyName;
			};

export const isNumpadDelete = (event: KeyboardEvent): boolean =>
	event.code === 'NumpadDecimal' && event.key === 'Delete';

export function installNumpadDeleteAdapter(target: Window = window): () => void {
	const listener = (event: KeyboardEvent): void => {
		if (!isNumpadDelete(event)) return;
		const element = event.target as HTMLElement | null;
		const tag = element?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || element?.isContentEditable === true) {
			return;
		}
		event.stopImmediatePropagation();
		element?.dispatchEvent(
			new KeyboardEvent('keydown', {
				bubbles: true,
				cancelable: true,
				code: 'Delete',
				key: 'Delete',
				ctrlKey: event.ctrlKey,
				metaKey: event.metaKey,
				altKey: event.altKey,
				shiftKey: event.shiftKey,
				repeat: event.repeat
			})
		);
	};
	target.addEventListener('keydown', listener as EventListener, { capture: true });
	return () =>
		target.removeEventListener('keydown', listener as EventListener, { capture: true });
}
