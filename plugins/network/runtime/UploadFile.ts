export default definePlugin({
	name: 'NetworkUploadFile',
	activate(ctx) {
		ctx.register('script', {
			url: '' as string,
			method: 'POST' as string,
			path: '' as string,
			field: 'file' as string,
			headers: [] as KeyValueParam[],
			callback: '' as string,
			rateCallback: '' as string,
			call(): boolean {
				const axios = (window as any).axios;
				const url = resolveValue(this.url);
				const path = String(resolveValue(this.path));
				const method = this.method || 'POST';
				const headers = {
					...translateEntries(this.headers),
					'Content-Type': 'multipart/form-data'
				};
				const fs = (window as any).require('fs');
				const buffer = fs.readFileSync(path);
				const fileName = path.split(/[\\/]/).pop() || 'file';
				const formData = new FormData();
				formData.append(this.field || 'file', new Blob([buffer]), fileName);
				axios({
					method,
					url,
					headers,
					data: formData,
					onUploadProgress: (progressEvent: any) => {
						triggerEvent(this.rateCallback, { '@event': progressEvent });
					}
				})
					.catch((error: any) => {
						triggerEvent(this.callback, { '@code': -1, '@response': error.message });
						throw error;
					})
					.then((response: any) => {
						if (!response) return;
						triggerEvent(this.callback, {
							'@code': response.status,
							'@response': response.data
						});
					});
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

