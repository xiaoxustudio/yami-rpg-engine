<script setup lang="ts">
import { ref } from 'vue';
import { YMSelectBox, YMSelectList, type SelectItem, type SelectTarget } from '@ui-kit';

const items: SelectItem[] = [
	{ value: 'fire', name: '火焰', tip: '红莲业火' },
	{ value: 'water', name: '水流', tip: '碧波万顷' },
	{ value: 'earth', name: '大地' },
	{ value: 'wind', name: '狂风' },
	{ value: 'ice', name: '冰霜' },
	{ value: 'thunder', name: '雷电' },
	{ value: 'light', name: '圣光' },
	{ value: 'dark', name: '暗影' }
];

const selected = ref('fire');
const targetBox = ref<{ root: HTMLElement | null } | null>(null);
const listRef = ref<InstanceType<typeof YMSelectList> | null>(null);

const openList = (): void => {
	const target = targetBox.value?.root;
	if (!target || !listRef.value) return;
	listRef.value.open(target as SelectTarget);
};
</script>

<template>
	<section class="demo">
		<h2>YMSelectList</h2>
		<div class="row">
			<div class="box">
				<YMSelectBox
					ref="targetBox"
					v-model="selected"
					:items="items"
					:popup="false"
					@open="openList"
				/>
			</div>
			<span class="hint">点击/回车打开浮动列表, 当前: {{ selected }}</span>
		</div>
		<YMSelectList ref="listRef" />
	</section>
</template>

<style scoped lang="scss">
@use 'demo' as demo;

.demo {
	@include demo.panel;
}

.row {
	@include demo.row;
}

.box {
	width: 180px;
}

.hint {
	@include demo.hint-note;
}
</style>
