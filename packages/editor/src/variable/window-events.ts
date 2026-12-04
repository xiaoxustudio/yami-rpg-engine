import { clear, write } from '@app/utils/element-utils.ts';
import { Window } from '@app/tools/window-object.ts';
import { Reference } from '@app/log/related-references.ts';
import { getYamiI18n } from '@app/i18n';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { getVariableStore } from '@app/stores/variable';
import { Variable } from '@app/variable/variable.ts';

Variable.windowClose = function (this: typeof Variable, event: Event) {
	this.list.saveScroll();
	if (this.changed) {
		event.preventDefault();
		const get = (key: string) => t('confirmation.' + key);
		Window.confirm!(
			{
				message: get('closeUnsavedVariables')
			},
			[
				{
					label: get('yes'),
					click: () => {
						this.changed = false;
						Window.close!('variable');
					}
				},
				{
					label: get('no')
				}
			]
		);
	}
}.bind(Variable);

Variable.windowClosed = function (this: typeof Variable, _event: Event) {
	getVariableStore().close();
	write(this.searcher, '');
	if (this.list?.clear) this.list.clear();
	else clear(this.list?.element ?? null);
	this.closePropertyPanel();
	window.removeEventListener('keydown', this.keydown!);
	window.removeEventListener('keydown', Reference.getKeydownListener!(this.list.element));
}.bind(Variable);
