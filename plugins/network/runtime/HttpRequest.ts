export default definePlugin({
	name: 'NetworkHttpRequest',
	activate(ctx) {
		ctx.register('script', {
			url: '' as string,
			method: 'GET' as string,
			headers: [] as KeyValueParam[],
			data: [] as KeyValueParam[],
			callback: '' as string,
			timeout: 0 as number,
			responseType: 'json' as string,
			withCredentials: false as boolean,
			authUser: '' as string,
			authPass: '' as string,
			call(): boolean {
				const axios = (window as any).axios;
				const url = resolveValue(this.url);
				const method = this.method || 'GET';
				const headers = translateEntries(this.headers);
				const data = translateEntries(this.data);
				const timeout = typeof this.timeout === 'number' && this.timeout > 0 ? this.timeout : undefined;
				const auth =
					this.authUser || this.authPass
						? { username: this.authUser, password: this.authPass }
						: undefined;
				axios({
					method,
					url,
					headers,
					timeout,
					responseType: this.responseType as any,
					withCredentials: this.withCredentials,
					auth,
					...(method.toUpperCase() === 'GET' ? { params: data } : { data })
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

