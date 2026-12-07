import { createKeyboardBoxElement, type ControlPair, type KeyboardBoxApi } from '@yami/ui-kit';

export function createKeyboardBox(): ControlPair<KeyboardBoxApi> {
	return createKeyboardBoxElement();
}
