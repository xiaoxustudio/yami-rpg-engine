import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMParameterPane from '../YMParameterPane.vue';
import { elementDataOf } from '../../../../utils/element-data';
import { createPayloadEvent } from '../../../../utils/payload-event';

interface MockInputElement extends HTMLElement {
	dataValue: unknown;
	read: () => unknown;
	write: (v: unknown) => void;
	enable: () => void;
	disable: () => void;
	update: () => void;
	clear: () => void;
}

interface MockInputData {
	dataValue: unknown;
	parameters?: Record<string, unknown> | null;
	key?: string | null;
}

const inputData = (el: unknown): MockInputData => elementDataOf<MockInputData>(el);

const makeInput = (): MockInputElement => {
	const el = document.createElement('div') as unknown as MockInputElement;
	el.classList.add('mock-input');
	inputData(el).dataValue = null;
	el.read = () => inputData(el).dataValue;
	el.write = (v: unknown) => {
		inputData(el).dataValue = v;
	};
	el.enable = () => {};
	el.disable = () => {};
	el.update = () => {};
	el.clear = () => {};
	el.tabIndex = 0;
	return el;
};

type MockControl = { root: HTMLElement; api: Record<string, unknown> };
type MockControls = {
	checkBox(): MockControl;
	colorBox(): MockControl;
	keyboardBox(): MockControl;
	customBox(): MockControl;
	detailBox(): MockControl;
	detailSummary(): MockControl;
	numberBox(): MockControl;
	numberVar(): MockControl;
	selectBox(): MockControl;
	textBox(): MockControl;
};

type MockScriptList = HTMLElement & {
	data?: unknown;
	object?: { update(): void };
	history?: { save(): void };
};

interface ParameterPaneElement extends HTMLElement {
	[k: string]: unknown;
	bind: (list: unknown) => void;
	rewrite: () => void;
	update: () => void;
	clear: () => void;
	on: (name: string, cb: (e: unknown) => void) => void;
	createCheckBox: () => void;
	createNumberBox: () => void;
	createTextBox: () => void;
	createSelectBox: () => void;
	createCustomBox: () => void;
	applyAffix: (input: HTMLElement, affix: { prefix?: string; suffix?: string }) => void;
	getData: () => unknown;
}

const makeControls = (): MockControls => {
	const pair = (root: HTMLElement): MockControl => ({ root, api: {} });
	return {
		checkBox: () => {
			const input = makeInput();
			input.classList.add('check-box');
			return pair(input);
		},
		colorBox: () => {
			const input = makeInput();
			input.classList.add('color-box');
			return pair(input);
		},
		keyboardBox: () => {
			const input = makeInput();
			input.classList.add('keyboard-box');
			return pair(input);
		},
		customBox: () => {
			const input = makeInput();
			input.classList.add('custom-box');
			return pair(input);
		},
		detailBox: () => {
			const box = document.createElement('div') as unknown as HTMLElement & {
				meta: unknown;
				data: unknown;
			};
			box.classList.add('detail-box');
			box.meta = null;
			box.data = null;
			return pair(box);
		},
		detailSummary: () => {
			const node = document.createElement('div');
			node.classList.add('detail-summary');
			return pair(node);
		},
		numberBox: () => {
			const input = makeInput();
			input.classList.add('number-box');
			return pair(input);
		},
		numberVar: () => {
			const input = makeInput();
			input.classList.add('number-var');
			return pair(input);
		},
		selectBox: () => {
			const input = makeInput();
			input.classList.add('select-box');
			return pair(input);
		},
		textBox: () => {
			const input = makeInput();
			input.classList.add('text-box');
			return pair(input);
		}
	};
};

/**
 * 类型注册表的 mock：`create` 的入参/返回值都是组件内部类型（`ParameterPaneSelf` /
 * `ParamWrap` 未导出），这里只保证形状够渲染；返回值断言成 `never`，
 * 让 `get` / `create` 的签名本身继续受类型检查（少一个参数或改名都会报错）。
 */
const makeTypeRegistry = () => ({
	get: (type: string) => ({
		create: (_pane: unknown, _param: unknown) => {
			const label = document.createElement('div');
			label.classList.add('text');
			const input = makeInput();
			input.classList.add('type-' + type);
			return { tag: type, label, input } as never;
		}
	})
});

const makeTypeRegistryWithRepeatable = () => ({
	get: (type: string) => ({
		create: (pane: unknown, param: unknown) => {
			if (type === 'repeatable-group') {
				return (
					pane as {
						createRepeatableGroup(parameter: unknown): unknown;
					}
				).createRepeatableGroup(param);
			}
			const label = document.createElement('div');
			label.classList.add('text');
			const input = makeInput();
			input.classList.add('type-' + type);
			return { tag: type, label, input } as never;
		}
	})
});

const makeProps = (overrides: Record<string, unknown> = {}) => ({
	controls: makeControls(),
	typeRegistry: makeTypeRegistry(),
	dataManifest: () => ({ guidMap: {} }),
	plugin: { reconstruct: () => false, checkValidate: () => true },
	localize: (key: string) => key,
	...overrides
});

describe('YMParameterPane', () => {
	it('mounts and exposes api', () => {
		const wrapper = mount(YMParameterPane, { props: makeProps() });
		expect(wrapper.element.classList.contains('parameter-pane')).toBe(true);
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		for (const name of [
			'bind',
			'rewrite',
			'update',
			'clear',
			'on',
			'createCheckBox',
			'createNumberBox',
			'createTextBox',
			'createSelectBox',
			'createCustomBox',
			'applyAffix'
		]) {
			expect(typeof vm[name], name).toBe('function');
		}
	});

	it('update renders parameter rows from script data', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [
								{ key: 'a', type: 'text-box', alias: 'alpha', value: 'A1' },
								{ key: 'b', type: 'number-box', alias: 'beta', value: 5 }
							],
							langMap: { update: () => new Map() },
							manager: { states: {} },
							overview: undefined
						}
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		scriptList.data = [{ id: 's1', parameters: { a: 'A1', b: 5 } }];
		scriptList.object = { update: () => {} };
		scriptList.history = { save: () => {} };
		vm.bind(scriptList);
		vm.update();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.detail-box').length).toBe(1);
		expect(wrapper.element.querySelectorAll('.mock-input').length).toBe(2);
		expect(wrapper.element.querySelector('.text').textContent).toBe('a');
		const inputs = wrapper.element.querySelectorAll('.mock-input');
		expect(inputData(inputs[0]).dataValue).toBe('A1');
		expect(inputData(inputs[1]).dataValue).toBe(5);
		expect(inputData(inputs[0]).parameters).toBeUndefined();
		expect(inputData(inputs[0]).key).toBeUndefined();
	});

	it('window 上的 script-change 命中 meta 时触发 update（useEventListener 通道）', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [
								{ key: 'a', type: 'text-box', alias: 'alpha', value: 'A1' }
							],
							langMap: { update: () => new Map() },
							manager: { states: {} },
							overview: undefined
						}
					}
				})
			}),
			attachTo: document.body
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		scriptList.data = [{ id: 's1', parameters: { a: 'A1' } }];
		scriptList.object = { update: () => {} };
		scriptList.history = { save: () => {} };
		vm.bind(scriptList);
		vm.update();
		await nextTick();

		const meta = (vm.metas as unknown[])[0];
		expect(meta).toBeTruthy();
		// 拆分后 `self` 是组件暴露的 api 对象，元素上的 update 只是过渡镜像；观察点要跟着落到 api 上。
		const exposed = (wrapper.vm as unknown as { $: { exposed: { update: () => void } } }).$
			.exposed;
		const spy = vi.spyOn(exposed, 'update');
		window.dispatchEvent(createPayloadEvent('script-change', { changedMeta: meta }));
		expect(spy).toHaveBeenCalled();
	});

	it('bind wraps param-list object.update', () => {
		const wrapper = mount(YMParameterPane, { props: makeProps() });
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		let updates = 0;
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		scriptList.data = [];
		scriptList.object = {
			update: () => updates++
		};
		vm.bind(scriptList);
		scriptList.object.update();
		expect(updates).toBe(1);
		expect(vm.getData).toBeTypeOf('function');
	});

	it('componentChange updates parameters and dispatches change', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [{ key: 'a', type: 'text-box', alias: 'alpha' }],
							langMap: { update: () => new Map() },
							manager: { states: {} }
						}
					}
				})
			})
		});
		const el = wrapper.element as unknown as ParameterPaneElement;
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		const params = { a: 'A1' };
		scriptList.data = [{ id: 's1', parameters: params }];
		scriptList.object = { update: () => {} };
		scriptList.history = { save: () => {} };
		vm.bind(scriptList);
		vm.update();
		await nextTick();
		const input = wrapper.element.querySelector('.mock-input') as unknown as HTMLElement & {
			[k: string]: unknown;
		};
		inputData(input).dataValue = 'A2';
		let changed = 0;
		el.addEventListener('change', () => changed++);
		input.dispatchEvent(new Event('change', { bubbles: true }));
		expect(params.a).toBe('A2');
		expect(changed).toBe(1);
	});

	it('componentChange with an exposed handle dispatches change on its host element', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [{ key: 'a', type: 'text-box', alias: 'alpha' }],
							langMap: { update: () => new Map() },
							manager: { states: {} }
						}
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const host = document.createElement('div');
		host.classList.add('param-list');
		const params = { a: 'A1' };
		const save = vi.fn();
		const handle = {
			root: host,
			data: [{ id: 's1', parameters: params }],
			object: { update: () => {} },
			history: { editor: { target: {}, meta: {} }, save }
		};
		vm.bind(handle);
		vm.update();
		await nextTick();
		const input = wrapper.element.querySelector('.mock-input') as unknown as HTMLElement & {
			[k: string]: unknown;
		};
		inputData(input).dataValue = 'A2';
		let changed = 0;
		host.addEventListener('change', () => changed++);
		input.dispatchEvent(new Event('change', { bubbles: true }));
		expect(params.a).toBe('A2');
		expect(changed).toBe(1);
		expect(save).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'script-parameter-change', key: 'a' })
		);
	});

	it('clear removes rendered content', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [{ key: 'a', type: 'text-box', alias: 'alpha' }],
							langMap: { update: () => new Map() },
							manager: { states: {} }
						}
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		scriptList.data = [{ id: 's1', parameters: { a: 'A1' } }];
		scriptList.object = { update: () => {} };
		vm.bind(scriptList);
		vm.update();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.mock-input').length).toBe(1);
		vm.clear();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.mock-input').length).toBe(0);
	});

	it('repeatable-group renders Vue rows, adds/removes rows and syncs parameter data', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				typeRegistry: makeTypeRegistryWithRepeatable(),
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [
								{
									key: 'attacks',
									type: 'repeatable-group',
									alias: 'Attacks',
									repeatableGroup: {
										parameters: [
											{ key: 'label', type: 'text-box', value: '' },
											{ key: 'power', type: 'number-box', value: 1 }
										]
									}
								}
							],
							langMap: { update: () => new Map() },
							manager: { states: {} }
						}
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const host = document.createElement('div') as MockScriptList;
		host.classList.add('param-list');
		const params = { attacks: [{ label: 'Slash', power: 12 }] };
		host.data = [{ id: 's1', parameters: params }];
		host.object = { update: () => {} };
		host.history = { save: () => {} };
		let changed = 0;
		host.addEventListener('change', () => changed++);
		vm.bind(host);
		vm.update();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.repeatable-group-row').length).toBe(1);
		let inputs = wrapper.element.querySelectorAll('.mock-input');
		expect(inputs).toHaveLength(2);
		expect(inputData(inputs[0]).dataValue).toBe('Slash');
		expect(inputData(inputs[1]).dataValue).toBe(12);
		(wrapper.element.querySelector('.add-row-btn') as HTMLElement).click();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.repeatable-group-row').length).toBe(2);
		expect(params.attacks).toHaveLength(2);
		inputs = wrapper.element.querySelectorAll('.mock-input');
		inputData(inputs[0]).dataValue = 'Changed';
		inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
		expect(params.attacks[0].label).toBe('Changed');
		expect(changed).toBeGreaterThan(0);
		(wrapper.element.querySelector('.repeatable-group-remove') as HTMLElement).click();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.repeatable-group-row').length).toBe(1);
		expect(params.attacks).toHaveLength(1);
		wrapper.unmount();
	});

	it('configure detailTarget teleports rows into an external grid', async () => {
		const target = document.createElement('div');
		document.body.appendChild(target);
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: {
							parameters: [{ key: 'a', type: 'text-box', alias: 'alpha' }],
							langMap: { update: () => new Map() },
							manager: { states: {} }
						}
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement & {
			configure(options: { detailTarget?: () => HTMLElement | null }): void;
		};
		const scriptList: MockScriptList = document.createElement('div');
		scriptList.classList.add('param-list');
		scriptList.data = [{ id: 's1', parameters: { a: 'A1' } }];
		scriptList.object = { update: () => {} };
		scriptList.history = { save: () => {} };
		vm.bind(scriptList);
		vm.configure({ detailTarget: () => target });
		vm.update();
		await nextTick();
		expect(target.querySelectorAll('.mock-input').length).toBe(1);
		vm.clear();
		await nextTick();
		expect(target.querySelectorAll('.mock-input').length).toBe(0);
		wrapper.unmount();
		target.remove();
	});

	it('applyAffix adds prefix and suffix elements', () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				measureText: () => ({ width: 10 })
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const input = makeInput();
		const innerInput = document.createElement('input');
		input.appendChild(innerInput);
		vm.applyAffix(input, { prefix: '$', suffix: 'px' });
		expect(input.querySelector('.param-affix.left')?.textContent).toBe('$');
		expect(input.querySelector('.param-affix.right')?.textContent).toBe('px');
	});
});
