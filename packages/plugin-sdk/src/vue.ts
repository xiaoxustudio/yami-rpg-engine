import type { Component } from 'vue';
import type {
	InspectorField,
	InspectorSectionContribution,
	ViewContribution,
	ViewLocation
} from './index.js';

export type VueComponentLoader = () => Promise<Component | { default: Component }>;

export type VueViewComponent = Component | VueComponentLoader;

export interface VueViewContribution extends Omit<ViewContribution, 'component'> {
	component: VueViewComponent;
}

export interface VueInspectorFieldContribution extends Omit<InspectorField, 'component'> {
	component: VueViewComponent;
}

export interface VueInspectorSectionContribution extends Omit<
	InspectorSectionContribution,
	'component'
> {
	component: VueViewComponent;
}

export function defineView(contribution: VueViewContribution): VueViewContribution {
	return contribution;
}

export function defineInspectorField(
	contribution: VueInspectorFieldContribution
): VueInspectorFieldContribution {
	return contribution;
}

export function defineInspectorSection(
	contribution: VueInspectorSectionContribution
): VueInspectorSectionContribution {
	return contribution;
}

export type { ViewLocation };
