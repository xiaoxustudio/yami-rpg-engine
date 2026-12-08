import { SettingConfig } from '@app/services/project/setting-config';
import { Window } from '@app/tools/window-object.ts';

export function openAiSettings(): void {
	if (!Window.isWindowOpen?.('setting')) {
		SettingConfig.openAt('ai');
		Window.open?.('setting');
		return;
	}
	SettingConfig.openAt('ai');
}
