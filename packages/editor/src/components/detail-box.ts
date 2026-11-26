import { createDetailBoxElement, type ControlPair, type DetailBoxApi } from '@ui-kit';

export function createDetailBox(): ControlPair<DetailBoxApi> {
	return createDetailBoxElement();
}
