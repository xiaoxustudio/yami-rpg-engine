<template>
	<WindowFrame id="command-widget" :ref="bind('widget')" no-buttons>
		<div class="text" id="command-searcher-mark">&gt;</div>
		<TextBox :label="'&gt;'" id="command-searcher" :ref="bind('searcher')" />
	</WindowFrame>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TextBox from '@app/components/common/TextBox.vue';
import { commandSuggestionNodes } from '@app/composables/suggestion-nodes';

const { bind, dispose } = commandSuggestionNodes.scoped();
onUnmounted(dispose);

onMounted(() => {});
</script>

<style lang="scss">
#command-widget {
	width: 400px;
	height: 20px;
	box-shadow: none;
	outline: none;
}

/* 搜索框是这个窗口自己的：样式必须留在本组件里。放到懒加载的 Command.vue 时，
   该窗口没打开过就没人声明这些规则，输入框会掉到「>」标记下面。 */
#command-searcher {
	position: absolute;
	top: 0;
	width: 100%;
	font-family: var(--font-family-mono);
	border-radius: 0;
}

#command-searcher-mark {
	position: absolute;
	left: 0;
	line-height: 18px;
	text-indent: 4px;
	color: var(--text-color-unit);
}

#command-searcher-input {
	padding-left: 12px;
}
</style>
