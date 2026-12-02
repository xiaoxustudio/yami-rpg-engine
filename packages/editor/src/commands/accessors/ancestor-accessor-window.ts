import { useAncestorGetterWindow } from '@app/composables/useAncestorGetterWindow';
import { PresetElement } from '@app/composables/usePresetElementWindow';
import type { AccessorTarget } from '@app/types/shapes.ts';
import { createAccessor } from './accessor-factory.ts';
import { ELEMENT_GETTER_TYPE_ITEMS } from './element-accessor-window.ts';

/** 祖先访问器只认这 4 种类型；候选来自 `ELEMENT_GETTER_TYPE_ITEMS` 的同一份清单。 */
const INCLUSIONS = new Set(['trigger', 'latest', 'by-id', 'variable']);

export const AncestorGetter = createAccessor({
	initialize() {
		if (!this.fields?.get('ancestorGetter-type')) return;
		this.fields
			?.get('ancestorGetter-type')
			?.loadItems?.(
				ELEMENT_GETTER_TYPE_ITEMS.filter((item) => INCLUSIONS.has(item.value)).map(
					(item) => ({ name: item.name, value: item.value })
				)
			);

		this.fields
			?.get('ancestorGetter-type')
			?.enableHiddenMode?.()
			?.relate?.([
				{ case: 'by-id', targets: [this.fields?.get('ancestorGetter-presetId')?.root] },
				{
					case: 'variable',
					targets: [this.fields?.get('ancestorGetter-variable')?.root]
				}
			]);
	},
	open(target: AccessorTarget) {
		useAncestorGetterWindow().open(target, {
			presetId: PresetElement.getDefaultPresetId()
		});
	},
	confirm() {
		useAncestorGetterWindow().confirm();
	}
});
