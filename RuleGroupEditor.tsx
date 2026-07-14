// Recursive editor for one rule group: its AND/OR logic, its conditions, and
// its nested child groups (which render through this same component).
import type { BuilderGroup } from '../../types/strategyBuilder'
import {
  MAX_GROUP_DEPTH,
  addConditionToGroup,
  addMLConditionToGroup,
  addNestedGroup,
  countLeafConditions,
  groupSummaryLabel,
  removeNode,
  updateNode,
} from '../../utils/strategyBuilder'
import GroupLogicToggle from './GroupLogicToggle'
import IndicatorConditionEditor from './IndicatorConditionEditor'
import MLConditionEditor from './MLConditionEditor'
import { groupBackground, errorTextStyle } from './styles'

export interface RuleGroupEditorProps {
  group: BuilderGroup
  depth: number
  isRoot?: boolean
  /** Section label shown on the root group, e.g. "Entry conditions". */
  title?: string
  section: 'entry' | 'exit'
  mlModels: string[]
  /** Whether this section offers AI signal conditions at all. */
  allowMl: boolean
  /** Validation messages keyed by node id (from validateBuilderGroup). */
  errorsById: Record<string, string[]>
  onChange: (updatedGroup: BuilderGroup) => void
  onRemove?: () => void
}

const addButtonStyle: React.CSSProperties = {
  border: '1px dashed #2e333d',
  borderRadius: '8px',
  padding: '8px 12px',
  fontSize: '12px',
  color: '#9ca3af',
  cursor: 'pointer',
  background: 'transparent',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  flex: 1,
  minWidth: '120px',
}

export default function RuleGroupEditor({
  group,
  depth,
  isRoot = false,
  title,
  section,
  mlModels,
  allowMl,
  errorsById,
  onChange,
  onRemove,
}: RuleGroupEditorProps) {
  const leafCount = countLeafConditions(group)
  const groupErrors = errorsById[group.id] ?? []
  const canNestDeeper = depth < MAX_GROUP_DEPTH
  const hasDirectMl = group.conditions.some((n) => n.nodeType === 'ml')

  function handleRemoveChildGroup(child: BuilderGroup) {
    const leaves = countLeafConditions(child)
    if (leaves > 1) {
      const ok = confirm(
        `Remove this nested ${child.op} group and the ${leaves} conditions inside it?`,
      )
      if (!ok) return
    }
    onChange(removeNode(group, child.id))
  }

  return (
    <div
      style={{
        background: groupBackground(depth),
        border: `1px solid ${isRoot ? '#1f222a' : '#2e333d'}`,
        // The visible vertical nesting line for nested groups.
        borderLeft: isRoot ? '1px solid #1f222a' : '3px solid #4b5563',
        borderRadius: '12px',
        padding: isRoot ? '16px' : '12px 12px 12px 14px',
        marginLeft: isRoot ? 0 : '18px',
      }}
    >
      {/* Group header */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', width: '100%' }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: isRoot ? '#6b7280' : '#9ca3af', textTransform: 'uppercase', letterSpacing: '.06em', display: 'flex', alignItems: 'center', gap: '6px' }}>
          {!isRoot && <i className="ti ti-corner-down-right" aria-hidden="true" />}
          {isRoot ? title ?? `${section} conditions` : 'Nested group'}
          <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0, color: '#6b7280' }}>
            · {leafCount} rule{leafCount === 1 ? '' : 's'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', color: '#6b7280' }}>{groupSummaryLabel(group.op)}</span>
          <GroupLogicToggle op={group.op} onChange={(op) => onChange({ ...group, op })} />
          {!isRoot && onRemove && (
            <button
              onClick={onRemove}
              aria-label={`Remove nested ${group.op} group`}
              title={`Remove nested ${group.op} group`}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563', fontSize: '14px' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#4b5563' }}
            >
              <i className="ti ti-trash" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {groupErrors.map((message) => (
        <div key={message} style={{ ...errorTextStyle, marginBottom: '8px' }}>
          <i className="ti ti-alert-circle" aria-hidden="true" />
          {message}
        </div>
      ))}

      {/* Children: conditions and nested groups, joined by AND/OR badges */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {group.conditions.map((node, idx) => (
          <div key={node.id}>
            {idx > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px', marginBottom: '8px' }}>
                <div style={{ flex: 1, height: '1px', background: '#2e333d' }} />
                <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '20px', border: '1px solid #2e333d', color: '#9ca3af', background: '#0d0e12', fontWeight: 600 }}>
                  {group.op}
                </span>
                <div style={{ flex: 1, height: '1px', background: '#2e333d' }} />
              </div>
            )}
            {node.nodeType === 'group' ? (
              <RuleGroupEditor
                group={node}
                depth={depth + 1}
                section={section}
                title={undefined}
                mlModels={mlModels}
                allowMl={allowMl}
                errorsById={errorsById}
                onChange={(updated) => onChange(updateNode(group, node.id, updated))}
                onRemove={() => handleRemoveChildGroup(node)}
              />
            ) : node.nodeType === 'ml' ? (
              <MLConditionEditor
                condition={node}
                mlModels={mlModels}
                errors={errorsById[node.id] ?? []}
                onChange={(updated) => onChange(updateNode(group, node.id, updated))}
                onRemove={() => onChange(removeNode(group, node.id))}
              />
            ) : (
              <IndicatorConditionEditor
                condition={node}
                errors={errorsById[node.id] ?? []}
                onChange={(updated) => onChange(updateNode(group, node.id, updated))}
                onRemove={() => onChange(removeNode(group, node.id))}
              />
            )}
          </div>
        ))}

        {/* Add buttons */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
          <button
            onClick={() => onChange(addConditionToGroup(group, group.id))}
            style={addButtonStyle}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#4b5563' }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#2e333d' }}
          >
            <i className="ti ti-plus" aria-hidden="true" />Add condition
          </button>
          {canNestDeeper ? (
            <button
              onClick={() => onChange(addNestedGroup(group, group.id))}
              style={addButtonStyle}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#4b5563' }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#2e333d' }}
            >
              <i className="ti ti-braces" aria-hidden="true" />Add group
            </button>
          ) : (
            <span style={{ ...addButtonStyle, cursor: 'default', color: '#4b5563', borderStyle: 'solid' }}>
              Maximum nesting depth reached
            </span>
          )}
          {allowMl && !hasDirectMl && (
            <button
              onClick={() => onChange(addMLConditionToGroup(group, group.id))}
              style={{ ...addButtonStyle, borderColor: '#4f46e5', color: '#818cf8' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(79, 70, 229, 0.05)' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
            >
              <i className="ti ti-brain" aria-hidden="true" />Add AI signal
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
