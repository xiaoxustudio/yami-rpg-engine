import { createKeyboardBoxElement, type ControlPair, type KeyboardBoxApi } from '@ui-kit';

export function createKeyboardBox(): ControlPair<KeyboardBoxApi> {
	return createKeyboardBoxElement();
}
