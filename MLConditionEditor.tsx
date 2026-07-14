// Editor row for one ML signal condition (model + confidence threshold).
import type { MLModel } from '../../types/strategy'
import type { BuilderMLCondition } from '../../types/strategyBuilder'
import { formElementStyle, selectOptionStyle, errorTextStyle } from './styles'

interface MLConditionEditorProps {
  condition: BuilderMLCondition
  mlModels: string[]
  errors: string[]
  onChange: (updated: BuilderMLCondition) => void
  onRemove: () => void
}

export default function MLConditionEditor({
  condition,
  mlModels,
  errors,
  onChange,
  onRemove,
}: MLConditionEditorProps) {
  return (
    <div>
      <div
        style={{
          border: '1px solid #4f46e5',
          borderRadius: '8px',
          padding: '10px 14px',
          background: '#0d0e12',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: '#1a1926', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', flexShrink: 0 }}>
          <i className="ti ti-brain" aria-hidden="true" />
        </div>
        <div style={{ display: 'flex', flex: 1, flexWrap: 'wrap', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#818cf8' }}>AI signal</span>
          <select
            value={condition.model}
            aria-label="ML model"
            onChange={(e) => onChange({ ...condition, model: e.target.value as MLModel })}
            style={{ ...formElementStyle }}
          >
            {(['xgboost', 'lstm'] as MLModel[]).map((m) => (
              <option key={m} value={m} disabled={!mlModels.includes(m)} style={selectOptionStyle}>
                {m.toUpperCase()}
                {!mlModels.includes(m) ? ' (not trained)' : ''}
              </option>
            ))}
          </select>
          <span style={{ fontSize: '13px', color: '#9ca3af' }}>predicts UP with confidence ≥</span>
          <input
            type="range"
            min={0.5}
            max={0.9}
            step={0.01}
            value={condition.minConfidence}
            aria-label="Minimum confidence"
            onChange={(e) => onChange({ ...condition, minConfidence: Number(e.target.value) })}
            style={{ width: '96px' }}
            className="accent-indigo-500"
          />
          <span style={{ width: '40px', fontSize: '13px', fontVariantNumeric: 'tabular-nums', color: '#ffffff' }}>
            {(condition.minConfidence * 100).toFixed(0)}%
          </span>
        </div>
        <button
          onClick={onRemove}
          aria-label={`Remove ${condition.model === 'xgboost' ? 'XGBoost' : 'LSTM'} AI signal condition`}
          style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#4b5563' }}
        >
          <i className="ti ti-x" aria-hidden="true" />
        </button>
      </div>
      {errors.map((message) => (
        <div key={message} style={{ ...errorTextStyle, marginTop: '4px' }}>
          <i className="ti ti-alert-circle" aria-hidden="true" />
          {message}
        </div>
      ))}
    </div>
  )
}
