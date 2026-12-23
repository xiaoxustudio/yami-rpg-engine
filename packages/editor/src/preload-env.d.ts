import type { YamiBridgeApi } from './services/ipc/preload-api.ts';
import type { SandboxHostApi } from './plugins/sandbox/protocol.ts';
import type { BootMark } from './utils/boot-timeline';

declare global {
	interface Window {
		yami?: YamiBridgeApi;
		yamiPluginSandbox?: SandboxHostApi;
		yamiZip?: {
			readEntry(zipPath: string, entryName: string): Promise<string | null>;
			unzip(
				zipPath: string,
				outputDir: string,
				onProgress?: (progress: number) => void
			): Promise<string>;
		};
		__nodeRequire?: (moduleId: string) => unknown;
		__SKIP_AUTO_INIT__?: boolean;
		__BOOT_MARKS__?: BootMark[];
	}
}

export {};
