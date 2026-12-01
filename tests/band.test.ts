import { describe, expect, test } from 'claude-code/testing'

import { MINUTE } from '../hooks/time'
import { CONTEXT, LIMITS, NOW, START, SURFACES, engineBeneath, props } from './world'

describe('Limit band', () => {
  test('draws both limits once a Reading arrives', async ($, on) => {
    engineBeneath(on, { isBandSlim: false })
    await $.session.start(START)
    await $.session.measure({ context: CONTEXT, rateLimits: LIMITS, changed: ['rateLimits'] })

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'usage-viewer', surface, component: 'AbovePrompt', props: props() })
      expect(await ui.find({ type: 'Text', text: /Session limit/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Weekly · all models/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /in 3 hr/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /as of/ })).toBeUndefined()
      await ui.unmount()
    }
  })

  test('shows the saved Reading as stale until a fresh one arrives', async ($, on) => {
    const { clock } = engineBeneath(on, { isBandSlim: false, saved: { takenAt: NOW - 14 * MINUTE, limits: LIMITS } })
    await $.session.start(START)

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'usage-viewer', surface, component: 'AbovePrompt', props: props() })
      expect(await ui.find({ type: 'Text', text: /as of 14 min ago/ })).toBeDefined()
      await ui.unmount()
    }

    await clock.advance(MINUTE)
    const ui = await $.ui.mount({ plugin: 'usage-viewer', surface: 'desktop', component: 'AbovePrompt', props: props() })
    expect(await ui.find({ type: 'Text', text: /as of 15 min ago/ })).toBeDefined()
    await ui.unmount()
  })

  test('keeps a narrow Stale reading to two rows, the age on the last', async ($, on) => {
    engineBeneath(on, { isBandSlim: false, saved: { takenAt: NOW - 14 * MINUTE, limits: LIMITS } })
    await $.session.start(START)

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({
        plugin: 'usage-viewer',
        surface,
        component: 'AbovePrompt',
        props: props({ bodyColumns: 60 }),
      })
      const tree = await ui.drawn()
      expect('children' in tree ? tree.children : []).toHaveLength(2)
      expect(await ui.find({ type: 'Text', text: /Weekly · all models.*as of 14 min ago/ })).toBeDefined()
      await ui.unmount()
    }
  })

  test('marks the Reading stale when the limits stop being reported', async ($, on) => {
    const { clock } = engineBeneath(on, { isBandSlim: false })
    await $.session.start(START)
    await $.session.measure({ context: CONTEXT, rateLimits: LIMITS, changed: ['rateLimits'] })
    await clock.advance(5 * MINUTE)
    await $.session.measure({ context: CONTEXT, rateLimits: [], changed: ['rateLimits'] })

    const ui = await $.ui.mount({ plugin: 'usage-viewer', surface: 'desktop', component: 'AbovePrompt', props: props() })
    expect(await ui.find({ type: 'Text', text: /Session limit/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /as of 5 min ago/ })).toBeDefined()
    await ui.unmount()
  })

  test('uses two rows when the band is narrow', async ($, on) => {
    engineBeneath(on, { isBandSlim: false, current: LIMITS })
    await $.session.start(START)

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({
        plugin: 'usage-viewer',
        surface,
        component: 'AbovePrompt',
        props: props({ bodyColumns: 60 }),
      })
      expect(await ui.drawn()).toMatchObject({ type: 'Box' })
      await ui.unmount()
    }
  })

  test('steps aside for a survey', async ($, on) => {
    engineBeneath(on, { isBandSlim: false, current: LIMITS })
    await $.session.start(START)

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({
        plugin: 'usage-viewer',
        surface,
        component: 'AbovePrompt',
        props: props({ hasSurvey: true }),
      })
      expect(await ui.find({ type: 'Text', text: /Session limit/ })).toBeUndefined()
      expect(await ui.find({ type: 'Text', text: 'engine band' })).toBeDefined()
      await ui.unmount()
    }
  })

  test('draws nothing when there has never been a Reading', async ($, on) => {
    engineBeneath(on, { isBandSlim: false })
    await $.session.start(START)

    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'usage-viewer', surface, component: 'AbovePrompt', props: props() })
      expect(await ui.find({ type: 'Text', text: /Session limit/ })).toBeUndefined()
      expect(await ui.find({ type: 'Text', text: 'engine band' })).toBeDefined()
      await ui.unmount()
    }
  })

  test("shows clock times in the Mac's 12h or 24h format", async ($, on) => {
    engineBeneath(on, { isBandSlim: false, current: LIMITS, macDefaults: { AppleLocale: 'en_DK' } })
    await $.session.start(START)

    const ui = await $.ui.mount({ plugin: 'usage-viewer', surface: 'desktop', component: 'AbovePrompt', props: props() })
    expect(await ui.find({ type: 'Text', text: /\(18:44\)/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Wed 21:44/ })).toBeDefined()
    await ui.unmount()
  })

  test('a forced 12h clock wins over a 24h region', async ($, on) => {
    engineBeneath(on, { isBandSlim: false, current: LIMITS, macDefaults: { AppleLocale: 'en_DK', AppleICUForce12HourTime: '1' } })
    await $.session.start(START)

    const ui = await $.ui.mount({ plugin: 'usage-viewer', surface: 'desktop', component: 'AbovePrompt', props: props() })
    expect(await ui.find({ type: 'Text', text: /\(6:44 PM\)/ })).toBeDefined()
    await ui.unmount()
  })
})
