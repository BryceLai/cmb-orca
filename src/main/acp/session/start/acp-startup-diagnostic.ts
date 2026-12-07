import {
  MAX_PROVIDER_DIAGNOSTIC_CHARS,
  providerDiagnostic,
  providerDiagnosticOf,
  withProviderDiagnostic
} from '../../../../shared/agent-session/failures/agent-session-failure'
import { redactString, redactValue } from '../../../../shared/observability/redactor'
import type { AcpDialect } from '../../acp-dialects/acp-dialect'
import type { AcpStructuredConnection } from '../../process/acp-structured-connection'
import { AcpAgentError, AcpRpcError, acpErrorDataWords } from '../../transport/acp-errors'
import { acpAuthenticationRequired, acpPromptErrorDetail } from '../../turns/acp-prompt-failure'

/** Keep the rejection's type and retry meaning; diagnostics belong to the existing Details. */
export function withAcpStartupDiagnostic(
  error: unknown,
  connection: AcpStructuredConnection,
  dialect: AcpDialect,
  reopenContext?: string
): void {
  if (
    !(error instanceof Error) ||
    (!reopenContext && !(error instanceof AcpAgentError)) ||
    acpAuthenticationRequired(dialect, error) ||
    providerDiagnosticOf(error)
  ) {
    return
  }
  const agentWords =
    error instanceof AcpAgentError ? acpPromptErrorDetail(dialect, error) : undefined
  const dataWords = error instanceof AcpRpcError ? acpErrorDataWords(error.data) : undefined
  let words = agentWords ?? dataWords ?? error.message
  if (error instanceof AcpRpcError && error.data != null && dataWords === undefined) {
    try {
      words =
        (error instanceof AcpAgentError ? dialect.promptErrorDetail?.(error) : undefined) ??
        JSON.stringify(redactValue(error.data)) ??
        words
    } catch {
      // Diagnostic formatting must never replace the agent's rejection.
    }
  }
  const message = reopenContext
    ? [reopenContext, error.message, ...(words === error.message ? [] : [words])].join('\n')
    : words
  const rpc = redactString(message).trim()
  const stderr = redactString(connection.stderrTail()).trim()
  const limit = MAX_PROVIDER_DIAGNOSTIC_CHARS
  const reply = rpc.slice(0, stderr ? Math.floor(limit / 2) : limit)
  const tail = stderr.slice(-(limit - (reply ? reply.length + 1 : 0)))
  withProviderDiagnostic(error, providerDiagnostic([reply, tail].filter(Boolean).join('\n'), 'log'))
}
