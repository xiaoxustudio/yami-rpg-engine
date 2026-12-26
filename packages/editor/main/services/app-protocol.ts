import fs from 'node:fs';
import path from 'node:path';
import { MIME_TYPES, isInside } from './plugin-protocol.ts';

export function appAssetProtocolResponse(
	distRoot: string,
	requestUrl: string,
	origin?: string | null
): Response {
	try {
		const url = new URL(requestUrl);
		if (url.hostname !== 'app') return new Response('not found', { status: 404 });
		const segments = url.pathname
			.split('/')
			.filter(Boolean)
			.map((segment) => decodeURIComponent(segment));
		if (
			segments.length === 0 ||
			segments.some(
				(part) =>
					part === '.' ||
					part === '..' ||
					part.includes('/') ||
					part.includes('\\') ||
					part.includes('\0')
			)
		) {
			return new Response('forbidden', { status: 403 });
		}
		const root = path.resolve(distRoot);
		const target = path.resolve(root, ...segments);
		if (!isInside(root, target)) {
			return new Response('forbidden', { status: 403 });
		}
		const realRoot = fs.realpathSync(root);
		const realTarget = fs.realpathSync(target);
		if (!isInside(realRoot, realTarget) || !fs.statSync(realTarget).isFile()) {
			return new Response('not found', { status: 404 });
		}
		const body = fs.readFileSync(realTarget);
		const contentType =
			MIME_TYPES[path.extname(realTarget).toLowerCase()] ?? 'application/octet-stream';
		return new Response(body, {
			status: 200,
			headers: {
				'content-type': contentType,
				...(origin ? { 'access-control-allow-origin': origin } : {}),
				'cache-control': 'no-store'
			}
		});
	} catch {
		return new Response('not found', { status: 404 });
	}
}
