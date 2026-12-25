export default definePlugin({
	name: 'NetworkDownloadFile',
	activate(ctx) {
		ctx.register('script', {
			url: '' as string,
			method: 'GET' as string,
			headers: [] as KeyValueParam[],
			data: [] as KeyValueParam[],
			callback: '' as string,
			rateCallback: '' as string,
			isBackground: false as boolean,
			isBackgroundPath: '' as string,
			call(): boolean {
				const axios = (window as any).axios;
				const url = resolveValue(this.url);
				const method = this.method || 'GET';
				const headers = translateEntries(this.headers);
				const data = translateEntries(this.data);
				const path = resolveValue(this.isBackgroundPath);
				const source = axios.CancelToken.source();
				axios({
					method,
					url,
					headers,
					...(method.toUpperCase() === 'GET' ? { params: data } : { data }),
					cancelToken: source.token,
					responseType: 'blob',
					onDownloadProgress: (progressEvent: any) => {
						triggerEvent(this.rateCallback, { '@event': progressEvent });
					}
				})
					.catch((error: any) => {
						triggerEvent(this.callback, { '@code': -1, '@response': error.message });
						throw error;
					})
					.then((response: any) => {
						if (!response) return;
						const download = (fileName = `file_${Date.now()}`) => {
							const blobUrl = URL.createObjectURL(response.data);
							const link = document.createElement('a');
							link.href = blobUrl;
							link.download = fileName;
							link.click();
							URL.revokeObjectURL(blobUrl);
						};
						if (this.isBackground) {
							if (Stats.shell === 'electron') {
								response.data.arrayBuffer().then((buffer: ArrayBuffer) => {
									const fs = (window as any).require('fs');
									fs.writeFileSync(path, (window as any).Buffer.from(buffer));
								});
							} else {
								console.warn('Background download is not supported in this environment');
							}
						}
						triggerEvent(this.callback, {
							'@code': response.status,
							'@response': response.data.arrayBuffer(),
							'@download': download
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

