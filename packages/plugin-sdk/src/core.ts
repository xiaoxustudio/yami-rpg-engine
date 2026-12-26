export interface ProjectSummary {
	open: boolean;
	name: string;
	path: string;
	template?: string;
}

export interface CoreInfo {
	editor: string;
	core: string;
	pluginApi: string;
}

export interface CoreFacade {
	readonly info: CoreInfo;
	readonly project: {
		summary(): ProjectSummary | null;
	};
	readonly [key: string]: unknown;
}
