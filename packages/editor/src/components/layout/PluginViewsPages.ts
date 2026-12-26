import { defineComponent, h } from 'vue';
import PaletteNode from '@app/components/layout/PaletteNode.vue';
import PluginViewHost from '@app/components/plugins/PluginViewHost.vue';
import { pluginViewTabValue, pluginViews } from '@app/plugins/view-bridge';

export default defineComponent({
	name: 'PluginViewsPages',
	setup() {
		return () =>
			h(
				'div',
				{ class: 'plugin-views-palette-root' },
				pluginViews.value.map((view) => {
					const value = pluginViewTabValue(view.id);
					return h(
						PaletteNode,
						{ key: view.id, value, source: 'page' },
						{
							default: () =>
								h('div', { class: 'page-frame plugin-view-page', value }, [
									h(PluginViewHost, { viewId: view.id, pluginId: view.pluginId })
								])
						}
					);
				})
			);
	}
});
