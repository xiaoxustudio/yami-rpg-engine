import { describe, expect, it } from 'vitest';
import { isHostPlatformModule, isKernelModule } from '../../vite/plugins/hmr-kernel-reload.mts';

/**
 * `hmr-kernel-reload` 的口径：**在挂载期给 DOM 元素装方法面的模块**改完必须整页刷新
 * （热替换只换模块对象，已挂载元素仍指向旧 prototype）。这里锁住匹配名单，
 * 免得以后新增 `*-api.ts` 时漏判、又回到"改了没反应也不报错"。
 */
describe('HMR 原型级内核模块匹配', () => {
	it.each([
		['packages/ui-kit/src/components/business/YMCommandList/command-api.ts', true],
		['packages/ui-kit/src/components/basic/YMTreeList/tree-api.ts', true],
		['packages/ui-kit/src/components/basic/YMNumberBox/number-box-api.ts', true],
		['packages/ui-kit/src/components/business/YMCommandList/command-core.ts', true],
		['packages/editor/src/components/command-list.ts', true],
		['packages/editor/src/module/eslints.ts', true],
		['packages/ui-kit/src/components/business/YMCommandList/YMCommandList.vue', false],
		['packages/editor/src/components/commands/Loop.vue', false],
		['packages/editor/src/utils/dom.ts', false]
	])('%s → %s', (file, expected) => {
		expect(isKernelModule(file)).toBe(expected);
	});

	it('Windows 反斜杠路径同样命中', () => {
		expect(
			isKernelModule(
				'F:\\repo\\packages\\ui-kit\\src\\components\\business\\YMCommandList\\command-api.ts'
			)
		).toBe(true);
	});

	it('plugin-host 与 plugin-sdk 源码命中会话保留刷新', () => {
		expect(isHostPlatformModule('packages/plugin-host/src/host.ts')).toBe(true);
		expect(isHostPlatformModule('F:\\repo\\packages\\plugin-sdk\\src\\index.ts')).toBe(true);
		expect(isHostPlatformModule('packages/editor/src/plugins/editor-plugin-host.ts')).toBe(
			false
		);
	});
});
