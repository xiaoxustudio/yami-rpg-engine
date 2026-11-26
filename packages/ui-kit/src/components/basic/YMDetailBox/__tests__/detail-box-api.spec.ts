import { describe, expect, it } from 'vitest';
import { getElementApi } from '../../../../utils/element-apis';
import { createDetailBoxElement } from '../detail-box-api';
import { createDetailSummaryElement } from '../../YMDetailSummary/detail-summary-api';

describe('createDetailBoxElement', () => {
	it('creates open detail-box and returns {root, api}', () => {
		const { root, api } = createDetailBoxElement();
		expect(root.classList.contains('detail-box')).toBe(true);
		expect(root.hasAttribute('open')).toBe(true);
		// 方法在 api 上：元素上不挂
		expect(typeof (root as unknown as { open?: unknown }).open).toBe('undefined');
		expect(typeof api.open).toBe('function');
		expect(typeof api.close).toBe('function');
		expect(typeof api.toggle).toBe('function');
	});

	it('close hides non-summary children', () => {
		const { root, api } = createDetailBoxElement();
		const content = document.createElement('div');
		root.appendChild(content);
		api.close();
		expect(content.classList.contains('hidden')).toBe(true);
		api.open();
		expect(content.classList.contains('hidden')).toBe(false);
	});

	it('summary toggle works with detail-box', () => {
		const { root: box } = createDetailBoxElement();
		const { root: summary } = createDetailSummaryElement();
		box.appendChild(summary);
		const content = document.createElement('div');
		box.appendChild(content);
		getElementApi<{ toggle(): void }>(summary)!.toggle();
		expect(box.hasAttribute('open')).toBe(false);
		getElementApi<{ toggle(): void }>(summary)!.toggle();
		expect(box.hasAttribute('open')).toBe(true);
	});
});

describe('createDetailSummaryElement', () => {
	it('creates detail-summary and returns {root, api}', () => {
		const { root, api } = createDetailSummaryElement();
		expect(root.classList.contains('detail-summary')).toBe(true);
		expect(typeof api.toggle).toBe('function');
		expect(typeof (root as unknown as { toggle?: unknown }).toggle).toBe('undefined');
	});
});
