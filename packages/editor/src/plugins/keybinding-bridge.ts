import type { CommandContribution, Disposable } from '@open-yami/plugin-sdk';
import type { ContributionRecord, PluginHost } from '@open-yami/plugin-host';
import { Toast } from '@app/components/toast';

export interface ParsedKeybinding {
	readonly code: string;
	readonly ctrl: boolean;
	readonly meta: boolean;
	readonly shift: boolean;
	readonly alt: boolean;
	readonly source: string;
}

const SPECIAL_KEYS: Record<string, string> = {
	enter: 'Enter',
	return: 'Enter',
	escape: 'Escape',
	esc: 'Escape',
	space: 'Space',
	tab: 'Tab',
	backspace: 'Backspace',
	delete: 'Delete',
	insert: 'Insert',
	home: 'Home',
	end: 'End',
	pageup: 'PageUp',
	pagedown: 'PageDown',
	arrowup: 'ArrowUp',
	up: 'ArrowUp',
	arrowdown: 'ArrowDown',
	down: 'ArrowDown',
	arrowleft: 'ArrowLeft',
	left: 'ArrowLeft',
	arrowright: 'ArrowRight',
	right: 'ArrowRight',
	'`': 'Backquote',
	'-': 'Minus',
	'=': 'Equal',
	'[': 'BracketLeft',
	']': 'BracketRight',
	'\\': 'Backslash',
	';': 'Semicolon',
	"'": 'Quote',
	',': 'Comma',
	'.': 'Period',
	'/': 'Slash'
};

function isMacPlatform(): boolean {
	if (typeof navigator === 'undefined') return false;
	const platform =
		(navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
			?.platform ??
		navigator.platform ??
		'';
	return /mac|iphone|ipad/i.test(platform);
}

function normalizeCode(token: string): string | null {
	const lower = token.toLowerCase();
	if (SPECIAL_KEYS[lower]) return SPECIAL_KEYS[lower];
	if (/^f([1-9]|1[0-9]|2[0-4])$/.test(lower)) return `F${lower.slice(1)}`;
	if (/^[a-z]$/.test(lower)) return `Key${lower.toUpperCase()}`;
	if (/^[0-9]$/.test(lower)) return `Digit${lower}`;
	return null;
}

export function parseKeybinding(input: string): ParsedKeybinding | null {
	const tokens = input
		.split('+')
		.map((token) => token.trim())
		.filter((token) => token.length > 0);
	if (tokens.length === 0) return null;
	const code = normalizeCode(tokens[tokens.length - 1]);
	if (!code) return null;
	let ctrl = false;
	let meta = false;
	let shift = false;
	let alt = false;
	for (const raw of tokens.slice(0, -1)) {
		const modifier = raw.toLowerCase();
		if (modifier === 'mod') {
			if (isMacPlatform()) meta = true;
			else ctrl = true;
		} else if (modifier === 'ctrl' || modifier === 'control') {
			ctrl = true;
		} else if (
			modifier === 'meta' ||
			modifier === 'cmd' ||
			modifier === 'command' ||
			modifier === 'super'
		) {
			meta = true;
		} else if (modifier === 'shift') {
			shift = true;
		} else if (modifier === 'alt' || modifier === 'option') {
			alt = true;
		} else {
			return null;
		}
	}
	return { code, ctrl, meta, shift, alt, source: input };
}

export function matchesKeybinding(binding: ParsedKeybinding, event: KeyboardEvent): boolean {
	if (
		event.ctrlKey !== binding.ctrl ||
		event.metaKey !== binding.meta ||
		event.shiftKey !== binding.shift ||
		event.altKey !== binding.alt
	) {
		return false;
	}
	return event.code === binding.code || event.key === binding.code;
}

function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	const tag = target.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function installKeybindings(host: PluginHost, target: Window = window): Disposable {
	let bindings: Array<{
		binding: ParsedKeybinding;
		record: ContributionRecord<CommandContribution>;
	}> = [];

	const rebuild = (): void => {
		bindings = [];
		for (const record of host.registry.list('commands')) {
			const keybindings = record.contribution.keybindings;
			if (!Array.isArray(keybindings)) continue;
			for (const keybinding of keybindings) {
				if (typeof keybinding !== 'string') continue;
				const parsed = parseKeybinding(keybinding);
				if (parsed) bindings.push({ binding: parsed, record });
			}
		}
	};

	rebuild();
	const subscription = host.registry.subscribe(rebuild);
	const onKeydown = (event: KeyboardEvent): void => {
		if (event.defaultPrevented || event.repeat) return;
		if (isEditableTarget(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey)
			return;
		for (const entry of bindings) {
			if (!matchesKeybinding(entry.binding, event)) continue;
			event.preventDefault();
			event.stopPropagation();
			const commandId = entry.record.id;
			void host.executeCommand(commandId).catch((error: unknown) => {
				Toast.error(error instanceof Error ? error.message : String(error));
			});
			return;
		}
	};
	target.addEventListener('keydown', onKeydown, true);
	return {
		dispose: () => {
			subscription.dispose();
			target.removeEventListener('keydown', onKeydown, true);
		}
	};
}
