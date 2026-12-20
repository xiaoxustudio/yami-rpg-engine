import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import SetVolume from '@app/components/commands/SetVolume.vue';
import SimulateKey from '@app/components/commands/SimulateKey.vue';
import SetVideo from '@app/components/commands/SetVideo.vue';
import { Command } from '@app/commands/command-object.ts';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

vi.mock('@app/i18n', () => ({
	getYamiI18n: () => ({ global: { t: () => '' } })
}));

const mountSettle = async (component: Parameters<typeof mount>[0]) => {
	const wrapper = mount(component, { attachTo: document.body });
	await wrapper.vm.$nextTick();
	await wrapper.vm.$nextTick();
	return wrapper;
};

/** schema 的 fields → write 循环实际使用的控件 id 列表 */
const loopIds = (name: string): string[] => {
	const schema = (
		Command.cases as Record<string, { fields: Array<{ key: string; domId?: string }> }>
	)[name];
	return schema.fields.map((field) => `${name}-${field.domId ?? field.key}`);
};

describe('命令表单 write 循环控件', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
	});

	it('SetVolume：write 循环的 id 在模板里', async () => {
		const wrapper = await mountSettle(SetVolume);

		const ids = loopIds('setVolume');
		expect(ids.length).toBeGreaterThan(0);
		for (const id of ids) {
			expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
		}

		wrapper.unmount();
	});

	it('SimulateKey：write 循环的 id 在模板里', async () => {
		const wrapper = await mountSettle(SimulateKey);

		for (const id of loopIds('simulateKey')) {
			expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
		}

		wrapper.unmount();
	});

	it('SetVideo：write 循环的 id 在模板里', async () => {
		const wrapper = await mountSettle(SetVideo);

		for (const id of loopIds('setVideo')) {
			expect(document.getElementById(id), `${id} 模板里应存在`).toBeTruthy();
		}

		wrapper.unmount();
	});
});
