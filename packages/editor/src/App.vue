<template>
	<AppShell />
	<YMToastManager ref="toastRef" />
	<Teleport to="body">
		<YMSelectList ref="selectRef" :set-tooltip="setTooltip" />
		<YMMenuList ref="menuRef" />
	</Teleport>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { YMMenuList, YMSelectList, YMToastManager, type SelectTarget } from '@open-yami/ui-kit';
import AppShell from './AppShell.vue';
import { registerToastManager } from '@app/components/toast';
import { registerSelectListManager } from '@app/components/select-list';
import { registerMenuManager } from '@app/components/menu-list';
import { setTooltip } from '@app/utils/element-utils';
import { provideToastService } from '@app/composables/useToastService';

type ToastManagerInstance = {
	show(message: string, type?: string, duration?: number): number;
	dismiss(id: number | null | undefined): void;
};

type SelectListInstance = {
	open(target: SelectTarget): void;
	close(): void;
	read(): unknown;
	write(value: unknown): void;
	target: SelectTarget | null;
};

interface MenuListInstance {
	readonly state: string;
	popup(
		options: import('@open-yami/ui-kit').MenuOptions,
		items: import('@open-yami/ui-kit').MenuItem[]
	): void;
	close(): void;
}

const toastRef = ref<ToastManagerInstance | null>(null);
const selectRef = ref<SelectListInstance | null>(null);
const menuRef = ref<MenuListInstance | null>(null);

provideToastService({
	show: (message, type, duration) => {
		toastRef.value?.show(message, type, duration);
	},
	dismiss: (id) => {
		toastRef.value?.dismiss(id);
	}
});

onMounted(() => {
	registerToastManager({
		show: (message, type, duration) => toastRef.value?.show(message, type, duration),
		dismiss: (id) => toastRef.value?.dismiss(id)
	});
	registerSelectListManager(selectRef.value);
	registerMenuManager(menuRef.value);
});
</script>
