import { beforeEach, describe, expect, it, vi } from 'vitest';

const windowOpen = vi.hoisted(() => vi.fn());
const requestFocus = vi.hoisted(() => vi.fn());
const generate64bit = vi.hoisted(() =>
	vi.fn<() => string>().mockReturnValueOnce('existing').mockReturnValueOnce('new-id')
);
const spritesList = vi.hoisted(() => ({ data: [{ id: 'existing' }] }));
const animation = vi.hoisted(() => ({
	planToSave: vi.fn(),
	history: {},
	loadTextures: vi.fn(),
	sprites: null as unknown
}));

vi.mock('@app/composables/animation-nodes', () => ({
	animationNodes: { pickHandle: () => null }
}));
vi.mock('@app/animation/animation-window.ts', () => ({ Animation: animation }));
vi.mock('@app/commands/command-object.ts', () => ({
	Command: {
		parseFileName: (id: string) => id,
		removeTextTags: (value: string) => value
	}
}));
vi.mock('@app/directives/focus', () => ({ requestFocus }));
vi.mock('@app/services/file-system/guid.ts', () => ({
	GUID: { generate64bit }
}));
vi.mock('@app/composables/useParamHistory', () => ({
	ParamHistory: class {
		constructor() {}
	}
}));
vi.mock('@app/tools/window-object.ts', () => ({
	Window: { open: windowOpen, close: vi.fn() }
}));
vi.mock('@app/inspector/inspector.ts', () => ({ Inspector: {} }));
vi.unmock('@app/inspector/file-animation-page.ts');

const { Inspector } = await import('@app/inspector/inspector.ts');
const { fileAnimationSpriteForm } = await import('../file-animation-page.ts');

interface SpriteList {
	list: { data: { id: string }[] };
	spriteId: string;
	createExclusionMap(): Record<string, boolean>;
	createSpriteId(exclusions?: Record<string, boolean>): string;
	open(data?: {
		name?: string;
		id?: string;
		image?: string;
		hframes?: number;
		vframes?: number;
	}): void;
	onPaste(list: unknown, copies: Array<{ id: string }>): void;
}

const spriteList = (): SpriteList => {
	const animationState = Inspector as unknown as {
		fileAnimation: { sprites: SpriteList };
	};
	return animationState.fileAnimation.sprites;
};

describe('FileAnimation 精灵图列表', () => {
	beforeEach(() => {
		generate64bit.mockReset();
		generate64bit.mockReturnValueOnce('existing').mockReturnValueOnce('new-id');
		spriteList().list = spritesList;
		windowOpen.mockClear();
		requestFocus.mockClear();
	});

	it('创建精灵图时通过 this 生成不与现有列表冲突的 id', () => {
		expect(spriteList().createSpriteId()).toBe('new-id');
	});

	it('打开精灵图窗口时自动生成 id 并填充表单', () => {
		spriteList().open();

		expect(windowOpen).toHaveBeenCalledWith('fileAnimation-sprite');
		expect(spriteList().spriteId).toBe('new-id');
		expect(fileAnimationSpriteForm).toEqual({
			name: '',
			image: '',
			hframes: 1,
			vframes: 1
		});
		expect(requestFocus).toHaveBeenCalledWith('fileAnimation-sprite-name');
	});

	it('粘贴时给重复 id 重新生成唯一 id', () => {
		const copies = [{ id: 'existing' }];
		spriteList().onPaste(spritesList, copies);
		expect(copies[0].id).toBe('new-id');
	});
});
