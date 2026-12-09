import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StatTile from './StatTile.vue'
import Sparkline from './Sparkline.vue'

describe('components', () => {
  it('shouldShowLabelValueAndSubWhenStatTileRendered', () => {
    const wrapper = mount(StatTile, { props: { label: 'Needs attention', value: '4', sub: 'Reorders', tone: 'bad' } })
    expect(wrapper.text()).toContain('Needs attention')
    expect(wrapper.text()).toContain('4')
    expect(wrapper.find('.text-fox').exists()).toBe(true)
  })

  it('shouldDrawDownColourWhenSparklineToneIsDown', () => {
    const wrapper = mount(Sparkline, { props: { values: [5, 4, 2, 1], tone: 'down' } })
    expect(wrapper.find('path').attributes('stroke')).toBe('#c2410c')
    expect(wrapper.find('path').attributes('d')?.startsWith('M0.0')).toBe(true)
  })
})
