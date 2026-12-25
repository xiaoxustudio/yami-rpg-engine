type CreateTempPointLight = RuntimeScriptImplementation;

export default definePlugin({
	name: 'CreateTempPointLight',
	activate(ctx) {
		ctx.register('script', {
			mode: undefined as unknown as 'position' | 'actor',
			position: undefined as unknown as Point | undefined,
			actor: undefined as unknown as Actor | undefined,
			lightColor: undefined as unknown as string,
			lightRadius: undefined as unknown as number,
			intensity: undefined as unknown as number,
			direct: undefined as unknown as number,
			duration: undefined as unknown as number,
			fadein: undefined as unknown as number,
			fadeout: undefined as unknown as number,
			call(): void {
				if (!Scene.binding) return;
				let target: Point | undefined;
				switch (this.mode) {
					case 'position':
						target = this.position;
						break;
					case 'actor':
						target = this.actor;
						break;
				}
				if (target) {
					const light = new SceneLight();
					const lightColor = Color.parseIntArray(this.lightColor);
					light.x = target.x;
					light.y = target.y;
					light.red = (lightColor[0] * lightColor[3]) / 255;
					light.green = (lightColor[1] * lightColor[3]) / 255;
					light.blue = (lightColor[2] * lightColor[3]) / 255;
					light.range = this.lightRadius * 2;
					light.intensity = this.intensity;
					light.direct = this.direct;
					light.script.add(new LightScript(this));
					Scene.binding.light.append(light);
				}
			}
		});
	}
});

class LightScript implements Script<SceneLight> {
	light!: SceneLight;
	actor: Actor | undefined;
	elapsed: number = 0;
	duration: number = 0;
	fadein: number = 0;
	fadeout: number = 0;
	red: number = 0;
	green: number = 0;
	blue: number = 0;

	constructor(manager: CreateTempPointLight) {
		this.duration = manager.duration;
		this.fadein = manager.fadein;
		this.fadeout = manager.fadeout;
		if (manager.mode === 'actor') {
			this.actor = manager.actor;
		}
	}

	onScriptAdd(light: SceneLight): void {
		this.light = light;
		this.red = light.red;
		this.green = light.green;
		this.blue = light.blue;
	}

	update(deltaTime: number): void {
		this.elapsed += deltaTime;
		// 到期后从场景中移除光源
		if (this.elapsed >= this.duration) {
			const scene = Scene.binding!;
			Callback.push(() => {
				scene.light.remove(this.light);
			});
		}
		// 计算渐入颜色
		if (this.fadein !== 0) {
			if (this.elapsed < this.fadein) {
				const opacity = this.elapsed / this.fadein;
				this.light.red = this.red * opacity;
				this.light.green = this.green * opacity;
				this.light.blue = this.blue * opacity;
			}
		}
		// 计算渐出颜色
		if (this.fadeout !== 0) {
			const fadeStart = this.duration - this.fadeout;
			const elapsed = this.elapsed - fadeStart;
			if (elapsed > 0) {
				const time = elapsed / this.fadeout;
				const opacity = Math.max(1 - time, 0);
				this.light.red = this.red * opacity;
				this.light.green = this.green * opacity;
				this.light.blue = this.blue * opacity;
			}
		}
		// 同步光源到角色的位置
		if (this.actor) {
			this.light.x = this.actor.x;
			this.light.y = this.actor.y;
		}
	}
}
