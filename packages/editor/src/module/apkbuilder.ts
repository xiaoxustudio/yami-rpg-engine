import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { exportApkNodes } from '@app/composables/window-nodes';
import { CHANNELS } from '@app/services/ipc/channels.ts';
import { getExportApk } from '@app/composables/title-window-bridges';
import { Path } from '@app/utils/config';
import { Editor } from '@app/services/project/editor.ts';
import { TemplatesPath } from './global.ts';

interface ApkConfig {
	[k: string]: unknown;
}

interface ApkLogEntry {
	done: boolean;
	msg: string;
}

export const ApkBuilder = new (class {
	logs: ApkLogEntry[] = [];
	constructor() {
		YamiIpc.events.on(CHANNELS.send.apkLog, (_: unknown, log: unknown) => {
			this.logs.push(log as ApkLogEntry);
			this.apkLog!(log as ApkLogEntry);
		});
	}
	build(cfg: ApkConfig) {
		this.logs.length = 0;
		this.notifyLogContent();
		const config = this.process!(cfg);
		void YamiIpc.invoke.buildApk(config);
	}
	notifyLogContent() {
		(
			exportApkNodes.pickHandle('content')?.element() as { update?: () => void } | null
		)?.update?.();
	}
	apkLog(log: ApkLogEntry) {
		this.notifyLogContent();
		if (log.done) {
			getExportApk()?.setButtonEnabled(true);
		}
	}
	reset() {
		this.logs.length = 0;
		this.notifyLogContent();
		getExportApk()?.setButtonEnabled(true);
	}
	clearLog() {
		this.logs = [];
	}
	stopBuild() {
		void YamiIpc.invoke.stopBuildApk().then(() => {
			this.reset!();
		});
	}
	isBuilding() {
		return YamiIpc.sync.isBuildingApk();
	}
	processPathOnly(line: string) {
		const pathPrefix = Path.resolve!(Path.dirname!(Editor.config!.project!), 'apk');
		if (typeof line === 'string' && line?.startsWith('@')) {
			return Path.resolve!(TemplatesPath, 'Apk', line.replace('@', '.'));
		} else if (typeof line === 'string' && line?.startsWith('$')) {
			return Path.resolve!(pathPrefix, line.replace('$', '.'));
		} else if (typeof line === 'string' && line?.startsWith('~')) {
			return Path.resolve!(Path.dirname!(Editor.config!.project!), line.replace('~', '.'));
		}
		return line;
	}
	process(cfg: ApkConfig) {
		const config = JSON.parse(JSON.stringify(cfg));
		const list = Object.keys(config);
		list.forEach((v: string) => {
			config[v] = this.processPathOnly!(config[v]);
		});
		config.projectPath = Path.dirname!(Editor.config!.project!);
		return config;
	}
})();
