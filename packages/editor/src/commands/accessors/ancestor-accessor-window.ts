import { useAncestorGetterWindow } from '@app/composables/useAncestorGetterWindow';
import { elementDataOf } from '@ui-kit';
import type { YamiElement } from '@app/types/element-api';
import { PresetElement } from '@app/composables/usePresetElementWindow';
import type { AccessorTarget } from '@app/types/shapes.ts';
import { createAccessor } from './accessor-factory.ts';

export const AncestorGetter = createAccessor(
	{
		initialize() {
			if (!this.fields?.get('ancestorGetter-type')) return;
			const inclusions = new Set(['trigger', 'latest', 'by-id', 'variable']);
			const elementTypeRoot = this.fields?.get('elementGetter-type')?.root as
				| YamiElement
				| undefined;
			this.fields
				?.get('ancestorGetter-type')
				?.loadItems?.(
					(elementTypeRoot
						? elementDataOf<{ dataItems?: Array<{ value: string }> }>(elementTypeRoot)
								.dataItems
						: undefined
					)?.filter((a) => inclusions.has(a.value)) ?? []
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
	},
	{ dependsOn: ['ElementGetter'] }
);
