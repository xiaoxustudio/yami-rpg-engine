import { createDetailSummaryElement, type ControlPair, type DetailSummaryApi } from '@yami/ui-kit';

export function createDetailSummary(): ControlPair<DetailSummaryApi> {
	return createDetailSummaryElement();
}
