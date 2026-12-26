export default definePlugin({
	name: 'SwitchWindowDisplay',
	activate(ctx) {
		ctx.register('script', {
			display: undefined as unknown as 'windowed' | 'maximized' | 'fullscreen',
			call(): void {
				if ((window as any).process) {
					Data.config.window.display = this.display;
					const path = Loader.route('Data/config.json');
					const json = JSON.stringify(Data.config, null, 2);
					Data.writeFile(path, json);
					(window as any).require('electron').ipcRenderer.send('set-display-mode', this.display);
				}
			}
		});
	}
});
