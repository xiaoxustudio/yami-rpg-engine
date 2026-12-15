<script setup lang="ts">
import { ref } from 'vue';
import { YMTextArea } from '@ui-kit';

const text = ref('第一行\n第二行\n第三行');
const disabledText = ref('只读内容');
</script>

<template>
	<section class="demo">
		<h2>YMTextArea</h2>
		<div class="row">
			<div class="area">
				<YMTextArea v-model="text" />
			</div>
			<div class="area">
				<YMTextArea v-model="disabledText" disabled />
			</div>
		</div>
		<p class="hint">字符数: {{ text.length }} | disabled 字数: {{ disabledText.length }}</p>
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

.area {
	width: 260px;
	height: 120px;
}

.area :deep(.text-area) {
	width: 100%;
	height: 100%;
}

.hint {
	@include demo.hint-note;
}
</style>
