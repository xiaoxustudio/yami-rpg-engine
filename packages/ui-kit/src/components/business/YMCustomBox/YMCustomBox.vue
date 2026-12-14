<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { isInitialized, markInitialized } from '../../../utils/init-flag';
import { addClass, dispatchChangeEvent, removeClass } from '../../../utils/dom';
import { createPayloadEvent } from '../../../utils/payload-event';

interface ParseResult {
	text: string;
	invalid?: boolean;
}

interface BrowserAdapter {
	dragging: boolean;
	body?: {
		activeFile?: {
			type?: string;
			meta?: { guid: string };
		};
	};
}

interface Props {
	id?: string;
	type?: string;
	filter?: string;
	disabled?: boolean;
	modelValue?: unknown;
	getters?: Record<string, (el: HTMLElement) => void> | null;
	parsers?: Record<string, (value: unknown) => ParseResult> | null;
	fileDialog?: ((defaultPath: unknown) => Promise<{ filePaths: string[] }>) | null;
	browser?: (() => BrowserAdapter) | null;
	localize?: ((key: string) => string) | null;
}

const props = withDefaults(defineProps<Props>(), {
	type: '',
	filter: '',
	disabled: false,
	modelValue: null as never,
	getters: null,
	parsers: null,
	fileDialog: null,
	browser: null,
	localize: null
});

const emit = defineEmits<{
	'update:modelValue': [value: unknown];
	input: [value: unknown];
	write: [value: unknown];
}>();

const root = ref<HTMLElement | null>(null);
const infoEl = ref<HTMLElement | null>(null);

const state = reactive<{
	dataValue: unknown;
	writeEventEnabled: boolean;
	inputEventEnabled: boolean;
}>({
	dataValue: null,
	writeEventEnabled: false,
	inputEventEnabled: false
});

let info: HTMLElement | null = null;

const getType = (): string | null => root.value?.getAttribute('type') ?? null;
const getFilter = (): string | null => root.value?.getAttribute('filter') ?? null;

const read = (): unknown => state.dataValue;

const applyParse = (value: unknown): void => {
	if (!info) return;
	const type = getType();
	if (!type) return;
	const parser = props.parsers?.[type];
	if (!parser) {
		info.textContent = value == null ? '' : String(value);
		return;
	}
	const result = parser(value);
	removeClass(info, 'invalid');
	info.textContent = result.text;
	if (result.invalid) {
		addClass(info, 'invalid');
	}
};

const update = (): void => {
	if (!info) return;
	applyParse(state.dataValue);
};

const emitValueEvent = (target: HTMLElement, type: string, value: unknown): void => {
	const event = createPayloadEvent(type, {} as { value: unknown });
	event.value = value;
	target.dispatchEvent(event);
};

const write = (value: unknown): void => {
	state.dataValue = value;
	update();
	const el = root.value as (HTMLElement & { [k: string]: unknown }) | null;
	if (el && state.writeEventEnabled) {
		emitValueEvent(el, 'write', state.dataValue);
	}
	emit('write', state.dataValue);
};

const input = (value: unknown): void => {
	if (state.dataValue !== value) {
		write(value);
		const el = root.value;
		if (el) {
			if (state.inputEventEnabled) {
				emitValueEvent(el, 'input', state.dataValue);
			}
			dispatchChangeEvent(el);
		}
		emit('update:modelValue', state.dataValue);
		emit('input', state.dataValue);
	} else {
		if (getType() === 'file') {
			update();
		}
	}
};

const enable = (): void => {
	const el = root.value;
	if (el && removeClass(el, 'disabled')) {
		el.tabIndex += 1;
		for (const child of Array.from(el.children)) {
			(child as HTMLElement).style.display = '';
		}
	}
};

const disable = (): void => {
	const el = root.value;
	if (el && addClass(el, 'disabled')) {
		el.tabIndex -= 1;
		for (const child of Array.from(el.children)) {
			(child as HTMLElement).style.display = 'none';
		}
	}
};

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	const el = root.value;
	if (!el) return;
	el.addEventListener(type, listener as EventListener, options);
	switch (type) {
		case 'write':
			state.writeEventEnabled = true;
			break;
		case 'input':
			state.inputEventEnabled = true;
			break;
	}
};

/**
 * 打开选择窗口时交给 getter 的**桥接对象**。
 *
 * 迁移后 read/write/input 等能力在组件实例上（元素只作 DOM），但各 getter 窗口仍按
 * 「元素 + 元素方法」编写（`el.read()`、`target.input(...)`）。这里用 Proxy 把
 * 元素（DOM/属性）与实例 api（方法）合到一起，既不改 14 个窗口，也不往元素上挂方法。
 */
const getterBridge = (el: HTMLElement): HTMLElement => {
	const api: Record<string, unknown> = {
		read,
		write,
		input,
		update,
		enable,
		disable,
		focus,
		on,
		root: root.value
	};
	return new Proxy(el, {
		get(target, prop) {
			const own = Reflect.get(target, prop, target);
			if (own !== undefined) {
				return typeof own === 'function' ? own.bind(target) : own;
			}
			const member = api[prop as string];
			return typeof member === 'function' ? member.bind(api) : member;
		},
		set(target, prop, value) {
			return Reflect.set(target, prop, value, target);
		}
	}) as HTMLElement;
};

const click = (_event?: Event): void => {
	const el = root.value;
	if (!el) return;
	el.setAttribute('type', props.type || '');
	el.setAttribute('filter', props.filter || '');
	const type = getType();
	if (!type) return;
	const getter = props.getters?.[type];
	if (!getter) return;
	getter(getterBridge(el));
};

const focus = (): void => root.value?.focus();

const keydown = (event: KeyboardEvent): void => {
	switch (event.code) {
		case 'Enter':
		case 'NumpadEnter':
			if (!(event as KeyboardEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey) {
				event.stopPropagation();
				click(event);
			}
			break;
	}
};

const getBrowser = (): BrowserAdapter | null => (props.browser ? props.browser() : null);

const dragenter = (event: DragEvent): void => {
	dragover(event);
};

const dragleave = (event: DragEvent): void => {
	const el = root.value;
	if (el && !el.contains(event.relatedTarget as Node)) {
		removeClass(el, 'dragover');
	}
};

const dragover = (event: DragEvent): void => {
	const el = root.value;
	if (!el) return;
	const browser = getBrowser();
	if (getType() === 'file' && browser?.dragging) {
		const file = browser.body?.activeFile;
		if (file && (!getFilter() || getFilter()!.indexOf(file.type!) !== -1)) {
			(event as DragEvent & { dataTransfer: DataTransfer }).dataTransfer.dropEffect = 'move';
			event.preventDefault();
			addClass(el, 'dragover');
		}
	}
};

const drop = (_event: DragEvent): void => {
	const el = root.value;
	if (!el) return;
	const browser = getBrowser();
	const file = browser?.body?.activeFile;
	if (file) {
		el.focus();
		input(file.meta!.guid);
		removeClass(el, 'dragover');
	}
};

defineExpose({ read, write, input, update, enable, disable, focus, on, root, initializeApi });

watch(
	() => props.modelValue,
	(val) => write(val)
);
watch(
	() => props.disabled,
	(val) => (val ? disable() : enable())
);

function initializeApi(): void {
	const el = root.value as (HTMLElement & { [k: string]: unknown }) | null;
	const text = infoEl.value;
	if (!el || !text || isInitialized(el)) return;

	info = text;

	Object.defineProperty(el, 'dataValue', {
		configurable: true,
		get: () => state.dataValue,
		set: (value: unknown) => {
			state.dataValue = value;
		}
	});

	el.writeEventEnabled = false;
	el.inputEventEnabled = false;
	markInitialized(el);

	write(props.modelValue);
	if (props.disabled) disable();
}

onMounted(initializeApi);
</script>

<template>
	<div
		ref="root"
		class="custom-box"
		:id="props.id"
		:type="props.type || undefined"
		:filter="props.filter || undefined"
		tabindex="0"
		@keydown="keydown"
		@click="click"
		@dragenter="dragenter"
		@dragleave="dragleave"
		@dragover="dragover"
		@drop="drop"
	>
		<div ref="infoEl" class="custom-box-text text" :data-v-ref="''" />
	</div>
</template>

<style module lang="scss">
:global(:where(.custom-box)) {
	display: block;
	position: relative;
	width: auto;
	height: 20px;
	min-width: 60px;
	cursor: pointer;
	background-color: var(--input-background);
	border-top: var(--input-border-dark);
	border-left: var(--input-border-light);
	border-right: var(--input-border-light);
	border-bottom: var(--input-border-light);
	border-radius: 2px;
	overflow: hidden;
}

:global(:where(.custom-box:not(.disabled)))::before {
	content: '...';
	position: absolute;
	right: 0;
	width: 16px;
	height: 18px;
	line-height: 18px;
	text-align: center;
}

:global(:where(.custom-box.disabled)) {
	pointer-events: none;
	background-color: var(--input-background-disabled);
}

:global(:where(.custom-box:hover)) {
	background-color: var(--input-background-hover);
}

:global(:where(.custom-box:focus)),
:global(:where(.custom-box.dragover)) {
	border-color: var(--input-border-color-focus);
}

:global(:where(.custom-box-text)) {
	display: inline-block;
	vertical-align: top;
	padding: 0 4px;
	width: calc(100% - 16px);
	height: 100%;
	line-height: 18px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.custom-box-text.invalid)) {
	color: var(--text-color-error);
}
</style>
