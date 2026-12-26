import type { WebContents } from 'electron';
import { CHANNELS } from '../src/services/ipc/channels.ts';
import { getEditorWindow, isPlayerWebContents } from './window-registry.ts';

const PLAYER_ALLOWED_CHANNELS = new Set<string>([
	CHANNELS.invoke.writeFile,
	CHANNELS.invoke.relaunchApp,
	CHANNELS.invoke.getDirPath,
	CHANNELS.on.setDevicePixelRatio,
	CHANNELS.on.forceCloseWindow,
	CHANNELS.on.getCommandLineSwitch,
	CHANNELS.on.addCommandLineSwitch,
	CHANNELS.on.removeCommandLineSwitch,
	CHANNELS.on.hasCommandLineSwitch
]);

export function isEditorSender(sender: WebContents): boolean {
	const editor = getEditorWindow();
	return editor !== null && !editor.isDestroyed() && editor.webContents === sender;
}

export function isPlayerSender(sender: WebContents): boolean {
	return isPlayerWebContents(sender);
}

export function requireEditorSender(sender: WebContents): void {
	if (!isEditorSender(sender)) {
		throw new Error('[yami] IPC channel is not allowed for this window');
	}
}

export function isChannelAllowedForSender(channel: string, sender: WebContents): boolean {
	if (isEditorSender(sender)) return true;
	if (isPlayerSender(sender)) return PLAYER_ALLOWED_CHANNELS.has(channel);
	return false;
}
