export default definePlugin({
	name: 'DialogueSystem',
	activate(ctx) {
		ctx.register('script', {
			state: undefined as unknown as 'enabled' | 'disabled',
			dialogueEvent: undefined as unknown as string,
			switchToPreventDialog: undefined as unknown as string,
			triggerDistance: undefined as unknown as number,
			triggerKey: undefined as unknown as string,
			selectionTop: undefined as unknown as number,
			selectionLeft: undefined as unknown as number,
			selectionRight: undefined as unknown as number,
			selectionBottom: undefined as unknown as number,
			outlineColor: undefined as unknown as string,
			enabled: true as boolean,
			actor: null as Actor | null,
			dialogTarget: null as Actor | null,
			suspendedEvent: null as EventHandler | null,
			transparentColorArray: new Float64Array(4) as Float64Array,
			outlineColorArray: undefined as unknown as Float64Array,
			offsets: [
				{ ox: 0, oy: 0 },
				{ ox: -1, oy: 0 },
				{ ox: 1, oy: 0 },
				{ ox: 0, oy: -1 },
				{ ox: 0, oy: 1 }
			],
			onStart(): void {
				// 设置初始状态
				switch (this.state) {
					case 'disabled':
						this.disable();
						break;
				}

				this.outlineColorArray = Color.parseFloatArray(this.outlineColor);
				// 如果描边颜色是不透明的，设为255
				// 因为着色器可能绘制出半透明轮廓线
				// 这么设置让图像轮廓变得完全不透明
				if (this.outlineColorArray[3] === 1) {
					this.outlineColorArray[3] = 255;
				}
				Scene.on('load', (scene) => scene.renderers.push(this));
				Scene.on('destroy', () => this.handleSuspendedEvent());
				Scene.on('keydown', (event: ScriptKeyboardEvent) => this.onKeyDown(event));
				Scene.on('mousemove', (event: ScriptMouseEvent) => this.onMouseMove(event));
			},
			handleSuspendedEvent(): void {
				if (this.suspendedEvent) {
					this.suspendedEvent = null;
					Scene.restoreInput();
				}
			},
			enable(): void {
				if (!this.enabled) {
					this.enabled = true;
					// @ts-ignore
					delete this.render;
					// @ts-ignore
					delete this.onKeyDown;
					// @ts-ignore
					delete this.onMouseMove;
				}
			},
			disable(): void {
				if (this.enabled) {
					this.enabled = false;
					this.actor = null;
					this.render = Function.empty;
					this.onKeyDown = Function.empty;
					this.onMouseMove = Function.empty;
				}
			},
			render(): void {
				const actor = this.actor;
				if (actor === null) return;
				if (actor.active === false || actor.animation === null) {
					this.actor = null;
					return;
				}
				const ox = Mouse.sceneX;
				const oy = Mouse.sceneY;
				const st = actor.y - this.selectionTop;
				const sl = actor.x - this.selectionLeft;
				const sr = actor.x + this.selectionRight;
				const sb = actor.y + this.selectionBottom;
				if (ox < sl || ox >= sr || oy < st || oy >= sb) {
					this.actor = null;
					return;
				}
				const gl = GL;
				const vertices = gl.arrays[0].float32;
				gl.enable(gl.DEPTH_TEST);
				const { animation } = actor;
				const { contexts } = animation;
				const { count } = contexts;
				for (const { ox, oy } of this.offsets) {
					let color;
					if (ox === 0 && oy === 0) {
						gl.depthFunc(gl.ALWAYS);
						color = this.transparentColorArray;
					} else {
						gl.depthFunc(gl.NOTEQUAL);
						color = this.outlineColorArray;
					}
					const projMatrix = gl.matrix
						.project(gl.flip, Camera.width, Camera.height)
						.translate(ox - Camera.scrollLeft, oy - Camera.scrollTop);
					for (let i = 0; i < count; i++) {
						const context = contexts[i]!;
						const { layer } = context;
						if (layer.class === 'sprite' && context.frame !== null) {
							const key = layer.sprite;
							const texture = animation.getTexture(key);
							if (texture) {
								const matrix = context.matrix;
								const frame = context.frame as AnimationSpriteFrame;
								const base = texture.base;
								const tw = base.width;
								const th = base.height;
								const sw = texture.width;
								const sh = texture.height;
								const sx = frame.spriteX * sw;
								const sy = frame.spriteY * sh;
								const L = -(sw * context.anchorX + context.pivotX);
								const T = -(sh * context.anchorY + context.pivotY);
								const R = L + sw;
								const B = T + sh;
								const a = matrix[0];
								const b = matrix[1];
								const c = matrix[3];
								const d = matrix[4];
								const e = matrix[6];
								const f = matrix[7];
								const x1 = a * L + c * T + e;
								const y1 = b * L + d * T + f;
								const x2 = a * L + c * B + e;
								const y2 = b * L + d * B + f;
								const x3 = a * R + c * B + e;
								const y3 = b * R + d * B + f;
								const x4 = a * R + c * T + e;
								const y4 = b * R + d * T + f;
								const sl = sx / tw;
								const st = sy / th;
								const sr = (sx + sw) / tw;
								const sb = (sy + sh) / th;
								vertices[0] = x1;
								vertices[1] = y1;
								vertices[2] = sl;
								vertices[3] = st;
								vertices[4] = x2;
								vertices[5] = y2;
								vertices[6] = sl;
								vertices[7] = sb;
								vertices[8] = x3;
								vertices[9] = y3;
								vertices[10] = sr;
								vertices[11] = sb;
								vertices[12] = x4;
								vertices[13] = y4;
								vertices[14] = sr;
								vertices[15] = st;
								const program = gl.imageProgram.use();
								gl.bindVertexArray(program.vao.a110);
								gl.vertexAttrib1f(program.a_Opacity, 1);
								gl.uniformMatrix3fv(program.u_Matrix, false, projMatrix);
								gl.uniform1i(program.u_LightMode, 0);
								gl.uniform1i(program.u_ColorMode, 1);
								gl.uniform4fv(program.u_Color, color);
								gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW, 0, 16);
								gl.bindTexture(gl.TEXTURE_2D, base.glTexture);
								gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
							}
						}
					}
				}
				gl.clear(gl.DEPTH_BUFFER_BIT);
				gl.disable(gl.DEPTH_TEST);
			},
			getActorByPosition(px: number, py: number): Actor | null {
				let target = null;
				let weight = Infinity;
				const st = py - this.selectionBottom;
				const sl = px - this.selectionRight;
				const sr = px + this.selectionLeft;
				const sb = py + this.selectionTop;
				const cells = Scene.actor.partition.get(sl, st, sr, sb);
				const count = cells.count;
				for (let i = 0; i < count; i++) {
					for (const actor of cells[i]!) {
						if (
							actor.visible &&
							actor.events[this.dialogueEvent] &&
							!actor.attributes[this.switchToPreventDialog] &&
							actor !== Party.player &&
							actor.active &&
							actor.animation
						) {
							const { x, y } = actor;
							if (x >= sl && x < sr && y >= st && y < sb) {
								const dist = Math.dist(px, py, x, y);
								if (target === null || dist < weight) {
									target = actor;
									weight = dist;
								}
							}
						}
					}
				}
				return target;
			},
			getActorByKeyboard(): Actor | null {
				let target = null;
				let weight = Infinity;
				if (Party.player?.active) {
					const px = Party.player.x;
					const py = Party.player.y;
					const r = this.triggerDistance;
					const cells = Scene.actor.partition.get(px - r, py - r, px + r, py + r);
					const count = cells.count;
					for (let i = 0; i < count; i++) {
						for (const actor of cells[i]!) {
							if (
								actor !== Party.player &&
								actor.visible &&
								actor.events[this.dialogueEvent] &&
								!actor.attributes[this.switchToPreventDialog] &&
								actor.active &&
								actor.animation
							) {
								const dist = Math.dist(px, py, actor.x, actor.y);
								if (dist <= r && (target === null || dist < weight)) {
									target = actor;
									weight = dist;
								}
							}
						}
					}
				}
				return target;
			},
			setActorAngle(actor: Actor): void {
				const distY = Party.player!.y - actor.y;
				const distX = Party.player!.x - actor.x;
				actor.setAngle(Math.atan2(distY, distX), '', 0);
			},
			talk(x: number, y: number): Actor | null {
				if (!this.enabled) return null;
				const actor = this.getActorByPosition(x, y);
				if (
					actor &&
					this.dialogTarget !== actor &&
					!actor.attributes[this.switchToPreventDialog] &&
					Party.player?.active
				) {
					this.dialogTarget = actor;
					Party.player.navigator.followCircle(
						actor,
						0,
						this.triggerDistance,
						0,
						0,
						true,
						true,
						true
					);
					Party.player.navigator.onFinish(() => {
						if (this.dialogTarget !== actor) return;
						this.dialogTarget = null;
						if (
							actor.active &&
							Math.dist(Party.player!.x, Party.player!.y, actor.x, actor.y) <=
								this.triggerDistance
						) {
							this.setActorAngle(actor);
							const event = actor.callEvent(this.dialogueEvent);
							if (event?.complete === false) {
								this.suspendedEvent = event;
								Scene.preventInput();
								event.onFinish(() => {
									this.handleSuspendedEvent();
								});
							}
						}
					});
				}
				return actor;
			},
			onKeyDown(event: ScriptKeyboardEvent): void {
				if (!Game.paused && event.keyName === this.triggerKey) {
					const actor = this.getActorByKeyboard();
					if (actor && !actor.attributes[this.switchToPreventDialog]) {
						this.setActorAngle(actor);
						actor.callEvent(this.dialogueEvent);
					}
				}
			},
			onMouseMove(event: ScriptMouseEvent): void {
				if (!Game.paused) {
					const x = Mouse.sceneX;
					const y = Mouse.sceneY;
					const actor = this.getActorByPosition(x, y);
					if (this.actor !== actor) {
						this.actor = actor;
					}
				}
			}
		});
	}
});
