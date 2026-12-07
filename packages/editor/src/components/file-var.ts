import { createFileVarElement, type ControlPair, type FileVarApi } from '@yami/ui-kit';
import { customBoxFactory } from './var-factories';

export function createFileVar(): ControlPair<FileVarApi> {
	return createFileVarElement({ customBoxFactory });
}
export { defVar } from '@yami/ui-kit';
