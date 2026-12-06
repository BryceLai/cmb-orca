import type { AcpDialect } from '../acp/acp-dialects/acp-dialect'
import type { SessionConfigOption } from '../acp/generated/acp-protocol.generated'
import { acpSelectChoices } from '../acp/options/acp-select-choices'
import type { StructuredAgentListedSelection } from '../native-chat/agent-session-wire/providers/structured-agent-definition'

// DevAgent v0.3.7's IDEA ACP compatibility report verified these CMB token modes.
const cmbTokenModes = new Set(['fast(cmb-oauth)', 'pro(cmb-oauth)', 'ultra(cmb-oauth)'])

function isCmbModel(id: string | undefined): id is string {
  return id !== undefined && /^[^()\s]+\(cmb-oauth\)$/.test(id)
}

function isModelOption(option: SessionConfigOption): boolean {
  return option.category === 'model' || option.id === 'model'
}

export const devAgentModelPolicy: NonNullable<AcpDialect['sessionModelPolicy']> = {
  unavailableMessage:
    'DevAgent does not offer that CMB model in this session. Choose an available CMB model or keep the CLI’s current model.',
  unconfirmedMessage:
    'DevAgent did not confirm the CMB model change. Check the current model and choose again.',
  filter(configOptions, models) {
    const modelOptions = configOptions.filter(isModelOption)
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
