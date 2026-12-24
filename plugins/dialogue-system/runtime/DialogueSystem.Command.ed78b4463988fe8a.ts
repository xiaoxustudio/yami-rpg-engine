export default definePlugin({
	name: 'DialogueSystem',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as 'enable' | 'disable' | 'talk',
			position: undefined as unknown as Point | undefined,
			result: undefined as unknown as VariableSetter | undefined,
			call(): void {
				switch (this.operation) {
					case 'enable':
					case 'disable':
						PluginManager.DialogueSystem?.[this.operation]();
						break;
					case 'talk':
						if (this.position) {
							const { x, y } = this.position;
							if (typeof x === 'number' && typeof y === 'number') {
								const succeeded = !!PluginManager.DialogueSystem?.talk(x, y);
								this.result?.set(succeeded);
							}
						}
						break;
				}
			}
		});
	}
});
