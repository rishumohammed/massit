import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import StatusChip from '@/components/StatusChip.vue';

describe('StatusChip', () => {
  it('renders label and icon for known statuses', () => {
    const wrapper = mount(StatusChip, {
      props: { status: 'published' },
    });
    expect(wrapper.text()).toContain('Published');
    expect(wrapper.find('.mdi-check-circle-outline').exists()).toBe(true);
  });

  it('formats unknown statuses cleanly', () => {
    const wrapper = mount(StatusChip, {
      props: { status: 'custom_state' },
    });
    expect(wrapper.text()).toContain('custom state');
  });
});
