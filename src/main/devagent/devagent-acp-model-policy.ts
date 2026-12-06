import type { AcpDialect } from '../acp/acp-dialects/acp-dialect'
import { acpSelectChoices, isAcpModelOption } from '../acp/options/acp-select-choices'
import type { StructuredAgentListedSelection } from '../native-chat/agent-session-wire/providers/structured-agent-definition'

// DevAgent v0.3.7's IDEA ACP compatibility report verified these CMB token modes.
const cmbTokenModes = new Set(['fast(cmb-oauth)', 'pro(cmb-oauth)', 'ultra(cmb-oauth)'])

function modelBackend(id: string): string | undefined {
  return /^[^()\s]+\(([^()\s]+)\)$/.exec(id)?.[1]
}

function isCmbModel(id: string | undefined): id is string {
  return id !== undefined && modelBackend(id) === 'cmb-oauth'
}

export const devAgentModelPolicy: NonNullable<AcpDialect['sessionModelPolicy']> = {
  unavailableMessage:
    'DevAgent does not offer that CMB model in this session. Choose an available CMB model or keep the CLI’s current model.',
  unconfirmedMessage:
    'DevAgent did not confirm the CMB model change. Check the current model and choose again.',
  promptAuth: {
    backendOfModel(id) {
      const backend = modelBackend(id)
      return backend === undefined ? undefined : backend === 'cmb-oauth' ? 'allowed' : 'foreign'
    },
    diagnostic:
      'DevAgent reports a non-CMB backend. Sign in to CMB through your company’s DevAgent login process, then restart the DevAgent chat.'
  },
  filter(configOptions, models) {
    const modelOptions = configOptions.filter(isAcpModelOption)
    const model = modelOptions[0]
    const configModel = model?.type === 'select' ? model.currentValue : undefined
    const legacyCurrent = models?.currentModelId
    const current = isCmbModel(configModel) ? configModel : legacyCurrent
    const controls = configOptions.filter((option) => option.category !== 'thought_level')
    if (model?.type === 'select') {
      const writable =
        isCmbModel(configModel) &&
        (legacyCurrent === undefined || isCmbModel(legacyCurrent)) &&
        modelOptions.length === 1 &&
        configOptions.filter(({ id }) => id === model.id).length === 1
      return {
        configOptions: controls.map((option) =>
          option === model
            ? {
                ...model,
                currentValue: isCmbModel(current) ? current : '',
                options: writable
                  ? acpSelectChoices(model).filter(({ value }) => cmbTokenModes.has(value))
                  : []
              }
            : option
        ),
        // Once configOptions owns the model control, its removal must not revive the old list.
        models: isCmbModel(current) ? { currentModelId: current, availableModels: [] } : null
      }
    }
    return {
      configOptions: controls,
      models: isCmbModel(current)
        ? {
            currentModelId: current,
            availableModels: model
              ? []
              : (models?.availableModels.filter(({ modelId }) => cmbTokenModes.has(modelId)) ?? [])
          }
        : null
    }
  }
}

export const devAgentListedSelection: StructuredAgentListedSelection = (saved, listed) => {
  const { model, effort: _effort, ...rest } = saved
  return model && listed.some(({ id }) => id === model) ? { ...rest, model } : rest
}
