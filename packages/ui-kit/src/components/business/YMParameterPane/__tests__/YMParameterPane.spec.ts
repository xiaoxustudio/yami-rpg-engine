import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, ref } from 'vue';
import YMParameterPane from '@ui-kit/components/business/YMParameterPane/YMParameterPane.vue';
import { elementDataOf } from '@ui-kit/utils/element-data';
import { createPayloadEvent } from '@ui-kit/utils/payload-event';

const MockControl = defineComponent({
	name: 'MockControl',
	props: {
		tag: { type: String, default: '' }
	},
	emits: ['update:modelValue', 'input', 'change'],
	setup(props, { expose }) {
		const root = ref<HTMLElement | null>(null);
		const value = ref<unknown>(null);
		const read = (): unknown => value.value;
		const write = (next: unknown): void => {
			value.value = next;
		};
		const enable = vi.fn();
		const disable = vi.fn();
		expose({ root, read, write, enable, disable });
		return () => {
			const current = value.value;
			const display =
				typeof current === 'object'
					? JSON.stringify(current)
					: current === undefined || current === null
						? ''
						: String(current as string | number | boolean);
			return h('div', {
				ref: root,
				class: ['mock-input', `type-${props.tag}`],
				'data-value': display
			});
		};
	}
});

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
	configure: (options: { detailTarget?: () => HTMLElement | null }) => void;
	getData: () => unknown;
}

const makeControls = () => ({
	checkBox: MockControl,
	colorBox: MockControl,
	keyboardBox: MockControl,
	customBox: MockControl,
	numberBox: MockControl,
	numberVar: MockControl,
	selectBox: MockControl,
	textBox: MockControl,
	paramList: MockControl
});

const makeTypeRegistry = () => ({
	get: (type: string) => ({
		create: (_pane: unknown, _param: unknown) => ({
			tag: type as never,
			props: { tag: type }
		})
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

const makeScriptList = (
	data: unknown,
	params: Record<string, unknown> | null,
	onSave?: () => void
): MockScriptList => {
	const host = document.createElement('div') as MockScriptList;
	host.classList.add('param-list');
	host.data = data;
	host.object = { update: () => {} };
	host.history = onSave ? { save: onSave } : { save: () => {} };
	if (params) host.setAttribute('data-params', '');
	return host;
};

const metaWith = (parameters: unknown[]) => ({
	parameters,
	langMap: { update: () => new Map() },
	manager: { states: {} }
});

describe('YMParameterPane', () => {
	it('mounts and exposes api', () => {
		const wrapper = mount(YMParameterPane, { props: makeProps() });
		expect(wrapper.element.classList.contains('parameter-pane')).toBe(true);
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		for (const name of ['bind', 'rewrite', 'update', 'clear', 'on', 'configure']) {
			expect(typeof vm[name], name).toBe('function');
		}
	});

	it('update renders parameter rows from Vue control components', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([
							{ key: 'a', type: 'text-box', alias: 'alpha', value: 'A1' },
							{ key: 'b', type: 'number-box', alias: 'beta', value: 5 }
						])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		vm.bind(
			makeScriptList([{ id: 's1', parameters: { a: 'A1', b: 5 } }], {
				a: 'A1',
				b: 5
			})
		);
		vm.update();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.detail-box').length).toBe(1);
		const controls = wrapper.findAllComponents(MockControl);
		expect(controls).toHaveLength(2);
		expect(wrapper.element.querySelector('.text').textContent).toBe('a');
		expect(controls[0].element.classList.contains('type-text-box')).toBe(true);
		expect(controls[1].element.classList.contains('type-number-box')).toBe(true);
		expect((controls[0].vm as unknown as { read(): unknown }).read()).toBe('A1');
		expect((controls[1].vm as unknown as { read(): unknown }).read()).toBe(5);
		const metadata = elementDataOf<{ parameters?: unknown; key?: unknown }>(
			controls[0].element as HTMLElement
		);
		expect(metadata.parameters).toBeUndefined();
		expect(metadata.key).toBeUndefined();
	});

	it('window 上的 script-change 命中 meta 时触发 update（useEventListener 通道）', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha', value: 'A1' }])
					}
				})
			}),
			attachTo: document.body
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		vm.bind(
			makeScriptList([{ id: 's1', parameters: { a: 'A1' } }], {
				a: 'A1'
			})
		);
		vm.update();
		await nextTick();
		const meta = (vm.metas as unknown[])[0];
		expect(meta).toBeTruthy();
		const exposed = (wrapper.vm as unknown as { $: { exposed: { update: () => void } } }).$
			.exposed;
		const spy = vi.spyOn(exposed, 'update');
		window.dispatchEvent(createPayloadEvent('script-change', { changedMeta: meta }));
		expect(spy).toHaveBeenCalled();
	});

	it('binds tree-list handle through its element and read method', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha' }])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const hostElement = document.createElement('div');
		hostElement.classList.add('tree-list');
		const selected = { id: 's1', parameters: { a: 'TreeValue' } };
		const handle = {
			element: hostElement,
			root: {},
			read: () => selected
		};
		vm.bind(handle);
		vm.update();
		await nextTick();
		const control = wrapper.findComponent(MockControl);
		expect((control.vm as unknown as { read(): unknown }).read()).toBe('TreeValue');
	});

	it('bind wraps param-list object.update', () => {
		const wrapper = mount(YMParameterPane, { props: makeProps() });
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		let updates = 0;
		const scriptList = makeScriptList([], null);
		scriptList.object = {
			update: () => updates++
		};
		vm.bind(scriptList);
		scriptList.object.update();
		expect(updates).toBe(1);
		expect(vm.getData).toBeTypeOf('function');
	});

	it('control emit updates parameters and dispatches change', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha' }])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		const params = { a: 'A1' };
		const host = makeScriptList([{ id: 's1', parameters: params }], params);
		vm.bind(host);
		vm.update();
		await nextTick();
		const control = wrapper.findComponent(MockControl);
		control.vm.$emit('change', 'A2');
		await nextTick();
		expect(params.a).toBe('A2');
		let changed = 0;
		host.addEventListener('change', () => changed++);
		control.vm.$emit('change', 'A3');
		await nextTick();
		expect(changed).toBe(1);
		expect(params.a).toBe('A3');
	});

	it('control change with an exposed handle dispatches change and saves history', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha' }])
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
		const control = wrapper.findComponent(MockControl);
		control.vm.$emit('change', 'A2');
		await nextTick();
		expect(params.a).toBe('A2');
		expect(save).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'script-parameter-change', key: 'a', value: 'A1' })
		);
	});

	it('clear removes rendered content', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha' }])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		vm.bind(makeScriptList([{ id: 's1', parameters: { a: 'A1' } }], { a: 'A1' }));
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
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([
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
						])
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
		let controls = wrapper.findAllComponents(MockControl);
		expect(controls).toHaveLength(2);
		expect((controls[0].vm as unknown as { read(): unknown }).read()).toBe('Slash');
		expect((controls[1].vm as unknown as { read(): unknown }).read()).toBe(12);
		(wrapper.element.querySelector('.add-row-btn') as HTMLElement).click();
		await nextTick();
		expect(wrapper.element.querySelectorAll('.repeatable-group-row').length).toBe(2);
		expect(params.attacks).toHaveLength(2);
		controls = wrapper.findAllComponents(MockControl);
		controls[0].vm.$emit('change', 'Changed');
		await nextTick();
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
						s1: metaWith([{ key: 'a', type: 'text-box', alias: 'alpha' }])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		vm.bind(makeScriptList([{ id: 's1', parameters: { a: 'A1' } }], { a: 'A1' }));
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

	it('renders prefix and suffix affixes from parameter definitions', async () => {
		const wrapper = mount(YMParameterPane, {
			props: makeProps({
				measureText: () => ({ width: 10 }),
				dataManifest: () => ({
					guidMap: {
						s1: metaWith([
							{
								key: 'a',
								type: 'number-box',
								alias: 'alpha',
								prefix: '$',
								suffix: 'px'
							}
						])
					}
				})
			})
		});
		const vm = wrapper.vm as unknown as ParameterPaneElement;
		vm.bind(makeScriptList([{ id: 's1', parameters: { a: 5 } }], { a: 5 }));
		vm.update();
		await nextTick();
		expect(wrapper.find('.param-affix.left').text()).toBe('$');
		expect(wrapper.find('.param-affix.right').text()).toBe('px');
		const control = wrapper.find('.param-control').element as HTMLElement;
		expect(control.style.paddingLeft).toBe('18px');
		expect(control.style.paddingRight).toBe('18px');
		expect('applyAffix' in vm).toBe(false);
	});
});
