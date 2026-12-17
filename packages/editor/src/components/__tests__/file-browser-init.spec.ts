import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { getElementApi, type TextBoxApi } from '@yami/ui-kit';
import FileBrowser from '@app/components/file-browser/FileBrowser.vue';
import { getBrowserStore } from '@app/stores/browser';

vi.mock('electron', () => ({
	ipcRenderer: {
		sendSync: () => false,
		invoke: () => Promise.resolve('')
	}
}));

function appendItem(content: HTMLElement): HTMLElement & { file: { name: string; path: string } } {
	const item = document.createElement('div') as unknown as HTMLElement & {
		file: { name: string; path: string };
	};
	item.classList.add('selected');
	item.file = { name: 'a.png', path: 'a.png' };
	content.appendChild(item);
	return item;
}

describe('FileBrowser 初始化事件注册（时序回归保护）', () => {
	it('挂载后右键项目派发 popup 事件（initialize 重试机制修复时序竞态）', async () => {
		document.body.innerHTML = '';
		const container = document.createElement('div');
		container.id = 'project-browser';
		container.className = 'file-browser';
		document.body.appendChild(container);
		const page = document.createElement('div');
		page.id = 'project';
		document.body.appendChild(page);
		const wrapper = mount(FileBrowser, {
			props: { id: 'project-browser' },
			attachTo: container
		});
		await new Promise((resolve) => setTimeout(resolve, 600));
		// store 现在持有的是 **YMFileBrowser 实例**：pane 句柄是组件实例，DOM 走 `body.el`
		const Browser = getBrowserStore().getBrowser();
		const body = Browser?.body;
		expect(body).toBeTruthy();
		expect(body!.el).toBeTruthy();
		const content = body!.el!.querySelector('.file-body-content') as HTMLElement;
		const item = appendItem(content);
		const listener = vi.fn();
		// 事件注册走实例的 `on()`；元素只用来派发原生指针事件
		body!.on!('popup', listener);
		item.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true }));
		item.dispatchEvent(new PointerEvent('pointerup', { button: 2, bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(listener).toHaveBeenCalled();
		wrapper.unmount();
		container.remove();
		page.remove();
	});

	it('重命名文本框工厂返回带 TextBoxApi 的 Vue TextBox 根元素', async () => {
		let factory: (() => HTMLElement | null) | null = null;
		const StubBrowser = defineComponent({
			name: 'YMFileBrowser',
			props: { createTextBox: { type: Function, default: null } },
			setup(props) {
				factory = props.createTextBox as (() => HTMLElement | null) | null;
				return () => h('div');
			}
		});
		const wrapper = mount(FileBrowser, {
			props: { id: 'project-browser' },
			global: { stubs: { YMFileBrowser: StubBrowser } }
		});
		await nextTick();
		expect(typeof factory).toBe('function');
		const root = factory!();
		expect(root).toBeTruthy();
		expect(root!.classList.contains('text-box')).toBe(true);
		await nextTick();
		const api = getElementApi<TextBoxApi>(root);
		expect(api).toBeTruthy();
		expect(api!.input).toBeInstanceOf(HTMLInputElement);
		api!.write('renamed');
		expect(api!.read()).toBe('renamed');
		api!.setMaxLength(12);
		expect(api!.input?.maxLength).toBe(12);
		wrapper.unmount();
	});
});
