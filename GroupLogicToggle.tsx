// AND / OR segmented toggle for one rule group.
interface GroupLogicToggleProps {
  op: 'AND' | 'OR'
  onChange: (op: 'AND' | 'OR') => void
}

const LABELS: Record<'AND' | 'OR', string> = {
  AND: 'AND — All conditions must be true',
  OR: 'OR — At least one condition must be true',
}

export default function GroupLogicToggle({ op, onChange }: GroupLogicToggleProps) {
  return (
    <div
      role="group"
      aria-label="Group logic"
      style={{ display: 'flex', overflow: 'hidden', borderRadius: '6px', border: '1px solid #2e333d', fontSize: '11px', flexShrink: 0 }}
    >
      {(['AND', 'OR'] as const).map((value) => (
        <button
          key={value}
          onClick={() => onChange(value)}
          aria-pressed={op === value}
          aria-label={LABELS[value]}
          title={LABELS[value]}
          style={{
            padding: '4px 10px',
            border: 'none',
            cursor: 'pointer',
            background: op === value ? '#2e333d' : 'transparent',
            color: op === value ? '#ffffff' : '#6b7280',
            fontWeight: 500,
          }}
        >
          {value}
        </button>
      ))}
    </div>
  )
}
