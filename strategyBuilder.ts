// UI-only recursive builder state for the visual rule-group editor.
//
// The persisted schema (types/strategy.ts, mirroring backend/schemas/strategy.py)
// has no IDs and stores numbers; React needs stable keys and raw input strings
// while the user is typing. These types exist only inside the builder — the
// conversion helpers in utils/strategyBuilder.ts strip every UI-only field
// before anything is sent to the API.
import type { IndicatorName, MLModel, Operator } from './strategy'

export interface BuilderGroup {
  id: string
  nodeType: 'group'
  op: 'AND' | 'OR'
  conditions: BuilderNode[]
}

export interface BuilderIndicatorCondition {
  id: string
  nodeType: 'indicator'
  indicator: IndicatorName
  period: string
  std: string
  operator: Operator
  rhsKind: 'value' | 'indicator'
  rhsValue: string
  rhsIndicator: IndicatorName
  rhsPeriod: string
  rhsStd: string
}

export interface BuilderMLCondition {
  id: string
  nodeType: 'ml'
  model: MLModel
  minConfidence: number
}

export type BuilderCondition = BuilderIndicatorCondition | BuilderMLCondition

export type BuilderNode = BuilderCondition | BuilderGroup

/** One blocking validation problem, anchored to the node it belongs to. */
export interface BuilderValidationError {
  nodeId: string
  message: string
}
