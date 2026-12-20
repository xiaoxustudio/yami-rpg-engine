import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import Team from '@app/components/tools/Team.vue';
import PresetElement from '@app/components/tools/PresetElement.vue';
import PresetObject from '@app/components/tools/PresetObject.vue';
import AutoTileSelectNode from '@app/components/tools/AutoTileSelectNode.vue';
import LightGetter from '@app/components/tools/LightGetter.vue';
import ObjectGetter from '@app/components/tools/ObjectGetter.vue';
import { getTileNodeHandles } from '@app/composables/auto-tile-handles';
import { getTeamHandles } from '@app/composables/team-handles';
import { presetElementNodes, presetObjectNodes } from '@app/composables/window-nodes';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

vi.mock('@app/i18n', () => ({
	getYamiI18n: () => ({ global: { t: () => '' } })
}));

vi.mock('@app/data/team-window.ts', () => ({
	Team: {
		confirm: vi.fn(),
		listSelect: vi.fn(),
		listPopup: vi.fn(),
		listChange: vi.fn()
	}
}));

const mountSettle = async (component: Parameters<typeof mount>[0]) => {
	const wrapper = mount(component, { attachTo: document.body });
	await wrapper.vm.$nextTick();
	await wrapper.vm.$nextTick();
	return wrapper;
};

const expectInDom = (ids: string[]) => {
	for (const id of ids) {
		expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
	}
};

describe('窗口 composable 句柄表', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
	});

	it('Team：窗口与列表登记，确认按钮走 SFC 的 @confirm', async () => {
		const wrapper = await mountSettle(Team);
		// 迁移后控件不再进注册表：窗口交出 { root, list } 句柄表
		const handles = getTeamHandles();
		expect(handles).toBeTruthy();
		expect((handles!.root as unknown as { $el?: HTMLElement }).$el?.id).toBe('team');
		expect(handles!.list.element.id).toBe('team-list');

		const { Team: TeamController } = await import('@app/data/team-window.ts');
		const button = document.getElementById('team-confirm');
		expect(button).toBeTruthy();
		button!.dispatchEvent(new Event('click', { bubbles: true }));
		expect(TeamController.confirm).toHaveBeenCalled();

		wrapper.unmount();
	});

	it('PresetElement / PresetObject：框架、控件与列表改由窗口节点表交出', async () => {
		const a = await mountSettle(PresetElement);
		expectInDom([
			'presetElement',
			'presetElement-uiId',
			'presetElement-list',
			'presetElement-searcher'
		]);
		for (const key of ['frame', 'ui', 'list', 'searcher'] as const) {
			expect(presetElementNodes.get(key), `presetElementNodes.${key} 应交出`).toBeTruthy();
		}
		a.unmount();

		const b = await mountSettle(PresetObject);
		expectInDom([
			'presetObject',
			'presetObject-sceneId',
			'presetObject-list',
			'presetObject-searcher'
		]);
		for (const key of ['frame', 'scene', 'list', 'searcher'] as const) {
			expect(presetObjectNodes.get(key), `presetObjectNodes.${key} 应交出`).toBeTruthy();
		}
		b.unmount();
	});

	it('AutoTileSelectNode：节点经句柄表交出', async () => {
		const wrapper = await mountSettle(AutoTileSelectNode);
		const handles = getTileNodeHandles();
		expect(handles).toBeTruthy();
		expect(handles?.canvas.id).toBe('autoTile-selectNode-canvas');
		expect(handles?.screen.id).toBe('autoTile-selectNode-screen');
		expect(handles?.marquee.id).toBe('autoTile-selectNode-marquee');
		wrapper.unmount();
		expect(getTileNodeHandles(), '卸载后应注销').toBeNull();
	});

	it('PresetGetter 工厂：窗口与控件都由模板 ref 交给 composable', async () => {
		const a = await mountSettle(LightGetter);
		expect(document.getElementById('lightGetter'), '窗口根在 DOM 里').toBeTruthy();
		a.unmount();

		const b = await mountSettle(ObjectGetter);
		expect(document.getElementById('objectGetter'), '窗口根在 DOM 里').toBeTruthy();
		b.unmount();
	});
});
