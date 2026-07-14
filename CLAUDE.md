# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Layout and binding docs

Two apps: `backend/` (FastAPI, verifies Supabase-issued JWTs via JWKS) and `frontend/` (Vite + React 19 + TypeScript + Tailwind 4).

Domain language and design decisions are documented and binding:
- `CONTEXT.md` — glossary (Crossover is an *event*, not a state; Signal Day vs Fill Day; Warm-up Window; Strategy Snapshot...). Use these terms in code and API payloads.
- `docs/adr/` — ADRs: 0001 one JSON schema for every strategy, 0002 signal at close t / fill at open t+1 / long-only, 0003 intrabar stops with pessimistic tie-break. Don't contradict these without writing a new ADR.

## Commands

Backend (run from `backend/`, venv at `venv/`):

```powershell
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\uvicorn.exe main:app --reload          # serves on :8000, docs at /docs
.\venv\Scripts\python.exe -m pytest tests -q          # all tests
.\venv\Scripts\python.exe -m pytest tests/test_backtest.py::TestStopsAndTargets -q  # one class/test
.\venv\Scripts\python.exe -m ml.train_xgb             # retrain XGBoost -> ml/weights/xgb_model.json
.\venv\Scripts\python.exe -m ml.train_lstm            # LSTM; requires torch (CPU build), not in requirements
```

Frontend (from `frontend/`):

```powershell
npm run dev      # Vite dev server on :5173
npm run build    # tsc -b && vite build — the type check gate
npm run lint     # oxlint
```

Scripts that import backend modules need `backend/` on `PYTHONPATH` and, on Windows, `PYTHONIOENCODING=utf-8` (strategy descriptions contain `σ`, which breaks cp1252 consoles).

## Architecture

One strategy representation drives everything (ADR 0001). A strategy is a JSON document — entry/exit rule trees of `{op: AND|OR, conditions: [...]}` with leaves `{type: "indicator", left, operator, right}` or `{type: "ml_signal", model, min_confidence}` — plus risk settings. The three pre-builts in `backend/services/prebuilt.py` are canned constants of this same schema; the frontend builder emits it; `Strategy.rules` stores it. There is exactly one evaluation path.

Backtest request flow (`backend/routers/backtest.py`):
1. `_resolve_rules` turns a `StrategyRef` (`prebuilt_id` | `strategy_id` | inline `rules`) into validated `StrategyRules` (`schemas/strategy.py` — Pydantic applies indicator param defaults and rejects unknown params).
2. `services/market_data.py` fetches daily candles for ticker + range **widened by a warm-up window** (so SMA200 etc. are non-NaN on the first requested day), cached in the `candles` table (SQLite `app.db` by default; set `DATABASE_URL` for Postgres).
3. If the strategy has ML conditions, `ml/predictor.py` (weights loaded once at startup) runs **one batch inference over the whole range**, producing a probability-of-UP series consumed like any indicator.
4. `services/rule_engine.py` computes indicator columns (`services/indicators.py`, plain pandas — pandas-ta is deliberately not used, it's broken with numpy ≥ 2) and recursively evaluates the rule trees into boolean entry/exit series.
5. `services/backtest.py` walks the requested window: signals evaluated on completed bar t fill at open t+1; long-only, one position; stops/TP checked intrabar via high/low, stop wins same-bar ties, gap-opens fill at the open.
6. The **full result payload** (metrics, equity curve, trades, ML signal log, plus a `strategy_snapshot` of the rules as-run) is persisted in `backtest_results` — history endpoints return the stored blob and never recompute.

Auth: the backend never sees passwords. `backend/dependencies/auth.py::verify_token` validates Supabase JWTs against the project JWKS; `user_id` columns are the Supabase UUID string from the `sub` claim (not a foreign key — users live in Supabase). Every strategies/backtest route depends on it.

Frontend mirrors the schema in `frontend/src/types/strategy.ts` (keep it in sync with `backend/schemas/strategy.py`). `frontend/src/services/api.ts` attaches the Supabase session token to every request; `VITE_API_URL` defaults to `http://localhost:8000`. The builder UI edits entry/exit as recursive rule trees (`frontend/src/types/strategyBuilder.ts` holds UI-only state with React IDs; `frontend/src/utils/strategyBuilder.ts` converts to/from the schema's nested `RuleGroup`) — the UI caps nesting at 4 group levels for usability, but schema + engine accept arbitrary depth; don't flatten the schema.

## Gotchas

- The engine's no-lookahead property is load-bearing and test-enforced (`backend/tests/test_backtest.py`): bar t data may only affect trades at t+1, and ML features at row t may only use data ≤ t. Any engine or feature change must keep those tests passing.
- supabase-py 2.10 (pinned in requirements) rejects the new `sb_secret_`/`sb_publishable_` key format — for admin scripting, call the GoTrue REST API directly with httpx (see `backend/dependencies/auth.py` for the pattern of trusting JWKS instead).
- A strategy referencing an untrained ML model returns 409 with instructions, and `GET /strategies/ml-models` tells the builder what's available — preserve that graceful degradation when touching `ml/predictor.py`.
