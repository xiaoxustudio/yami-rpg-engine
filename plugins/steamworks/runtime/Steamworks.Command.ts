export default definePlugin({
	name: 'SteamworksAPI',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as string,
			achievementName: undefined as unknown as string,
			appId: undefined as unknown as number,
			queryResult: undefined as unknown as VariableSetter | undefined,
			call(): void {
				switch (this.operation) {
					case 'activate-achievement':
						return PluginManager.Steamworks?.achievement?.activate(
							this.achievementName
						);
					case 'clear-achievement':
						return PluginManager.Steamworks?.achievement?.clear(this.achievementName);
					case 'is-achievement-activated':
						return this.queryResult?.set(
							PluginManager.Steamworks?.achievement?.isActivated(
								this.achievementName
							) ?? false
						);
					case 'is-app-installed':
						return this.queryResult?.set(
							PluginManager.Steamworks?.apps?.isAppInstalled(this.appId) ?? false
						);
					case 'is-dlc-installed':
						return this.queryResult?.set(
							PluginManager.Steamworks?.apps?.isDlcInstalled(this.appId) ?? false
						);
				}
			}
		});
	}
});
