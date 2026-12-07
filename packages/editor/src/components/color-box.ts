import { createColorBoxElement, type ColorBoxApi, type ControlPair } from '@yami/ui-kit';
import { Color } from '@app/tools/color-picker-window';

export function createColorBox(): ControlPair<ColorBoxApi> {
	return createColorBoxElement({ colorPicker: (box) => Color.open(box) });
}
