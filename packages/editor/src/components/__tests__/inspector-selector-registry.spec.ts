import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import SceneLightPage from '@app/components/inspector/SceneLightPage.vue';
import UIImagePage from '@app/components/inspector/UIImagePage.vue';
import { sceneLightNodes, uiImagePageNodes } from '@app/composables/inspector-page-nodes';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

vi.mock('@app/i18n', () => ({
	getYamiI18n: () => ({ global: { t: () => '' } })
}));

const mountWithHost = async (
	component: Parameters<typeof mount>[0],
	hostId: string,
	extraIds: string[] = []
) => {
	const host = document.createElement('div');
	host.id = hostId;
	document.body.appendChild(host);
	for (const id of extraIds) {
		const el = document.createElement('div');
		el.id = id;
		document.body.appendChild(el);
	}
	const wrapper = mount(component, { attachTo: document.body });
	await wrapper.vm.$nextTick();
	await wrapper.vm.$nextTick();
	return wrapper;
};

describe('inspector 页控件由节点表交出', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
	});

	it('SceneLightPage：bindInput/bindSliders 用到的控件由节点表交出', async () => {
		const ids = [
			'sceneLight-name',
			'sceneLight-type',
			'sceneLight-blend',
			'sceneLight-x',
			'sceneLight-y',
			'sceneLight-range-slider',
			'sceneLight-intensity-slider'
		];
		const wrapper = await mountWithHost(SceneLightPage, 'sceneLight-vue-mount');

		for (const id of ids) {
			expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
		}
		// 表里的每个 key 都指向真实元素（bindInput 才有东西可绑）
		for (const key of Object.keys(sceneLightNodes.ids) as Array<
			keyof typeof sceneLightNodes.ids
		>) {
			expect(
				sceneLightNodes.pickHandle(key)?.element(),
				`sceneLightNodes.${key} 应可读`
			).toBeTruthy();
		}

		wrapper.unmount();
	});

	it('UIImagePage：滑杆与显示控件由节点表交出', async () => {
		const wrapper = await mountWithHost(UIImagePage, 'uiImage-vue-mount', ['uiImage-image']);

		for (const id of ['uiImage-tint-0-slider', 'uiImage-tint-1-slider', 'uiImage-display']) {
			expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
		}
		expect(uiImagePageNodes.pickHandle('display')?.element()).toBeTruthy();
		// 每个 key 都能取到元素（bindInput / bindSliders 才有东西可绑）
		for (const key of Object.keys(uiImagePageNodes.ids) as Array<
			keyof typeof uiImagePageNodes.ids
		>) {
			expect(
				uiImagePageNodes.pickHandle(key)?.element(),
				`uiImagePageNodes.${key} 应可读`
			).toBeTruthy();
		}

		wrapper.unmount();
	});
});
