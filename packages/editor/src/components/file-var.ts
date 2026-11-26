import { createFileVarElement, type ControlPair, type FileVarApi } from '@ui-kit';
import { customBoxFactory } from './var-factories';

export function createFileVar(): ControlPair<FileVarApi> {
	return createFileVarElement({ customBoxFactory });
}
export { defVar } from '@ui-kit';
