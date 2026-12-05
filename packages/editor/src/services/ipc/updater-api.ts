export type UpdaterPhase =
	| 'disabled'
	| 'idle'
	| 'checking'
	| 'available'
	| 'downloading'
	| 'downloaded'
	| 'up-to-date'
	| 'error';

export type UpdaterDisabledReason = 'development' | 'unsupported-platform';

export interface UpdaterState {
	phase: UpdaterPhase;
	currentVersion: string;
	version: string | null;
	releaseName: string | null;
	releaseNotes: string | null;
	percent: number;
	bytesPerSecond: number;
	transferred: number;
	total: number;
	error: string | null;
	disabledReason: UpdaterDisabledReason | null;
	checkedAt: string | null;
}

export const createUpdaterState = (currentVersion = ''): UpdaterState => ({
	phase: 'idle',
	currentVersion,
	version: null,
	releaseName: null,
	releaseNotes: null,
	percent: 0,
	bytesPerSecond: 0,
	transferred: 0,
	total: 0,
	error: null,
	disabledReason: null,
	checkedAt: null
});
