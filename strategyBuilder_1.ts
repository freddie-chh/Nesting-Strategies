// Pure helpers for the recursive strategy builder: ID generation, conversion
// between UI state (types/strategyBuilder.ts) and the persisted RuleGroup
// schema (types/strategy.ts), immutable tree updates, validation, and the
// plain-language explanation. No JSX here — everything is a plain function so
// the tree logic stays testable and understandable.
import type {
  Condition,
  IndicatorCondition,
  IndicatorName,
  IndicatorSpec,
  MLModel,
  MLSignalCondition,
  Operator,
  RuleGroup,
  ValueOperand,
} from '../types/strategy'
import type {
  BuilderCondition,
  BuilderGroup,
  BuilderIndicatorCondition,
  BuilderMLCondition,
  BuilderNode,
  BuilderValidationError,
} from '../types/strategyBuilder'

// ---------------------------------------------------------------------------
// IDs
// ---------------------------------------------------------------------------

/** Stable UI-only node ID. crypto.randomUUID with a fallback for older
 * runtimes / non-secure contexts. Never persisted. */
export function newNodeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `node-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------------------------------------------------------------------------
// Indicator metadata (mirrors backend/schemas/strategy.py defaults)
// ---------------------------------------------------------------------------

export const INDICATOR_OPTIONS: { value: IndicatorName; label: string }[] = [
  { value: 'CLOSE', label: 'Close price' },
  { value: 'OPEN', label: 'Open price' },
  { value: 'HIGH', label: 'High price' },
  { value: 'LOW', label: 'Low price' },
  { value: 'VOLUME', label: 'Volume' },
  { value: 'SMA', label: 'SMA' },
  { value: 'EMA', label: 'EMA' },
  { value: 'RSI', label: 'RSI' },
  { value: 'ATR', label: 'ATR' },
  { value: 'MACD', label: 'MACD line (12,26,9)' },
  { value: 'MACD_SIGNAL', label: 'MACD signal (12,26,9)' },
  { value: 'MACD_HIST', label: 'MACD histogram (12,26,9)' },
  { value: 'BBANDS_UPPER', label: 'Bollinger upper' },
  { value: 'BBANDS_MIDDLE', label: 'Bollinger middle' },
  { value: 'BBANDS_LOWER', label: 'Bollinger lower' },
]

export const OPERATOR_OPTIONS: { value: Operator; label: string }[] = [
  { value: '<', label: 'is below' },
  { value: '>', label: 'is above' },
  { value: 'crosses_above', label: 'crosses above' },
  { value: 'crosses_below', label: 'crosses below' },
]

export const hasPeriod = (name: IndicatorName): boolean =>
  ['SMA', 'EMA', 'RSI', 'ATR', 'BBANDS_UPPER', 'BBANDS_MIDDLE', 'BBANDS_LOWER'].includes(name)

export const hasStd = (name: IndicatorName): boolean =>
  ['BBANDS_UPPER', 'BBANDS_LOWER'].includes(name)

const DEFAULT_PERIOD: Partial<Record<IndicatorName, number>> = {
  SMA: 20,
  EMA: 20,
  RSI: 14,
  ATR: 14,
  BBANDS_UPPER: 20,
  BBANDS_MIDDLE: 20,
  BBANDS_LOWER: 20,
}

export function indicatorLabel(name: IndicatorName): string {
  return INDICATOR_OPTIONS.find((o) => o.value === name)?.label ?? name
}

export function operatorLabel(op: Operator): string {
  return OPERATOR_OPTIONS.find((o) => o.value === op)?.label ?? op
}

/** Maximum group nesting depth the visual editor allows (root = depth 1).
 * The backend accepts arbitrary depth; this is purely a UI usability cap. */
export const MAX_GROUP_DEPTH = 4

// ---------------------------------------------------------------------------
// Default nodes
// ---------------------------------------------------------------------------

export function defaultIndicatorCondition(
  overrides: Partial<Omit<BuilderIndicatorCondition, 'id' | 'nodeType'>> = {},
): BuilderIndicatorCondition {
  return {
    id: newNodeId(),
    nodeType: 'indicator',
    indicator: 'RSI',
    period: '14',
    std: '2',
    operator: '<',
    rhsKind: 'value',
    rhsValue: '30',
    rhsIndicator: 'SMA',
    rhsPeriod: '200',
    rhsStd: '2',
    ...overrides,
  }
}

export function defaultMLCondition(model: MLModel = 'xgboost'): BuilderMLCondition {
  return { id: newNodeId(), nodeType: 'ml', model, minConfidence: 0.6 }
}

export function emptyGroup(op: 'AND' | 'OR' = 'AND'): BuilderGroup {
  return { id: newNodeId(), nodeType: 'group', op, conditions: [] }
}

/** Default entry: RSI 14 < 35 AND (Close crosses above SMA 20 OR <second signal>).
 * The second signal is the XGBoost condition when the model is trained,
 * otherwise an indicator fallback (Close crosses above EMA 50). */
export function createDefaultEntryGroup(xgboostAvailable: boolean): BuilderGroup {
  const secondSignal: BuilderCondition = xgboostAvailable
    ? defaultMLCondition('xgboost')
    : defaultIndicatorCondition({
        indicator: 'CLOSE',
        operator: 'crosses_above',
        rhsKind: 'indicator',
        rhsIndicator: 'EMA',
        rhsPeriod: '50',
      })
  return {
    id: newNodeId(),
    nodeType: 'group',
    op: 'AND',
    conditions: [
      defaultIndicatorCondition({ operator: '<', rhsValue: '35' }),
      {
        id: newNodeId(),
        nodeType: 'group',
        op: 'OR',
        conditions: [
          defaultIndicatorCondition({
            indicator: 'CLOSE',
            operator: 'crosses_above',
            rhsKind: 'indicator',
            rhsIndicator: 'SMA',
            rhsPeriod: '20',
          }),
          secondSignal,
        ],
      },
    ],
  }
}

/** Default exit: RSI 14 > 65 OR Close crosses below SMA 20. */
export function createDefaultExitGroup(): BuilderGroup {
  return {
    id: newNodeId(),
    nodeType: 'group',
    op: 'OR',
    conditions: [
      defaultIndicatorCondition({ operator: '>', rhsValue: '65' }),
      defaultIndicatorCondition({
        indicator: 'CLOSE',
        operator: 'crosses_below',
        rhsKind: 'indicator',
        rhsIndicator: 'SMA',
        rhsPeriod: '20',
      }),
    ],
  }
}

// ---------------------------------------------------------------------------
// UI state -> persisted RuleGroup (strips IDs; call only after validation)
// ---------------------------------------------------------------------------

function toSpec(indicator: IndicatorName, period: string, std: string): IndicatorSpec {
  const params: Record<string, number> = {}
  if (hasPeriod(indicator)) params.period = Number(period)
  if (hasStd(indicator)) params.std = Number(std)
  return Object.keys(params).length ? { indicator, params } : { indicator }
}

function builderConditionToCondition(node: BuilderCondition): Condition {
  if (node.nodeType === 'ml') {
    return { type: 'ml_signal', model: node.model, min_confidence: node.minConfidence }
  }
  return {
    type: 'indicator',
    left: toSpec(node.indicator, node.period, node.std),
    operator: node.operator,
    right:
      node.rhsKind === 'value'
        ? { value: Number(node.rhsValue) }
        : toSpec(node.rhsIndicator, node.rhsPeriod, node.rhsStd),
  }
}

/** Convert builder state to the API RuleGroup, recursively, preserving each
 * group's own AND/OR and stripping every UI-only field. Numbers are converted
 * with plain Number() — run validateBuilderGroup first; this function does not
 * paper over invalid input with defaults. */
export function builderGroupToRuleGroup(group: BuilderGroup): RuleGroup {
  return {
    op: group.op,
    conditions: group.conditions.map((node) =>
      node.nodeType === 'group' ? builderGroupToRuleGroup(node) : builderConditionToCondition(node),
    ),
  }
}

// ---------------------------------------------------------------------------
// Persisted RuleGroup -> UI state (for loading saved/prebuilt strategies)
// ---------------------------------------------------------------------------

function isRuleGroup(node: Condition | RuleGroup): node is RuleGroup {
  return 'op' in node && 'conditions' in node
}

function isValueOperand(operand: IndicatorSpec | ValueOperand): operand is ValueOperand {
  return 'value' in operand
}

function paramString(
  spec: IndicatorSpec,
  key: 'period' | 'std',
  fallback: number,
): string {
  const value = spec.params?.[key]
  return String(value ?? fallback)
}

function conditionToBuilderCondition(cond: Condition): BuilderCondition {
  if (cond.type === 'ml_signal') {
    const ml: MLSignalCondition = cond
    return { id: newNodeId(), nodeType: 'ml', model: ml.model, minConfidence: ml.min_confidence }
  }
  const ind: IndicatorCondition = cond
  const base = defaultIndicatorCondition()
  const left = ind.left
  const result: BuilderIndicatorCondition = {
    ...base,
    indicator: left.indicator,
    period: paramString(left, 'period', DEFAULT_PERIOD[left.indicator] ?? 14),
    std: paramString(left, 'std', 2),
    operator: ind.operator,
  }
  if (isValueOperand(ind.right)) {
    result.rhsKind = 'value'
    result.rhsValue = String(ind.right.value)
  } else {
    result.rhsKind = 'indicator'
    result.rhsIndicator = ind.right.indicator
    result.rhsPeriod = paramString(ind.right, 'period', DEFAULT_PERIOD[ind.right.indicator] ?? 14)
    result.rhsStd = paramString(ind.right, 'std', 2)
  }
  return result
}

/** Load a persisted (possibly nested) rule tree into fresh builder state,
 * assigning new stable IDs throughout. */
export function ruleGroupToBuilderGroup(group: RuleGroup): BuilderGroup {
  return {
    id: newNodeId(),
    nodeType: 'group',
    op: group.op,
    conditions: group.conditions.map((node) =>
      isRuleGroup(node) ? ruleGroupToBuilderGroup(node) : conditionToBuilderCondition(node),
    ),
  }
}

// ---------------------------------------------------------------------------
// Immutable recursive tree updates
// ---------------------------------------------------------------------------

/** Return a new tree with `child` appended to the group with id `groupId`.
 * If the group is not found the tree is returned unchanged. */
function appendToGroup(root: BuilderGroup, groupId: string, child: BuilderNode): BuilderGroup {
  if (root.id === groupId) {
    return { ...root, conditions: [...root.conditions, child] }
  }
  return {
    ...root,
    conditions: root.conditions.map((node) =>
      node.nodeType === 'group' ? appendToGroup(node, groupId, child) : node,
    ),
  }
}

export function addConditionToGroup(root: BuilderGroup, groupId: string): BuilderGroup {
  return appendToGroup(root, groupId, defaultIndicatorCondition())
}

export function addMLConditionToGroup(
  root: BuilderGroup,
  groupId: string,
  model: MLModel = 'xgboost',
): BuilderGroup {
  return appendToGroup(root, groupId, defaultMLCondition(model))
}

/** Add a nested child group (default AND, one default indicator condition). */
export function addNestedGroup(root: BuilderGroup, groupId: string): BuilderGroup {
  const child: BuilderGroup = {
    id: newNodeId(),
    nodeType: 'group',
    op: 'AND',
    conditions: [defaultIndicatorCondition()],
  }
  return appendToGroup(root, groupId, child)
}

/** Return a new tree with the node of id `nodeId` shallow-merged with `update`. */
export function updateNode(
  root: BuilderGroup,
  nodeId: string,
  update: Partial<BuilderNode>,
): BuilderGroup {
  if (root.id === nodeId) {
    return { ...root, ...update, id: root.id, nodeType: 'group' } as BuilderGroup
  }
  return {
    ...root,
    conditions: root.conditions.map((node) => {
      if (node.id === nodeId) {
        return { ...node, ...update, id: node.id, nodeType: node.nodeType } as BuilderNode
      }
      return node.nodeType === 'group' ? updateNode(node, nodeId, update) : node
    }),
  }
}

/** Return a new tree with the node of id `nodeId` (and all its children, if a
 * group) removed. The root itself cannot be removed. */
export function removeNode(root: BuilderGroup, nodeId: string): BuilderGroup {
  return {
    ...root,
    conditions: root.conditions
      .filter((node) => node.id !== nodeId)
      .map((node) => (node.nodeType === 'group' ? removeNode(node, nodeId) : node)),
  }
}

export function findNode(root: BuilderGroup, nodeId: string): BuilderNode | null {
  if (root.id === nodeId) return root
  for (const node of root.conditions) {
    if (node.id === nodeId) return node
    if (node.nodeType === 'group') {
      const found = findNode(node, nodeId)
      if (found) return found
    }
  }
  return null
}

/** Number of leaf conditions (indicator + ML) in the tree. */
export function countLeafConditions(node: BuilderNode): number {
  if (node.nodeType !== 'group') return 1
  return node.conditions.reduce((sum, child) => sum + countLeafConditions(child), 0)
}

/** Depth in group levels: a group with no child groups has depth 1. */
export function getTreeDepth(group: BuilderGroup): number {
  const childDepths = group.conditions
    .filter((node): node is BuilderGroup => node.nodeType === 'group')
    .map(getTreeDepth)
  return 1 + (childDepths.length ? Math.max(...childDepths) : 0)
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isPositiveNumber(raw: string): boolean {
  if (raw.trim() === '') return false
  const n = Number(raw)
  return Number.isFinite(n) && n > 0
}

function isFiniteNumber(raw: string): boolean {
  if (raw.trim() === '') return false
  return Number.isFinite(Number(raw))
}

function validateIndicatorCondition(
  cond: BuilderIndicatorCondition,
  errors: BuilderValidationError[],
): void {
  if (hasPeriod(cond.indicator) && !isPositiveNumber(cond.period)) {
    errors.push({
      nodeId: cond.id,
      message: `${indicatorLabel(cond.indicator)} period must be a positive number.`,
    })
  }
  if (hasStd(cond.indicator) && !isPositiveNumber(cond.std)) {
    errors.push({
      nodeId: cond.id,
      message: `${indicatorLabel(cond.indicator)} standard deviation must be positive.`,
    })
  }
  if (cond.rhsKind === 'value') {
    if (!isFiniteNumber(cond.rhsValue)) {
      errors.push({ nodeId: cond.id, message: 'Right-hand value must be a valid number.' })
    }
  } else {
    if (hasPeriod(cond.rhsIndicator) && !isPositiveNumber(cond.rhsPeriod)) {
      errors.push({
        nodeId: cond.id,
        message: `${indicatorLabel(cond.rhsIndicator)} period must be a positive number.`,
      })
    }
    if (hasStd(cond.rhsIndicator) && !isPositiveNumber(cond.rhsStd)) {
      errors.push({
        nodeId: cond.id,
        message: `${indicatorLabel(cond.rhsIndicator)} standard deviation must be positive.`,
      })
    }
  }
}

function validateGroupRecursive(
  group: BuilderGroup,
  section: string,
  depth: number,
  isRoot: boolean,
  errors: BuilderValidationError[],
): void {
  if (group.conditions.length === 0) {
    errors.push({
      nodeId: group.id,
      message: isRoot
        ? `${section} rules need at least one condition.`
        : `This nested group is empty — add a condition or remove the group.`,
    })
  }
  if (depth > MAX_GROUP_DEPTH) {
    errors.push({
      nodeId: group.id,
      message: `Maximum nesting depth of ${MAX_GROUP_DEPTH} group levels exceeded.`,
    })
  }
  for (const node of group.conditions) {
    if (node.nodeType === 'group') {
      validateGroupRecursive(node, section, depth + 1, false, errors)
    } else if (node.nodeType === 'indicator') {
      validateIndicatorCondition(node, errors)
    } else if (node.minConfidence < 0 || node.minConfidence > 1) {
      errors.push({ nodeId: node.id, message: 'ML confidence must be between 0 and 1.' })
    }
  }
}

/** All blocking problems in one rule tree. Empty array = safe to convert. */
export function validateBuilderGroup(
  root: BuilderGroup,
  section: 'Entry' | 'Exit',
): BuilderValidationError[] {
  const errors: BuilderValidationError[] = []
  validateGroupRecursive(root, section, 1, true, errors)
  return errors
}

/** Strategy-level (non-tree) fields. nodeId '' anchors them to the summary. */
export function validateStrategyFields(fields: {
  name: string
  stopLoss: string
  takeProfit: string
  positionSize: string
}): BuilderValidationError[] {
  const errors: BuilderValidationError[] = []
  if (!fields.name.trim()) {
    errors.push({ nodeId: '', message: 'Give your strategy a name.' })
  }
  if (fields.stopLoss.trim() !== '' && !isPositiveNumber(fields.stopLoss)) {
    errors.push({ nodeId: '', message: 'Stop loss must be empty or greater than 0.' })
  }
  if (fields.takeProfit.trim() !== '' && !isPositiveNumber(fields.takeProfit)) {
    errors.push({ nodeId: '', message: 'Take profit must be empty or greater than 0.' })
  }
  const size = Number(fields.positionSize)
  if (fields.positionSize.trim() === '' || !Number.isFinite(size) || size <= 0 || size > 100) {
    errors.push({ nodeId: '', message: 'Position size must be greater than 0 and at most 100.' })
  }
  return errors
}

// ---------------------------------------------------------------------------
// Plain-language explanation
// ---------------------------------------------------------------------------

export function describeOperand(
  indicator: IndicatorName,
  period: string,
  std: string,
): string {
  if (hasStd(indicator)) {
    const side = indicator === 'BBANDS_UPPER' ? 'upper' : 'lower'
    return `the ${period}-period Bollinger ${side} band (${std}σ)`
  }
  if (indicator === 'BBANDS_MIDDLE') return `the ${period}-period Bollinger middle band`
  if (hasPeriod(indicator)) return `the ${period}-period ${indicator}`
  return indicatorLabel(indicator)
}

export function describeCondition(cond: BuilderCondition): string {
  if (cond.nodeType === 'ml') {
    const model = cond.model === 'xgboost' ? 'XGBoost' : 'LSTM'
    return `${model} predicts an upward move with at least ${(cond.minConfidence * 100).toFixed(0)}% confidence.`
  }
  const left = describeOperand(cond.indicator, cond.period, cond.std)
  const right =
    cond.rhsKind === 'value'
      ? cond.rhsValue || '?'
      : describeOperand(cond.rhsIndicator, cond.rhsPeriod, cond.rhsStd)
  const leftText = left.charAt(0).toUpperCase() + left.slice(1)
  return `${leftText} ${operatorLabel(cond.operator)} ${right}.`
}

export function groupSummaryLabel(op: 'AND' | 'OR'): string {
  return op === 'AND'
    ? 'All conditions must be true'
    : 'At least one condition must be true'
}
