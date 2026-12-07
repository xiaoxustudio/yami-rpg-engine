import { createDetailBoxElement, type ControlPair, type DetailBoxApi } from '@yami/ui-kit';

export function createDetailBox(): ControlPair<DetailBoxApi> {
	return createDetailBoxElement();
}
