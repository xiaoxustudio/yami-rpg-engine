import { beforeEach, describe, expect, it, vi } from 'vitest';

const menuPopup = vi.hoisted(() => vi.fn());
const list = vi.hoisted(() => ({
	data: [] as unknown[],
	addNodeTo: vi.fn(),
	deleteNode: vi.fn(),
	rename: vi.fn(),
	read: vi.fn()
}));
const particle = vi.hoisted(() => ({
	list,
	setTarget: vi.fn(),
	planToSave: vi.fn(),
	history: null as unknown
}));
const clipboard = vi.hoisted(() => ({
	has: vi.fn(() => true),
	write: vi.fn(),
	read: vi.fn(() => null)
}));

vi.mock('@app/components/menu-list.ts', () => ({ Menu: { popup: menuPopup } }));
vi.mock('@app/i18n', () => ({
	getYamiI18n: () => ({ global: { t: (key: string) => key } })
}));
vi.mock('@app/utils/clipboard', () => ({ GlobalClipboard: clipboard }));
vi.mock('../particle-window.ts', () => ({ Particle: particle }));

await import('../particle-list.ts');

interface PopupItem {
	label?: string;
	click?: () => void;
}

const openPopup = (item: unknown): PopupItem[] => {
	menuPopup.mockClear();
	(particle as unknown as { listPopup: (event: unknown) => void }).listPopup({
		value: item,
		clientX: 10,
		clientY: 20
	});
	expect(menuPopup).toHaveBeenCalledTimes(1);
	return menuPopup.mock.calls[0][1] as PopupItem[];
};

const clickMenu = (items: PopupItem[], label: string): void => {
	const entry = items.find((item) => item.label === label);
	expect(entry, `未找到菜单项 ${label}`).toBeTruthy();
	entry!.click!();
};

describe('粒子图层列表右键菜单', () => {
	beforeEach(() => {
		const methods = list as unknown as Record<string, unknown>;
		methods.create = vi.fn();
		methods.copy = vi.fn();
		methods.paste = vi.fn();
		methods.delete = vi.fn();
		list.addNodeTo.mockClear();
		list.deleteNode.mockClear();
		list.rename.mockClear();
		list.data = [];
		particle.setTarget.mockClear();
		particle.planToSave.mockClear();
		menuPopup.mockClear();
		clipboard.has.mockClear();
		clipboard.write.mockClear();
		clipboard.read.mockClear();
	});

	it('菜单命令通过 Particle.list 调用，不依赖当前 this', () => {
		const methods = list as unknown as Record<string, ReturnType<typeof vi.fn>>;
		const item = { id: 'layer-1' };
		const items = openPopup(item);
		clickMenu(items, 'menuParticleList.copy');
		expect(methods.copy).toHaveBeenCalledWith(item);

		const cutItems = openPopup(item);
		clickMenu(cutItems, 'menuParticleList.cut');
		expect(methods.copy).toHaveBeenCalledTimes(2);
		expect(methods.delete).toHaveBeenCalledWith(item);

		const pasteItems = openPopup(item);
		clickMenu(pasteItems, 'menuParticleList.paste');
		expect(methods.paste).toHaveBeenCalledWith(item);

		const deleteItems = openPopup(item);
		clickMenu(deleteItems, 'menuParticleList.delete');
		expect(methods.delete).toHaveBeenCalledTimes(2);

		const renameItems = openPopup(item);
		clickMenu(renameItems, 'menuParticleList.rename');
		expect(list.rename).toHaveBeenCalledWith(item);

		const insertItems = openPopup(null);
		clickMenu(insertItems, 'menuParticleList.insert');
		expect(methods.create).toHaveBeenCalledWith(null);
	});

	it('键盘快捷键通过 Particle.list 调用复制和粘贴', () => {
		const methods = list as unknown as Record<string, ReturnType<typeof vi.fn>>;
		list.data = [{ id: 'layer-1' }];
		const item = list.data[0];
		list.read.mockReturnValue(item);
		const keydown = (particle as unknown as { listKeydown: (event: KeyboardEvent) => void })
			.listKeydown;
		keydown(new KeyboardEvent('keydown', { code: 'KeyC', ctrlKey: true }));
		expect(methods.copy).toHaveBeenCalledWith(item);
		keydown(new KeyboardEvent('keydown', { code: 'KeyV', ctrlKey: true }));
		expect(methods.paste).toHaveBeenCalledWith();
	});
});
