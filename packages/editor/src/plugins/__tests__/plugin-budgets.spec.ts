/* oxlint-disable eslint/no-await-in-loop -- 按插件顺序注册以测量注册基线 */
import { describe, expect, it } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';

const COMMAND_COUNT = 200;
const PLUGIN_COUNT = 40;
const ACTIVATION_BUDGET_MS = 800;
const REGISTRATION_BUDGET_MS = 1200;

function heavyManifest(id: string, contributions: number): PluginManifest {
	return {
		manifestVersion: 2,
		kind: 'editor',
		id,
		version: '1.0.0',
		engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
		contributes: {
			commands: Array.from({ length: contributions }, (_, index) => ({
				id: `${id}.command.${index}`,
				title: `Command ${index}`
			}))
		}
	};
}

describe('plugin platform performance budgets', () => {
	it('keeps declarative registration and activation within the baseline', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		const registeredStarted = performance.now();
		for (let index = 0; index < PLUGIN_COUNT; index++) {
			const id = `budget.plugin.${index}`;
			await host.addSource({
				manifest: heavyManifest(id, 5),
				load: () => ({
					default: definePlugin({
						activate(ctx) {
							ctx.commands.register({ id: `${id}.run`, run: () => index });
						}
					})
				})
			});
		}
		const registeredMs = performance.now() - registeredStarted;
		expect(registeredMs).toBeLessThan(REGISTRATION_BUDGET_MS);

		await host.addSource({
			manifest: heavyManifest('budget.heavy', COMMAND_COUNT),
			load: () => ({ default: definePlugin({ activate() {} }) })
		});
		const activationStarted = performance.now();
		await host.activate('budget.heavy');
		const activationMs = performance.now() - activationStarted;
		expect(activationMs).toBeLessThan(ACTIVATION_BUDGET_MS);
		expect(host.registry.list('commands').length).toBe(PLUGIN_COUNT * 5 + COMMAND_COUNT);
		await host.dispose();
	});
});
