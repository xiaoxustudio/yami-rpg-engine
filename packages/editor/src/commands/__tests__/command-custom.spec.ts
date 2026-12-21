import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import ScriptCommand from '@app/components/tools/ScriptCommand.vue';
import { Command } from '@app/commands/command-object.ts';
import '@app/commands/command-custom.ts';
import { scriptCommandNodes } from '@app/composables/command-nodes';
import { initYamiI18n } from '@app/i18n';
import { onToolWindowMounted } from '@app/tools/tool-window-host';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

vi.mock('@app/tools/window-registry', async (importOriginal) => ({
	...(await importOriginal<typeof import('@app/tools/window-registry')>()),
	getLazyWindow: () => ({ focusableSelector: 'input' })
}));

describe('ScriptCommand window', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
	});

	it('binds parameter pane on mount and flushes resident mount callbacks', async () => {
		const calls: string[] = [];
		onToolWindowMounted('scriptCommand', () => calls.push('mounted'));
		Command.custom.initialize();

		const wrapper = mount(ScriptCommand, {
			attachTo: document.body,
			global: { plugins: [initYamiI18n()] }
		});
		await wrapper.vm.$nextTick();

		expect(scriptCommandNodes.pickHandle('parameterPane')?.element()).toBeInstanceOf(
			HTMLElement
		);
		expect(calls).toEqual(['mounted']);
		expect(Command.custom.parameterPane).toBeTruthy();
		expect(() => Command.custom.load('customProbe', {})).not.toThrow();
		await wrapper.vm.$nextTick();
		wrapper.unmount();
	});
});
