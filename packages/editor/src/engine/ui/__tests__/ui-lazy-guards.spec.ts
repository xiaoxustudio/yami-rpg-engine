import { describe, expect, it } from 'vitest';
import { getUIStore } from '@app/stores/ui';
import { UI } from '../ui-singleton';
import { UIEngine } from '../ui-engine';
import { uiTransformMembers } from '../ui-transform';
import { setUiNode } from '@app/composables/ui-nodes';
import { rebindUiNodes } from '../ui-initialize';

/**
 * UI 页是懒挂载的：引擎初始化可能早于页面挂载，`screen` / `zoomTimer` 会是 null。
 * 这些入口必须能空转，不能抛错（否则打开 UI 文件/滚轮缩放直接炸）。
 */
describe('UI 引擎懒挂载守卫', () => {
	it('screen 未挂载时 resize 直接返回（不再读 null.clientWidth）', () => {
		getUIStore().state = 'open';
		UI.screen = null as never;
		expect(() => uiTransformMembers.resize.call(UI)).not.toThrow();
	});

	it('marquee 未挂载时 resize 也不写 null.style', () => {
		getUIStore().state = 'open';
		UI.screen = document.createElement('div') as never;
		UI.marquee = null as never;
		expect(() => uiTransformMembers.resize.call(UI)).not.toThrow();
	});

	it('rebindUiNodes 会补上 marquee / screen 等懒挂载节点', () => {
		const marquee = document.createElement('div');
		document.body.appendChild(marquee);
		setUiNode('marquee', marquee);
		rebindUiNodes.call(UI);
		expect(UI.marquee).toBe(marquee);
	});

	it('matrix 未建时 updateTransform 自愈（不再读 undefined.reset）', () => {
		UI.matrix = undefined as never;
		UI.screen = document.createElement('div') as never;
		expect(() => UIEngine.updateTransform!.call(UI)).not.toThrow();
		expect(UI.matrix).toBeTruthy();
	});

	it('zoomTimer 未建时 setZoom 退化为直接改 scale', () => {
		getUIStore().state = 'open';
		getUIStore().zoom = 2;
		UI.zoomTimer = null as never;
		expect(() => UIEngine.setZoom!.call(UI, 3)).not.toThrow();
		expect(UI.scale).toBe(2);
	});
});
