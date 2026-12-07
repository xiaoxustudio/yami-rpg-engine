export declare const HASH_ALGORITHMS: readonly string[];

export declare function hashFile(
	filePath: string,
	algorithms?: readonly string[]
): Promise<Record<string, string>>;

export declare function zipFolder(
	src: string,
	out: string,
	metadata: Record<string, unknown>
): Promise<void>;
