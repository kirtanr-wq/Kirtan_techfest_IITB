import 'dotenv/config';
import {
  AUDIT_REPORT_JSON_PATH,
  AUDIT_REPORT_MD_PATH,
  runParam2MultilingualAudit,
} from '../server/multilingualAudit.ts';

async function main() {
  const baseUrl = process.env.CASCADE_BASE_URL ?? 'http://127.0.0.1:3000';
  console.log(`Running live 23-language BharatGen Param 2 compatibility audit (Field API: ${baseUrl})...`);

  const report = await runParam2MultilingualAudit({
    fieldApiBaseUrl: baseUrl,
    persist: true,
  });

  console.log('\n================ AUDIT HEADLINE ================');
  console.log(report.overall.headlineCounts.apiAcceptance);
  console.log(report.overall.headlineCounts.semanticMatching);
  console.log(report.overall.headlineCounts.cascadeEndToEnd);
  console.log(`Overall 7-concept Rank-1: ${report.overall.overallConceptRank1Pct}% (${report.overall.totalConceptQueries} live queries)`);
  console.log(`Overall 7-concept Top-3:  ${report.overall.overallConceptTop3Pct}%`);
  console.log(`Average Phase 1 latency:  ${report.overall.avgPhase1LatencyMs} ms`);
  console.log('================================================\n');

  for (const r of report.languages) {
    console.log(
      `${String(r.index).padStart(2, ' ')}. ${r.name.padEnd(10)} | API: ${
        r.phase1.liveApiAccepted ? `OK(${r.phase1.httpStatus},${r.phase1.dimensions}d,${r.phase1.latencyMs}ms)` : `FAIL(${r.phase1.error})`
      } | 7-Concept: R1=${r.phase2And3.rank1CorrectCount}/7 R3=${r.phase2And3.top3CorrectCount}/7 | XLangSim=${
        r.phase2And3.meanCrossLingualSameConceptSim?.toFixed(3) ?? 'N/A'
      } | E2E: ${r.phase4.e2ePassed ? 'PASS' : `NO(${r.phase4.topMatchNodeCode ?? 'err'})`} | Tier: ${r.supportTier}`
    );
  }

  console.log(`\nSaved JSON report: ${AUDIT_REPORT_JSON_PATH}`);
  console.log(`Saved Markdown report: ${AUDIT_REPORT_MD_PATH}`);
}

main().catch((err) => {
  console.error('Audit script failed:', err);
  process.exit(1);
});
