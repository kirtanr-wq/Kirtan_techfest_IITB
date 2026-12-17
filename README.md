# CASCADE — Urban Infrastructure Intelligence & Resilience Platform

> **"Understand the city. Anticipate the impact. Build resilience."**

CASCADE is an urban infrastructure digital twin, cascading failure simulator, multilingual field intelligence engine, and constrained recovery optimisation platform modeled on a synthetic Indian city network (**Navapur** — 24 critical infrastructure nodes and 52 weighted directed dependency links across 6 urban utility sectors).

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [The Problem](#2-the-problem)
3. [Our Solution](#3-our-solution)
4. [Key Features](#4-key-features)
5. [How BharatGen Param 2 Is Used](#5-how-bharatgen-param-2-is-used)
6. [Multilingual Evaluation](#6-multilingual-evaluation)
7. [Technology Stack](#7-technology-stack)
8. [System Architecture](#8-system-architecture)
9. [Project Structure](#9-project-structure)
10. [Installation and Setup](#10-installation-and-setup)
11. [Environment Variables](#11-environment-variables)
12. [Evaluation and Testing](#12-evaluation-and-testing)
13. [Demonstration Workflow](#13-demonstration-workflow)
14. [Limitations and Future Scope](#14-limitations-and-future-scope)
15. [Team / Acknowledgements](#15-team--acknowledgements)
16. [License](#16-license)

---

## 1. Project Overview

Modern cities operate as tightly coupled systems-of-systems. Electricity substations power water pumping stations; water treatment plants cool power equipment and supply hospitals; communication exchanges carry telemetry and emergency dispatch; and bridges and arterial roads enable repair crews and ambulances to reach damaged facilities.

**CASCADE** helps municipal engineers, emergency planners, and urban resilience teams:

- Visualise urban infrastructure as one connected 3D and 2D dependency network.
- Translate incoming multilingual field incident reports (across **22 Scheduled Indian Languages + English**) into candidate infrastructure assets via **BharatGen Param 2 Embeddings**.
- Simulate multi-tick cascading failures deterministically across electricity, water, healthcare, transport, telecommunications, and emergency response.
- Sequence constrained repair crews, spare parts, repair budgets, and portable emergency generators to maximise city-wide service availability.
- Explain every disruption, cascade path, intervention, and before-and-after city outcome in plain language.

> **Synthetic Dataset Notice:** *Navapur* is a synthetic 24-node Indian city infrastructure model created for research, simulation, and hackathon demonstration. Capacities, demand loads, population weights, and repair costs are modeled benchmarks rather than live utility SCADA feeds.

---

## 2. The Problem

Urban utility departments typically monitor assets in operational silos — power grids, municipal water boards, hospital operations, traffic control, and telecom operators track their own dashboards independently.

In reality, isolated asset faults rarely stay isolated:

- A **220kV electrical substation failure** cuts power to water treatment plants and booster pumping stations.
- Loss of **water pressure** degrades hospital ICU wards, dialysis units, and fire station hydrants once finite local backup reserves deplete.
- A **blocked arterial bridge or flooded ring road** delays repair crews and emergency ambulances, multiplying outage duration across downstream assets.
- A **core fiber telecom exchange outage** disrupts SCADA telemetry, smart traffic corridors, and 112 emergency coordination.
- **Field reports from citizens and local technicians** arrive in regional Indian languages and native scripts, creating delays between ground observation and actionable engineering response.

Without dependency-aware simulation and rapid multilingual triage, recovery teams often dispatch crews in first-come-first-served (FCFS) order rather than restoring upstream bottlenecks that unlock the widest city-wide recovery.

---

## 3. Our Solution

CASCADE unifies six tightly integrated engineering capabilities in a single workspace:

1. **Interactive 3D & 2D Urban Digital Twin** — An interactive Three.js isometric city model (with a synchronized 2D schematic view) representing all 24 Navapur infrastructure nodes and 52 directed dependency links across 6 sectors, complete with time-step playback, asset inspection, portable generator deployment, and live fault/repair controls.
2. **Weighted Directed Dependency Graph** — Models six physical dependency types (`power`, `water`, `cooling`, `comms`, `access`, `dispatch`) with supply weights, shared finite on-site backup capacity, buffer inertia lag, and road-access constraints.
3. **Deterministic Cascading Failure Simulator** — Propagates primary, partial, and multi-asset faults over discrete simulation ticks across 5 operational states (`OPERATIONAL`, `DEGRADED`, `CRITICAL`, `FAILED`, `RECOVERING`) and classifies every dependency edge (`NORMAL`, `STRESSED`, `FAILED`, `RECOVERING`).
4. **Multilingual Field Intelligence (BharatGen Param 2)** — Accepts native-script and mixed-language field observations across all **22 Scheduled Indian Languages + English**, automatically detects language/script without requiring manual selection, embeds reports via server-side **BharatGen Param 2 Embeddings (`2048d`)**, previews downstream cascade consequences, and requires human confirmation before injecting a fault into the live city graph.
5. **Structural Vulnerability & Uncertainty Analysis** — Performs single-node and pairwise failure sweeps, Brandes betweenness centrality, single-point-of-failure (SPOF) detection, and seeded Monte Carlo uncertainty trials (`100+` runs) with Pearson sensitivity rankings.
6. **Constrained Recovery Optimisation & City Impact Storytelling** — Compares `FCFS`, `Highest-Damage-First (HDF)`, and `CASCADE` marginal-availability optimisation under crew-skill, spare-parts, budget, and road-detour constraints, alongside counterfactual resilience investments and a plain-language **City Impact & Changes** causal narrative.

---

## 4. Key Features

- **Interactive Isometric 3D Urban Digital Twin** (`src/components/twin3d/NavapurCity3D.tsx`, `src/components/DigitalTwinModule.tsx`) with camera orbit/focus, sector filters, status/risk/load overlays, and synchronized 2D schematic view (`src/components/NetworkGraph.tsx`).
- **Infrastructure Dependency Visualisation** mapping all 24 infrastructure facilities and 52 weighted directed links with upstream/downstream dependency tracing and pre-failure impact previews.
- **Cascading Failure Simulation** (`src/engine/simulator.ts`) modeling shared finite backup exhaustion, multi-utility coupling, buffer inertia, and live portable generator boosts.
- **Multilingual Field Intelligence** (`src/components/FieldIntelModule.tsx`) with automatic script/language detection, human-in-the-loop fault confirmation, and stored incident logs.
- **BharatGen Param 2 Embedding Integration** (`server/param2Adapter.ts`) running exclusively on the Express backend with zero credential exposure to the browser.
- **Support for 22 Scheduled Indian Languages + English** (`src/engine/languages.ts`): Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu, and Urdu — plus English as a separate 23rd testing language.
- **Infrastructure Vulnerability Analysis** (`src/engine/vulnerability.ts`) identifying hidden single-point and pairwise cascading bottlenecks across the network.
- **Monte Carlo Scenario Simulation** (`src/engine/montecarlo.ts`) quantifying uncertainty bounds across failure severity, repair duration, capacity variance, backup reliability, and crew delay.
- **Recovery Optimisation** (`src/engine/optimizer.ts`) sequencing skill-matched repair crews and portable generators while comparing `FCFS`, `HDF`, and `CASCADE` strategies.
- **Counterfactual Investment Analysis** (`src/engine/counterfactual.ts`) evaluating alternative resilience upgrades (microgrids, redundant feeds, storage, standby crews, bypass routes) against active incidents.
- **City Impact & Changes Explanations** (`src/engine/cityImpact.ts`, `src/components/CityImpactSection.tsx`) providing deterministic plain-language A–E causal stories, 3-state before-and-after comparisons, and an interactive chronological timeline.
- **Simulation History & Evaluation Dashboard** (`src/components/SimulationHistoryModule.tsx`, `src/components/MethodologyEvalModule.tsx`, `src/components/Param2AuditDashboard.tsx`) with interactive per-page guided walkthroughs (`src/components/PageDemo.tsx`).

---

## 5. How BharatGen Param 2 Is Used

CASCADE uses **BharatGen Param 2 Embedding (`param2-embedding`)** strictly for **multilingual semantic understanding and incident-to-infrastructure retrieval**:

1. Every Navapur infrastructure node is represented by a canonical English semantic description (`buildParam2NodeProfileText` in `src/engine/fieldIntelligence.ts`) embedded into **2048-dimensional vectors** via the configured Param 2 endpoint.
2. When a field report arrives in any of the **22 Scheduled Indian Languages or English**, the Express backend (`POST /api/field/analyze`) sends the raw Unicode report directly to the BharatGen Param 2 Embedding API — without external translation services.
3. The resulting 2048-dimensional query vector is ranked against the 24 city infrastructure node vectors using exact cosine similarity (`rankCandidateNodesFromVectors`), surfacing the Top-3 candidate facilities for mandatory human review and confirmation.

**Strict AI Scope & Deterministic Separation:**

- **BharatGen Param 2 Embedding is the ONLY AI model used in CASCADE.** No OpenAI, Gemini, Claude, Hugging Face, external translation API, or external reranker is called anywhere in the application.
- **All simulation, dependency propagation, vulnerability discovery, Monte Carlo uncertainty, counterfactual analysis, City Impact explanations, and recovery optimisation are 100% deterministic engineering algorithms.**
- When live Param 2 credentials are absent or the remote endpoint is unreachable, CASCADE never fabricates live AI results; it transparently labels the output as `Offline Lexical Fallback (Not Live AI)` using local concept hashing.

---

## 6. Multilingual Evaluation

CASCADE includes a reproducible 4-phase compatibility audit (`server/multilingualAudit.ts`, `scripts/run-param2-audit.ts`) executed directly against the live BharatGen Param 2 Embedding API (`api-3cf4b59f.bharatgen.com`, model `param2-embedding`) using fresh, uncached 2048-dimensional embeddings and **7 consistent infrastructure concepts** across all **23 languages (22 Scheduled Indian Languages + English)** (`161` live concept queries total), matched against English infrastructure descriptions.

### Measured Audit Summary

| Audit Metric | Actual Measured Result |
| --- | --- |
| **Live API acceptance** | **23/23 languages tested** (22 Scheduled Indian Languages + English) |
| **Semantic matching (7 concepts vs. English profiles)** | **23/23 languages tested** (all ≥ 5/7 Rank-1 & ≥ 6/7 Top-3) |
| **Overall Rank-1 accuracy** | **95.0%** (`153 / 161` live queries) |
| **Overall Top-3 accuracy** | **99.4%** (`160 / 161` live queries) |
| **End-to-end CASCADE integration** | **21/23 languages** (strict Rank-1 + graph + simulation pass) |
| **Embedding dimensions** | **2048** (100% finite, non-zero vectors) |
| **Average Phase 1 live API latency** | **160 ms** |

### Cross-Language Spotlight (Native Script → English Infrastructure Descriptions)

| Language Pair | Rank-1 | Top-3 | Mean Same-Concept Cosine Sim to EN | Status |
| --- | ---: | ---: | ---: | --- |
| **Gujarati → English** | `7/7` | `7/7` | `0.914` | Pass |
| **Hindi → English** | `7/7` | `7/7` | `0.920` | Pass |
| **Tamil → English** | `7/7` | `7/7` | `0.907` | Pass |

### Partial Support & Evaluation Caveats

- **Partial End-to-End Support (2 languages — Kashmiri and Sindhi):** Both Kashmiri and Sindhi passed live API acceptance (`HTTP 200`, `2048d`) and semantic matching (`5/7` Rank-1, `7/7` Top-3), and placed the expected water pumping station (`P-04`) at **Rank #2 within Top-3** in the Phase 4 Field Intelligence API test behind `H-03`. Because CASCADE's end-to-end audit enforces a strict **Rank-1 exact match** criterion, Kashmiri and Sindhi are transparently classified as **Partially Supported** rather than full end-to-end passes.
- **Controlled Evaluation Scope:** These figures represent **controlled evaluation results** on a curated 23-language × 7-concept urban infrastructure benchmark (`docs/PARAM2_MULTILINGUAL_AUDIT_REPORT.md` and `data/param2-multilingual-audit.json`), not universal real-world accuracy guarantees across noisy, colloquial, or ambiguous citizen reports. Low-resource languages (Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Sanskrit, Santali, Sindhi) are explicitly flagged in the audit dashboard for native-speaker domain phrasing review.

---

## 7. Technology Stack

All technologies listed below are verified directly against `package.json` and the active source codebase:

| Layer | Technologies Used |
| --- | --- |
| **Frontend UI** | React 19 (`react`, `react-dom`), TypeScript, Tailwind CSS v4 (`tailwindcss`, `@tailwindcss/vite`), Lucide React (`lucide-react`) |
| **3D Visualisation** | Three.js (`three`, `@types/three`) |
| **Build & Dev Tooling** | Vite 8 (`vite`, `@vitejs/plugin-react`), `tsx`, `esbuild`, `autoprefixer` |
| **Backend Server** | Node.js, Express 4 (`express`), `dotenv` |
| **Multilingual AI Embedding** | BharatGen Param 2 Embedding HTTP API (`param2-embedding`, 2048d) via `server/param2Adapter.ts` |
| **Persistence** | Local JSON store (`data/cascade-store.json`) and audit artifact store (`data/param2-multilingual-audit.json`) |
| **Testing & Type-Checking** | Node.js built-in test runner (`tsx --test tests/*.test.ts`), TypeScript compiler (`tsc --noEmit`) |

---

## 8. System Architecture

```mermaid
flowchart LR
    A["User Field Report\n(22 Indian Languages + English)"] --> B["Express Backend\nPOST /api/field/analyze\n(Auto Language & Script Detection)"]
    B --> C["BharatGen Param 2 API\n(server/param2Adapter.ts)\n2048d Neural Embeddings"]
    C --> D["Semantic Infrastructure Matching\nCosine Similarity vs. 24 Navapur Nodes\n(Human Confirmation Gate)"]
    D --> E["City Dependency Graph\n(24 Nodes · 52 Weighted Directed Edges\n6 Urban Utility Sectors)"]
    E --> F["Deterministic Simulation Engine\n(src/engine/simulator.ts)\nMulti-Tick Cascade & Backup Dynamics"]
    F --> G["City Impact & Changes\n(src/engine/cityImpact.ts)\nA–E Causal Story & Timeline"]
    F --> H["Recovery Optimisation & Analysis\n(optimizer.ts · vulnerability.ts\nmontecarlo.ts · counterfactual.ts)"]
    G --> I["React + Three.js Workspace\n(3D Digital Twin · Overview · Results · Audit)"]
    H --> I
```

### End-to-End Request & Decision Pipeline

1. **User Field Report:** Operator submits an observation in any of the 22 Scheduled Indian Languages or English via `FieldIntelModule.tsx`.
2. **Express Backend (`server.ts`):** Preserves the exact original Unicode text, identifies language/script locally (`detectReportLanguage`), and invokes the backend-only Param 2 adapter.
3. **BharatGen Param 2 (`server/param2Adapter.ts`):** Calls the configured server-side endpoint (`PARAM2_API_URL`) using `Bearer PARAM2_API_KEY` and `PARAM2_MODEL_ID` to generate 2048-dimensional embeddings.
4. **Semantic Infrastructure Matching (`src/engine/fieldIntelligence.ts`):** Computes cosine similarity against the 24 Navapur node profiles, presents Top-3 candidates with projected downstream cascade previews, and requires explicit human confirmation (`POST /api/field/confirm`).
5. **City Dependency Graph (`src/engine/cityNetwork.ts`):** Maps the confirmed incident onto the 24-node, 52-edge directed utility graph (`electricity`, `water`, `healthcare`, `transport`, `communication`, `emergency`).
6. **Simulation Engine (`src/engine/simulator.ts`):** Computes deterministic tick-by-tick propagation, backup depletion, road-access impacts, portable generator boosts, and edge status transitions.
7. **Impact Analysis & Recovery Optimisation (`src/engine/cityImpact.ts`, `src/engine/optimizer.ts`):** Produces the plain-language **City Impact & Changes** report, before-and-after city comparisons, and optimal crew/generator recovery schedules (`CASCADE` vs. `FCFS` and `HDF`).

---

## 9. Project Structure

```text
.
├── README.md                                  # Project documentation
├── .env.example                               # Environment variable template (placeholders only)
├── package.json                               # Scripts and dependencies
├── index.html                                 # Vite HTML entry point
├── metadata.json                              # Application metadata
├── tsconfig.json                              # TypeScript configuration
├── vite.config.ts                             # Vite build configuration
├── server.ts                                  # Express API server + Vite dev middleware / static serving
├── server/
│   ├── param2Adapter.ts                       # Backend-only BharatGen Param 2 Embedding adapter
│   ├── multilingualAudit.ts                   # 23-language × 7-concept live audit engine (Phases 1–4)
│   └── store.ts                               # JSON persistence for history, incidents & experiments
├── scripts/
│   └── run-param2-audit.ts                    # Reproducible CLI runner for the live 23-language audit
├── data/
│   ├── cascade-store.json                     # Persisted simulation runs, field incidents & experiments
│   └── param2-multilingual-audit.json         # Latest measured 23-language live audit results (JSON)
├── docs/
│   └── PARAM2_MULTILINGUAL_AUDIT_REPORT.md    # Generated 23-language audit report (Markdown)
├── tests/
│   └── cascade.test.ts                        # Automated test suite (35+ tests covering engine, UI & audit)
└── src/
    ├── main.tsx                               # React entry point
    ├── App.tsx                                # Routing, shared simulation state & workspace navigation
    ├── index.css                              # Tailwind CSS v4 styles and theme tokens
    ├── assets/images/                         # Landing page visual assets
    ├── engine/
    │   ├── types.ts                           # Core domain interfaces
    │   ├── cityNetwork.ts                     # Navapur 24-node, 52-edge synthetic city model & scenarios
    │   ├── simulator.ts                       # Deterministic multi-tick cascading failure simulator
    │   ├── optimizer.ts                       # Constrained recovery solver (FCFS, HDF, CASCADE)
    │   ├── vulnerability.ts                   # Single/pairwise sweeps, Brandes centrality & SPOFs
    │   ├── montecarlo.ts                      # Seeded Monte Carlo uncertainty & sensitivity engine
    │   ├── counterfactual.ts                  # Counterfactual resilience investment engine
    │   ├── cityImpact.ts                      # Deterministic A–E City Impact & Changes causal engine
    │   ├── fieldIntelligence.ts               # Vector cosine matching, benchmarks & offline lexical baseline
    │   ├── languages.ts                       # 22 Scheduled Indian Languages + English catalog & auto-detector
    │   ├── graphLayout.ts                     # 2D layout, dependency tracing & pre-failure previews
    │   └── multilingualAuditTypes.ts          # Shared TypeScript interfaces for the Param 2 audit report
    └── components/
        ├── LandingPage.tsx                    # Product landing page
        ├── DigitalTwinModule.tsx              # Interactive 3D/2D Digital Twin workspace
        ├── OverviewDashboardModule.tsx        # City Overview KPIs & sector health
        ├── ScenarioSelectionModule.tsx        # Scenario Simulation & vulnerability view
        ├── FieldIntelModule.tsx               # Multilingual Field Intelligence (22 Indian + English)
        ├── RecoveryOptModule.tsx              # Constrained Recovery Optimisation & counterfactuals
        ├── SimulationResultsModule.tsx        # Simulation Results & City Impact centerpiece
        ├── CityImpactSection.tsx              # Plain-language A–E City Impact & chronological timeline
        ├── SimulationHistoryModule.tsx        # Saved runs & side-by-side comparison
        ├── MethodologyEvalModule.tsx          # Equations, benchmark & Param 2 audit dashboard
        ├── Param2AuditDashboard.tsx           # Phase 5 23-language live audit UI dashboard
        ├── NetworkGraph.tsx                   # 2D interactive infrastructure dependency graph
        ├── PageDemo.tsx                       # Interactive contextual tooltip guided walkthroughs
        ├── WorkflowChrome.tsx                 # Shared page headers, disclosures & confirmations
        ├── landing/                           # HeroCityTwin & landing data
        └── twin3d/                            # Three.js NavapurCity3D, buildingFactory & cityPlan
```

---

## 10. Installation and Setup

### Prerequisites

- **Node.js** `v20+` (recommended `v20` or `v22`)
- **npm** `v10+`
- BharatGen Param 2 Embedding API credentials (optional for local offline testing; required for live 2048-dimensional neural retrieval)

### 1. Clone the Repository

```bash
git clone https://github.com/kirtanr-wq/Kirtan_techfest_IITB.git
cd Kirtan_techfest_IITB
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and populate your BharatGen Param 2 credentials (see [Environment Variables](#11-environment-variables)).

### 4. Start the Development Server

```bash
npm run dev
```

The Express backend and Vite frontend run together on **`http://localhost:3000`**.

### 5. Build for Production

```bash
npm run build
```

To run the compiled production bundle:

```bash
NODE_ENV=production npm run dev
```

*(Or `NODE_ENV=production npx tsx server.ts`; `package.json` also defines `"start": "node server.ts"` for Node runtimes with native TypeScript execution.)*

### 6. Type-Check and Run Automated Tests

```bash
npm run lint
npm test
```

---

## 11. Environment Variables

Configure the following server-side variables in `.env` (never commit real secrets or expose keys to client code):

```env
PARAM2_API_URL=https://your-param2-endpoint.example.com/v1/embeddings
PARAM2_API_KEY=your_param2_api_key_here
PARAM2_MODEL_ID=param2-embedding
```

| Variable | Required | Description |
| --- | --- | --- |
| `PARAM2_API_URL` | For live Param 2 | Backend-only HTTP/HTTPS URL for the BharatGen Param 2 Embedding endpoint. |
| `PARAM2_API_KEY` | For live Param 2 | Backend-only Bearer API key for authenticating requests to Param 2. |
| `PARAM2_MODEL_ID` | Optional | Embedding model identifier sent in the request payload (defaults to `param2-embedding`). |

If `PARAM2_API_KEY` is omitted, the application remains usable for simulation and optimisation while Field Intelligence explicitly labels retrieval results as **Offline Lexical Fallback (Not Live AI)**.

---

## 12. Evaluation and Testing

### Automated Test Suite

```bash
npm test
```

Executes `tsx --test tests/*.test.ts` covering:
- Deterministic cascade simulation invariants (single/partial/multi-fault propagation, shared backup exhaustion, restoration, reproducibility).
- Edge state classification (`NORMAL`, `STRESSED`, `FAILED`, `RECOVERING`).
- Constrained recovery optimisation (`FCFS`, `HDF`, `CASCADE`, crew skill matching, portable generator boosts).
- Vulnerability discovery, Monte Carlo reproducibility, and counterfactual analysis.
- 3D Digital Twin 24-parcel non-overlap and 52-edge integrity.
- Multilingual language catalog (`22` Scheduled Indian Languages + English), auto-detection, and Phase 5 audit report verification.
- Workspace navigation order, guided walkthrough tooltip controls, and **City Impact & Changes** direct vs. indirect causal separation.

### Live 23-Language BharatGen Param 2 Audit

With the server running (`npm run dev`) and valid `.env` Param 2 credentials configured:

```bash
npx tsx scripts/run-param2-audit.ts
```

This runs Phases 1–4 live against the actual Param 2 endpoint and `POST /api/field/analyze`, persisting fresh measured outputs to:
- `data/param2-multilingual-audit.json`
- `docs/PARAM2_MULTILINGUAL_AUDIT_REPORT.md`

### Key Backend API Endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Service health check |
| `/api/param2/status` | `GET` | Live Param 2 configuration & reachability probe |
| `/api/field/analyze` | `POST` | Embeds a multilingual report via Param 2 and returns ranked infrastructure candidates |
| `/api/field/confirm` | `POST` | Records human confirmation/rejection of a matched infrastructure incident |
| `/api/field/evaluate` | `POST` | Runs the 23-language (`scope: "all23"`) or core (`scope: "core"`) retrieval benchmark |
| `/api/field/audit` | `GET` | Returns the latest persisted 23-language compatibility audit report |
| `/api/field/audit/run` | `POST` | Executes a fresh live 23-language compatibility audit (Phases 1–4) and saves results |
| `/api/history` | `GET` / `POST` | Reads or persists simulation runs |

---

## 13. Demonstration Workflow

Every major workspace page includes an interactive **Page Guide** walkthrough that highlights real UI controls step-by-step and waits for user navigation.

1. **Explore the 3D City (`Digital Twin`)** — Start directly in the interactive 3D Navapur Digital Twin (or toggle to `2D Schematic`). Orbit the city, filter the 6 utility sectors, inspect any asset's capacity and upstream/downstream links, deploy portable generators, or trigger a live fault.
2. **Review System Health (`City Overview`)** — Check Navapur's live resilience score, active disruptions, critical affected facilities, and sector-by-sector availability across the timeline scrubber.
3. **Select a Failure Scenario (`Scenario Simulation`)** — Load realistic multi-sector stress scenarios (such as *Power Cascade*, *Monsoon Flood*, or *Combined Shock*), inspect the domino propagation timeline, and explore structural vulnerabilities.
4. **Submit a Multilingual Field Report (`Field Intelligence`)** — Type or load a demo report from the **22 Indian Languages + English** selector (displaying native names and scripts), generate live 2048d BharatGen Param 2 embeddings, inspect the Top-3 candidate matches and projected cascade preview, and click **Confirm & Inject Fault**.
5. **Compare Recovery Strategies (`Recovery Optimisation`)** — Adjust crew limits, spare parts, repair budget, and portable generators; compare `FCFS`, `HDF`, and `CASCADE` side-by-side; review Monte Carlo uncertainty bounds and counterfactual resilience upgrades; and execute the recovery schedule on the live city.
6. **Review City Impact & Changes (`Simulation Results` & `Simulation History`)** — Read the deterministic plain-language A–E causal story, inspect the 3-state **Before-and-After City Comparison**, click events in the **Chronological Event Timeline**, archive runs in **Simulation History**, or inspect the live 23-language audit in **Methodology & Evaluation**.

---

## 14. Limitations and Future Scope

### Current Limitations

- **Synthetic City Data:** Navapur's 24 nodes, 52 links, capacities, and population weights are modeled benchmarks rather than live municipal GIS/SCADA datasets.
- **Discrete-Tick Simulation & Heuristic Optimisation:** Propagation runs over discrete ticks with simplified linear/multiplicative coupling and buffer inertia; the recovery optimiser uses a rolling-horizon marginal-gain search rather than a global MILP solver.
- **Controlled Linguistic Validation:** Although all 23 languages generated valid live 2048d embeddings with 95.0% Rank-1 / 99.4% Top-3 accuracy across 161 benchmark queries, low-resource languages (especially Kashmiri, Sindhi, Manipuri, Bodo, Dogri, Konkani, Maithili, Santali, and Sanskrit) require native-speaker field validation across noisy, colloquial, and dialectal reports.
- **Local File Persistence:** Simulation history and field incidents are currently stored in `data/cascade-store.json` rather than a multi-user cloud database.

### Future Scope

- Ingest real municipal GIS shapefiles, OpenStreetMap road networks, and live utility SCADA/IoT telemetry streams.
- Expand native-speaker evaluation datasets across all 22 Scheduled Indian Languages, including regional dialects, voice-to-text transcripts, and noisy emergency calls.
- Add multi-operator authentication, persistent cloud storage, and exportable incident response briefings (PDF/GeoJSON).
- Incorporate stochastic weather hazard maps and multi-objective Pareto recovery scheduling.

---

## 15. Team / Acknowledgements

- **Team Name:** _[Add Team Name]_
- **Team Members:** _[Add Team Member Names & Roles]_
- **Institution / Submission Event:** _[Add Institution / Hackathon Track]_
- **Model Attribution:** Multilingual semantic embeddings powered by **BharatGen Param 2 Embedding (`param2-embedding`)**.

---

## 16. License

No license has yet been specified for this repository. Add a `LICENSE` file to the project root to define usage, modification, and distribution terms.
