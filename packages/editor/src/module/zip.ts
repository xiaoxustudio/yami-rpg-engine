const zipBridge = () => {
	const bridge = window.yamiZip;
	if (!bridge) throw new Error('[yami] zip bridge is unavailable');
	return bridge;
};

export const readZipEntry = (zipPath: string, entryName: string): Promise<string | null> =>
	zipBridge().readEntry(zipPath, entryName);

export const unzipWithProgress = async ({
	zipPath,
	outputDir,
	onProgress
}: {
	zipPath: string;
	outputDir: string;
	onProgress: (progress: number) => void;
}): Promise<string> => await zipBridge().unzip(zipPath, outputDir, onProgress);
