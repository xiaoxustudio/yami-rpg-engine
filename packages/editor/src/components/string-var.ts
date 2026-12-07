import { createStringVarElement, type ControlPair, type StringVarApi } from '@yami/ui-kit';
import { customBoxFactory, textBoxFactory } from './var-factories';

export function createStringVar(): ControlPair<StringVarApi> {
	return createStringVarElement({ customBoxFactory, textBoxFactory });
}
export { defVar } from '@yami/ui-kit';
