import { expect, it } from 'vitest'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { AcpStructuredOptions } from './acp-structured-options'

it('preserves the DevAgent session model and leaves mixed-backend model choices under CLI control', () => {
  const spec = acpLaunchSpecFor('devagent')
  expect(spec).not.toBeNull()
  const options = new AcpStructuredOptions(spec?.dialect)
  options.adoptSession(
    {
      models: {
        currentModelId: 'cmb-current',
        availableModels: [{ modelId: 'other-backend', name: 'Other backend' }]
      }
    },
    'new'
  )

  expect(options.read().current.model).toBe('cmb-current')
  expect(options.read().models).toEqual([])
  expect(options.write('model', 'other-backend')).toBeNull()

  options.adoptConfigOptions([
    {
      id: 'model',
      category: 'model',
      name: 'Model',
      type: 'select',
      currentValue: 'cmb-current',
      options: [{ value: 'other-backend', name: 'Other backend' }]
    }
  ])
  expect(options.read().models).toEqual([])
  expect(options.write('model', 'other-backend')).toBeNull()
})
