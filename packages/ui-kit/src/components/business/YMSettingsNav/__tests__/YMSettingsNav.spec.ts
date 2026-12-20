import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import YMSettingsNav from '@ui-kit/components/business/YMSettingsNav/YMSettingsNav.vue';

const groups = [
	{
		id: 'general',
		label: 'General',
		items: [
			{ id: 'server', label: 'Server' },
			{ id: 'other', label: 'Other' }
		]
	},
	{
		id: 'build',
		label: 'Build',
		items: [{ id: 'signed', label: 'Signed' }]
	}
];

describe('YMSettingsNav', () => {
	it('renders grouped items and marks the selected tab', () => {
		const wrapper = mount(YMSettingsNav, {
			props: { groups, modelValue: 'other' }
		});
		const buttons = wrapper.findAll('button');
		expect(buttons).toHaveLength(3);
		expect(wrapper.text()).toContain('General');
		expect(wrapper.text()).toContain('Build');
		expect(buttons[1].attributes('aria-selected')).toBe('true');
		expect(buttons[0].attributes('aria-selected')).toBe('false');
		expect(buttons[1].attributes('data-section')).toBe('other');
	});

	it('emits update and select on click', async () => {
		const wrapper = mount(YMSettingsNav, {
			props: { groups, modelValue: 'server' }
		});
		await wrapper.findAll('button')[2].trigger('click');
		expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['signed']);
		expect(wrapper.emitted('select')?.[0]).toEqual(['signed']);
	});
});
