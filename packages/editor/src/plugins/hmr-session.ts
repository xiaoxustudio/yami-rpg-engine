const SESSION_KEY = 'yami.hmr.session.v1';

interface HmrSessionSnapshot {
	projectPath: string;
	at: number;
	reason?: string;
}

let activeProjectPath: string | null = null;

export function setHmrSessionProjectPath(projectPath: string | null): void {
	activeProjectPath = projectPath;
}

export function captureHmrSession(reason?: string): void {
	if (!activeProjectPath) return;
	const snapshot: HmrSessionSnapshot = {
		projectPath: activeProjectPath,
		at: Date.now(),
		reason
	};
	try {
		window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(snapshot));
	} catch {
		return;
	}
}

export function consumeHmrSession(): { projectPath: string; reason?: string } | null {
	let raw: string | null = null;
	try {
		raw = window.sessionStorage.getItem(SESSION_KEY);
		window.sessionStorage.removeItem(SESSION_KEY);
	} catch {
		return null;
	}
	if (!raw) return null;
	try {
		const snapshot = JSON.parse(raw) as Partial<HmrSessionSnapshot>;
		if (typeof snapshot.projectPath !== 'string' || snapshot.projectPath.length === 0) {
			return null;
		}
		if (typeof snapshot.at !== 'number' || Date.now() - snapshot.at > 60000) return null;
		return {
			projectPath: snapshot.projectPath,
			reason: typeof snapshot.reason === 'string' ? snapshot.reason : undefined
		};
	} catch {
		return null;
	}
}
