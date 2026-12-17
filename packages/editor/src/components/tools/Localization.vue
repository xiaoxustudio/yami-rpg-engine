<template>
	<WindowFrame
		id="localization"
		:ref="bind('root')"
		show-apply
		mode="center"
		@apply="onApply"
		@confirm="onConfirm"
	>
		<template #title
			><TitleBar
				>{{ t('components.localization.title') }}
				<div class="close"></div></TitleBar
		></template>

		<div class="field-set input pad" id="localization-list-fieldset">
			<div class="legend">{{ t('components.localization-list.label') }}</div>
			<TreeList
				id="localization-list"
				:ref="bind('list')"
				padded
				:node-extras="nodeExtras"
				:node-class="nodeClass"
				:node-icon-renderer="nodeIconRenderer"
				@select="onListSelect"
				@record="onListRecord"
				@open="onListOpen"
				@popup="onListPopup"
			/>
		</div>
		<div
			class="box"
			id="localization-inspector"
			:ref="bind('inspector')"
			v-show="store.panelItem !== null"
			@keydown="onPanelKeydown"
		>
			<DetailBox v-for="language in store.panelLanguages" :key="language" open>
				<DetailSummary>{{ t('languages.' + language) }}</DetailSummary>
				<TextArea
					class="localization-text-area"
					menu="tag-global tag-dynamic-global-var"
					:model-value="store.panelContents[language] ?? ''"
					:ref="(el) => setInputRef(language, el)"
					@update:model-value="(value) => onPanelInput(language, value)"
				/>
			</DetailBox>
		</div>
		<TextBox id="localization-searcher" :ref="bind('searcher')" name="search" />
		<button id="localization-from-excel" :ref="bind('fromExcel')" name="from-excel">
			from-excel
		</button>
		<button id="localization-to-excel" :ref="bind('toExcel')" name="to-excel">to-excel</button>
	</WindowFrame>
</template>

<script setup lang="ts">
import { h, nextTick, onMounted, onUnmounted, watch, type VNode } from 'vue';
import { useI18n } from 'vue-i18n';
import { localizationNodes } from '@app/composables/tool-window-nodes';
import { Localization } from '@app/local/local-window.ts';
import { getLocalizationStore } from '@app/stores/localization';
import { clamp } from '@app/utils/math';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import TextBox from '@app/components/common/TextBox.vue';
import TreeList from '@app/components/common/TreeList.vue';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import TextArea from '@app/components/common/TextArea.vue';

const { bind, dispose } = localizationNodes.scoped();
onUnmounted(dispose);

const store = getLocalizationStore();
const inputRefs = new Map<string, { root?: HTMLElement | null } | null>();

const setInputRef = (language: string, el: unknown): void => {
	if (el) {
		inputRefs.set(language, el as { root?: HTMLElement | null });
	} else {
		inputRefs.delete(language);
	}
};

const resizeTextArea = (language: string): void => {
	const rootEl = inputRefs.get(language)?.root ?? null;
	const textarea = rootEl?.querySelector('textarea') ?? null;
	if (!rootEl || !textarea) return;
	rootEl.style.height = '0';
	rootEl.style.height = `${clamp(textarea.scrollHeight + 11, 40, 200)}px`;
};

const resizeAll = (): void => {
	void nextTick(() => {
		for (const language of store.panelLanguages) {
			resizeTextArea(language);
		}
	});
};

const onPanelInput = (language: string, value: string): void => {
	Localization?.panelInput?.(language, value);
};

const onPanelKeydown = (event: KeyboardEvent): void => {
	const target = event.target;
	if (target instanceof HTMLTextAreaElement && (event.ctrlKey || event.metaKey)) {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
				break;
			default:
				event.stopPropagation();
				break;
		}
	}
};

watch(
	() => store.panelItem,
	(item) => {
		if (item) resizeAll();
	}
);
watch(
	() => store.panelLanguages,
	() => {
		if (store.panelItem) resizeAll();
	}
);
watch(
	() => ({ ...store.panelContents }),
	() => {
		if (store.panelItem) resizeAll();
	}
);

onMounted(() => {
	if (store.panelItem) resizeAll();
});

const onConfirm = () => {
	Localization?.confirm?.();
};

const { t } = useI18n();

const nodeClass = (item: unknown): string[] => {
	const node = item as { class?: string };
	return node.class === 'folder' ? ['localization-item'] : ['localization-item', 'reference'];
};

const nodeExtras = (item: unknown): VNode[] => {
	const node = item as { class?: string; name?: string; contents?: Record<string, string> };
	const nodes: VNode[] = [];
	if (node.class === 'folder') {
		return nodes;
	}
	let value = '';
	for (const key of Object.keys(node.contents ?? {})) {
		if (node.contents?.[key]) {
			value = node.contents[key];
			break;
		}
	}
	if (node.name) {
		if (value) {
			value = ` = ${value}`;
		}
	} else if (!value) {
		value = 'Text';
	}
	nodes.push(h('div', { class: 'localization-init-text text' }, value));
	return nodes;
};

const nodeIconRenderer = (item: unknown): VNode[] => {
	const node = item as { class?: string };
	return [
		h('span', { class: ['node-icon', node.class === 'folder' ? 'icon-folder' : 'icon-string'] })
	];
};

const onListSelect = (event: Event & { value?: unknown }) => {
	Localization?.listSelect?.(event);
};
const onListRecord = (event: Event & { value?: unknown }) => {
	Localization?.listRecord?.(event);
};
const onListOpen = (event: Event & { value?: unknown }) => {
	Localization?.listOpen?.(event as MouseEvent);
};
const onListPopup = (event: Event & { value?: unknown }) => {
	(Localization?.listPopup as ((event: Event) => void) | null | undefined)?.(event);
};

const onApply = () => {
	Localization?.apply?.();
};

onMounted(() => {});
</script>

<style lang="scss">
#localization {
	width: 972px;
	height: 700px;
}

#localization-list-fieldset {
	left: 10px;
	top: 10px;
	width: 320px;
	height: 622px;
}

#localization-list {
	font-family: var(--font-family-mono);
}

#localization-inspector {
	position: absolute;
	left: 340px;
	top: 10px;
	width: 622px;
	height: 622px;
	background-color: var(--fieldset-background);
	overflow-x: hidden;
	overflow-y: auto;
}

#localization-searcher {
	position: absolute;
	left: 10px;
	bottom: 10px;
	width: 320px;
}

#localization-from-excel {
	right: 406px;
	bottom: 10px;
}

#localization-to-excel {
	right: 306px;
	bottom: 10px;
}

#localization-confirm {
	right: 206px;
	bottom: 10px;
}

#localization-cancel {
	right: 108px;
	bottom: 10px;
}

#localization-apply {
	right: 10px;
	bottom: 10px;
}
</style>
