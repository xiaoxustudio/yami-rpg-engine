import { Window } from '@app/tools/window-object.ts';
import { Data } from '@app/data/data-object.ts';
import { Meta } from '@app/data/metadata.ts';
import { Log } from '@app/log/log-window.ts';
import { Editor } from '@app/services/project/editor.ts';
import { File } from './file-system-core.ts';
import type { FileMeta } from '@app/data/metadata-manifest.ts';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { DirectoryTree, registerDirectoryTree } from '@app/services/file-system/directory-tree.ts';
import { emitCustom } from '@app/events/custom-events';
import { remove } from '@app/utils/array';

/**
 * 目录门面 `Directory`：**就是 `DirectoryTree` 这一个实例**（`registerDirectoryTree`
 * 只是把它登记给需要反查的地方）。此前的 `DirectoryMethod` 声明把每个方法写成一个
 * 宽泛的「任意参数、任意返回」签名，既抹掉了返回类型，也和「实例化后方法必然就绪」不符；
 * 现在直接用 `DirectoryTree` 的类类型，调用点拿到的是真实签名。
 */
export const Directory: DirectoryTree = registerDirectoryTree(
	new DirectoryTree({
		onVersionTick: () => {
			Meta.versionId++;
		},
		onReadError: (error: unknown) => {
			Log.throw!(error);
			Window.confirm!(
				{
					message: 'Failed to read directory',
					close: () => {
						Editor.close!(false);
					}
				},
				[
					{
						label: 'Confirm'
					}
				]
			);
		},
		onManifestUpdate: () => {
			Data.manifest.update();
		},
		onChanged: () => {
			emitCustom('dirchange');
		},
		getChanges: () => Data.manifest.changes,
		onSaved: (metas: Array<unknown>) => {
			const changes = Data.manifest.changes;
			for (const meta of metas) {
				remove(changes, meta as (typeof changes)[number]);
			}
		},
		fileItem: {
			path: (relativePath: string) => File.path!(relativePath),
			getVersionId: () => Meta.versionId,
			getMetaByGuid: (guid: string) => Data.manifest.guidMap[guid],
			registerMeta: (file, guid) => new Meta(file, guid),
			deleteMeta: (meta) => Data.manifest.deleteMeta(meta as InstanceType<typeof Meta>),
			redirectMeta: (meta, file) => meta.redirect(file),
			onTextureLoad: (guid: string) => GL.textureManager.updateImage(guid),
			onLoadScript: (file) => {
				void Data.loadScript(
					file as {
						meta?: { guid: string; code?: string };
						promise?: Promise<unknown> | null;
						path: string;
					}
				);
			}
		},
		file: {
			path: (dirPath: string) => File.path!(dirPath),
			saveFile: (meta: unknown) => File.saveFile!(meta as FileMeta),
			filterGUID: (name: string) => File.filterGUID!(name)
		}
	})
);
