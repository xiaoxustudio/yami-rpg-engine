import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h, nextTick, Teleport } from 'vue';
import { Layout, awaitVueLayoutLoad } from '@app/engine/layout/layout.ts';
import { getLayoutStore } from '@app/stores/layout';
import LayoutPalettePage from '../../../components/layout/LayoutPalettePage.vue';
import {
	buildLayoutFixture,
	DIRECTORY_SCHEME,
	movePaletteToHolder,
	placePaletteIntoLeaves,
	registerLayout,
	type LayoutFixture
} from './layout-spec-utils';

describe('plugin view docking', () => {
	const store = getLayoutStore();
	let wrapper: VueWrapper | null = null;

	beforeEach(() => {
		store.resetPageTargets();
		store.resetTabTargets();
		document.body.innerHTML = '';
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it('mounts a dynamic palette page into the active layout when docked', async () => {
		const fixture: LayoutFixture = buildLayoutFixture();
		registerLayout(fixture);
		fixture.workspace.switch('directory');
		Layout.layout = { directory: DIRECTORY_SCHEME } as unknown as typeof Layout.layout;
		Layout.loadLayoutScheme!('directory');
		await awaitVueLayoutLoad();
		movePaletteToHolder(fixture);
		placePaletteIntoLeaves(fixture);

		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

		const Host = defineComponent({
			setup() {
				return () =>
					h(Teleport, { to: '.layout-palette-holder' }, [
						h(
							LayoutPalettePage,
							{ value: 'pluginView:x', source: 'tab' },
							{
								default: () =>
									h('div', { class: 'nav-item', value: 'pluginView:x' }, 'x')
							}
						),
						h(
							LayoutPalettePage,
							{ value: 'pluginView:x', source: 'page' },
							{
								default: () =>
									h(
										'div',
										{
											class: 'page-frame plugin-view-page',
											value: 'pluginView:x'
										},
										[h('span', { class: 'plugin-view-probe' }, 'plugin view')]
									)
							}
						)
					]);
			}
		});
		const host = document.createElement('div');
		document.body.append(host);
		wrapper = mount(Host, { attachTo: host });
		await nextTick();
		await nextTick();

		expect(document.querySelector('.plugin-view-probe')).toBeTruthy();
		const added = await Layout.addTabToActivePage!('pluginView:x', 'inspector');
		await nextTick();
		await nextTick();
		await nextTick();

		const errors = errorSpy.mock.calls.map((args) => args.map(String).join(' '));
		expect(errors, errors.join('\n')).toEqual([]);
		expect(added).toBe(true);
		expect(document.querySelector('.plugin-view-probe')).toBeTruthy();
		const leaves = Array.from(document.querySelectorAll('.group')).filter(
			(el) => el.querySelector(':scope > .nav-bar') !== null
		);
		const hasTab = leaves.some((leaf) =>
			Array.from(leaf.querySelectorAll(':scope > .nav-bar > .nav-item')).some(
				(item) => item.getAttribute('value') === 'pluginView:x'
			)
		);
		expect(hasTab).toBe(true);
		const pageInLeaf = Array.from(document.querySelectorAll('.group .page-frame')).some(
			(el) => el.getAttribute('value') === 'pluginView:x'
		);
		expect(pageInLeaf).toBe(true);
		errorSpy.mockRestore();
		warnSpy.mockRestore();
	});
});
