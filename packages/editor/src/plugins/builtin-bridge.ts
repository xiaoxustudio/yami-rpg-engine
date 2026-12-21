import type { CoreInfo } from '@yami/plugin-sdk';

export interface BuiltinBridgeState {
	info: CoreInfo | null;
	runDemoCommand: (() => Promise<unknown>) | null;
}

export const builtinBridge: BuiltinBridgeState = {
	info: null,
	runDemoCommand: null
};
