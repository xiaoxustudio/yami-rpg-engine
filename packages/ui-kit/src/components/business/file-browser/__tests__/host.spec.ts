import { describe, expect, it, vi } from 'vitest';
import {
	CLIPBOARD_DEFAULTS,
	createIconClipHost,
	DATA_DEFAULTS,
	DIRECTORY_READ_DEFAULTS,
	DIRECTORY_WRITE_DEFAULTS,
	EDITOR_DEFAULTS,
	FILE_SYSTEM_DEFAULTS,
	GL_DEFAULTS,
	LOCALIZE_DEFAULTS,
	PATH_DEFAULTS,
	REFERENCE_DEFAULTS,
	WINDOW_DEFAULTS
} from '@ui-kit/components/business/file-browser/host';

describe('createIconClipHost（可选宿主钩子 → no-op）', () => {
	it('宿主没接时是 no-op', () => {
		const host = createIconClipHost();
		expect(() => host(document.createElement('i'), '/a.png', 0, 0, 16, 16)).not.toThrow();
	});

	it('接了钩子就原样转发 6 个参数', () => {
		const apply = vi.fn();
		const icon = document.createElement('i');
		createIconClipHost(apply)(icon, '/a.png', 1, 2, 3, 4);
		expect(apply).toHaveBeenCalledWith(icon, '/a.png', 1, 2, 3, 4);
	});
});

describe('宿主默认实现（withDefaults 复用）', () => {
	it('目录只读默认值：空实现、更新返回 false', async () => {
		expect(DIRECTORY_READ_DEFAULTS.sortFiles([])).toBeUndefined();
		expect(DIRECTORY_READ_DEFAULTS.getFolder('/a')).toBeNull();
		expect(DIRECTORY_READ_DEFAULTS.assets).toBeNull();
		expect(DIRECTORY_READ_DEFAULTS.inoMap).toEqual({});
		await expect(DIRECTORY_READ_DEFAULTS.update()).resolves.toBe(false);
	});

	it('目录读写默认值：变更类操作都是 resolved promise', async () => {
		await expect(DIRECTORY_WRITE_DEFAULTS.deleteFiles([])).resolves.toBeUndefined();
		await expect(DIRECTORY_WRITE_DEFAULTS.moveFiles('/a', [])).resolves.toBeUndefined();
		await expect(DIRECTORY_WRITE_DEFAULTS.copyFiles('/a', [], 'p-')).resolves.toBeUndefined();
		await expect(DIRECTORY_WRITE_DEFAULTS.saveFiles([])).resolves.toBeUndefined();
		await expect(DIRECTORY_WRITE_DEFAULTS.readdir(['/a'])).resolves.toEqual([]);
	});

	it('文件系统默认值：路径恒等、对话框给空结果', async () => {
		expect(FILE_SYSTEM_DEFAULTS.path('a')).toBe('a');
		expect(FILE_SYSTEM_DEFAULTS.route('a')).toBe('a');
		expect(FILE_SYSTEM_DEFAULTS.getPath('guid')).toBe('guid');
		expect(FILE_SYSTEM_DEFAULTS.getFileName('/d', 'n', '.x')).toEqual({
			path: '/d/n.x',
			route: '/d/n.x'
		});
		expect(FILE_SYSTEM_DEFAULTS.existsSync('/a')).toBe(false);
		await expect(FILE_SYSTEM_DEFAULTS.showOpenDialog({})).resolves.toEqual({ filePaths: [] });
		await expect(FILE_SYSTEM_DEFAULTS.showSaveDialog({})).resolves.toEqual({});
		await expect(FILE_SYSTEM_DEFAULTS.stat('/a')).resolves.toEqual({});
	});

	it('路径默认值：dirname/basename 不可知时就给空串，resolve 用 / 拼接', () => {
		expect(PATH_DEFAULTS.dirname('/a/b')).toBe('');
		expect(PATH_DEFAULTS.extname('a.txt')).toBe('');
		expect(PATH_DEFAULTS.basename('a.txt')).toBe('a.txt');
		expect(PATH_DEFAULTS.normalize('a')).toBe('a');
		expect(PATH_DEFAULTS.slash('a')).toBe('a');
		expect(PATH_DEFAULTS.resolve('a', 'b')).toBe('a/b');
	});

	it('其余默认值：本地化空串、清单空 map、窗口/剪贴板/引用给空值', () => {
		expect(LOCALIZE_DEFAULTS.createGetter('k')('x')).toBe('');
		expect(DATA_DEFAULTS.manifest.guidMap).toEqual({});
		expect(WINDOW_DEFAULTS.getTopWindow()).toBeNull();
		expect(CLIPBOARD_DEFAULTS.read('copy')).toBeNull();
		expect(REFERENCE_DEFAULTS.findRelated('guid')).toBeNull();
		expect(GL_DEFAULTS.maxTexSize).toBe(0);
		expect(EDITOR_DEFAULTS.config.dialogs).toEqual({});
	});
});
