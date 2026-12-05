import { defineMethod } from '../../core'
import {
  AGENT_USAGE_ANALYTICS_AVAILABLE,
  UsageCallParams
} from '../../../../../shared/backend/backend-service-contract'
import { invokeHostUsageAnalytics } from '../../../../usage/host-usage-analytics'

// The host that holds the agent transcripts computes their usage; clients only read it.
export const USAGE_ANALYTICS_METHODS = AGENT_USAGE_ANALYTICS_AVAILABLE
  ? [
      defineMethod({
        name: 'usage.call',
        permission: 'workspace',
        params: UsageCallParams,
        handler: async (params) => invokeHostUsageAnalytics(params)
      })
    ]
  : []
