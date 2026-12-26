import type { SandboxComponentMarker } from './protocol.ts';

export function createSandboxComponentMarker(
	pluginId: string,
	point: string,
	id: string
): SandboxComponentMarker {
	return { __yamiSandboxComponent: true, pluginId, point, id };
}

export function isSandboxComponentMarker(value: unknown): value is SandboxComponentMarker {
	return (
		typeof value === 'object' &&
		value !== null &&
		(value as { __yamiSandboxComponent?: unknown }).__yamiSandboxComponent === true
	);
}
