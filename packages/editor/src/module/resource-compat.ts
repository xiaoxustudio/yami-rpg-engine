import { compareSemver, isValidSemver } from '@app/utils/semver';

export interface MinEditorVersionCheck {
	compatible: boolean;
	required: string;
}

export function checkMinEditorVersion(
	minEditorVersion: unknown,
	editorVersion: string
): MinEditorVersionCheck {
	const required = typeof minEditorVersion === 'string' ? minEditorVersion.trim() : '';
	if (!required || !isValidSemver(required)) {
		return { compatible: true, required: '' };
	}
	return {
		compatible: compareSemver(editorVersion, required) >= 0,
		required
	};
}
