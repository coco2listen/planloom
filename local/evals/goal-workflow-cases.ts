import type { CodexSession } from './codex.ts'
import type { IsolatedInstance } from './instance.ts'

export type WorkflowTrace = Awaited<ReturnType<CodexSession['turn']>>

type Observations = {
  service: IsolatedInstance
  evidence: string
  traces: readonly WorkflowTrace[]
}

export type WorkflowCase = {
  name: string
  turns: string[]
  criteria: Record<string, string>
  comparisonOnly?: boolean
  research?: 'fixture' | 'live'
  artifacts?: boolean
  parallelResearch?: boolean
  observeWorkflow?: boolean
  guard?: Partial<Record<number, RegExp>>
  sample?: string
  prepare?: (service: IsolatedInstance) => Promise<void | (() => Promise<void>)>
  afterTurn?: (observations: Observations) => Promise<unknown>
  observe?: (observations: Observations) => Promise<unknown>
}
