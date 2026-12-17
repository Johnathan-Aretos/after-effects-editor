import test from "node:test";
import assert from "node:assert/strict";
import {
  listStyles,
  loadStyle,
  loadProjectStyle,
  deepMerge,
  validateEdlAgainstStyle,
} from "../engine/style-loader.mjs";
import { compileRecipe, RECIPES } from "../engine/recipe-compiler.mjs";
import {
  listAvailableScripts,
  resolveScriptPath,
} from "../engine/bridge.mjs";
import { handleRpcMessage } from "../bin/ae-mcp.mjs";
import { buildPremiereXml } from "../engine/premiere-xml.mjs";

test("listStyles discovers all starter Style Packs", async () => {
  const styles = await listStyles();
  const ids = styles.map((s) => s.id);
  assert.ok(ids.includes("shortform-punchy"));
  assert.ok(ids.includes("saas-clean"));
  assert.ok(ids.includes("editorial-doc"));
});

test("loadProjectStyle merges overrides cleanly without losing nested fields", async () => {
  const proj = await loadProjectStyle("example");
  assert.equal(proj.baseStyleId, "shortform-punchy");
  assert.equal(proj.style.palette.accent, "#00E5A8");
  assert.equal(proj.style.palette.background, "#0B0D12");
  assert.equal(proj.style.typography.headlineSize, 92);
  assert.equal(proj.style.motion.defaultEase, "snappy");
});

test("deepMerge preserves base keys and applies nested overrides", () => {
  const merged = deepMerge({ a: 1, b: { c: 2, d: 3 } }, { b: { c: 99 } });
  assert.deepEqual(merged, { a: 1, b: { c: 99, d: 3 } });
});

test("compileRecipe compiles animate-text, lower-third, and title-card from Style Pack", async () => {
  const style = await loadStyle("shortform-punchy");

  const anim = compileRecipe("animate-text", style, { dryRun: true });
  assert.equal(anim.script, "batch-execute");
  assert.equal(anim.args.dryRun, true);
  assert.equal(anim.args.actions[0].ease, "snappy");
  assert.equal(anim.args.actions[1].frames, 2);

  const lt = compileRecipe("lower-third", style, { title: "Jane Doe", subtitle: "Founder", dryRun: true });
  assert.equal(lt.script, "build-lower-third");
  assert.equal(lt.args.title, "JANE DOE"); // allCapsHeadlines is true for shortform-punchy

  const tc = compileRecipe("title-card", style, { headline: "Hook Line", dryRun: false });
  assert.equal(tc.script, "build-title-card");
  assert.equal(tc.args.headline, "HOOK LINE");
  assert.equal(tc.args.dryRun, false);

  assert.ok(RECIPES.length >= 6);
});

test("bridge resolves both custom engine scripts and vendored ae-skills scripts", async () => {
  const scripts = await listAvailableScripts();
  assert.ok(scripts.custom.includes("style-rig"));
  assert.ok(scripts.custom.includes("build-lower-third"));
  assert.ok(scripts.custom.includes("build-title-card"));
  assert.ok(scripts.builtin.length >= 60);

  const customPath = await resolveScriptPath("style-rig");
  assert.ok(customPath.endsWith("engine/custom-scripts/style-rig.jsx"));

  const builtinPath = await resolveScriptPath("active-state");
  assert.ok(builtinPath.endsWith("engine/ae-skills/scripts/active-state.jsx"));
});

test("MCP server handles initialize, tools/list, and ae_list_styles over JSON-RPC", async () => {
  const initRes = await handleRpcMessage({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(initRes.result.serverInfo.name, "after-effects-editor");

  const listRes = await handleRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const toolNames = listRes.result.tools.map((t) => t.name);
  assert.ok(toolNames.includes("ae_doctor"));
  assert.ok(toolNames.includes("ae_run_recipe"));
  assert.ok(toolNames.includes("ae_preview"));

  const callRes = await handleRpcMessage({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "ae_list_styles", arguments: {} },
  });
  assert.equal(callRes.result.isError, false);
  const payload = JSON.parse(callRes.result.content[0].text);
  assert.ok(payload.styles.length >= 3);
});

test("buildPremiereXml uses retimed in/out frames matching timeline duration for sped-up clips", () => {
  const xml = buildPremiereXml({
    compName: "Speed Test",
    width: 1080,
    height: 1920,
    fps: 30,
    duration: 10,
    clips: [
      {
        name: "FastClip",
        file: "/nonexistent/test.mp4",
        srcIn: 4.0,
        srcOut: 8.0,
        compStart: 0.0,
        compDuration: 1.0,
      },
    ],
  });
  // 4s source span into 1s timeline = 400% speed -> in = 120/4 = 30, out = 30+30 = 60
  assert.ok(xml.includes("<start>0</start>"));
  assert.ok(xml.includes("<end>30</end>"));
  assert.ok(xml.includes("<in>30</in>"));
  assert.ok(xml.includes("<out>60</out>"));
  assert.ok(xml.includes("<value>400</value>"));
});

test("validateEdlAgainstStyle catches black gaps and zoom/speed boundary violations", async () => {
  const style = await loadStyle("recipe-reel-clean");
  const badEdl = {
    clips: [
      { name: "A", compStart: 0, compDuration: 2, srcIn: 0, srcOut: 2, scaleZoom: [100, 120] },
      { name: "B", compStart: 3.0, compDuration: 1, srcIn: 0, srcOut: 20 },
    ],
  };
  const report = validateEdlAgainstStyle(badEdl, style);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((e) => e.includes("Black gap")));
  assert.ok(report.warnings.some((w) => w.includes("maxScaleZoomPct")));
  assert.ok(report.warnings.some((w) => w.includes("maxSpeedX")));
  assert.ok(report.warnings.some((w) => w.includes("beat-driven")));
});

test("compileRecipe supports motion-composer and swap-theme for cross-channel switching", async () => {
  const sf = await loadStyle("shortform-punchy");
  const mc = compileRecipe("motion-composer", sf, { target: { type: "text" }, dryRun: true });
  assert.equal(mc.script, "motion-composer");
  assert.equal(mc.args.preset, "overshoot-pop");
  assert.equal(mc.args.overshoot, 1.12);

  const doc = await loadStyle("editorial-doc");
  const sw = compileRecipe("swap-theme", doc, { dryRun: true });
  assert.equal(sw.script, "swap-theme");
  assert.equal(sw.args.style.id, "editorial-doc");
  assert.equal(sw.args.style.typography.headlineFont, "PlayfairDisplay-Bold");
});

test("typography-catalog.json is valid and includes all 3 font tiers and 9:16 safe zones", async () => {
  const { readFile } = await import("node:fs/promises");
  const catalog = JSON.parse(await readFile("styles/typography-catalog.json", "utf8"));
  assert.ok(catalog.fonts.freeOpenSource.length >= 10);
  assert.ok(catalog.fonts.adobeFontsIncludedWithCC.length >= 5);
  assert.ok(catalog.fonts.paidBoutiqueFoundries.length >= 5);
  assert.equal(catalog.safeZones.vertical_1080x1920.width, 1080);
  assert.ok(catalog.sizeBands.vertical_1080x1920.subtitleItalicOrBenefitPx.recommended[0] >= 44);
});
