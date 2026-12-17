# CASCADE V2 — Self-Healing Infrastructure Intelligence

**BharatGen Embeddathon 2026 (IIT Bombay)**

CASCADE is an infrastructure resilience, cascading failure simulation, constrained recovery optimisation, and multilingual field intelligence decision-support platform built on a synthetic Indian city network (**Navapur**).

> **Synthetic Data Notice**: All infrastructure assets, capacities, population weights, failure scenarios, and simulated recovery outcomes represent a synthetic city model (*Navapur*) for research and decision-support prototyping—never real municipal telemetry.

---

## Core Capabilities

1. **Module 1 — Infrastructure Digital Twin (`src/components/DigitalTwinModule.tsx`)**:
   - Interactive 24-node, 46-edge directed weighted dependency topology across 6 sectors: Electricity, Water, Healthcare, Transport, Communication, and Emergency Response.
   - Node inspection (capacity, demand, backup reserve, upstream/downstream links), live fault injection, node restoration, time-step scrubbing, and persistent simulation run history.
2. **Module 2 — Failure Intelligence (`src/components/FailureIntelModule.tsx`)**:
   - **Cascading Failure Simulator (`src/engine/simulator.ts`)**: Time-step propagation across 5 states (`OPERATIONAL`, `DEGRADED`, `CRITICAL`, `FAILED`, `RECOVERING`) modeling dependency coupling, redundancy, local backup exhaustion, and physical buffer inertia.
   - **Domino Effect Timeline**: Chronological event log recording tick, state transition, triggering upstream edge, and population impact %.
   - **Hidden Vulnerability Discovery (`src/engine/vulnerability.ts`)**: Systematic single-node and pairwise failure sweeps, Brandes betweenness centrality, redundancy indexing, SPOF detection, and bottleneck ranking.
3. **Module 3 — Autonomous Recovery Optimisation (`src/components/RecoveryOptModule.tsx`)**:
   - **Constrained Recovery Solver (`src/engine/optimizer.ts`)**: Optimises crew dispatch, portable emergency generator placement, spare parts consumption, budget caps, and damaged road/bridge detour penalties.
   - **Three-Strategy Comparison**: Fair side-by-side comparison of `First-Come-First-Served (FCFS)`, `Highest-Damage-First (HDF)`, and `CASCADE Optimised Recovery`.
   - **Decision Explainer ("Why Did CASCADE Choose This?")**: Deterministic mathematical justification for each recommended repair step, alternatives evaluated, and dependencies unlocked (zero LLM).
   - **Counterfactual Intelligence (`src/engine/counterfactual.ts`)**: Re-runs the simulator across 5 alternative infrastructure investments (hospital microgrid, dual pump power feed, expanded reservoir, standby crew, bypass route).
4. **Module 4 — Multilingual Field Intelligence (`src/components/FieldIntelModule.tsx`)**:
   - Supports **English (`en`)**, **Hindi (`hi`)**, and **Gujarati (`gu`)** field incident reports.
   - Backend-only **BharatGen Param 2 Embedding Adapter (`server/param2Adapter.ts`)** with mandatory human-in-the-loop confirmation before injecting faults into the Digital Twin.
   - **18-sample EN/HI/GU Benchmark (`src/engine/fieldIntelligence.ts`)** computing real `Precision@1`, `Recall@3`, `MRR`, and `Incorrect Match Rate`.
5. **Module 5 — Resilience Laboratory (`src/components/ResilienceLabModule.tsx`)**:
   - **Monte Carlo Uncertainty Engine (`src/engine/montecarlo.ts`)**: Seeded reproducible trials (default 100) sampling failure severity, repair duration, capacity variance, backup reliability, and crew arrival delay, with Pearson sensitivity rankings.
   - **Resilience Design Experiments**: Configure, evaluate, persist, and compare alternative infrastructure designs.

---

## AI Model Usage & Compliance

- **ONLY Permitted AI Model**: **BharatGen Param 2 Embedding** (configured exclusively on the backend via `PARAM2_API_URL`, `PARAM2_API_KEY`, and optional `PARAM2_MODEL_ID`).
- **Strictly Excluded**: Gemini API, OpenAI API, Claude API, or any LLM/reranker/external AI service. Zero AI calls exist in simulation, vulnerability discovery, optimisation, counterfactuals, or explanation generation.
- **Pending Credentials Behavior**: When `PARAM2_API_URL` and `PARAM2_API_KEY` are not configured, `/api/param2/status` explicitly reports `pending_configuration`, `/api/field/analyze` never fabricates a Param 2 response, and a clearly labelled deterministic cross-lingual lexical baseline (`offline_lexical_baseline`) keeps retrieval workflows functional.
- **Model Calls**:
  1. `POST /api/field/analyze` -> `generateParam2Embeddings([reportText, ...24 node descriptions])` (only when `PARAM2_API_URL` and `PARAM2_API_KEY` are configured).
  2. `POST /api/field/evaluate` -> `generateParam2Embeddings([...18 benchmark samples, ...24 node descriptions])` (only when `PARAM2_API_URL` and `PARAM2_API_KEY` are configured).

---

## Simulation & Optimisation Mathematics

- **Dependency Satisfaction**: For node $v$ and dependency type $d$, incoming supply is $S_d(v,t) = \min\left(1, \sum_{(u,v)\in E_d} w_{uv}\cdot A(u,t-1)\right) + B_d(v,t)$, where $B_d$ draws on local backup capacity while `backupRemainingTicks > 0` or portable emergency generators.
- **Service Availability**: $\text{target}(v,t) = \text{baseHealth}(v,t) \cdot \prod_{d} \left(1 - \kappa_d (1 - S_d(v,t))\right)$, smoothed by physical `bufferInertia` $\gamma_v \in [0, 0.85]$.
- **Criticality Score**:
  $$\text{Criticality}(v) = 100 \times \left[0.35\,\widehat{\text{Loss}}(v) + 0.25\,\widehat{\text{PopDisrupt}}(v) + 0.20\,\widehat{\text{CritFacilities}}(v) + 0.10\,\text{Betweenness}(v) + 0.10\,(1 - \text{Redundancy}(v))\right]$$
- **Recovery Objective**: Maximize horizon-integrated population-weighted Essential Service Availability $\sum_{t=0}^{H} \text{ESA}(t)$ subject to concurrent crew capacity $K$, spare parts budget, repair budget cap, and road access detour penalties.

---

## Installation & Running

```bash
npm install
cp .env.example .env
# Optional: set PARAM2_API_URL and PARAM2_API_KEY in .env when Param 2 credentials are ready
npm run dev
```

Open `http://localhost:3000`.

### Build, Typecheck & Automated Tests

```bash
npm run lint
npm run build
npm test
```

### Environment Variables (`.env.example`)

- `APP_URL`: Hosted application URL.
- `PARAM2_API_KEY`: Backend-only API key for BharatGen Param 2 Embedding.
- `PARAM2_API_URL`: Backend-only HTTP/HTTPS endpoint URL for BharatGen Param 2 Embedding.
- `PARAM2_MODEL_ID`: Optional model identifier string passed to the Param 2 endpoint.

---

## Known Limitations

- Navapur is a synthetic 24-node city model; capacities, repair durations, and population weights are illustrative parameters.
- Without live Param 2 credentials, multilingual retrieval uses the deterministic cross-lingual lexical baseline (`offline_lexical_baseline`), which relies on curated EN/HI/GU technical vocabulary and character trigrams rather than deep neural semantics.
- The recovery optimiser uses a rolling-horizon marginal simulation search rather than an exact global MILP solver over the non-linear multi-tick cascade dynamics.
