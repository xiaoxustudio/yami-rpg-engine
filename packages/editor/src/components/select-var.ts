import { createSelectVarElement, type ControlPair, type SelectVarApi } from '@yami/ui-kit';
import { customBoxFactory, selectBoxFactory } from './var-factories';

export function createSelectVar(): ControlPair<SelectVarApi> {
	return createSelectVarElement({ customBoxFactory, selectBoxFactory });
}
export { defVar } from '@yami/ui-kit';
