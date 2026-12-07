import { expect, it } from 'vitest'
import { translateAcpRequest } from '../acp/requests/acp-timeline-requests'
import { AcpTimelineOwnership } from '../acp/timeline/acp-timeline-ownership'
import { DEVAGENT_LAUNCH_SPEC } from './devagent-acp-launch-spec'

it('presents both ACP questions and returns the answers to DevAgent', () => {
  const { dialect } = DEVAGENT_LAUNCH_SPEC
  const request = translateAcpRequest(
    'session/request_permission',
    {
      sessionId: 'devagent-chat',
      options: [{ kind: 'allow_once', name: 'Submit', optionId: 'proceed_once' }],
      toolCall: {
        toolCallId: 'ask',
        _meta: {
          qwenInteractionKind: 'user_question',
          qwenQuestions: [
            { question: 'Pick a color', options: [{ label: 'Blue' }, { label: 'Green' }] },
            {
              question: 'Pick shapes',
              multiSelect: true,
              options: [{ label: 'Circle' }, { label: 'Square' }]
            }
          ]
        }
      }
    },
    1,
    { sessionId: 'devagent-chat', dialect, tools: new AcpTimelineOwnership(dialect).tools }
  )

  expect(request.presentation?.body).toMatchObject({
    kind: 'question',
    questions: [
      { question: 'Pick a color', options: [{ label: 'Blue' }, { label: 'Green' }] },
      {
        question: 'Pick shapes',
        multiSelect: true,
        options: [{ label: 'Circle' }, { label: 'Square' }]
      }
    ]
  })
  expect(
    request.presentation?.reply({
      kind: 'answers',
      answers: [
        { questionId: '0', optionIds: ['o2'] },
        { questionId: '1', optionIds: ['o1', 'o2'] }
      ]
    })
  ).toEqual({
    outcome: { outcome: 'selected', optionId: 'proceed_once' },
    answers: { '0': 'Green', '1': 'Circle, Square' }
  })
})
