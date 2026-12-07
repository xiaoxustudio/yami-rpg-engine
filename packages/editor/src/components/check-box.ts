import { createCheckBoxElement, type CheckBoxApi, type ControlPair } from '@yami/ui-kit';

export function createCheckBox(standard?: boolean): ControlPair<CheckBoxApi> {
	return createCheckBoxElement({ standard });
}
