import { createCustomBoxElement, type ControlPair, type CustomBoxApi } from '@yami/ui-kit';
import { customBoxOptions } from './custom-box-opts';

export function createCustomBox(): ControlPair<CustomBoxApi> {
	return createCustomBoxElement(customBoxOptions);
}
