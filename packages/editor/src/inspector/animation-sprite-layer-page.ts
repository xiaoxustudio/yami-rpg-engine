import { inspectorPageSync } from '@app/composables/inspector-page-sync';
import { animationPageNodes } from '@app/composables/inspector-page-nodes';
import type { ControlApi } from '@app/composables/control-refs';
import { controlApiOfElement } from '@app/utils/control-instance';
import { Animation } from '@app/animation/animation-window.ts';
import { Inspector } from '@app/inspector/inspector.ts';

{
	interface AnimSpriteLayerShape {
		target: Record<string, unknown> | null;
		update: ((layer: Record<string, unknown>, key: string, value: unknown) => void) | null;
		[k: string]: unknown;
	}
	const AnimSpriteLayer: AnimSpriteLayerShape = {
		motion: null,
		target: null,
		initialize: null,
		create: null,
		open: null,
		close: null,
		update: null
	};

	AnimSpriteLayer.initialize = function (this: typeof AnimSpriteLayer) {};

	AnimSpriteLayer.create = function (this: typeof AnimSpriteLayer) {
		return {
			class: 'sprite',
			name: 'Sprite',
			hidden: false,
			locked: false,
			sprite: '',
			blend: 'normal',
			light: 'raw',
			frames: [Inspector.animSpriteFrame.create()]
		};
	};

	AnimSpriteLayer.open = function (this: typeof AnimSpriteLayer, layer: Record<string, unknown>) {
		if (this.target !== layer) {
			this.target = layer;
			this.motion = Animation.motion;

			const id = Animation.meta.guid;
			const items = Animation.getSpriteListItems!(id) as unknown[];
			const sprite =
				(animationPageNodes.getTarget('sprite') as ControlApi | null) ??
				(controlApiOfElement(
					animationPageNodes.pickHandle('sprite')?.element()
				) as ControlApi | null);
			sprite?.loadItems?.(items);

			inspectorPageSync.animSpriteLayer.get()?.sync();
		}
	};

	AnimSpriteLayer.close = function (this: typeof AnimSpriteLayer) {
		if (this.target) {
			this.target = null;
			this.motion = null;
		}
	};

	AnimSpriteLayer.update = function (
		this: typeof AnimSpriteLayer,
		layer: Record<string, unknown>,
		key: string,
		value: unknown
	) {
		Animation.planToSave!();
		switch (key) {
			case 'sprite':
			case 'blend':
			case 'light':
				if (layer[key] !== value) {
					layer[key] = value;
				}
				break;
		}
		Animation.requestRendering!();
	};

	Inspector.animSpriteLayer = AnimSpriteLayer;
}
