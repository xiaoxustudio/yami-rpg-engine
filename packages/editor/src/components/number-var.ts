import { createNumberVarElement, type ControlPair, type NumberVarApi } from '@yami/ui-kit';
import { customBoxFactory, numberBoxFactory } from './var-factories';

export function createNumberVar(): ControlPair<NumberVarApi> {
	return createNumberVarElement({ customBoxFactory, numberBoxFactory });
}
export { defVar, defVarForPlugin } from '@yami/ui-kit';
