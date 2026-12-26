import fs from 'node:fs';
import path from 'node:path';
import { isPluginId, parseVersion } from '../../../plugin-sdk/src/index.ts';

const PLUGIN_MIME: Record<string, string> = {
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.wasm': 'application/wasm'
};

export const MIME_TYPES = PLUGIN_MIME;

export function isInside(root: string, target: string): boolean {
	const relative = path.relative(root, target);
	return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

export function rewriteSharedModuleImports(
	code: string,
	resolve: (name: string) => string | undefined
): string {
	return code.replace(
		/(['"])@open-yami-shared\/([a-z0-9-]+)\1/g,
		(match, quote: string, name: string) => {
			const url = resolve(name);
			return url ? `${quote}${url}${quote}` : match;
		}
	);
}

export function pluginProtocolResponse(
	pluginsRoot: string,
	requestUrl: string,
	origin?: string | null,
	resolveSharedModule?: (name: string) => string | undefined
): Response {
	try {
		const url = new URL(requestUrl);
		const pluginId = decodeURIComponent(url.hostname);
		const segments = url.pathname
			.split('/')
			.filter(Boolean)
			.map((segment) => decodeURIComponent(segment));
		if (!isPluginId(pluginId) || segments.length < 2) {
			return new Response('not found', { status: 404 });
		}
		const version = segments[0]!;
		if (!parseVersion(version)) {
			return new Response('forbidden', { status: 403 });
		}
		const relative = segments.slice(1);
		if (
			relative.some(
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
		const root = path.resolve(pluginsRoot);
		const pluginRoot = path.resolve(root, pluginId, version);
		if (!isInside(root, pluginRoot)) {
			return new Response('forbidden', { status: 403 });
		}
		const target = path.resolve(pluginRoot, ...relative);
		if (!isInside(pluginRoot, target)) {
			return new Response('forbidden', { status: 403 });
		}
		const realRootBase = fs.realpathSync(root);
		const realRoot = fs.realpathSync(pluginRoot);
		if (!isInside(realRootBase, realRoot)) {
			return new Response('forbidden', { status: 403 });
		}
		const realTarget = fs.realpathSync(target);
		if (!isInside(realRoot, realTarget) || !fs.statSync(realTarget).isFile()) {
			return new Response('not found', { status: 404 });
		}
		const body = fs.readFileSync(realTarget);
		const contentType =
			PLUGIN_MIME[path.extname(realTarget).toLowerCase()] ?? 'application/octet-stream';
		const responseBody =
			resolveSharedModule && /\.(?:m?js)$/i.test(realTarget)
				? Buffer.from(
						rewriteSharedModuleImports(body.toString('utf8'), resolveSharedModule),
						'utf8'
					)
				: body;
		return new Response(responseBody, {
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
