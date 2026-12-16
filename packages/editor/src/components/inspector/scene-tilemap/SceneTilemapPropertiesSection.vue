<template>
	<DetailBox open>
		<DetailSummary>{{
			t('components.sceneTilemap-general-grid.label') || 'General'
		}}</DetailSummary>
		<div class="detail-grid" id="sceneTilemap-general-grid">
			<div class="text">{{ t('components.sceneTilemap-name.label') || 'Name' }}</div>
			<TextBox
				:label="t('components.sceneTilemap-name.label') || 'Name'"
				id="sceneTilemap-name"
				:ref="bind('name')"
				v-tip="t('components.sceneTilemap-name.tip')"
				v-model="form.name"
				@input="onParamInput"
			></TextBox>
			<div class="text">{{ t('components.sceneTilemap-layer.label') || 'Layer' }}</div>
			<SelectBox
				:label="t('components.sceneTilemap-layer.label') || 'Layer'"
				ref="elLayer"
				id="sceneTilemap-layer"
				v-tip="t('components.sceneTilemap-layer.tip')"
				v-model="form.layer"
				@input="onLayerInput"
				@write="onLayerWrite"
			></SelectBox>
			<div class="text">{{ t('components.sceneTilemap-order.label') || 'Order' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-order.label') || 'Order'"
				id="sceneTilemap-order"
				:ref="bind('order')"
				v-model="form.order"
				@input="onParamInput"
				min="0"
				max="100"
			></NumberBox>
			<div class="text">
				{{ t('components.sceneTilemap-light.label') || 'Light Sampling' }}
			</div>
			<SelectBox
				:label="t('components.sceneTilemap-light.label') || 'Light Sampling'"
				ref="elLight"
				id="sceneTilemap-light"
				v-model="form.light"
				@input="onParamInput"
			></SelectBox>
			<div class="text">{{ t('components.sceneTilemap-blend.label') || 'Blend' }}</div>
			<SelectBox
				:label="t('components.sceneTilemap-blend.label') || 'Blend'"
				ref="elBlend"
				id="sceneTilemap-blend"
				v-tip="t('components.sceneTilemap-blend.tip')"
				v-model="form.blend"
				@input="onParamInput"
			></SelectBox>
			<div class="text">{{ t('components.sceneTilemap-x.label') || 'X' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-x.label') || 'X'"
				id="sceneTilemap-x"
				:ref="bind('x')"
				v-tip="t('components.sceneTilemap-x.tip')"
				v-model="form.x"
				@input="onParamInput"
				min="-128"
				max="640"
				step="0.1"
				decimals="4"
				unit="tile"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-y.label') || 'Y' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-y.label') || 'Y'"
				id="sceneTilemap-y"
				:ref="bind('y')"
				v-tip="t('components.sceneTilemap-y.tip')"
				v-model="form.y"
				@input="onParamInput"
				min="-128"
				max="640"
				step="0.1"
				decimals="4"
				unit="tile"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-width.label') || 'Width' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-width.label') || 'Width'"
				id="sceneTilemap-width"
				v-tip="t('components.sceneTilemap-width.tip')"
				v-model="form.width"
				min="0"
				max="512"
				unit="tile"
				@change="onParamInput"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-height.label') || 'Height' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-height.label') || 'Height'"
				id="sceneTilemap-height"
				v-tip="t('components.sceneTilemap-height.tip')"
				v-model="form.height"
				min="0"
				max="512"
				unit="tile"
				@change="onParamInput"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-anchorX.label') || 'Anchor X' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-anchorX.label') || 'Anchor X'"
				id="sceneTilemap-anchorX"
				:ref="bind('anchorX')"
				v-tip="t('components.sceneTilemap-anchorX.tip')"
				v-model="form.anchorX"
				@input="onParamInput"
				min="0"
				max="1"
				step="0.1"
				decimals="4"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-anchorY.label') || 'Anchor Y' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-anchorY.label') || 'Anchor Y'"
				id="sceneTilemap-anchorY"
				:ref="bind('anchorY')"
				v-tip="t('components.sceneTilemap-anchorY.tip')"
				v-model="form.anchorY"
				@input="onParamInput"
				min="0"
				max="1"
				step="0.1"
				decimals="4"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-offsetX.label') || 'Offset X' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-offsetX.label') || 'Offset X'"
				id="sceneTilemap-offsetX"
				:ref="bind('offsetX')"
				v-tip="t('components.sceneTilemap-offsetX.tip')"
				v-model="form.offsetX"
				@input="onParamInput"
				min="-10000"
				max="10000"
				unit="px"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-offsetY.label') || 'Offset Y' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-offsetY.label') || 'Offset Y'"
				id="sceneTilemap-offsetY"
				:ref="bind('offsetY')"
				v-tip="t('components.sceneTilemap-offsetY.tip')"
				v-model="form.offsetY"
				@input="onParamInput"
				min="-10000"
				max="10000"
				unit="px"
			></NumberBox>
			<div class="text">
				{{ t('components.sceneTilemap-parallaxFactorX.label') || 'Parallax Factor X' }}
			</div>
			<NumberBox
				:label="t('components.sceneTilemap-parallaxFactorX.label') || 'Parallax Factor X'"
				id="sceneTilemap-parallaxFactorX"
				:ref="bind('parallaxFactorX')"
				v-tip="t('components.sceneTilemap-parallaxFactorX.tip')"
				v-model="form.parallaxFactorX"
				@input="onParamInput"
				min="-4"
				max="4"
				step="0.1"
				decimals="4"
			></NumberBox>
			<div class="text">
				{{ t('components.sceneTilemap-parallaxFactorY.label') || 'Parallax Factor Y' }}
			</div>
			<NumberBox
				:label="t('components.sceneTilemap-parallaxFactorY.label') || 'Parallax Factor Y'"
				id="sceneTilemap-parallaxFactorY"
				:ref="bind('parallaxFactorY')"
				v-tip="t('components.sceneTilemap-parallaxFactorY.tip')"
				v-model="form.parallaxFactorY"
				@input="onParamInput"
				min="-4"
				max="4"
				step="0.1"
				decimals="4"
			></NumberBox>
			<div class="text">{{ t('components.sceneTilemap-opacity.label') || 'Opacity' }}</div>
			<NumberBox
				:label="t('components.sceneTilemap-opacity.label') || 'Opacity'"
				id="sceneTilemap-opacity"
				:ref="bind('opacity')"
				v-tip="t('components.sceneTilemap-opacity.tip')"
				v-model="form.opacity"
				@input="onParamInput"
				min="0"
				max="1"
				step="0.05"
				decimals="4"
			></NumberBox>
		</div>
	</DetailBox>
</template>

<script setup lang="ts">
import { inject, onMounted, ref, watch, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { sceneTilemapPageNodes } from '@app/composables/inspector-page-nodes';
import { useEventListener } from '@app/composables/useEventListener';
import { Inspector } from '@app/inspector/inspector.ts';
import { getLocalStore } from '@app/stores/local';
import { elementOf } from '@app/utils/element-utils';
import NumberBox from '@app/components/common/NumberBox.vue';
import TextBox from '@app/components/common/TextBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import { sceneTilemapContextKey } from './context.ts';

const local = getLocalStore();
const { t } = useI18n();

const { bind, dispose } = sceneTilemapPageNodes.scoped();
onUnmounted(dispose);
const { form, onParamInput } = inject(sceneTilemapContextKey)!;

const onLayerWrite = (value: unknown) => {
	Inspector?.sceneTilemap?.layerWrite?.({ value });
};

const onLayerInput = (value: unknown): void => {
	const root = elementOf(elLayer.value) as HTMLElement | null;
	if (root) Inspector.sceneTilemap?.layerInput?.call(root as never);
	onParamInput(value);
};

const elLayer = ref<InstanceType<typeof SelectBox> | null>(null);
const elLight = ref<InstanceType<typeof SelectBox> | null>(null);
const elBlend = ref<InstanceType<typeof SelectBox> | null>(null);

const refreshLocalizedItems = () => {
	try {
		const readOption = (id: string, key: string) => {
			const legacyComponents = local.components as Record<
				string,
				{ options?: Record<string, { name?: string }> }
			>;
			const legacyName = legacyComponents[id]?.options?.[key]?.name;
			if (legacyName) return legacyName;
			return t(`components.${id}.options.${key}.label`);
		};
		const lightRoot = elLight.value as
			| (HTMLElement & {
					lightItems: { all: unknown[]; tile: unknown[]; sprite: unknown[] };
			  })
			| null;
		if (lightRoot) {
			const items = {
				raw: { name: readOption('sceneTilemap-light', 'raw'), value: 'raw' },
				global: { name: readOption('sceneTilemap-light', 'global'), value: 'global' },
				ambient: {
					name: readOption('sceneTilemap-light', 'ambient'),
					value: 'ambient'
				},
				anchor: { name: readOption('sceneTilemap-light', 'anchor'), value: 'anchor' }
			};
			lightRoot.lightItems = {
				all: Object.values(items),
				tile: [items.raw, items.global, items.ambient],
				sprite: [items.raw, items.global, items.anchor]
			};
			elLight.value?.loadItems([items.raw, items.global, items.ambient]);
		}
		elBlend.value?.loadItems([
			{ name: readOption('sceneTilemap-blend', 'normal'), value: 'normal' },
			{ name: readOption('sceneTilemap-blend', 'additive'), value: 'additive' },
			{ name: readOption('sceneTilemap-blend', 'subtract'), value: 'subtract' }
		]);
	} catch {}
};

onMounted(() => {
	sceneTilemapPageNodes.set('layer', elLayer.value);
	sceneTilemapPageNodes.set('light', elLight.value);
	sceneTilemapPageNodes.set('blend', elBlend.value);
	const editor = Inspector.sceneTilemap;
	if (!editor) return;
	elLayer.value?.loadItems([
		{
			name: t('components.sceneTilemap-layer.options.background.name'),
			tip: t('components.sceneTilemap-layer.options.background.tip'),
			value: 'background'
		},
		{
			name: t('components.sceneTilemap-layer.options.foreground.name'),
			tip: t('components.sceneTilemap-layer.options.foreground.tip'),
			value: 'foreground'
		},
		{
			name: t('components.sceneTilemap-layer.options.object.name'),
			tip: t('components.sceneTilemap-layer.options.object.tip'),
			value: 'object'
		}
	]);
	if (elLight.value) {
		editor.lightBox = elLight.value;
		refreshLocalizedItems();
	}

	if (elBlend.value) {
		refreshLocalizedItems();
	}
	watch(
		() => local.components,
		() => refreshLocalizedItems()
	);
});

useEventListener(window, 'localize', refreshLocalizedItems);
</script>
