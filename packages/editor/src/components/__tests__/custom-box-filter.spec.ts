import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CustomBox from '@app/components/common/CustomBox.vue';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

vi.mock('@app/components/custom-box-opts', () => ({ customBoxOptions: {} }));

type FilterElement = HTMLElement & { filter?: string };

describe('CustomBox：filter 必须落到元素自有属性（选择器读的是它）', () => {
	let wrapper: ReturnType<typeof mount> | null = null;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	const mountBox = async (id: string, filter: string) => {
		wrapper = mount(CustomBox, {
			props: { id, type: 'file', filter, modelValue: '' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		return document.getElementById(id) as FilterElement;
	};

	it('挂载时把 filter prop 写到 el.filter（attribute 也保留）', async () => {
		const el = await mountBox('custom-box-filter-file', 'animation');

		expect(el.filter, '选择器读 el.filter，缺了就会列出全部资源').toBe('animation');
		expect(el.getAttribute('filter')).toBe('animation');
	});

	it('filter prop 变化后跟着同步', async () => {
		const el = await mountBox('custom-box-filter-change', 'animation');

		await wrapper!.setProps({ filter: 'image' });

		expect(el.filter).toBe('image');
	});
});
