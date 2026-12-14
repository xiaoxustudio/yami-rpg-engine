<script setup lang="ts">
import { ref } from 'vue';
import { YMSwitchItem } from '@ui-kit';

const state4 = ref(1);
const state2 = ref(0);
const state3 = ref(2);
const lastChange = ref(-1);

const onChange = (value: number) => {
	lastChange.value = value;
};
</script>

<template>
	<section class="demo">
		<h2>YMSwitchItem</h2>
		<div class="row">
			<YMSwitchItem v-model="state4" :length="4" @change="onChange" />
			<span class="hint">length=4, value: {{ state4 }}</span>
		</div>
		<div class="row">
			<YMSwitchItem v-model="state2" :length="2" @change="onChange" />
			<span class="hint">length=2 (on/off), value: {{ state2 }}</span>
		</div>
		<div class="row">
			<YMSwitchItem v-model="state3" :length="3" @change="onChange" />
			<span class="hint">length=3, value: {{ state3 }}</span>
		</div>
		<div class="row">
			<YMSwitchItem v-model="state4" :length="4" disabled />
			<span class="hint">disabled</span>
		</div>
		<p class="hint">最近 change: {{ lastChange }}</p>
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

.hint {
	@include demo.hint-note;
}
</style>
