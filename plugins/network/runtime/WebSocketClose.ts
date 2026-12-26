export default definePlugin({
	name: 'NetworkWebSocketClose',
	activate(ctx) {
		ctx.register('script', {
			id: '' as string,
			code: 0 as number,
			reason: '' as string,
			call(): boolean {
				const manager: Record<string, WebSocket> = (window as any).__networkWebSockets || {};
				const id = String(resolveValue(this.id));
				const ws = manager[id];
				if (ws) {
					ws.close(
						typeof this.code === 'number' && this.code > 0 ? this.code : undefined,
						this.reason || undefined
					);
					delete manager[id];
				}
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

