<script setup lang="ts">
import { ref } from 'vue';
import { YMArrayListNumber, YMButton } from '@ui-kit';

type FrameElement = HTMLElement & { open?(): void; close?(): boolean };

const openDialog = (id: string) => (document.getElementById(id) as FrameElement | null)?.open?.();
const closeDialog = (id: string) => (document.getElementById(id) as FrameElement | null)?.close?.();
const arrayValue = ref(0);

const onConfirm = () => {
	closeDialog('arrayList-number');
};
</script>

<template>
	<section class="demo">
		<h2>YMArrayListNumber</h2>
		<p class="desc">
			数组数值编辑窗口：范围 -1e9 ~ 1e9（10 位小数），v-model 绑定，确认触发 confirm。
		</p>
		<div class="row">
			<YMButton variant="primary" @click="openDialog('arrayList-number')"
				>Open Number Editor</YMButton
			>
			<span class="hint">value: {{ arrayValue }}</span>
		</div>
		<YMArrayListNumber
			v-model="arrayValue"
			title="Edit Number"
			@confirm="onConfirm"
			@closed="() => {}"
		/>
	</section>
</template>

<style scoped lang="scss">
@use 'demo' as demo;

.demo {
	margin-bottom: 24px;
}

.row {
	@include demo.row-wrap;
}

.hint {
	@include demo.hint;
}

.desc {
	@include demo.desc;
}
</style>
