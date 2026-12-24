declare global {
	interface SceneContext {
		[KEY]: FloatingList;
	}
}

interface FontSprite {
	width: number;
	height: number;
	fWidth: number;
	fWidthRatio: number;
	top: number;
	bottom: number;
	signed: boolean;
}

let StartXMean: number = 0;
let StartYMean: number = 0;
let StartXDev: number = 0;
let StartYDev: number = 0;
let TranslationXMean: number = 0;
let TranslationYMean: number = 0;
let TranslationXDev: number = 0;
let TranslationYDev: number = 0;
let StartScale: number = 0;
let TranslationScale: number = 0;
let StartOpacity: number = 0;
let TranslationOpacity: number = 0;
let XEasing: EasingMap;
let YEasing: EasingMap;
let ScaleEasing: EasingMap;
let OpacityEasing: EasingMap;
let Duration: number = 0;
const Fonts: Array<FontSprite | null> = new Array(6).fill(null);
const Numbers: Uint8Array = new Uint8Array(16);
const KEY: unique symbol = Symbol('FLOATINGS');
let FontTex: Texture;

// 浮动数字缓存
const Caches: Array<FloatingNumber> = [];
const CacheMax: number = 500;
let CacheCount: number = 0;

/** 获取浮动数字实例 */
const FetchFloatingNumber = (): FloatingNumber => {
	return CacheCount !== 0 ? Caches[--CacheCount] : new FloatingNumber();
};

/**
 * 回收浮动数字实例
 * @param instance 实例对象
 */
const RecycleFloatingNumber = (instance: FloatingNumber): void => {
	if (CacheCount < CacheMax) {
		Caches[CacheCount++] = instance;
	}
};

/**
 * 计算离散率
 * @param variance 离散度
 * @returns 随机离散值(-variance ~ + variance)
 */
const vary = (variance: number): number => {
	return variance === 0 ? 0 : variance * (Math.random() - Math.random());
};

// 伤害数字类
export default definePlugin({
	name: 'DamageNumber',
	activate(ctx) {
		ctx.register('script', {
			startXMean: undefined as unknown as number,
			startYMean: undefined as unknown as number,
			startXDev: undefined as unknown as number,
			startYDev: undefined as unknown as number,
			translationXMean: undefined as unknown as number,
			translationYMean: undefined as unknown as number,
			translationXDev: undefined as unknown as number,
			translationYDev: undefined as unknown as number,
			startScale: undefined as unknown as number,
			endScale: undefined as unknown as number,
			startOpacity: undefined as unknown as number,
			endOpacity: undefined as unknown as number,
			xEasingId: undefined as unknown as string,
			yEasingId: undefined as unknown as string,
			scaleEasingId: undefined as unknown as string,
			opacityEasingId: undefined as unknown as string,
			duration: undefined as unknown as number,
			numberImage0: undefined as unknown as string,
			numberImage1: undefined as unknown as string,
			numberImage2: undefined as unknown as string,
			numberImage3: undefined as unknown as string,
			numberImage4: undefined as unknown as string,
			numberImage5: undefined as unknown as string,
			async onStart(): Promise<void> {
				// 侦听事件
				Scene.on('load', (scene) => {
					const floatings = new FloatingList();
					scene.updaters.push(floatings);
					scene.renderers.push(floatings);
					scene[KEY] = floatings;
				});

				// 创建字体纹理
				FontTex = new Texture();

				// 创建图像列表
				const images: Array<string | Promise<any> | HTMLImageElement> = [
					this.numberImage0,
					this.numberImage1,
					this.numberImage2,
					this.numberImage3,
					this.numberImage4,
					this.numberImage5
				];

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
					const frames = 11;
					const sprite = {
						width: width,
						height: height,
						fWidth: Math.floor(width / frames),
						fWidthRatio: 0,
						top: 0,
						bottom: 0,
						signed: false
					};
					Fonts[i] = sprite;
					fullWidth = Math.max(fullWidth, width);
					fullHeight += height;
				}

				// 上传图像数据到纹理
				FontTex.resize(fullWidth, fullHeight);
				for (let i = 0, y = 0; i < length; i++) {
					const sprite = Fonts[i];
					if (!sprite) continue;
					const { fWidth, width, height } = sprite;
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
					sprite.fWidthRatio = fWidth / fullWidth;
					sprite.top = y / fullHeight;
					sprite.bottom = (y += height) / fullHeight;
				}

				// 等待上传完毕后读取像素检查符号(减少阻塞)
				for (let i = 0, y = 0; i < length; i++) {
					const sprite = Fonts[i];
					if (!sprite) continue;
					const { fWidth, height } = sprite;
					const { data } = FontTex.getImageData(10 * fWidth, y, fWidth, height)!;
					const { length } = data;
					for (let i = 3; i < length; i += 4) {
						if (data[i] !== 0) {
							sprite.signed = true;
							break;
						}
					}
					y += height;
				}

				// 设置参数到外部变量
				StartXMean = this.startXMean;
				StartYMean = this.startYMean;
				StartXDev = this.startXDev;
				StartYDev = this.startYDev;
				TranslationXMean = this.translationXMean;
				TranslationYMean = this.translationYMean;
				TranslationXDev = this.translationXDev;
				TranslationYDev = this.translationYDev;
				StartScale = this.startScale;
				TranslationScale = this.endScale - this.startScale;
				StartOpacity = this.startOpacity;
				TranslationOpacity = this.endOpacity - this.startOpacity;
				XEasing = Easing.get(this.xEasingId);
				YEasing = Easing.get(this.yEasingId);
				ScaleEasing = Easing.get(this.scaleEasingId);
				OpacityEasing = Easing.get(this.opacityEasingId);
				Duration = this.duration;
			},
			popup(actor: Actor, type: 0 | 1 | 2 | 3 | 4 | 5, value: number): void {
				if (Scene.binding === null) return;
				const { x, y } = Scene.convert(actor);
				if (
					x >= Camera.scrollLeft &&
					y >= Camera.scrollTop &&
					x < Camera.scrollRight &&
					y < Camera.scrollBottom &&
					Fonts[type] !== null
				) {
					Scene.binding[KEY].push(FetchFloatingNumber().set(x, y, Fonts[type]!, value));
				}
			}
		});
	}
});

// 漂浮文本列表类
class FloatingList extends Array {
	/**
	 * 更新浮动文本
	 * @param deltaTime 增量时间
	 */
	update(deltaTime: number): void {
		let i = this.length;
		while (--i >= 0) {
			const floatingNumber = this[i];
			if (floatingNumber.elapsed === Duration) {
				RecycleFloatingNumber(floatingNumber);
				this.splice(i, 1);
				continue;
			}
			floatingNumber.update(deltaTime);
		}
	}

	/** 渲染图像 */
	render(): void {
		if (this.length === 0) {
			return;
		}

		const gl = GL;
		const vertices = gl.arrays[0].float32;
		const sl = Camera.scrollLeft;
		const st = Camera.scrollTop;
		const sr = Camera.scrollRight;
		const sb = Camera.scrollBottom;
		const length = this.length;
		let vi = 0;
		for (let i = 0; i < length; i++) {
			const floating = this[i];
			const mw = floating.width;
			const mh = floating.height;
			const ml = floating.x - mw / 2;
			const mt = floating.y - mh / 2;
			const mr = ml + mw;
			const mb = mt + mh;
			if (ml < sr && mt < sb && mr > sl && mb > st) {
				vi = floating.draw(vertices, vi);
			}
		}
		if (vi !== 0) {
			const program = gl.imageProgram.use();
			const matrix = Matrix.instance
				.project(gl.flip, Camera.width, Camera.height)
				.translate(-sl, -st);
			gl.bindVertexArray(program.vao);
			gl.uniformMatrix3fv(program.u_Matrix, false, matrix);
			gl.uniform1i(program.u_LightMode, 0);
			gl.uniform1i(program.u_ColorMode, 0);
			gl.uniform4f(program.u_Tint, 0, 0, 0, 0);
			gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW, 0, vi);
			gl.bindTexture(gl.TEXTURE_2D, FontTex.base.glTexture);
			gl.drawElements(gl.TRIANGLES, (vi / 20) * 6, gl.UNSIGNED_INT, 0);
		}
	}
}

// 数字数组
class NumberArray extends Uint8Array {
	digits: number = 0;
}

// 浮动数字类
class FloatingNumber {
	numbers: NumberArray;
	font!: FontSprite;
	x!: number;
	y!: number;
	scale!: number;
	opacity!: number;
	width!: number;
	height!: number;
	startX!: number;
	startY!: number;
	translationX!: number;
	translationY!: number;
	naturalWidth!: number;
	naturalHeight!: number;
	elapsed!: number;

	constructor() {
		this.numbers = new NumberArray(16);
	}

	/**
	 * 设置浮动数字
	 * @param x 水平位置
	 * @param y 垂直位置
	 * @param font 字体精灵
	 * @param value 数值
	 * @returns 当前实例
	 */
	set(x: number, y: number, font: FontSprite, value: number): this {
		const { numbers } = this;
		let count = 0;
		// 无视浮点数值
		if (value > 0) {
			while (value > 0) {
				const number = value % 10;
				Numbers[count++] = number;
				value = (value - number) / 10;
			}
			for (let i = 0; i < count; i++) {
				numbers[i] = Numbers[count - 1 - i];
			}
			numbers.digits = count;
		} else {
			numbers[0] = 0;
			numbers.digits = 1;
		}
		const sx = x + StartXMean + vary(StartXDev);
		const sy = y + StartYMean + vary(StartYDev);
		const tx = TranslationXMean + vary(TranslationXDev);
		const ty = TranslationYMean + vary(TranslationYDev);
		const nw = font.fWidth * count;
		const nh = font.height;
		this.font = font;
		this.x = sx;
		this.y = sy;
		this.scale = StartScale;
		this.opacity = StartOpacity;
		this.width = nw * StartScale;
		this.height = nh * StartScale;
		this.startX = sx;
		this.startY = sy;
		this.translationX = tx;
		this.translationY = ty;
		this.naturalWidth = nw;
		this.naturalHeight = nh;
		this.elapsed = 0;
		return this;
	}

	/**
	 * 更新文本位置
	 * @param deltaTime 增量时间
	 */
	update(deltaTime: number): void {
		this.elapsed = Math.min(this.elapsed + deltaTime, Duration);
		const time = this.elapsed / Duration;
		const index = Math.round(time * EasingMap.scale);
		if (this.translationX !== 0) {
			const ratio = XEasing[index];
			this.x = this.startX + this.translationX * ratio;
		}
		if (this.translationY !== 0) {
			const ratio = YEasing[index];
			this.y = this.startY + this.translationY * ratio;
		}
		if (TranslationScale !== 0) {
			const ratio = ScaleEasing[index];
			this.scale = StartScale + TranslationScale * ratio;
			this.width = this.naturalWidth * this.scale;
			this.height = this.naturalHeight * this.scale;
		}
		if (TranslationOpacity !== 0) {
			const ratio = OpacityEasing[index];
			this.opacity = Math.clamp(StartOpacity + TranslationOpacity * ratio, 0, 1);
		}
	}

	/**
	 * 绘制文本图像
	 * @param vertices 顶点数组
	 * @param vi 起始索引
	 * @returns 结束索引
	 */
	draw(vertices: Float32Array, vi: number): number {
		const font = this.font;
		const ml = this.x - this.width / 2;
		const mt = this.y - this.height / 2;
		const dw = font.fWidth * this.scale;
		const dh = font.height * this.scale;
		const dt = mt;
		const db = mt + dh;
		const st = font.top;
		const sb = font.bottom;
		const sw = font.fWidthRatio;
		const opacity = this.opacity;
		if (font.signed) {
			const dl = ml - dw;
			const dr = ml;
			const sl = 10 * sw;
			const sr = sl + sw;
			vertices[vi] = dl;
			vertices[vi + 1] = dt;
			vertices[vi + 2] = sl;
			vertices[vi + 3] = st;
			vertices[vi + 4] = opacity;
			vertices[vi + 5] = dl;
			vertices[vi + 6] = db;
			vertices[vi + 7] = sl;
			vertices[vi + 8] = sb;
			vertices[vi + 9] = opacity;
			vertices[vi + 10] = dr;
			vertices[vi + 11] = db;
			vertices[vi + 12] = sr;
			vertices[vi + 13] = sb;
			vertices[vi + 14] = opacity;
			vertices[vi + 15] = dr;
			vertices[vi + 16] = dt;
			vertices[vi + 17] = sr;
			vertices[vi + 18] = st;
			vertices[vi + 19] = opacity;
			vi += 20;
		}
		const numbers = this.numbers;
		const length = numbers.digits;
		for (let i = 0; i < length; i++) {
			const number = numbers[i];
			const dl = ml + i * dw;
			const dr = dl + dw;
			const sl = number * sw;
			const sr = sl + sw;
			vertices[vi] = dl;
			vertices[vi + 1] = dt;
			vertices[vi + 2] = sl;
			vertices[vi + 3] = st;
			vertices[vi + 4] = opacity;
			vertices[vi + 5] = dl;
			vertices[vi + 6] = db;
			vertices[vi + 7] = sl;
			vertices[vi + 8] = sb;
			vertices[vi + 9] = opacity;
			vertices[vi + 10] = dr;
			vertices[vi + 11] = db;
			vertices[vi + 12] = sr;
			vertices[vi + 13] = sb;
			vertices[vi + 14] = opacity;
			vertices[vi + 15] = dr;
			vertices[vi + 16] = dt;
			vertices[vi + 17] = sr;
			vertices[vi + 18] = st;
			vertices[vi + 19] = opacity;
			vi += 20;
		}
		return vi;
	}
}
