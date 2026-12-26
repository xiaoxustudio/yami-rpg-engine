import type { BrowserWindow, WebContents } from 'electron';
import type { BrowserWindowExtension } from './types/main.ts';

let editorWindow: (BrowserWindow & BrowserWindowExtension) | null = null;
const playerWindows = new Set<BrowserWindow & BrowserWindowExtension>();

export const setEditorWindow = function (window: (BrowserWindow & BrowserWindowExtension) | null) {
	editorWindow = window;
};

export const getEditorWindow = function (): (BrowserWindow & BrowserWindowExtension) | null {
	return editorWindow;
};

export const isEditorAlive = function (): boolean {
	return editorWindow !== null && !editorWindow.isDestroyed();
};

export const registerPlayerWindow = function (window: BrowserWindow & BrowserWindowExtension) {
	playerWindows.add(window);
	window.once('closed', () => {
		playerWindows.delete(window);
	});
};

export const isPlayerWebContents = function (contents: WebContents): boolean {
	for (const window of playerWindows) {
		if (window.isDestroyed()) {
			playerWindows.delete(window);
			continue;
		}
		if (window.webContents === contents) return true;
	}
	return false;
};
