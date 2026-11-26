import { createSelectVarElement, type ControlPair, type SelectVarApi } from '@ui-kit';
import { customBoxFactory, selectBoxFactory } from './var-factories';

export function createSelectVar(): ControlPair<SelectVarApi> {
	return createSelectVarElement({ customBoxFactory, selectBoxFactory });
}
export { defVar } from '@ui-kit';
