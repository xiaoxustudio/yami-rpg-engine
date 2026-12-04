import {
	useLightGetterWindow,
	useObjectGetterWindow
} from '@app/composables/usePresetGetterWindow';
import type { AccessorTarget } from '@app/types/shapes.ts';

interface PresetAccessorShape {
	target: AccessorTarget | null;
	initialize: ((this: PresetAccessorShape) => void) | null;
	open: ((this: PresetAccessorShape, target: AccessorTarget) => void) | null;
	confirm: (() => void) | null;
}

interface PresetGetterWindowLike {
	initialize: () => void;
	open: (target: AccessorTarget) => void;
	confirm: () => void;
}

function createPresetAccessor(getWindow: () => PresetGetterWindowLike): PresetAccessorShape {
	const accessor = {
		target: null,
		initialize: null,
		open: null,
		confirm: null
	} as PresetAccessorShape;

	accessor.initialize = function (this: PresetAccessorShape) {
		getWindow().initialize();
	};

	accessor.open = function (this: PresetAccessorShape, target: AccessorTarget) {
		this.target = target;
		getWindow().open(target);
	};

	accessor.confirm = function (this: PresetAccessorShape) {
		getWindow().confirm();
	};

	return accessor;
}

export const LightGetter = createPresetAccessor(useLightGetterWindow);

export const ObjectGetter = createPresetAccessor(useObjectGetterWindow);
