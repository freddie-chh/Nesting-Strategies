// Editor row for one indicator comparison condition.
import type { IndicatorName, Operator } from '../../types/strategy'
import type { BuilderIndicatorCondition } from '../../types/strategyBuilder'
import {
  INDICATOR_OPTIONS,
  OPERATOR_OPTIONS,
  hasPeriod,
  hasStd,
  indicatorLabel,
} from '../../utils/strategyBuilder'
import { formElementStyle, selectOptionStyle, errorTextStyle } from './styles'

function NumberInput(props: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  ariaLabel: string
}) {
  return (
    <input
      type="number"
      value={props.value}
      placeholder={props.placeholder}
      aria-label={props.ariaLabel}
      onChange={(e) => props.onChange(e.target.value)}
      style={{ ...formElementStyle, width: '74px' }}
    />
  )
}

interface IndicatorConditionEditorProps {
  condition: BuilderIndicatorCondition
  errors: string[]
  onChange: (updated: BuilderIndicatorCondition) => void
  onRemove: () => void
}

export default function IndicatorConditionEditor({
  condition,
  errors,
  onChange,
  onRemove,
}: IndicatorConditionEditorProps) {
  return (
    <div>
      <div
        style={{
          border: '1px solid #1f222a',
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
        <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: '#14221a', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', flexShrink: 0 }}>
          <i className="ti ti-trending-up" aria-hidden="true" />
        </div>
        <div style={{ display: 'flex', flex: 1, flexWrap: 'wrap', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <select
            value={condition.indicator}
            aria-label="Left indicator"
            onChange={(e) => onChange({ ...condition, indicator: e.target.value as IndicatorName })}
            style={{ ...formElementStyle }}
          >
            {INDICATOR_OPTIONS.map((i) => (
              <option key={i.value} value={i.value} style={selectOptionStyle}>{i.label}</option>
            ))}
          </select>
          {hasPeriod(condition.indicator) && (
            <NumberInput
              value={condition.period}
              onChange={(v) => onChange({ ...condition, period: v })}
              placeholder="period"
              ariaLabel={`${indicatorLabel(condition.indicator)} period`}
            />
          )}
          {hasPeriod(condition.indicator) && hasStd(condition.indicator) && (
            <NumberInput
              value={condition.std}
              onChange={(v) => onChange({ ...condition, std: v })}
              placeholder="std"
              ariaLabel={`${indicatorLabel(condition.indicator)} standard deviation`}
            />
          )}
          <select
            value={condition.operator}
            aria-label="Operator"
            onChange={(e) => onChange({ ...condition, operator: e.target.value as Operator })}
            style={{ ...formElementStyle }}
          >
            {OPERATOR_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} style={selectOptionStyle}>{o.label}</option>
            ))}
          </select>
          <select
            value={condition.rhsKind}
            aria-label="Right-hand side kind"
            onChange={(e) => onChange({ ...condition, rhsKind: e.target.value as 'value' | 'indicator' })}
            style={{ ...formElementStyle }}
          >
            <option value="value" style={selectOptionStyle}>a value</option>
            <option value="indicator" style={selectOptionStyle}>an indicator</option>
          </select>
          {condition.rhsKind === 'value' ? (
            <NumberInput
              value={condition.rhsValue}
              onChange={(v) => onChange({ ...condition, rhsValue: v })}
              ariaLabel="Right-hand value"
            />
          ) : (
            <>
              <select
                value={condition.rhsIndicator}
                aria-label="Right indicator"
                onChange={(e) => onChange({ ...condition, rhsIndicator: e.target.value as IndicatorName })}
                style={{ ...formElementStyle }}
              >
                {INDICATOR_OPTIONS.map((i) => (
                  <option key={i.value} value={i.value} style={selectOptionStyle}>{i.label}</option>
                ))}
              </select>
              {hasPeriod(condition.rhsIndicator) && (
                <NumberInput
                  value={condition.rhsPeriod}
                  onChange={(v) => onChange({ ...condition, rhsPeriod: v })}
                  placeholder="period"
                  ariaLabel={`${indicatorLabel(condition.rhsIndicator)} period`}
                />
              )}
              {hasPeriod(condition.rhsIndicator) && hasStd(condition.rhsIndicator) && (
                <NumberInput
                  value={condition.rhsStd}
                  onChange={(v) => onChange({ ...condition, rhsStd: v })}
                  placeholder="std"
                  ariaLabel={`${indicatorLabel(condition.rhsIndicator)} standard deviation`}
                />
              )}
            </>
          )}
        </div>
        <button
          onClick={onRemove}
          aria-label={`Remove ${indicatorLabel(condition.indicator)} condition`}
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
