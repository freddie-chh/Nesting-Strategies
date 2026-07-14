// Read-only plain-language preview of one rule tree, generated recursively
// from the same builder state that is saved.
import type { BuilderGroup, BuilderNode } from '../../types/strategyBuilder'
import { describeCondition } from '../../utils/strategyBuilder'

interface StrategyTreePreviewProps {
  label: 'ENTRY' | 'EXIT'
  group: BuilderGroup
}

function groupIntro(op: 'AND' | 'OR'): string {
  return op === 'AND'
    ? 'All of the following must be true:'
    : 'At least one of the following must be true:'
}

function PreviewNode({ node, marker }: { node: BuilderNode; marker: string }) {
  if (node.nodeType !== 'group') {
    return (
      <div style={{ display: 'flex', gap: '8px', fontSize: '13px', color: '#d1d5db', lineHeight: 1.6 }}>
        <span style={{ color: '#6b7280', flexShrink: 0, minWidth: '18px' }}>{marker}</span>
        <span>{describeCondition(node)}</span>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', gap: '8px', fontSize: '13px', lineHeight: 1.6 }}>
      <span style={{ color: '#6b7280', flexShrink: 0, minWidth: '18px' }}>{marker}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: '#9ca3af' }}>{groupIntro(node.op)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px', paddingLeft: '4px', borderLeft: '1px solid #2e333d' }}>
          {node.conditions.length === 0 ? (
            <div style={{ color: '#f87171', paddingLeft: '8px' }}>This group is empty.</div>
          ) : (
            node.conditions.map((child, idx) => (
              <div key={child.id} style={{ paddingLeft: '8px' }}>
                <PreviewNode node={child} marker={node.op === 'AND' ? `${idx + 1}.` : '•'} />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default function StrategyTreePreview({ label, group }: StrategyTreePreviewProps) {
  return (
    <div>
      <div style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: '8px' }}>
        {label}
      </div>
      <div style={{ color: '#9ca3af', fontSize: '13px', marginBottom: '6px' }}>{groupIntro(group.op)}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {group.conditions.length === 0 ? (
          <div style={{ color: '#f87171', fontSize: '13px' }}>No conditions yet.</div>
        ) : (
          group.conditions.map((child, idx) => (
            <PreviewNode key={child.id} node={child} marker={group.op === 'AND' ? `${idx + 1}.` : '•'} />
          ))
        )}
      </div>
    </div>
  )
}
