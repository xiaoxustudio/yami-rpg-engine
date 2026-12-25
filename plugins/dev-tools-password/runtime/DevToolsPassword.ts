export default definePlugin({
	name: 'DevTools',
	activate(ctx) {
		ctx.register('script', {
			codes: undefined as unknown as string,
			onStart(): void {
				const chars = this.codes.split('');
				for (let i = 0; i < chars.length; i++) {
					chars[i] = chars[i].trim().toLowerCase();
				}
				let index = 0;
				window.on('keydown', (event) => {
					if (document.activeElement !== document.body) {
						index = 0;
					} else {
						switch (event.key) {
							case chars[index]:
								if (++index === chars.length) {
									index = 0;
									(window as any).require('electron').ipcRenderer.send('open-devTools');
								}
								break;
							case chars[0]:
								index = 1;
								break;
							default:
								index = 0;
								break;
						}
					}
				});
			}
		});
	}
});
