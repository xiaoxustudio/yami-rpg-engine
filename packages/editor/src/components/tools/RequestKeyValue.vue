<template>
	<YMRequestKeyValue
		:ref="controlRef('request-keyValue')"
		:key-label="t('components.request-keyValue-key.label')"
		:value-label="t('components.request-keyValue-value.label')"
		:title="t('components.request-keyValue.title')"
		:confirm-label="t('confirmation.confirm')"
		:cancel-label="t('confirmation.cancel')"
		v-model:key-value="paramKeyValueForm.key"
		v-model:value="paramKeyValueForm.value"
		@confirm="onConfirm"
	/>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ParamKeyValueBind, paramKeyValueForm } from '@app/commands/param-list';
import { YMRequestKeyValue } from '@open-yami/ui-kit';
import { useControlRefs } from '@app/composables/control-refs';

type Id = 'request-keyValue';

const { controlRef } = useControlRefs<Id>();

const { t } = useI18n();

const onConfirm = (): void => {
	ParamKeyValueBind.confirm();
};
</script>
