export interface PluginPackageSignature {
	algorithm: string;
	keyId: string;
	signature: string;
}

export interface PluginPackageMetadata {
	schemaVersion: number;
	id: string;
	version: string;
	displayName: string;
	description: string;
	engines: Record<string, string>;
	file: string;
	sha256: string;
	size: number;
	integrity: string;
	signature: PluginPackageSignature | null;
}

export function crc32(buffer: Buffer): number;
export function createStoredZip(
	entries: Array<{ path: string; data: Buffer | string }>,
	timestamp?: Date
): Buffer;
export function readZipEntries(buffer: Buffer): Array<{ path: string; data: Buffer }>;
export function sha256Hex(buffer: Buffer | string): string;
export function packPlugin(options: {
	dir: string;
	out?: string;
	keyFile?: string;
	timestamp?: Date;
}): { outputPath: string; metadata: PluginPackageMetadata };
export function buildRegistryIndex(options: { dir: string; out?: string }): {
	outputPath: string;
	index: { schemaVersion: number; generatedAt: string; plugins: PluginPackageMetadata[] };
};
