import { describe, expect, it, vi, beforeAll, beforeEach } from 'vitest';
vi.mock('@app/module/resource.ts', () => ({}));
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PluginOverview from '@app/components/tools/PluginOverview.vue';
import ParameterPane from '@app/components/common/ParameterPane.vue';
import { applyLocaleData, initYamiI18n } from '@app/i18n';
import type { RuntimeMetaShape } from '@app/plugins/runtime-meta';

const helper = vi.hoisted(() => ({
	guidMap: {} as Record<string, { overview?: { plugin?: string } }>,
	openURL: vi.fn()
}));

vi.mock('@app/data/data-object.ts', () => ({
	Data: { manifest: { guidMap: helper.guidMap } }
}));

vi.mock('@app/file/file-system-core.ts', () => ({
	File: { openURL: helper.openURL }
}));

const langMap = {
	active: '',
	update: () => ({
		active: '',
		get: (key: string | undefined): string => key ?? ''
	})
} as RuntimeMetaShape['langMap'];

const makeMeta = (): RuntimeMetaShape => ({
	overview: {
		requires: [],
		plugin: 'Test Plugin',
		author: 'Author Name',
		link: 'https://example.com',
		version: '1.0.0',
		deprecated: 'old',
		desc: 'A test plugin'
	},
	parameters: [
		{ key: 'hp', type: 'attribute', group: null, value: 0, filter: 'number' },
		{
			key: 'mode',
			type: 'enum-value',
			group: null,
			value: '',
			filter: 'any',
			alias: 'Mode Alias'
		},
		{ key: 'img', type: 'file', group: null, value: '', filter: 'image audio' },
		{ key: 'target', type: 'element-id', group: null, value: '' },
		{ key: 'grp', type: 'attribute-group', group: null, value: '' },
		{ key: 'enumGrp', type: 'enum-group', group: null, value: '' },
		{ key: 'num', type: 'number', group: null, value: 0 },
		{ key: 'cond', type: 'boolean', group: null, value: false, desc: 'A condition param' }
	],
	manager: {
		states: { cond: true },
		update: () => {}
	},
	langMap
});

const mountPanel = (meta: RuntimeMetaShape | null, detailed: boolean) => {
	setActivePinia(createPinia());
	return mount(PluginOverview, {
		props: { meta, detailed },
		attachTo: document.body
	});
};

beforeAll(() => {
	applyLocaleData('en-US', {
		properties: {
			plugin: {
				author: 'Author',
				deprecated: 'Deprecated',
				requireMissing: 'Missing: ',
				attribute: 'Attribute',
				'attribute.number': 'Attribute Number',
				key: 'Key',
				enum: 'Enum',
				value: 'Value',
				'attribute.group': 'Attribute Group',
				'enum.group': 'Enum Group',
				element: 'Element',
				id: 'ID',
				'file.image': 'Image',
				'file.audio': 'Audio',
				number: 'Number'
			}
		},
		components: {}
	});
});

beforeEach(() => {
	for (const key in helper.guidMap) {
		delete helper.guidMap[key];
	}
	helper.openURL.mockClear();
});

describe('PluginOverview（插件详情面板 Vue 渲染回归）', () => {
	it('渲染标题/版本/弃用/作者/链接/描述', () => {
		const wrapper = mountPanel(makeMeta(), false);
		expect(wrapper.find('.plugin-name').text()).toBe('Test Plugin');
		expect(wrapper.find('.plugin-version').text()).toBe('ver1.0.0');
		expect(wrapper.find('.plugin-deprecated').text()).toBe('Deprecated: old');
		expect(wrapper.find('.plugin-label').text()).toBe('Author:');
		expect(wrapper.find('.plugin-link').text()).toBe('Author Name');
		expect(wrapper.text()).toContain('A test plugin');
		expect(wrapper.find('.plugin-wrap').exists()).toBe(false);
		wrapper.unmount();
	});

	it('弃用标记为布尔值时只显示本地化前缀', () => {
		const meta = makeMeta();
		meta.overview.deprecated = true;
		const wrapper = mountPanel(meta, false);
		expect(wrapper.find('.plugin-deprecated').text()).toBe('Deprecated');
		wrapper.unmount();
	});

	it('点击作者链接调用 File.openURL', async () => {
		const wrapper = mountPanel(makeMeta(), false);
		await wrapper.find('.plugin-link').trigger('click');
		expect(helper.openURL).toHaveBeenCalledWith('https://example.com');
		wrapper.unmount();
	});

	it('详细模式渲染参数（key/别名/类型/分隔线/条件/描述）', () => {
		const wrapper = mountPanel(makeMeta(), true);
		const wraps = wrapper.findAll('.plugin-wrap');
		expect(wraps).toHaveLength(8);
		expect(wraps.map((wrap) => wrap.find('.plugin-key').text())).toEqual([
			'hp',
			'Mode Alias',
			'img',
			'target',
			'grp',
			'enumGrp',
			'num',
			'cond'
		]);
		expect(wraps[0].findAll('.plugin-type').map((el) => el.text())).toEqual([
			'Attribute Number'
		]);
		expect(wraps[1].findAll('.plugin-type').map((el) => el.text())).toEqual(['Enum(Value)']);
		expect(wraps[2].findAll('.plugin-type').map((el) => el.text())).toEqual(['Image', 'Audio']);
		expect(wraps[2].findAll('.plugin-label').map((el) => el.text())).toContain('|');
		expect(wraps[3].findAll('.plugin-type').map((el) => el.text())).toEqual(['Element(ID)']);
		expect(wraps[4].findAll('.plugin-type').map((el) => el.text())).toEqual([
			'Attribute Group'
		]);
		expect(wraps[5].findAll('.plugin-type').map((el) => el.text())).toEqual(['Enum Group']);
		expect(wraps[6].findAll('.plugin-type').map((el) => el.text())).toEqual(['Number']);
		expect(wraps[7].findAll('.plugin-label').map((el) => el.text())).toContain('?');
		expect(wraps[7].find('.plugin-param-desc').text()).toBe('A condition param');
		wrapper.unmount();
	});

	it('缺失依赖渲染告警（已加载的依赖不告警）', () => {
		helper.guidMap.g1 = { overview: { plugin: 'Loaded' } };
		helper.guidMap.g2 = { overview: { plugin: 'Other' } };
		const meta = makeMeta();
		meta.overview.requires = [
			{ plugin: 'Loaded', version: '1.0' },
			{ plugin: 'MissingA', version: '' },
			{ plugin: 'MissingB', version: '' }
		];
		const wrapper = mountPanel(meta, false);
		const warn = wrapper.find('.plugin-require-warn');
		expect(warn.exists()).toBe(true);
		expect(warn.text()).toBe('Missing: MissingA, MissingB');
		wrapper.unmount();
	});

	it('无任何信息时显示 No Description', () => {
		const meta = makeMeta();
		meta.overview = { requires: [] };
		meta.parameters = [];
		const wrapper = mountPanel(meta, true);
		expect(wrapper.text()).toContain('No Description');
		wrapper.unmount();
	});

	it('meta 为 null 时渲染为空', () => {
		const wrapper = mountPanel(null, true);
		expect(wrapper.text()).toBe('');
		wrapper.unmount();
	});
});

describe('ParameterPane 组件 API（插件窗口显示控制）', () => {
	it('更新脚本参数后以 Vue 控件渲染值并回写变更', async () => {
		setActivePinia(createPinia());
		helper.guidMap.s1 = {
			parameters: [
				{ key: 'name', type: 'string', alias: 'Name' },
				{ key: 'count', type: 'number', alias: 'Count', min: 0, max: 99, decimals: 0 },
				{ key: 'enabled', type: 'boolean', alias: 'Enabled' }
			],
			langMap: { update: () => new Map() },
			manager: { states: {} }
		} as never;
		const wrapper = mount(ParameterPane, {
			attachTo: document.body,
			global: { plugins: [initYamiI18n()] }
		});
		const host = document.createElement('div');
		host.classList.add('param-list');
		const params = { name: 'Hero', count: 3, enabled: true };
		Object.assign(host, {
			data: [{ id: 's1', parameters: params }],
			object: { update: () => {} },
			history: { save: () => {} }
		});
		const api = wrapper.vm as unknown as {
			bind(list: unknown): void;
			update(): void;
		};
		api.bind(host);
		api.update();
		await nextTick();
		const input = wrapper.element.querySelector('.text-box input') as HTMLInputElement;
		const numberInput = wrapper.element.querySelector(
			'.number-box input'
		) as HTMLInputElement | null;
		expect(input?.value).toBe('Hero');
		expect(numberInput?.value).toBe('3');
		expect(wrapper.element.querySelector('.check-box')?.classList.contains('selected')).toBe(
			true
		);
		input.value = 'Hero2';
		input.dispatchEvent(new Event('change', { bubbles: true }));
		await nextTick();
		expect(params.name).toBe('Hero2');
		wrapper.unmount();
	});

	it('update 派发组件 update 事件并带出参数存在状态', async () => {
		setActivePinia(createPinia());
		helper.guidMap.s1 = {
			parameters: [{ key: 'name', type: 'string', alias: 'Name' }],
			langMap: { update: () => new Map() },
			manager: { states: {} }
		} as never;
		const wrapper = mount(ParameterPane, {
			attachTo: document.body,
			global: { plugins: [initYamiI18n()] }
		});
		const listener = vi.fn();
		const api = wrapper.vm as unknown as {
			bind(list: unknown): void;
			update(): void;
			on(type: string, cb: (event: Event) => void): void;
			hide(): void;
			show(): void;
			hasParameters(): boolean;
		};
		api.on('update', listener);
		api.hide();
		await nextTick();
		expect(wrapper.classes()).toContain('hidden');
		const host = document.createElement('div');
		host.classList.add('param-list');
		Object.assign(host, {
			data: [{ id: 's1', parameters: { name: 'Hero' } }],
			object: { update: () => {} },
			history: { save: () => {} }
		});
		api.bind(host);
		api.update();
		await nextTick();
		expect(listener).toHaveBeenCalledTimes(1);
		expect(api.hasParameters()).toBe(true);
		api.show();
		await nextTick();
		expect(wrapper.classes()).not.toContain('hidden');
		wrapper.unmount();
	});

	it('show/hide 切换根元素隐藏 class，空面板 hasParameters 为 false', async () => {
		setActivePinia(createPinia());
		const wrapper = mount(ParameterPane, {
			attachTo: document.body,
			global: { plugins: [initYamiI18n()] }
		});
		const api = wrapper.vm as unknown as {
			show(): void;
			hide(): void;
			hasParameters(): boolean;
		};
		expect(api.hasParameters()).toBe(false);
		expect(wrapper.classes()).not.toContain('hidden');
		api.hide();
		await nextTick();
		expect(wrapper.classes()).toContain('hidden');
		api.show();
		await nextTick();
		expect(wrapper.classes()).not.toContain('hidden');
		wrapper.unmount();
	});
});
