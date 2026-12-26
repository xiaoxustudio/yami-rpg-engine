import { afterEach, describe, expect, it } from 'vitest';
import {
	captureHmrSession,
	consumeHmrSession,
	setHmrSessionProjectPath
} from '@app/plugins/hmr-session';

describe('hmr session preservation', () => {
	afterEach(() => {
		setHmrSessionProjectPath(null);
		window.sessionStorage.clear();
	});

	it('captures the active project before reload and consumes it once', () => {
		setHmrSessionProjectPath('F:/projects/demo');
		captureHmrSession('packages/plugin-host/src/host.ts');
		const session = consumeHmrSession();
		expect(session).toEqual({
			projectPath: 'F:/projects/demo',
			reason: 'packages/plugin-host/src/host.ts'
		});
		expect(consumeHmrSession()).toBeNull();
	});

	it('does not capture without an active project', () => {
		setHmrSessionProjectPath(null);
		captureHmrSession();
		expect(consumeHmrSession()).toBeNull();
	});
});
