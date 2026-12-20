import { inject } from 'vue';
import { ThemeKey, defaultTheme } from '@ui-kit/theme/theme';
import type { Theme } from '@ui-kit/theme/theme';

export function useTheme(): Readonly<Theme> {
	return inject(ThemeKey, defaultTheme);
}
