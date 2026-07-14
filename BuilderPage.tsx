
// Custom strategy builder. UI state is a recursive tree of condition rows and
// nested groups per rule section (types/strategyBuilder.ts); each group has
// its own AND/OR toggle, so the emitted JSON uses the schema's native nested
// RuleGroup shape (ADR 0001) — conversion happens in utils/strategyBuilder.ts.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../services/api'
import type { StrategyRules } from '../types/strategy'
import type { BuilderGroup } from '../types/strategyBuilder'
import {
  builderGroupToRuleGroup,
  createDefaultEntryGroup,
  createDefaultExitGroup,
  ruleGroupToBuilderGroup,
  validateBuilderGroup,
  validateStrategyFields,
} from '../utils/strategyBuilder'
import RuleGroupEditor from '../components/strategy-builder/RuleGroupEditor'
import StrategyTreePreview from '../components/strategy-builder/StrategyTreePreview'
import { formElementStyle } from '../components/strategy-builder/styles'

const panelStyle: React.CSSProperties = {
  background: '#13151a',
  border: '1px solid #1f222a',
  borderRadius: '12px',
}

const sectionLabelStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 600,
  color: '#6b7280',
  textTransform: 'uppercase',
  letterSpacing: '.06em',
}

export default function BuilderPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit')

  const [name, setName] = useState('My Strategy')
  const [description, setDescription] = useState('')
  const [ticker, setTicker] = useState('AAPL')
  const [entryGroup, setEntryGroup] = useState<BuilderGroup>(() => createDefaultEntryGroup(false))
  const [exitGroup, setExitGroup] = useState<BuilderGroup>(() => createDefaultExitGroup())
  const [stopLoss, setStopLoss] = useState('5')
  const [takeProfit, setTakeProfit] = useState('12')
  const [positionSize, setPositionSize] = useState('10')
  const [mlModels, setMlModels] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editNotice, setEditNotice] = useState<string | null>(null)

  // Once the user (or the edit loader) has touched the entry tree, the
  // async "upgrade the default to include XGBoost" swap must not clobber it.
  const entryTouched = useRef(false)

  useEffect(() => {
    api
      .getMlModels()
      .then((r) => {
        setMlModels(r.available)
        if (r.available.includes('xgboost') && !entryTouched.current) {
          setEntryGroup(createDefaultEntryGroup(true))
        }
      })
      .catch(() => setMlModels([]))
  }, [])

  // /builder?edit={strategyId}: load the saved (possibly nested) rule tree
  // into the recursive editor. There is no GET /strategies/{id}, so the list
  // endpoint is used. Saving still POSTs a new strategy — see notice below.
  useEffect(() => {
    if (!editId) return
    entryTouched.current = true
    api
      .listStrategies()
      .then((list) => {
        const strategy = list.find((s) => s.id === Number(editId))
        if (!strategy) {
          setError(`Strategy ${editId} was not found among your saved strategies.`)
          return
        }
        const rules = strategy.rules
        setName(rules.name)
        setDescription(rules.description ?? '')
        const savedTicker = (rules as StrategyRules & { ticker?: string }).ticker
        if (savedTicker) setTicker(savedTicker)
        setEntryGroup(ruleGroupToBuilderGroup(rules.entry))
        setExitGroup(ruleGroupToBuilderGroup(rules.exit))
        setStopLoss(rules.risk.stop_loss_pct != null ? String(rules.risk.stop_loss_pct) : '')
        setTakeProfit(rules.risk.take_profit_pct != null ? String(rules.risk.take_profit_pct) : '')
        setPositionSize(String(rules.risk.position_size_pct))
        setEditNotice(
          `Loaded "${rules.name}" for editing. Saving creates a new strategy — the backend has no update endpoint yet.`,
        )
      })
      .catch((e: Error) => setError(e.message))
  }, [editId])

  // ---- Recursive validation (blocking) ----
  const entryErrors = useMemo(() => validateBuilderGroup(entryGroup, 'Entry'), [entryGroup])
  const exitErrors = useMemo(() => validateBuilderGroup(exitGroup, 'Exit'), [exitGroup])
  const fieldErrors = useMemo(
    () => validateStrategyFields({ name, stopLoss, takeProfit, positionSize }),
    [name, stopLoss, takeProfit, positionSize],
  )

  const errorsById = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const e of [...entryErrors, ...exitErrors]) {
      if (!map[e.nodeId]) map[e.nodeId] = []
      map[e.nodeId].push(e.message)
    }
    return map
  }, [entryErrors, exitErrors])

  const blockingMessages = useMemo(
    () => [
      ...fieldErrors.map((e) => e.message),
      ...entryErrors.map((e) => `Entry: ${e.message}`),
      ...exitErrors.map((e) => `Exit: ${e.message}`),
    ],
    [fieldErrors, entryErrors, exitErrors],
  )
  const isValid = blockingMessages.length === 0

  // The exact object passed to api.saveStrategy. Built only after validation
  // passes — invalid input is surfaced, never silently coerced to defaults.
  const rules: StrategyRules | null = useMemo(() => {
    if (!isValid) return null
    const payload: StrategyRules = {
      name: name.trim(),
      description,
      entry: builderGroupToRuleGroup(entryGroup),
      exit: builderGroupToRuleGroup(exitGroup),
      risk: {
        stop_loss_pct: stopLoss.trim() ? Number(stopLoss) : null,
        take_profit_pct: takeProfit.trim() ? Number(takeProfit) : null,
        position_size_pct: Number(positionSize),
      },
    }
    // The ticker travels with the payload exactly as before this refactor
    // (the backend schema ignores unknown fields).
    return { ...payload, ticker: ticker.trim().toUpperCase() } as StrategyRules
  }, [isValid, name, description, ticker, entryGroup, exitGroup, stopLoss, takeProfit, positionSize])

  async function handleSave() {
    setError(null)
    if (!rules) return
    setSaving(true)
    try {
      await api.saveStrategy(rules)
      navigate('/strategies')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ background: '#0d0e12', color: '#ffffff', minHeight: '100vh', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ padding: '95px 24px', display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1280px', margin: '0 auto', boxSizing: 'border-box' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 600, margin: 0, color: '#ffffff' }}>Builder</h1>

        {/* Header Configuration Panel */}
        <div style={{ ...panelStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px', padding: '16px 20px' }}>
          <button onClick={() => navigate('/strategies')} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#9ca3af', background: 'none', border: 'none', cursor: 'pointer', marginRight: '4px' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ffffff' }} onMouseLeave={(e) => { e.currentTarget.style.color = '#9ca3af' }}>
            <i className="ti ti-arrow-left" aria-hidden="true" />Back
          </button>

          <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={sectionLabelStyle}>Strategy Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Golden Cross AI Filter"
              style={{ ...formElementStyle, fontSize: '14px', fontWeight: 500 }}
            />
          </div>

          <div style={{ flex: 1.5, minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={sectionLabelStyle}>Description (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this strategy trying to achieve?"
              style={{ ...formElementStyle, fontSize: '14px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', height: '38px', marginTop: '16px' }}>
            <button onClick={() => navigate('/backtest')} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 16px', height: '100%', borderRadius: '8px', border: '1px solid #2e333d', background: 'transparent', fontSize: '13px', color: '#ffffff', fontWeight: 500, cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1f222a' }} onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent' }}>
              <i className="ti ti-history" aria-hidden="true" />Backtest
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !isValid}
              title={isValid ? 'Save strategy' : 'Fix the validation errors below to save'}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 18px', height: '100%', borderRadius: '8px', border: 'none', background: '#16a34a', color: '#ffffff', fontSize: '13px', fontWeight: 600, cursor: isValid ? 'pointer' : 'not-allowed', opacity: saving || !isValid ? 0.6 : 1 }}
              onMouseEnter={(e) => { if (!saving && isValid) e.currentTarget.style.backgroundColor = '#15803d' }}
              onMouseLeave={(e) => { if (!saving && isValid) e.currentTarget.style.backgroundColor = '#16a34a' }}
            >
              <i className="ti ti-device-floppy" aria-hidden="true" />{saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>

        {editNotice && (
          <div style={{ borderRadius: '8px', border: '1px solid #f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.08)', padding: '12px', fontSize: '13px', color: '#fbbf24' }}>
            <i className="ti ti-info-circle" aria-hidden="true" /> {editNotice}
          </div>
        )}

        {error && (
          <div style={{ borderRadius: '8px', border: '1px solid #ef4444', backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '12px', fontSize: '13px', color: '#f87171' }}>
            {error}
          </div>
        )}

        {/* Blocking validation summary (Save is disabled while this shows) */}
        {!isValid && (
          <div style={{ borderRadius: '8px', border: '1px solid #ef4444', backgroundColor: 'rgba(239, 68, 68, 0.08)', padding: '12px 16px', fontSize: '13px', color: '#f87171' }}>
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>Fix before saving:</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {blockingMessages.map((m) => (
                <div key={m}>• {m}</div>
              ))}
            </div>
          </div>
        )}

        {/* Workspace Dual-Split Architecture */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 240px', gap: '16px' }} className="responsive-builder-grid">

          {/* Rule Stack Area Block */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
            <RuleGroupEditor
              group={entryGroup}
              depth={1}
              isRoot
              title="Entry conditions"
              section="entry"
              mlModels={mlModels}
              allowMl
              errorsById={errorsById}
              onChange={(g) => {
                entryTouched.current = true
                setEntryGroup(g)
              }}
            />

            <RuleGroupEditor
              group={exitGroup}
              depth={1}
              isRoot
              title="Exit conditions"
              section="exit"
              mlModels={mlModels}
              allowMl={false}
              errorsById={errorsById}
              onChange={setExitGroup}
            />

            {/* Plain-language explanation, generated recursively from the
                same builder state that is saved. */}
            <details style={{ ...panelStyle, padding: '14px 16px' }} open>
              <summary style={{ ...sectionLabelStyle, cursor: 'pointer', listStyle: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="ti ti-file-description" aria-hidden="true" />Strategy explanation
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', marginTop: '14px' }}>
                <StrategyTreePreview label="ENTRY" group={entryGroup} />
                <StrategyTreePreview label="EXIT" group={exitGroup} />
              </div>
            </details>

            {/* Optional read-only JSON preview of the exact save payload */}
            <details style={{ ...panelStyle, padding: '14px 16px' }}>
              <summary style={{ ...sectionLabelStyle, cursor: 'pointer', listStyle: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="ti ti-code" aria-hidden="true" />Strategy JSON
              </summary>
              <pre style={{ marginTop: '12px', marginBottom: 0, padding: '12px', borderRadius: '8px', background: '#0d0e12', border: '1px solid #1f222a', fontSize: '12px', color: '#d1d5db', overflowX: 'auto' }}>
                {rules
                  ? JSON.stringify(rules, null, 2)
                  : 'Fix the validation errors above to see the JSON that will be saved.'}
              </pre>
            </details>
          </div>

          {/* Parameters Context Block Side Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

            {/* Asset Identifier Card */}
            <div style={{ ...panelStyle, padding: '14px 16px' }}>
              <div style={{ ...sectionLabelStyle, marginBottom: '8px' }}>Ticker</div>
              <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} style={{ ...formElementStyle, width: '100%' }} />
            </div>

            {/* Scale Allocations Card */}
            <div style={{ ...panelStyle, padding: '14px 16px' }}>
              <div style={{ ...sectionLabelStyle, marginBottom: '10px' }}>Position sizing</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#9ca3af' }}>
                <span>Size</span>
                <input type="range" min="1" max="100" value={positionSize} step="1" onChange={(e) => setPositionSize(e.target.value)} style={{ flex: 1 }} className="accent-indigo-500" />
                <span style={{ fontWeight: 600, color: '#ffffff', minWidth: '32px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{positionSize}%</span>
              </div>
            </div>

            {/* Threshold Direct Risk Card */}
            <div style={{ ...panelStyle, padding: '14px 16px' }}>
              <div style={{ ...sectionLabelStyle, marginBottom: '12px' }}>Risk limits</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', paddingBottom: '6px', borderBottom: '1px solid #1f222a' }}>
                  <span style={{ color: '#9ca3af' }}>Stop loss</span>
                  <span style={{ fontWeight: 600, color: '#ef4444' }}>{stopLoss ? `-${stopLoss}%` : 'none'}</span>
                </div>
                <input type="range" min="0" max="20" value={stopLoss || '0'} step="1" onChange={(e) => setStopLoss(e.target.value === '0' ? '' : e.target.value)} className="accent-red-500" />

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', paddingBottom: '6px', borderBottom: '1px solid #1f222a', marginTop: '8px' }}>
                  <span style={{ color: '#9ca3af' }}>Take profit</span>
                  <span style={{ fontWeight: 600, color: '#22c55e' }}>{takeProfit ? `+${takeProfit}%` : 'none'}</span>
                </div>
                <input type="range" min="0" max="50" value={takeProfit || '0'} step="1" onChange={(e) => setTakeProfit(e.target.value === '0' ? '' : e.target.value)} className="accent-green-500" />
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}
