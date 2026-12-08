import { describe, expect, it } from 'vitest';
import { checkMinEditorVersion } from '../resource-compat.ts';

describe('checkMinEditorVersion（资源最低编辑器版本判定）', () => {
	it('缺少 minEditorVersion 时视为兼容', () => {
		expect(checkMinEditorVersion(undefined, '1.0.19').compatible).toBe(true);
		expect(checkMinEditorVersion('', '1.0.19').compatible).toBe(true);
	});

	it('非 SemVer 的取值视为兼容，不拦旧资源', () => {
		expect(checkMinEditorVersion('latest', '1.0.19').compatible).toBe(true);
	});

	it('编辑器版本高于要求时兼容', () => {
		const result = checkMinEditorVersion('1.0.18', '1.0.19');
		expect(result.compatible).toBe(true);
		expect(result.required).toBe('1.0.18');
	});

	it('版本相等时兼容', () => {
		expect(checkMinEditorVersion('1.0.19', '1.0.19').compatible).toBe(true);
	});

	it('编辑器版本低于要求时不兼容', () => {
		expect(checkMinEditorVersion('1.0.20', '1.0.19').compatible).toBe(false);
	});

	it('预发布版低于同号正式版', () => {
		expect(checkMinEditorVersion('1.0.19', '1.0.19-beta.1').compatible).toBe(false);
	});
});
