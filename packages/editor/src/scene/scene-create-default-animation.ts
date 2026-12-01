import { File } from '@app/file/file-system-core.ts';
import { Animation } from '@app/animation/animation-window.ts';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from './scene-window.ts';
import { ImageTexture } from '@app/engine/webgl/image-texture.ts';
import { clone as deepClone } from '@app/utils/object';
Scene.createDefaultAnimation = (function IIFE() {
	type DefaultPlayerClass = new (target: object) => (typeof Animation)['Player'];
	let DefaultPlayer: DefaultPlayerClass | undefined;
	let texture: InstanceType<typeof ImageTexture> | undefined;

	void File.get!({
		local: 'Images/default_actor.png',
		type: 'image'
	}).then((image: HTMLImageElement) => {
		if (!image) return;
		const width = image.naturalWidth;
		const height = image.naturalHeight / 2;
		(image as HTMLImageElement & { guid?: string }).guid = 'scene:default_actor';
		texture = new ImageTexture(image);
		texture.width = width;
		texture.height = height;
		texture.base!.protected = true;
	});

	return function (this: typeof Scene, target: object) {
		if (!DefaultPlayer) {
			const motion = Inspector.animMotion.create('ffffffffffffffff');
			const data = { mode: '1-dir', sprites: [], motions: [motion] };
			const layers = motion.dirCases[0].layers;
			const layer = Inspector.animSpriteLayer.create();
			const frames = layer.frames;
			layers.push(layer);
			frames[0].y = -8;
			frames[0].scaleX = 0.25;
			frames[0].scaleY = 0.25;
			frames[1] = deepClone(frames[0]);
			frames[1].start = 1;
			frames[1].end = 2;
			frames[1].spriteY = 1;
			DefaultPlayer = class DefaultPlayer extends Animation.Player {
				constructor(target: object) {
					super(data);
					this.target = target;
					this.setMotion!(motion.id);
				}

				setScale() {}

				getTexture() {
					return texture;
				}

				update() {
					this.index = this.target === Scene.target ? 1 : 0;
				}

				destroy() {}
			};
		}
		return new DefaultPlayer(target);
	};
})();
