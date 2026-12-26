import { describe, expect, it, vi } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import {
	installKeybindings,
	matchesKeybinding,
	parseKeybinding
} from '@app/plugins/keybinding-bridge';

function manifest(id: string, keybindings: Record<string, string[]>): PluginManifest {
	return {
		manifestVersion: 2,
		kind: 'editor',
		id,
		version: '1.0.0',
		engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
		contributes: {
			commands: Object.entries(keybindings).map(([commandId, keys]) => ({
				id: commandId,
				title: commandId,
				keybindings: keys
			}))
		}
	};
}

describe('keybinding parsing', () => {
	it('parses modifiers and key codes', () => {
		expect(parseKeybinding('Mod+Alt+H')).toEqual({
			code: 'KeyH',
			ctrl: true,
			meta: false,
			shift: false,
			alt: true,
			source: 'Mod+Alt+H'
		});
		expect(parseKeybinding('Ctrl+Shift+F5')).toMatchObject({
			code: 'F5',
			ctrl: true,
			shift: true,
			alt: false
		});
		expect(parseKeybinding('Mod+ArrowDown')).toMatchObject({ code: 'ArrowDown', ctrl: true });
		expect(parseKeybinding('mod+,')).toMatchObject({ code: 'Comma', ctrl: true });
	});

	it('rejects unknown modifiers and keys', () => {
		expect(parseKeybinding('Hyper+H')).toBeNull();
		expect(parseKeybinding('Mod+Unknown')).toBeNull();
		expect(parseKeybinding('Mod+')).toBeNull();
		expect(parseKeybinding('')).toBeNull();
	});

	it('matches exact modifier combinations', () => {
		const binding = parseKeybinding('Mod+Alt+H')!;
		const match = new KeyboardEvent('keydown', {
			code: 'KeyH',
			key: 'h',
			ctrlKey: true,
			altKey: true
		});
		expect(matchesKeybinding(binding, match)).toBe(true);
		expect(
			matchesKeybinding(
				binding,
				new KeyboardEvent('keydown', {
					code: 'KeyH',
					key: 'h',
					ctrlKey: true,
					altKey: true,
					shiftKey: true
				})
			)
		).toBe(false);
		expect(
			matchesKeybinding(
				binding,
				new KeyboardEvent('keydown', {
					code: 'KeyJ',
					key: 'j',
					ctrlKey: true,
					altKey: true
				})
			)
		).toBe(false);
	});
});

describe('keybinding bridge', () => {
	it('executes registered commands lazily on matching keydown and stops after dispose', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		let runs = 0;
		await host.addSource({
			manifest: manifest('test.keys', { 'test.keys.run': ['Mod+Alt+K'] }),
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'test.keys.run',
							run: () => {
								runs++;
								return 'ok';
							}
						});
					}
				})
			})
		});
		const binding = installKeybindings(host);
		const event = new KeyboardEvent('keydown', {
			code: 'KeyK',
			key: 'k',
			ctrlKey: true,
			altKey: true,
			cancelable: true
		});
		window.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		await vi.waitFor(() => {
			expect(runs).toBe(1);
		});

		binding.dispose();
		window.dispatchEvent(
			new KeyboardEvent('keydown', {
				code: 'KeyK',
				key: 'k',
				ctrlKey: true,
				altKey: true,
				cancelable: true
			})
		);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(runs).toBe(1);
	});

	it('ignores plain keys while typing in editable elements', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		let runs = 0;
		await host.addSource({
			manifest: manifest('test.keys.input', { 'test.keys.input.run': ['F5'] }),
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'test.keys.input.run',
							run: () => {
								runs++;
							}
						});
					}
				})
			})
		});
		const binding = installKeybindings(host);
		const input = document.createElement('input');
		document.body.appendChild(input);
		input.dispatchEvent(
			new KeyboardEvent('keydown', { code: 'F5', key: 'F5', bubbles: true, cancelable: true })
		);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(runs).toBe(0);
		window.dispatchEvent(
			new KeyboardEvent('keydown', { code: 'F5', key: 'F5', cancelable: true })
		);
		await vi.waitFor(() => {
			expect(runs).toBe(1);
		});
		input.remove();
		binding.dispose();
	});
});
