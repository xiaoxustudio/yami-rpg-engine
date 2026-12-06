import Path from 'node:path';
import os from 'node:os';
import fsExtra from 'fs-extra';
import nodeYauzl from 'yauzl';
import { Resources } from './resource.ts';
import { SettingConfig } from '@app/services/project/setting-config';

const GlobalPath =
	typeof Path.resolve === 'function' ? Path.resolve(os.homedir?.() ?? '', '.openyami') : '';

const fs = fsExtra;
const yauzl = nodeYauzl;

export { yauzl, fs, GlobalPath };

export const RESOURCE_KEYS = ['arpg-ts-chinese', 'arpg-ts-english', 'script', 'Apk'] as const;

export let PackMeta: Record<string, string> = {};
export const TemplatesPath =
	typeof Path.resolve === 'function' ? Path.resolve(GlobalPath, 'Templates') : '';
if (typeof fs.existsSync === 'function' && !fs.existsSync(TemplatesPath))
	fs.mkdirSync(TemplatesPath, { recursive: true });

export function isNoResource() {
	const p = {} as Record<string, { check: boolean }> & { '@': boolean };
	Object.defineProperty(p, '@', {
		value: false,
		enumerable: false,
		writable: true
	});
	try {
		const checkArr: boolean[] = [];
		for (const key of RESOURCE_KEYS) {
			p[key] ??= {} as { check: boolean };
			p[key]['check'] = false;
			const _path = Path.resolve(TemplatesPath, key) ?? '';
			if (fs.existsSync(_path)) {
				p[key]['check'] = true;
				checkArr.push(true);
			} else {
				checkArr.push(false);
			}
		}
		if (checkArr.every((v) => v)) p['@'] = true;
		return p;
	} catch {
		return p;
	}
}

export let NoResourceObj = isNoResource();

export function setPackMeta(value: Record<string, string>) {
	PackMeta = value;
}
export function setNoResourceObj(value: Record<string, { check: boolean }> & { '@': boolean }) {
	NoResourceObj = value;
}

window.addEventListener('localize', () => {
	void Resources.initialize();
	if (!NoResourceObj['arpg-ts-english']?.check && !NoResourceObj['arpg-ts-chinese']?.check) {
		void Resources.open();
	}
	if (SettingConfig.config?.update?.checkOnStart !== false) {
		void Resources.checkVersion();
	}
	Resources.loaded = true;
});
