import type * as ClaudeAgentSdk from '@anthropic-ai/claude-agent-sdk'

/** Lazy import confines SDK executable-search env mutation and missing-package failures to structured Claude. */

declare const CMB_UPSTREAM_AGENT_TEST_CATALOG: boolean

let claudeAgentSdk: Promise<typeof ClaudeAgentSdk> | null = null

export function loadClaudeAgentSdk(): Promise<typeof ClaudeAgentSdk> {
  if (typeof CMB_UPSTREAM_AGENT_TEST_CATALOG !== 'boolean' || !CMB_UPSTREAM_AGENT_TEST_CATALOG) {
    return Promise.reject(new Error('Claude Code is unavailable in this build.'))
  }
  claudeAgentSdk ??= import('@anthropic-ai/claude-agent-sdk')
  return claudeAgentSdk
}
