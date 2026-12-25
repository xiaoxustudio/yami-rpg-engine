import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import ChangeActorSkill from '@app/components/commands/ChangeActorSkill.vue';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

describe('命令组件控件 DOM 完整性（initAll 依赖回归）', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	it('ChangeActorSkill 渲染 actor/operation/skill 控件', async () => {
		const wrapper = mount(ChangeActorSkill, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		expect(document.getElementById('changeActorSkill-actor')).toBeTruthy();
		expect(document.getElementById('changeActorSkill-operation')).toBeTruthy();
		expect(document.getElementById('changeActorSkill-skill')).toBeTruthy();
		wrapper.unmount();
	});
});
