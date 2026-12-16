import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import Setting from '@app/components/tools/Setting.vue';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import NumberBox from '@app/components/common/NumberBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import { SettingConfig } from '@app/services/project/setting-config';
import { applyLocaleData, getYamiI18n, initYamiI18n } from '@app/i18n';
import { loadLocaleBundle } from '@app/i18n/__tests__/locale-bundle';

vi.mock('@app/module/resource.ts', () => ({ Resources: {} }));
vi.mock('@app/module/apkbuilder.ts', () => ({
	ApkBuilder: { processPathOnly: (line: string) => line }
}));
vi.mock('@app/services/ai/resource-index/index.ts', () => ({
	resourceIndexStatus: { state: 'idle' },
	rebuildResourceIndex: vi.fn()
}));

let wrapper: VueWrapper | null = null;
let loadSpy: ReturnType<typeof vi.spyOn>;
let saveSpy: ReturnType<typeof vi.spyOn>;

const openWindow = async (): Promise<void> => {
	const frame = wrapper!.findComponent(WindowFrame);
	frame.vm.$emit('open');
	await wrapper!.vm.$nextTick();
	await flushPromises();
	await wrapper!.vm.$nextTick();
};

const control = <T extends { props: (name: string) => unknown }>(
	components: T[],
	id: string
): T | undefined => components.find((component) => component.props('id') === id);

beforeEach(() => {
	setActivePinia(createPinia());
	document.body.innerHTML = '';
	initYamiI18n();
	applyLocaleData('en-US', loadLocaleBundle('en-US.English.json'));
	SettingConfig.config = JSON.parse(
		JSON.stringify(SettingConfig.defaultConfig)
	) as typeof SettingConfig.config;
	SettingConfig.takePendingSection();
	loadSpy = vi.spyOn(SettingConfig, 'load').mockImplementation(() => undefined);
	saveSpy = vi.spyOn(SettingConfig, 'save').mockImplementation(() => undefined);
});

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
	SettingConfig.takePendingSection();
});

describe('设置窗口 Vue 渲染', () => {
	it('按 schema 渲染控件，标签、值与校验错误不依赖 DOM 回填', async () => {
		wrapper = mount(Setting, { attachTo: document.body });
		await openWindow();

		expect(loadSpy).toHaveBeenCalledTimes(1);
		const t = getYamiI18n().global.t;
		const port = document.getElementById('setting-server-port');
		expect(port).toBeTruthy();
		expect(port?.previousElementSibling?.textContent).toBe(
			t('components.setting-server-port.label')
		);
		expect(document.getElementById('setting-recent-statsMode-label')?.textContent).toBe(
			t('confirmation.setting-recent-statsMode-label')
		);

		const portBox = control(wrapper.findAllComponents(NumberBox), 'setting-server-port');
		expect(portBox?.props('modelValue')).toBe(5959);
		portBox?.vm.$emit('update:modelValue', 6100);
		await wrapper.vm.$nextTick();
		expect(SettingConfig.config.server.port).toBe(6100);
		expect(portBox?.classes()).not.toContain('invalid');

		portBox?.vm.$emit('update:modelValue', 70000);
		await wrapper.vm.$nextTick();
		expect(portBox?.classes()).toContain('invalid');
	});

	it('异步下拉选项由 schema 的 optionsFn 装载到 Vue 控件', async () => {
		wrapper = mount(Setting, { attachTo: document.body });
		await openWindow();
		await flushPromises();

		const limitBox = control(
			wrapper.findAllComponents(SelectBox),
			'setting-other-browserSearchHistoryLimit'
		);
		expect(limitBox?.props('items')).toHaveLength(9);
		expect(limitBox?.props('modelValue')).toBe(9);
		const providerBox = control(wrapper.findAllComponents(SelectBox), 'setting-ai-provider');
		expect(
			((providerBox?.props('items') as Array<{ value: string }> | undefined) ?? []).map(
				(item) => item.value
			)
		).toEqual(['openai', 'custom']);
	});

	it('openAt 在窗口挂载前暂存分区，打开后切换到该分区', async () => {
		SettingConfig.openAt('ai');
		wrapper = mount(Setting, { attachTo: document.body });
		await openWindow();

		expect(document.getElementById('setting-pane-ai')?.style.display).not.toBe('none');
		expect(document.getElementById('setting-pane-server')?.style.display).toBe('none');
	});

	it('关闭窗口时保存配置', async () => {
		wrapper = mount(Setting, { attachTo: document.body });
		await openWindow();
		wrapper.findComponent(WindowFrame).vm.$emit('closed');
		await wrapper.vm.$nextTick();

		expect(saveSpy).toHaveBeenCalledTimes(1);
	});
});
