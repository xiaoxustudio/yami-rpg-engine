let TextComponents: HashMap<TextComponent> = {};

export default definePlugin({
	name: 'ActorTextDisplay',
	activate(ctx) {
		ctx.register('script', {
			display: undefined as unknown as
				| 'always'
				| 'auto'
				| 'auto-except-for-player-team'
				| 'in-the-visible-range',
			duration: undefined as unknown as number,
			range: undefined as unknown as number,
			textAttr: undefined as unknown as string,
			template: undefined as unknown as string,
			offsetY: undefined as unknown as number,
			isHidden: undefined as unknown as (actor: Actor) => boolean,
			onStart() {
				window.on('localize', () => {
					for (const text of Object.values(TextComponents) as Array<TextComponent>) {
						text.updateTextContent();
					}
				});
				window.on('rescale', () => {
					for (const text of Object.values(TextComponents) as Array<TextComponent>) {
						text.updatePrinter();
					}
				});
				Scene.on('load', (scene) => {
					scene.renderers.push(this);
				});
				Scene.on('destroy', (scene) => {
					const components = Object.values(TextComponents) as Array<TextComponent>;
					for (const component of components) {
						component.destroy();
					}
					TextComponents = {};
				});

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
			},
			render() {
				const textKey = this.textAttr;
				const template = this.template;
				const offsetY = this.offsetY;
				const isHidden = this.isHidden;
				const actors = Scene.visibleActors;
				const count = actors.count;
				for (let i = 0; i < count; i++) {
					const actor = actors[i]!;
					if (!actor.active || isHidden(actor)) continue;
					const content = actor.attributes[textKey];
					if (typeof content !== 'string' || content === '') continue;
					let text = TextComponents[content];
					if (text === undefined) {
						text = new TextComponent(
							template ? template.replace('<content>', content) : content
						);
						TextComponents[content] = text;
					}
					const point = Camera.convertToScreenCoords(actor);
					const animY = actor.animation?.offsetY ?? 0;
					text.x = point.x;
					text.y = point.y + (offsetY + animY) * Camera.zoom;
					text.draw();
				}
			}
		});
	}
});

// 文本组件
class TextComponent {
	texture: Texture | null;
	printer: Printer | null;
	_content!: string;
	_rawContent!: string;
	size: number;
	color: string;
	font: string;
	x: number;
	y: number;
	textOuterX: number;
	textOuterY: number;
	textOuterWidth: number;
	textOuterHeight: number;

	constructor(content: string) {
		this.texture = null;
		this.printer = null;
		this.content = content;
		this.size = 16;
		this.color = 'ffffffff';
		this.font = '';
		this.x = 0;
		this.y = 0;
		this.textOuterX = 0;
		this.textOuterY = 0;
		this.textOuterWidth = 0;
		this.textOuterHeight = 0;
	}

	// 文本内容
	get content(): string {
		return this._content;
	}

	set content(value: string) {
		this._rawContent = value;
		this._content = Local.replace(value);
	}

	// 更新文本内容
	updateTextContent(): void {
		this.content = this._rawContent;
	}

	// 更新打印机
	updatePrinter(): void {
		const { printer } = this;
		if (printer) {
			// 重置打印机
			if (printer.content) {
				printer.reset();
			}
			// 打印文本
			printer.draw(this.content);
			this.calculateTextPosition();
		}
	}

	// 更新文本
	update(): void {
		let printer = this.printer;
		if (printer === null) {
			// 如果首次调用，创建打印机和纹理
			const texture = new Texture();
			printer = new Printer(texture);
			printer.sizes[0] = this.size;
			printer.colors[0] = Color.parseCSSColor(this.color);
			printer.fonts[0] = Printer.generateFontFamily(this.font);
			// printer.effects[0] = Printer.parseEffect(this.effect)
			this.texture = texture;
			this.printer = printer;
		}
		// 如果文本内容发生变化
		// 或者换行模式文本区域发生变化
		// 或者截断模式文本区域发生变化
		if (printer.content !== this.content) {
			this.updatePrinter();
		}
	}

	// 绘制图像
	draw(): void {
		// 更新文本
		this.update();

		// 绘制文本
		if (this.content) {
			GL.drawImage(
				this.texture!,
				this.x + this.textOuterX,
				this.y + this.textOuterY,
				this.textOuterWidth,
				this.textOuterHeight
			);
		}
	}

	// 计算文本位置
	calculateTextPosition(): void {
		const printer = this.printer;
		if (printer !== null) {
			const pl = printer.paddingLeft / Printer.scale;
			const pt = printer.paddingTop / Printer.scale;
			const pr = printer.paddingRight / Printer.scale;
			const pb = printer.paddingBottom / Printer.scale;
			const outerWidth = this.texture!.width / Printer.scale;
			const outerHeight = this.texture!.height / Printer.scale;
			const innerWidth = outerWidth - pl - pr;
			const innerHeight = outerHeight - pt - pb;
			this.textOuterX = (-pl - innerWidth / 2) * UI.scale;
			this.textOuterY = (-pt - innerHeight / 2) * UI.scale;
			this.textOuterWidth = outerWidth * UI.scale;
			this.textOuterHeight = outerHeight * UI.scale;
		}
	}

	// 销毁元素
	destroy(): void {
		this.texture?.destroy();
	}
}
