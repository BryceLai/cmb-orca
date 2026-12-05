import { useEffect, useMemo, useState } from 'react'
import type { JSX } from 'react'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'

type AgentKind = 'pi' | 'codebuddy' | 'kimi'

type WorkspaceMock = {
  id: string
  name: string
  agents: readonly AgentKind[]
}

const WORKSPACES: readonly WorkspaceMock[] = [
  { id: 'a', name: 'set up orca.yaml', agents: ['pi'] },
  { id: 'b', name: 'fix login race condition', agents: ['pi', 'kimi', 'codebuddy'] },
  { id: 'c', name: 'speed up CI pipeline', agents: ['pi', 'codebuddy'] }
]

const SELECTED_ID = WORKSPACES[0].id
const STEP_MS = 3600
const CARD_GAP_PX = 4
const CARD_HEIGHT_PX_BY_ID: Record<string, number> = {
  a: 66,
  b: 120,
  c: 92
}
const VISUAL_HEIGHT_PX =
  WORKSPACES.reduce((height, ws) => height + CARD_HEIGHT_PX_BY_ID[ws.id], 0) +
  CARD_GAP_PX * (WORKSPACES.length - 1)

function StatusIcon({ running }: { running: boolean }): JSX.Element {
  return <AgentStateDot state={running ? 'working' : 'done'} size="md" />
}

export function WorkspacesAnimatedVisual(props: { reducedMotion: boolean }): JSX.Element {
  const { reducedMotion } = props

  const [{ order, promotedWorkspaceId }, setVisualState] = useState<{
    order: readonly WorkspaceMock[]
    promotedWorkspaceId: string | null
  }>(() => ({ order: WORKSPACES.slice(), promotedWorkspaceId: null }))

  const slotTopById = useMemo(() => {
    const map = new Map<string, number>()
    let top = 0
    order.forEach((ws) => {
      map.set(ws.id, top)
      top += CARD_HEIGHT_PX_BY_ID[ws.id] + CARD_GAP_PX
    })
    return map
  }, [order])

  // Keep the selected workspace completed while surrounding workspaces cycle through running states.
  const running = useMemo(() => {
    const map = new Map<string, number>()
    WORKSPACES.forEach((ws) => map.set(ws.id, ws.id === SELECTED_ID ? -1 : 0))
    return map
  }, [])

  useEffect(() => {
    if (reducedMotion) {
      return
    }
    // Pause hidden-window work; revealing resumes the cycle without skipping a card.
    return installWindowVisibilityInterval({
      run: () => {
        setVisualState((current) => {
          const next = current.order.slice()
          const finishing = next.pop()
          if (!finishing) {
            return current
          }
          next.unshift(finishing)
          return { order: next, promotedWorkspaceId: finishing.id }
        })
      },
      runOnVisible: () => {},
      intervalMs: STEP_MS
    })
  }, [reducedMotion])
  // Render reduced-motion stacking directly; only animation needs promoted z-order.
  const renderedPromotedWorkspaceId = reducedMotion ? null : promotedWorkspaceId

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card p-2.5 text-foreground">
      <div className="relative" style={{ height: VISUAL_HEIGHT_PX }}>
        {WORKSPACES.map((ws) => {
          const isSelected = ws.id === SELECTED_ID
          const runningAgentIndex = running.get(ws.id) ?? -1
          const slotTop = slotTopById.get(ws.id) ?? 0
          const isPromoted = ws.id === renderedPromotedWorkspaceId
          return (
            <div
              key={ws.id}
              data-ws-id={ws.id}
              className={`absolute inset-x-0 rounded-[10px] px-2 py-2.5 transition-[background,box-shadow,transform] duration-[1100ms] [transition-timing-function:cubic-bezier(.2,.8,.2,1)] ${
                isSelected ? 'bg-accent shadow-[inset_0_0_0_1px_rgba(24,24,27,0.06)]' : 'bg-card'
              }`}
              // Promote the former bottom card above those it crosses to avoid an end-of-cycle snap.
              style={{
                height: CARD_HEIGHT_PX_BY_ID[ws.id],
                transform: `translateY(${slotTop}px)`,
                zIndex: isPromoted ? 30 : 10
              }}
            >
              <div className="grid grid-cols-[14px_minmax(0,1fr)] items-center gap-3 px-1.5">
                <span className="inline-block size-[9px] rounded-full bg-emerald-500" />
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold leading-[1.2] text-foreground">
                    {ws.name}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 pl-[30px] pr-2 pt-2.5 pb-0.5">
                {ws.agents.map((kind, i) => {
                  const isRunning = i === runningAgentIndex
                  return (
                    <div
                      key={`${ws.id}-${i}`}
                      className="grid grid-cols-[16px_16px_minmax(0,1fr)] items-center gap-2.5"
                    >
                      <span className="inline-flex size-4 items-center justify-center">
                        <StatusIcon running={isRunning} />
                      </span>
                      <AgentIcon agent={kind} size={14} />
                      <span
                        className="block h-[9px] rounded-[5px] bg-foreground/[0.16]"
                        style={{ width: `${60 + ((i * 7) % 20)}%` }}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
