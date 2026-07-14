// Shared style tokens for the strategy builder, matching the dark dashboard
// design language used across the app (see BuilderPage / StrategiesPage).
import type { CSSProperties } from 'react'

export const formElementStyle: CSSProperties = {
  fontSize: '13px',
  padding: '6px 10px',
  borderRadius: '8px',
  border: '1px solid #2e333d',
  background: '#0d0e12',
  color: '#ffffff',
  outline: 'none',
  boxSizing: 'border-box',
}

export const selectOptionStyle: React.CSSProperties = { background: '#13151a' }

/** Background shade per group nesting level — slightly lighter as depth grows
 * so nesting is readable, but never communicated through color alone (each
 * nested group also gets a border, an indent, and a vertical nesting line). */
export function groupBackground(depth: number): string {
  const shades = ['#13151a', '#171a21', '#1b1e27', '#20242e']
  return shades[Math.min(Math.max(depth - 1, 0), shades.length - 1)]
}

export const errorTextStyle: React.CSSProperties = {
  fontSize: '12px',
  color: '#f87171',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
}
