import { useElementGetterWindow } from '@app/composables/useElementGetterWindow';
import { PresetElement } from '@app/composables/usePresetElementWindow';
import type { AccessorTarget } from '@app/types/shapes.ts';
import { createAccessor } from './accessor-factory.ts';

/**
 * 「类型」候选：祖先访问器按 `inclusions` 过滤后复用同一份清单。
 *
 * 清单必须由窗口自己持有，不能从 `elementGetter-type` 的元素数据里抄——元素窗口是懒挂载的，
 * 谁先挂载不确定；先挂载的一方抄到的是空数组，之后也不会再刷新。
 */
export const ELEMENT_GETTER_TYPE_ITEMS: ReadonlyArray<{ name: string; value: string }> = [
	{ name: 'Event Trigger Element', value: 'trigger' },
	{ name: 'Latest Element', value: 'latest' },
	{ name: 'By Element ID', value: 'by-id' },
	{ name: 'By Ancestor And ID', value: 'by-ancestor-and-id' },
	{ name: 'By Parent And Index', value: 'by-index' },
	{ name: 'By Focus And Button Index', value: 'by-button-index' },
	{ name: 'Get Selected Button In Focus', value: 'selected-button' },
	{ name: 'Get The Latest Focus Element', value: 'focus' },
	{ name: 'Get Parent Element', value: 'parent' },
	{ name: 'Variable', value: 'variable' }
];

export const ElementGetter = createAccessor({
	initialize() {
		if (!this.fields?.get('elementGetter-type')) return;
		this.fields
			?.get('elementGetter-type')
			?.loadItems?.(ELEMENT_GETTER_TYPE_ITEMS.map(({ name, value }) => ({ name, value })));

		this.fields
			?.get('elementGetter-type')
			?.enableHiddenMode?.()
			?.relate?.([
				{ case: 'by-id', targets: [this.fields?.get('elementGetter-presetId')?.root] },
				{
					case: 'by-ancestor-and-id',
					targets: [
						this.fields?.get('elementGetter-ancestor')?.root,
						this.fields?.get('elementGetter-presetId')?.root
					]
				},
				{
					case: ['by-index', 'by-button-index'],
					targets: [
						this.fields?.get('elementGetter-ancestor')?.root,
						this.fields?.get('elementGetter-index')?.root
					]
				},
				{
					case: 'selected-button',
					targets: [this.fields?.get('elementGetter-ancestor')?.root]
				},
				{
					case: ['parent', 'variable'],
					targets: [this.fields?.get('elementGetter-variable')?.root]
				}
			]);
	},
	open(target: AccessorTarget) {
		useElementGetterWindow().open(target, { presetId: PresetElement.getDefaultPresetId() });
	},
	checkDataForPlugin: (data: unknown) =>
		data instanceof Object && (data as { getter?: string }).getter === 'element',
	createDefaultForPlugin: () => ({ getter: 'element', type: 'trigger' }),
	confirm() {
		useElementGetterWindow().confirm();
	}
});
