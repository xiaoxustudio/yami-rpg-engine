import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import YMCustomBox from '@ui-kit/components/business/YMCustomBox/YMCustomBox.vue';

type CustomBoxVm = {
	write(value: unknown): void;
	read(): unknown;
	input(value: unknown): void;
	enable(): void;
	disable(): void;
};

const testWindow = window as unknown as { __opened?: unknown };

const makeProps = (overrides: Record<string, unknown> = {}) => ({
	getters: {
		actor: (_el: HTMLElement) => {
			testWindow.__opened = 'actor';
		},
		file: (_el: HTMLElement) => {
			testWindow.__opened = 'file';
		}
	},
	parsers: {
		actor: (value: unknown) => ({ text: (value as { name?: string } | null)?.name ?? 'None' }),
		file: (value: unknown) => ({
			text: (value as string) || 'no file',
			invalid: value === 'bad'
		})
	},
	localize: (key: string) => key,
	...overrides
});

describe('YMCustomBox', () => {
	it('mounts and exposes api', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps() });
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		const exposed = vm as unknown as Record<string, unknown>;
		for (const name of ['read', 'write', 'input', 'enable', 'disable', 'focus', 'on']) {
			expect(typeof exposed[name], name).toBe('function');
		}
	});

	it('write displays parsed text', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps({ type: 'actor' }) });
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		vm.write({ name: 'Hero' });
		expect(el.querySelector('.custom-box-text')!.textContent).toBe('Hero');
		expect(vm.read()).toEqual({ name: 'Hero' });
	});

	it('write with invalid marks error class', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps({ type: 'file' }) });
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		vm.write('bad');
		expect(el.querySelector('.custom-box-text')!.classList.contains('invalid')).toBe(true);
		vm.write('good.png');
		expect(el.querySelector('.custom-box-text')!.classList.contains('invalid')).toBe(false);
	});

	it('click opens getter for type', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps({ type: 'actor' }) });
		const el = wrapper.element as unknown as HTMLElement;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(testWindow.__opened).toBe('actor');
		delete testWindow.__opened;
	});

	it('getter 收到「元素 + 实例能力」的桥接对象（元素上没有方法也能 read/input）', () => {
		let received:
			| (HTMLElement & { read?: () => unknown; input?: (v: unknown) => void })
			| null = null;
		const wrapper = mount(YMCustomBox, {
			props: makeProps({
				type: 'actor',
				getters: {
					actor: (el: HTMLElement) => {
						received = el as never;
					}
				}
			})
		});
		const el = wrapper.element as unknown as HTMLElement;
		el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		expect(received).toBeInstanceOf(HTMLElement);
		expect(typeof received!.read).toBe('function');
		expect(typeof received!.input).toBe('function');
		expect(received!.id).toBe(el.id);
	});

	it('unknown type renders raw value', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps({ type: 'unknown-type' }) });
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		vm.write('raw-value');
		expect(el.querySelector('.custom-box-text')!.textContent).toBe('raw-value');
	});

	it('input dispatches change and events', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps({ type: 'actor' }) });
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		let changed = 0;
		el.addEventListener('change', () => changed++);
		vm.input({ name: 'New' });
		expect(vm.read()).toEqual({ name: 'New' });
		expect(changed).toBe(1);
	});

	it('enable and disable toggle class', () => {
		const wrapper = mount(YMCustomBox, { props: makeProps() });
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		vm.disable();
		expect(el.classList.contains('disabled')).toBe(true);
		vm.enable();
		expect(el.classList.contains('disabled')).toBe(false);
	});

	it('drop accepts browser active file', () => {
		const wrapper = mount(YMCustomBox, {
			props: makeProps({
				type: 'file',
				browser: () => ({
					dragging: true,
					body: { activeFile: { type: 'image', meta: { guid: 'g1' } } }
				})
			})
		});
		const el = wrapper.element as unknown as HTMLElement;
		const vm = wrapper.vm as unknown as CustomBoxVm;
		// 方法只在实例上（元素只剩 DOM）
		expect(typeof (wrapper.element as unknown as { write?: unknown }).write).toBe('undefined');
		const makeDrag = (type: string): Event => {
			const e = new Event(type, { bubbles: true });
			(e as unknown as Event & { dataTransfer?: { dropEffect: string } }).dataTransfer = {
				dropEffect: ''
			};
			return e;
		};
		el.dispatchEvent(makeDrag('dragover'));
		expect(el.classList.contains('dragover')).toBe(true);
		el.dispatchEvent(makeDrag('drop'));
		expect(vm.read()).toBe('g1');
		expect(el.querySelector('.custom-box-text')!.textContent).toBe('g1');
	});
});

describe('无数据时显示 None（null/undefined/空串）', () => {
	const parserProps = {
		parsers: {
			file: (value: unknown) => ({
				// oxlint-disable-next-line no-base-to-string
				text: value == null || value === '' ? 'None' : String(value)
			}),
			actor: (value: unknown) => ({
				// oxlint-disable-next-line no-base-to-string
				text: value == null || value === '' ? 'None' : String(value)
			})
		}
	};

	it('write 空串显示 None', async () => {
		const wrapper = mount(YMCustomBox, {
			props: { ...parserProps, type: 'file', modelValue: '' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const info = wrapper.element.querySelector('.custom-box-text') as HTMLElement;
		expect(info.textContent).toBe('None');
		wrapper.unmount();
	});

	it('write null/undefined 显示 None', async () => {
		const wrapper = mount(YMCustomBox, {
			props: { ...parserProps, type: 'actor' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const vm = wrapper.vm as unknown as { write(v: unknown): void };
		vm.write(null);
		await wrapper.vm.$nextTick();
		const info = wrapper.element.querySelector('.custom-box-text') as HTMLElement;
		expect(info.textContent).toBe('None');
		vm.write(undefined);
		await wrapper.vm.$nextTick();
		expect(info.textContent).toBe('None');
		wrapper.unmount();
	});

	it('有值时正常显示', async () => {
		const wrapper = mount(YMCustomBox, {
			props: { ...parserProps, type: 'file', modelValue: 'guid-1' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const info = wrapper.element.querySelector('.custom-box-text') as HTMLElement;
		expect(info.textContent).toBe('guid-1');
		wrapper.unmount();
	});
});
