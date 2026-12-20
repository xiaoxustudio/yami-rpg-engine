import { inspectorPageSync } from '@app/composables/inspector-page-sync';
import { createTestElementRegistry } from '@app/__tests__/test-registry';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testRegisterElement } from '@app/__tests__/test-registry';
const inspectorEls = createTestElementRegistry();
import { mount } from '@vue/test-utils';
import { initYamiI18n } from '@app/i18n';
import UIImagePage from '@app/components/inspector/UIImagePage.vue';
import { controlApi } from '@app/__tests__/control-api';

interface ElementData {
	name: string;
	pointerEvents?: string;
	transform: Partial<Record<string, number>>;
	events: unknown[];
	scripts: unknown[];
}

const uiElement = vi.hoisted(() => ({
	target: null as ElementData | null,
	update: vi.fn()
}));

const uiImage = vi.hoisted(() => ({
	target: null as Record<string, unknown> | null,
	update: vi.fn()
}));

vi.mock('@app/inspector/inspector.ts', () => ({
	Inspector: {
		uiElement,
		uiImage,
		getKey: (el: HTMLElement) => el.id.slice(el.id.indexOf('-') + 1)
	}
}));

vi.mock('@app/stores/ui', () => ({
	useUIStore: () => ({ syncState: vi.fn() }),
	getUIStore: () => ({
		history: null,
		target: null,
		state: 'closed',
		updateTarget: vi.fn(),
		planToSave: vi.fn(),
		requestRendering: vi.fn()
	})
}));

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

describe('UIImagePage（uiElement inspector 响应式双向绑定桥接）', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
		uiElement.target = null;
		uiElement.update.mockClear();
		uiImage.update.mockClear();
	});

	const mountPage = async () => {
		const host = document.createElement('div');
		host.id = 'uiImage-vue-mount';
		document.body.appendChild(host);
		testRegisterElement(inspectorEls, host.id, host);
		const wrapper = mount(UIImagePage, {
			attachTo: document.body,
			global: { plugins: [initYamiI18n()] }
		});
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		return wrapper;
	};

	const makeElement = (overrides: Partial<ElementData> = {}): ElementData => ({
		name: 'Image 1',
		pointerEvents: 'enabled',
		transform: {
			anchorX: 0.5,
			anchorY: 0.5,
			x: 10,
			x2: 0,
			y: 20,
			y2: 0,
			width: 100,
			width2: 0,
			height: 50,
			height2: 0,
			rotation: 45,
			scaleX: 1,
			scaleY: 1,
			skewX: 0,
			skewY: 0,
			opacity: 1
		},
		events: [],
		scripts: [],
		...overrides
	});

	const read = (id: string) => controlApi<{ read?(): unknown }>(id).read?.();

	it('onMounted 挂载 sync 桥接到 #uiImage-vue-mount 容器', async () => {
		const wrapper = await mountPage();
		expect(typeof inspectorPageSync.uiImage.get()?.sync).toBe('function');
		wrapper.unmount();
	});

	it('sync 桥接把 legacy target 渲染到控件（open 后初始化）', async () => {
		const wrapper = await mountPage();
		uiElement.target = makeElement();
		inspectorPageSync.uiImage.get()?.sync();
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		expect(read('uiElement-name')).toBe('Image 1');
		expect(read('uiElement-pointerEvents')).toBe('enabled');
		expect(read('uiElement-transform-anchorX')).toBe(0.5);
		expect(read('uiElement-transform-anchorY')).toBe(0.5);
		expect(read('uiElement-transform-x')).toBe(10);
		expect(read('uiElement-transform-y')).toBe(20);
		expect(read('uiElement-transform-width')).toBe(100);
		expect(read('uiElement-transform-height')).toBe(50);
		expect(read('uiElement-transform-rotation')).toBe(45);
		expect(read('uiElement-transform-opacity')).toBe(1);
		wrapper.unmount();
	});

	it('切换 target 后再次 sync 更新控件显示', async () => {
		const wrapper = await mountPage();
		uiElement.target = makeElement();
		inspectorPageSync.uiImage.get()?.sync();
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		uiElement.target = makeElement({ name: 'Image 2', transform: { x: 99, rotation: 0 } });
		inspectorPageSync.uiImage.get()?.sync();
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		expect(read('uiElement-name')).toBe('Image 2');
		expect(read('uiElement-transform-x')).toBe(99);
		expect(read('uiElement-transform-rotation')).toBe(0);
		wrapper.unmount();
	});

	it('控件 input 经 composable onParamInput 调用 update 并保持 form 与 target 同步', async () => {
		const wrapper = await mountPage();
		uiElement.target = makeElement();
		inspectorPageSync.uiImage.get()?.sync();
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		uiElement.update.mockImplementation((target: ElementData, key: string, value: unknown) => {
			(target as unknown as Record<string, unknown>)[key] = value;
		});
		const input = document.getElementById('uiElement-name')?.querySelector('input');
		expect(input).toBeTruthy();
		input!.value = 'Image 3';
		input!.focus();
		input!.dispatchEvent(new Event('input', { bubbles: true }));
		expect(uiElement.update).toHaveBeenCalled();
		await wrapper.vm.$nextTick();
		expect(read('uiElement-name')).toBe('Image 3');
		wrapper.unmount();
	});

	it('页管理器切换时共享折叠面板跟随当前 UI 页', async () => {
		const manager = document.createElement('div') as HTMLElement & {
			active?: HTMLElement | null;
		};
		manager.id = 'inspector-page-manager';
		const makePage = (value: string) => {
			const page = document.createElement('div');
			page.className = 'page-frame';
			page.setAttribute('value', value);
			const head = document.createElement('div');
			head.className = 'uiElement-shared-head';
			const tail = document.createElement('div');
			tail.className = 'uiElement-shared-tail';
			page.append(head, tail);
			return { page, head, tail };
		};
		const image = makePage('uiImage');
		const windowPage = makePage('uiWindow');
		manager.append(image.page, windowPage.page);
		document.body.appendChild(manager);
		const wrapper = await mountPage();
		manager.active = windowPage.page;
		manager.dispatchEvent(new Event('switch'));
		await wrapper.vm.$nextTick();
		for (const id of ['uiElement-general-group', 'uiElement-transform-group']) {
			expect(windowPage.head.contains(document.getElementById(id))).toBe(true);
		}
		for (const id of [
			'uiElement-events-group',
			'uiElement-scripts-group',
			'uiElement-parameter-pane'
		]) {
			expect(windowPage.tail.contains(document.getElementById(id))).toBe(true);
		}
		manager.active = image.page;
		manager.dispatchEvent(new Event('switch'));
		await wrapper.vm.$nextTick();
		for (const id of ['uiElement-general-group', 'uiElement-transform-group']) {
			expect(image.head.contains(document.getElementById(id))).toBe(true);
		}
		for (const id of [
			'uiElement-events-group',
			'uiElement-scripts-group',
			'uiElement-parameter-pane'
		]) {
			expect(image.tail.contains(document.getElementById(id))).toBe(true);
		}
		wrapper.unmount();
		manager.remove();
	});
});
