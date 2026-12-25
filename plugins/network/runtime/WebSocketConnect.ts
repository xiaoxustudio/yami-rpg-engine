export default definePlugin({
	name: 'NetworkWebSocketConnect',
	activate(ctx) {
		ctx.register('script', {
			url: '' as string,
			id: '' as string,
			protocols: '' as string,
			onOpen: '' as string,
			onMessage: '' as string,
			onError: '' as string,
			onClose: '' as string,
			call(): boolean {
				const manager: Record<string, WebSocket> =
					(window as any).__networkWebSockets || ((window as any).__networkWebSockets = {});
				const rawUrl = String(resolveValue(this.url));
				const url = rawUrl.match(/^wss?:\/\//)
					? rawUrl
					: rawUrl.startsWith('s+')
						? 'wss://' + rawUrl.slice(2)
						: 'ws://' + rawUrl;
				const id = String(resolveValue(this.id));
				const protocols = this.protocols
					? this.protocols.split(',').map((item) => item.trim())
					: undefined;
				if (manager[id]) manager[id].close();
				const ws = protocols ? new WebSocket(url, protocols) : new WebSocket(url);
				manager[id] = ws;
				const bind = (callback: string, eventName: string) => {
					if (!callback) return;
					const listener = (event: Event) => {
						triggerEvent(callback, { '@event': event });
					};
					if (eventName === 'message') ws.onmessage = listener as (event: MessageEvent) => void;
					else if (eventName === 'open') ws.onopen = listener;
					else if (eventName === 'error') ws.onerror = listener;
					else {
						ws.onclose = (event: CloseEvent) => {
							delete manager[id];
							triggerEvent(callback, { '@event': event });
						};
					}
				};
				bind(this.onOpen, 'open');
				bind(this.onMessage, 'message');
				bind(this.onError, 'error');
				bind(this.onClose, 'close');
				return true;
			}
		});
	}
});

interface KeyValueParam {
	key: unknown;
	value: unknown;
}

function resolveValue(value: unknown): any {
	return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value == null
		? value
		: Command.compileVariable(value as any, Attribute.GET)();
}

function translateEntries(entries: unknown): Record<string, any> {
	const result: Record<string, any> = {};
	if (!Array.isArray(entries)) return result;
	for (const item of entries as KeyValueParam[]) {
		if (!item || typeof item !== 'object') continue;
		const key = resolveValue(item.key);
		if (key === '' || key === undefined || key === null) continue;
		result[String(key)] = resolveValue(item.value);
	}
	return result;
}

function triggerEvent(guid: string, attributes: Record<string, unknown>): void {
	if (!guid) return;
	const command = EventManager.guidMap[guid];
	if (!command) return;
	const event = new EventHandler(command);
	for (const [key, value] of Object.entries(attributes)) {
		Attribute.SET(event.attributes, key as any, value as any);
	}
	EventHandler.call(event);
}

