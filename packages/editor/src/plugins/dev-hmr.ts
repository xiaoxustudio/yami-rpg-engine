import { captureHmrSession } from './hmr-session';

interface ViteHotContext {
	on(event: string, listener: (payload: unknown) => void): void;
}

const hot = (import.meta as ImportMeta & { hot?: ViteHotContext }).hot;

if (hot) {
	hot.on('yami:plugin-manifest', (payload) => {
		window.dispatchEvent(new CustomEvent('yami:plugin-manifest', { detail: payload }));
	});
	hot.on('yami:preserve-session', (payload) => {
		const detail = payload as { reason?: string } | undefined;
		captureHmrSession(detail?.reason);
	});
}
