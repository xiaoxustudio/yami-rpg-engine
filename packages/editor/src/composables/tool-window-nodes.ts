/**
 * 语言包工具窗口骨架节点表。
 */
import { createSkeletonTable } from './skeleton-table';

export type LocalizationNodeKey =
	| 'root'
	| 'list'
	| 'searcher'
	| 'inspector'
	| 'fromExcel'
	| 'toExcel';

export const localizationNodes = createSkeletonTable<LocalizationNodeKey>({
	root: 'localization',
	list: 'localization-list',
	searcher: 'localization-searcher',
	inspector: 'localization-inspector',
	fromExcel: 'localization-from-excel',
	toExcel: 'localization-to-excel'
});
