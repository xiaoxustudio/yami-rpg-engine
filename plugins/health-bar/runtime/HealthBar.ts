interface Sprite {
	width: number;
	height: number;
	offsetX: number;
	offsetY: number;
	right: number;
	top: number;
	bottom: number;
}

// 没有实现GL崩溃时纹理恢复功能
export default definePlugin({
	name: 'HealthBar',
	activate(ctx) {
		ctx.register('script', {
			state: undefined as unknown as 'enabled' | 'disabled',
			display: undefined as unknown as
				| 'always'
				| 'auto'
				| 'auto-except-for-player-team'
				| 'in-the-visible-range',
			duration: undefined as unknown as number,
			range: undefined as unknown as number,
			health: undefined as unknown as Attribute | undefined,
			maxHealth: undefined as unknown as Attribute | undefined,
			specialBarEnabled: undefined as unknown as boolean,
			specialAttr: undefined as unknown as Attribute | undefined,
			specialAttrValue: undefined as unknown as Enumeration | undefined,
			backgroundIdFriendly: undefined as unknown as string,
			foregroundIdFriendly: undefined as unknown as string,
			backgroundIdEnemy: undefined as unknown as string,
			foregroundIdEnemy: undefined as unknown as string,
			backgroundIdSpecial: undefined as unknown as string,
			foregroundIdSpecial: undefined as unknown as string,
			offsetY: undefined as unknown as number,
			scale: undefined as unknown as number,
			opacity: undefined as unknown as number,
			enabled: true as boolean,
			texture: undefined as unknown as Texture,
			sprites: new Array(6).fill(null) as Array<Sprite | null>,
			healthKey: undefined as unknown as string,
			maxHealthKey: undefined as unknown as string,
			isHidden: undefined as unknown as (actor: Actor) => boolean,
			switcher: undefined as unknown as (actor: Actor) => number,
			async onStart(): Promise<void> {
				// 设置初始状态
				switch (this.state) {
					case 'disabled':
						this.disable();
						break;
				}

				// 设置属性键
				this.healthKey = this.health?.key ?? '';
				this.maxHealthKey = this.maxHealth?.key ?? '';

				// 侦听事件
				Scene.on('load', (scene) => {
					scene.renderers.push(this);
				});

				// 创建精灵列表和纹理
				const sprites = this.sprites;
				const texture = new Texture();
				this.texture = texture;

				// 创建图像列表
				const images: Array<HTMLImageElement | Promise<any> | string> = [
					this.backgroundIdFriendly,
					this.foregroundIdFriendly,
					this.backgroundIdEnemy,
					this.foregroundIdEnemy,
					this.backgroundIdSpecial,
					this.foregroundIdSpecial
				];

				// 创建隐藏状态检查器
				const { duration } = this;
				switch (this.display) {
					case 'always':
						this.isHidden = () => false;
						break;
					case 'auto':
						this.isHidden = (actor) => {
							return Time.elapsed - actor.hitTimestamp > duration;
						};
						break;
					case 'auto-except-for-player-team':
						this.isHidden = (actor) => {
							if (actor.teamId === Party.player?.teamId) return false;
							return Time.elapsed - actor.hitTimestamp > duration;
						};
						break;
					case 'in-the-visible-range': {
						const rangeSquared = this.range ** 2;
						this.isHidden = (actor) => {
							return (
								(Camera.x - actor.x) ** 2 + (Camera.y - actor.y) ** 2 > rangeSquared
							);
						};
						break;
					}
				}

				// 创建精灵索引切换器
				const { specialBarEnabled, specialAttr, specialAttrValue } = this;
				if (specialBarEnabled && specialAttr && specialAttrValue) {
					const specialKey = specialAttr.key;
					const specialValue = specialAttrValue.value;
					// 创建完整版的切换器
					this.switcher = (actor: Actor) => {
						if (actor.attributes[specialKey] === specialValue) return 4;
						if (actor === Party.player || !Party.player) return 0;
						return (
							(Team.getRelationByIndexes(Party.player.teamIndex, actor.teamIndex) ^
								1) <<
							1
						);
					};
				} else {
					delete images[4];
					delete images[5];
					// 创建简化版的切换器
					this.switcher = (actor: Actor) => {
						if (actor === Party.player || !Party.player) return 0;
						return (
							(Team.getRelationByIndexes(Party.player.teamIndex, actor.teamIndex) ^
								1) <<
							1
						);
					};
				}

				// 加载图像
				const { length } = images;
				for (let i = 0; i < length; i++) {
					if (!images[i]) continue;
					images[i] = Loader.get({
						guid: images[i] as string,
						type: 'image'
					});
				}

				// 等待图像加载完毕
				for (let i = 0; i < length; i++) {
					images[i] = await images[i];
				}

				// 创建精灵对象并计算纹理大小
				let fullWidth = 0;
				let fullHeight = 0;
				for (let i = 0; i < length; i++) {
					const image = images[i] as HTMLImageElement;
					if (!image) continue;
					const width = image.naturalWidth;
					const height = image.naturalHeight;
					const sprite = {
						width: width,
						height: height,
						offsetX: -width >> 1,
						offsetY: -height >> 1,
						right: 0,
						top: 0,
						bottom: 0
					};
					sprites[i] = sprite;
					fullWidth = Math.max(fullWidth, width);
					fullHeight += height;
				}

				// 上传图像数据到纹理
				texture.resize(fullWidth, fullHeight);
				for (let i = 0, y = 0; i < length; i++) {
					const sprite = sprites[i];
					if (!sprite) continue;
					const { width, height } = sprite;
					GL.texSubImage2D(
						GL.TEXTURE_2D,
						0,
						0,
						y,
						width,
						height,
						GL.RGBA,
						GL.UNSIGNED_BYTE,
						images[i] as HTMLImageElement
					);
					sprite.right = width / fullWidth;
					sprite.top = y / fullHeight;
					sprite.bottom = (y += height) / fullHeight;
				}

				// 缩放参数
				const scale = this.scale;
				for (const sprite of sprites) {
					if (sprite) {
						sprite.width *= scale;
						sprite.height *= scale;
						sprite.offsetX *= scale;
						sprite.offsetY *= scale;
					}
				}
			},
			enable(): void {
				if (!this.enabled) {
					this.enabled = true;
					// @ts-ignore
					delete this.render;
				}
			},
			disable(): void {
				if (this.enabled) {
					this.enabled = false;
					this.render = Function.empty;
				}
			},
			switch(): void {
				switch (this.enabled) {
					case false:
						return this.enable();
					case true:
						return this.disable();
				}
			},
			render(): void {
				const gl = GL;
				const vertices = gl.arrays[0].float32;
				const { healthKey, maxHealthKey, sprites, offsetY, isHidden, switcher } = this;
				const { clamp } = Math;
				let vi = 0;

				// 计算可见角色的生命值条数据
				const convert = Scene.convert;
				const actors = Scene.visibleActors;
				const count = actors.count;
				for (let i = 0; i < count; i++) {
					const actor = actors[i]!;
					if (!actor.active || isHidden(actor)) {
						continue;
					}
					const attributes = actor.attributes;
					const health = attributes[healthKey];
					const maxHealth = attributes[maxHealthKey];
					if (typeof health !== 'number' || typeof maxHealth !== 'number') {
						continue;
					}
					const si = switcher(actor);
					const back = sprites[si];
					const fore = sprites[si + 1];
					const point = convert(actor);
					const animY = actor.animation?.offsetY ?? 0;
					const x = point.x;
					const y = point.y + offsetY + animY;
					if (back !== null) {
						const dl = x + back.offsetX;
						const dt = y + back.offsetY;
						const dr = dl + back.width;
						const db = dt + back.height;
						const sr = back.right;
						const st = back.top;
						const sb = back.bottom;
						vertices[vi] = dl;
						vertices[vi + 1] = dt;
						vertices[vi + 2] = 0;
						vertices[vi + 3] = st;
						vertices[vi + 4] = dl;
						vertices[vi + 5] = db;
						vertices[vi + 6] = 0;
						vertices[vi + 7] = sb;
						vertices[vi + 8] = dr;
						vertices[vi + 9] = db;
						vertices[vi + 10] = sr;
						vertices[vi + 11] = sb;
						vertices[vi + 12] = dr;
						vertices[vi + 13] = dt;
						vertices[vi + 14] = sr;
						vertices[vi + 15] = st;
						vi += 16;
					}
					if (fore !== null) {
						// 避免零除以零返回NaN
						const progress = health === 0 ? 0 : clamp(health / maxHealth, 0, 1);
						const dl = x + fore.offsetX;
						const dt = y + fore.offsetY;
						const dr = dl + fore.width * progress;
						const db = dt + fore.height;
						const sr = fore.right * progress;
						const st = fore.top;
						const sb = fore.bottom;
						vertices[vi] = dl;
						vertices[vi + 1] = dt;
						vertices[vi + 2] = 0;
						vertices[vi + 3] = st;
						vertices[vi + 4] = dl;
						vertices[vi + 5] = db;
						vertices[vi + 6] = 0;
						vertices[vi + 7] = sb;
						vertices[vi + 8] = dr;
						vertices[vi + 9] = db;
						vertices[vi + 10] = sr;
						vertices[vi + 11] = sb;
						vertices[vi + 12] = dr;
						vertices[vi + 13] = dt;
						vertices[vi + 14] = sr;
						vertices[vi + 15] = st;
						vi += 16;
					}
				}

				// 绘制图像
				if (vi !== 0) {
					gl.alpha = this.opacity;
					const program = gl.imageProgram.use();
					const matrix = Matrix.instance
						.project(gl.flip, Camera.width, Camera.height)
						.translate(-Camera.scrollLeft, -Camera.scrollTop);
					gl.bindVertexArray(program.vao.a110);
					gl.vertexAttrib1f(program.a_Opacity, 1);
					gl.uniformMatrix3fv(program.u_Matrix, false, matrix);
					gl.uniform1i(program.u_LightMode, 0);
					gl.uniform1i(program.u_ColorMode, 0);
					gl.uniform4f(program.u_Tint, 0, 0, 0, 0);
					gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW, 0, vi);
					gl.bindTexture(gl.TEXTURE_2D, this.texture.base.glTexture);
					gl.drawElements(gl.TRIANGLES, (vi / 16) * 6, gl.UNSIGNED_INT, 0);
				}
			}
		});
	}
});
