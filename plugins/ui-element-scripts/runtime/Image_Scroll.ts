export default definePlugin({
	name: 'Image_Scrolling',
	activate(ctx) {
		ctx.register('script', {
			velocityX: undefined as unknown as number,
			velocityY: undefined as unknown as number,
			image: undefined as unknown as ImageElement,
			onStart(element: ImageElement): void {
				if (element instanceof ImageElement) {
					this.image = element;
				} else {
					this.update = Function.empty;
				}
			},
			update(deltaTime: number): void {
				this.image.shiftX += (this.velocityX * deltaTime) / 1000;
				this.image.shiftY += (this.velocityY * deltaTime) / 1000;
			}
		});
	}
});
