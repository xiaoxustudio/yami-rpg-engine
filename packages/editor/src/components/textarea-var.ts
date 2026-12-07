import { createTextAreaVarElement, type ControlPair, type TextAreaVarApi } from '@yami/ui-kit';
import { customBoxFactory, textAreaFactory } from './var-factories';

export function createTextAreaVar(): ControlPair<TextAreaVarApi> {
	return createTextAreaVarElement({ customBoxFactory, textAreaFactory });
}
export { defVar } from '@yami/ui-kit';
