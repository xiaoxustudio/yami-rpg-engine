export default definePlugin({
	name: 'Steamworks',
	activate(ctx) {
		ctx.register('script', {
			appId: undefined as unknown as number,
			verify: undefined as unknown as boolean,
			onStart(): void {
				if ((window as any).process) {
					try {
						const steamworks = (window as any).require(this.getSteamworksPath());
						const client = steamworks.init(this.appId);
						Object.setPrototypeOf(this, client);
					} catch (error) {
						if (Stats.debug) {
							console.error(error);
						} else if (this.verify) {
							window.close();
						}
					}
				}
			},
			getSteamworksPath(): string {
				if (Stats.debug) {
					let match;
					const regexp = /^--app-path=(.+)$/;
					for (const arg of (window as any).process.argv) {
						if ((match = arg.match(regexp))) {
							return (window as any).require('path').resolve(
								match[1],
								'node_modules',
								'steamworks.js'
							);
						}
					}
				}
				return 'steamworks.js';
			}
		});
	}
});
