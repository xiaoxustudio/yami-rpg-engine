export default definePlugin({
	name: 'DropItem',
	activate(ctx) {
		ctx.register('script', {
			actor: undefined as unknown as 'trigger' | 'local' | 'global',
			localActorKey: undefined as unknown as string,
			globalActorKey: undefined as unknown as string,
			type: undefined as unknown as 'item' | 'equipment',
			itemId: undefined as unknown as string,
			equipmentId: undefined as unknown as string,
			min: undefined as unknown as number,
			max: undefined as unknown as number,
			dropRate: undefined as unknown as number,
			call(): void {
				if (this.dropRate === 1 || Math.random() < this.dropRate) {
					let actor;
					switch (this.actor) {
						case 'trigger':
							actor = CurrentEvent.triggerActor;
							break;
						case 'local':
							actor = CurrentEvent.attributes[this.localActorKey];
							break;
						case 'global':
							actor = Variable.get(this.globalActorKey);
							break;
					}
					if (actor instanceof Actor) {
						let item;
						switch (this.type) {
							case 'item': {
								const data = Data.items[this.itemId];
								if (data) {
									item = new Item(data);
									item.quantity = Math.randomInt(this.min, this.max);
								}
								break;
							}
							case 'equipment': {
								const data = Data.equipments[this.equipmentId];
								if (data) {
									item = new Equipment(data);
								}
								break;
							}
						}
						if (item) {
							PluginManager.DropItem?.drop(actor, item);
						}
					}
				}
			}
		});
	}
});
