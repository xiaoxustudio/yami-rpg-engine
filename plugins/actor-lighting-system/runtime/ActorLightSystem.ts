export default definePlugin({
	name: 'ActorLightSystem',
	activate(ctx) {
		ctx.register('script', {
			lightColor: undefined as unknown as string,
			lightColorAttr: undefined as unknown as string,
			lightRadiusAttr: undefined as unknown as string,
			intensity: undefined as unknown as number,
			lightColorArray: undefined as unknown as Float64Array,
			colorMap: {} as HashMap<Float64Array>,
			onStart(): void {
				// 设置点光源参数：[红, 绿, 蓝, 强度]
				const lightColor = Color.parseFloatArray(this.lightColor);
				lightColor[0] *= lightColor[3];
				lightColor[1] *= lightColor[3];
				lightColor[2] *= lightColor[3];
				lightColor[3] = this.intensity;
				this.lightColorArray = lightColor;

				Scene.on('load', (scene) => {
					const index = scene.renderers.indexOf(scene.light);
					if (index !== -1) {
						scene.renderers.splice(index + 1, 0, this);
					}
				});
			},
			render(): void {
				const gl = GL;
				const scene = Scene.binding!;
				const vertices = gl.arrays[0].float32;
				const tw = scene.tileWidth;
				const th = scene.tileHeight;
				const sl = Camera.lightLeft;
				const st = Camera.lightTop;
				const sr = Camera.lightRight;
				const sb = Camera.lightBottom;
				const ll = sl / tw;
				const lt = st / th;
				const lr = sr / tw;
				const lb = sb / th;
				const vs = tw / th;
				let vi = 0;
				const colorMap = this.colorMap;
				const radiusKey = this.lightRadiusAttr;
				const colorKey = this.lightColorAttr;
				const defLightColor = this.lightColorArray;
				const actors = Scene.visibleActors;
				const count = actors.count;
				for (let i = 0; i < count; i++) {
					const actor = actors[i]!;
					const radius = actor.attributes[radiusKey];
					if (typeof radius !== 'number') continue;
					const { x, y } = actor;
					const px = x < ll ? ll : x > lr ? lr : x;
					const py = y < lt ? lt : y > lb ? lb : y;
					if ((px - x) ** 2 + ((py - y) * vs) ** 2 < radius ** 2) {
						let lightColor: Float64Array | undefined = defLightColor;
						const colorTag = actor.attributes[colorKey];
						// 如果角色指定了自定义光源颜色
						if (typeof colorTag === 'string') {
							lightColor = colorMap[colorTag];
							// 初始化角色光源颜色
							if (lightColor === undefined) {
								try {
									lightColor = Color.parseFloatArrayTag(colorTag);
									lightColor[0] *= lightColor[3];
									lightColor[1] *= lightColor[3];
									lightColor[2] *= lightColor[3];
									lightColor[3] = defLightColor[3];
								} catch (error) {
									lightColor = defLightColor;
								}
								colorMap[colorTag] = lightColor;
							}
						}
						const [red, green, blue, intensity] = lightColor;
						const dl = x - radius;
						const dt = y - radius;
						const dr = x + radius;
						const db = y + radius;
						vertices[vi] = dl;
						vertices[vi + 1] = dt;
						vertices[vi + 2] = 0;
						vertices[vi + 3] = 0;
						vertices[vi + 4] = red;
						vertices[vi + 5] = green;
						vertices[vi + 6] = blue;
						vertices[vi + 7] = intensity;
						vertices[vi + 8] = dl;
						vertices[vi + 9] = db;
						vertices[vi + 10] = 0;
						vertices[vi + 11] = 1;
						vertices[vi + 12] = red;
						vertices[vi + 13] = green;
						vertices[vi + 14] = blue;
						vertices[vi + 15] = intensity;
						vertices[vi + 16] = dr;
						vertices[vi + 17] = db;
						vertices[vi + 18] = 1;
						vertices[vi + 19] = 1;
						vertices[vi + 20] = red;
						vertices[vi + 21] = green;
						vertices[vi + 22] = blue;
						vertices[vi + 23] = intensity;
						vertices[vi + 24] = dr;
						vertices[vi + 25] = dt;
						vertices[vi + 26] = 1;
						vertices[vi + 27] = 0;
						vertices[vi + 28] = red;
						vertices[vi + 29] = green;
						vertices[vi + 30] = blue;
						vertices[vi + 31] = intensity;
						vi += 32;
					}
				}

				// 绘制光源
				if (vi !== 0) {
					// 获取光照纹理裁剪区域
					const cx = gl.reflectedLightMap.clipX;
					const cy = gl.reflectedLightMap.clipY;
					const cw = gl.reflectedLightMap.clipWidth;
					const ch = gl.reflectedLightMap.clipHeight;
					const projMatrix = Matrix.instance
						.project(gl.flip, sr - sl, sb - st)
						.translate(-sl, -st)
						.scale(tw, th);
					gl.blend = 'screen';
					const program = gl.lightProgram.use();
					// 绑定光照纹理FBO
					gl.bindFBO(gl.reflectedLightMap.fbo);
					gl.setViewport(cx, cy, cw, ch);
					gl.bindVertexArray(program.vao);
					gl.uniformMatrix3fv(program.u_Matrix, false, projMatrix);
					gl.uniform1i(program.u_LightMode, 0);
					gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW, 0, vi);
					gl.drawElements(gl.TRIANGLES, (vi / 32) * 6, gl.UNSIGNED_INT, 0);
					// 重置视口并解除FBO绑定
					gl.resetViewport();
					gl.unbindFBO();
				}
			}
		});
	}
});
