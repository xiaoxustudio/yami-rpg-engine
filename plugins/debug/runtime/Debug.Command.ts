export default definePlugin({
	name: 'Debug',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as string,
			text: undefined as unknown as string,
			variable: undefined as unknown as any,
			actor: undefined as unknown as Actor | undefined,
			actorData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			actorAttr: undefined as unknown as string,
			skill: undefined as unknown as Skill | undefined,
			skillData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			skillAttr: undefined as unknown as string,
			state: undefined as unknown as State | undefined,
			stateData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			stateAttr: undefined as unknown as string,
			equipment: undefined as unknown as Equipment | undefined,
			equipmentData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			equipmentAttr: undefined as unknown as string,
			item: undefined as unknown as Item | undefined,
			itemData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			itemAttr: undefined as unknown as string,
			element: undefined as unknown as Element | undefined,
			elementData: undefined as unknown as 'instance' | 'attributes' | 'attribute',
			elementAttr: undefined as unknown as string,
			call(): void {
				if (!Stats.debug) {
					return;
				}
				// 打开开发者工具窗口
				if (this.operation.includes('output')) {
					(window as any).require('electron').ipcRenderer.send('open-devTools');
				}
				// 调试操作分支
				switch (this.operation) {
					case 'output-text':
						return console.log(this.text);
					case 'output-local':
						return console.log(CurrentEvent.attributes);
					case 'output-variable':
						return console.log(this.variable);
					case 'output-actor':
						return this.outputObjectData(this.actor, this.actorData, this.actorAttr);
					case 'output-skill':
						return this.outputObjectData(this.skill, this.skillData, this.skillAttr);
					case 'output-state':
						return this.outputObjectData(this.state, this.stateData, this.stateAttr);
					case 'output-equipment':
						return this.outputObjectData(
							this.equipment,
							this.equipmentData,
							this.equipmentAttr
						);
					case 'output-item':
						return this.outputObjectData(this.item, this.itemData, this.itemAttr);
					case 'output-element':
						return this.outputObjectData(
							this.element,
							this.elementData,
							this.elementAttr
						);
				}
			},
			outputObjectData(object: any, outputData: string, attrKey: string): void {
				switch (outputData) {
					case 'instance':
						return console.log(object);
					case 'attributes':
						return console.log(object?.attributes);
					case 'attribute':
						return console.log(object?.attributes?.[attrKey]);
				}
			}
		});
	}
});
