import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toRaw } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useSetObjectPropertyCommandSchema } from '@app/composables/commands/useGetObjectPropertyCommandSchema';

// 资源单例构造时会拉远端清单：单测不联网
vi.mock('@app/module/resource.ts', () => ({}));

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

describe('setObjectProperty 表单：列表字段交给表单副本', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('重开同一条指令（properties 引用不变）时 list 每次都是新数组，列表才有引用可重建', () => {
		const { form, load } = useSetObjectPropertyCommandSchema();
		const params = {
			variable: { type: 'local', key: 'a' },
			valueVariable: { type: 'local', key: 'b' },
			properties: [{ text: 'hp', type: 'number' }]
		};

		load(params);
		const first = toRaw(form.list);
		expect(first).toEqual([{ text: 'hp', type: 'number' }]);
		expect(first).not.toBe(params.properties);

		// 表单侧增删不再写回指令原有的数组
		first!.push({ text: 'mp', type: 'number' } as never);
		expect(params.properties).toHaveLength(1);

		load(params);
		expect(form.list).toEqual([{ text: 'hp', type: 'number' }]);
		expect(toRaw(form.list)).not.toBe(first);
		expect(toRaw(form.list)).not.toBe(params.properties);
	});
});
