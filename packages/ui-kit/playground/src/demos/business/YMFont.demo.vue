<script setup lang="ts">
import { ref } from 'vue';
import { YMButton, YMFont } from '@ui-kit';

type FrameElement = HTMLElement & { open?(): void; close?(): boolean };

const openDialog = (id: string) => (document.getElementById(id) as FrameElement | null)?.open?.();
const closeDialog = (id: string) => (document.getElementById(id) as FrameElement | null)?.close?.();
const fontValue = ref('');

const onConfirm = () => {
	closeDialog('font');
};
</script>

<template>
	<section class="demo">
		<h2>YMFont</h2>
		<p class="desc">
			字体输入窗口：id 可配置（默认 font），文本输入 v-model 绑定，确认触发 confirm。
		</p>
		<div class="row">
			<YMButton variant="primary" @click="openDialog('font')">Open Font</YMButton>
			<span class="hint">value: {{ fontValue }}</span>
		</div>
		<YMFont id="font" v-model="fontValue" label="Font" title="Font" @confirm="onConfirm" />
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
