export interface CustomBoxParseResult {
	text: string;
	invalid?: boolean;
}

export interface CustomBoxBrowserState {
	dragging: boolean;
	body?: {
		activeFile?: {
			type?: string;
			meta?: { guid: string };
		};
	};
}

export interface CustomBoxApiOptions {
	id?: string;
	type?: string;
	filter?: string;
	disabled?: boolean;
	modelValue?: unknown;
	getters?: Record<string, (el: never) => void> | null;
	parsers?: Record<string, (value: unknown) => CustomBoxParseResult> | null;
	fileDialog?: ((defaultPath: unknown) => Promise<{ filePaths: string[] }>) | null;
	browser?: (() => CustomBoxBrowserState) | null;
	localize?: ((key: string) => string) | null;
}
