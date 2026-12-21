import { defineComponent, h } from 'vue';
import PaletteNode from '@app/components/layout/PaletteNode.vue';
import { pluginViewTabValue, pluginViews } from '@app/plugins/view-bridge';
import { getLayoutStore } from '@app/stores/layout';

export default defineComponent({
	name: 'PluginViewsNav',
	setup() {
		const store = getLayoutStore();
		return () =>
			pluginViews.value.map((view) => {
				const value = pluginViewTabValue(view.id);
				return h(
					PaletteNode,
					{ key: view.id, value, source: 'tab' },
					{
						default: () =>
							h(
								'div',
								{
									class: 'nav-item',
									value,
									style: { order: store.tabOrder[value] ?? 0 }
								},
								[
									h('div', { class: 'nav-icon' }, '◈'),
									h('div', { class: 'nav-text' }, view.title)
								]
							)
					}
				);
			});
	}
});
