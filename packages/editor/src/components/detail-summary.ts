import { createDetailSummaryElement, type ControlPair, type DetailSummaryApi } from '@ui-kit';

export function createDetailSummary(): ControlPair<DetailSummaryApi> {
	return createDetailSummaryElement();
}
