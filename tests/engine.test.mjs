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

test("juicing preset and example use the verified AE italic and readable label holds", async () => {
  const { readFile } = await import("node:fs/promises");
  const { juicing } = JSON.parse(await readFile("styles/typography-catalog.json", "utf8"));
  const edit = JSON.parse(await readFile("projects/beetroot-juice-editorial.edl.json", "utf8"));
  const style = await loadStyle(juicing.stylePack);
  assert.equal(juicing.openingAccent, "PlayfairDisplayItalic-SemiBoldItalic");
  assert.equal(style.typography.bodyFont, juicing.openingAccent);
  assert.equal(style.typography.headlineFont, juicing.primary);
  assert.equal(edit.titles.find(t => t.name === "Accent").font, juicing.openingAccent);
  const { enterDuration, exitDuration } = edit.style.motion;
  for (const title of edit.titles.filter(t => t.role === "headline")) {
    assert.equal(title.font, juicing.primary);
    assert.ok(title.duration - enterDuration - exitDuration >= juicing.minIngredientHoldSec, title.name);
  }
});

test("juice font kit ships intact faces and licenses including both defaults", async () => {
  const { readFile } = await import("node:fs/promises");
  const { createHash } = await import("node:crypto");
  const { juicing } = JSON.parse(await readFile("styles/typography-catalog.json"));
  const kit = JSON.parse(await readFile(juicing.fontManifest));
  const names = new Set(kit.map(face => face.aePostScript));
  assert.ok(names.size >= 12 && names.has(juicing.primary) && names.has(juicing.openingAccent));
  for (const face of kit) {
    const bytes = await readFile("assets/juice-fonts/" + face.file);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), face.sha256);
    assert.match(await readFile("assets/juice-fonts/" + face.license, "utf8"), /SIL OPEN FONT LICENSE/i);
  }
});

test("Premiere overlay gets a separate track and fractional edits share one cut frame", () => {
  const xml = buildPremiereXml({
    fps: 29.97, duration: 18, premiereOverlayPath: "/tmp/titles.mov",
    clips: [{ file: "/tmp/source.mp4", compStart: 14.3, compDuration: 3.7 }]
  });
  assert.match(xml, /<start>429<\/start>\s*<end>539<\/end>/);
  assert.match(xml, /<\/track>\s*<track>\s*<clipitem id="clipitem-overlay-1"[\s\S]*?<start>0<\/start>\s*<end>539<\/end>/);
});

test("spout cues follow the action through slips and constant-speed retimes", async () => {
  const { readFile } = await import("node:fs/promises");
  const edl = JSON.parse(await readFile("projects/beetroot-juice-sync.edl.json"));
  const style = await loadStyle("luxury-editorial-serif-sans");
  const lint = () => validateEdlAgainstStyle(edl, style);
  const clip = edl.clips.find(c => c.name === edl.musicSync.clipName);
  assert.equal(lint().ok, true);
  const span = clip.srcOut - clip.srcIn;
  clip.srcOut += span;
  assert.match(lint().errors.join(), /frames early/);
  clip.srcOut -= span;
  clip.srcIn -= 19 / edl.fps;
  clip.srcOut -= 19 / edl.fps;
  assert.match(lint().errors.join(), /frames late/);
  edl.musicSync.sourceActionSec = clip.srcOut;
  assert.match(lint().errors.join(), /Invalid musicSync/);
  delete edl.musicSync;
  assert.match(lint().warnings.join(), /no musicSync/);
});

test("full rhythm pass checks every cut, repeated chop and the main drop", async () => {
  const { readFile } = await import("node:fs/promises");
  const edit = JSON.parse(await readFile("projects/beetroot-juice-rhythm.edl.json"));
  const style = await loadStyle("luxury-editorial-serif-sans");
  const lint = () => validateEdlAgainstStyle(edit, style);
  assert.deepEqual(lint().errors, []);
  assert.deepEqual(lint().warnings, []);
  const { cuts, chops } = edit.musicSync;
  assert.equal(chops.length, 8);
  assert.equal(Object.keys(cuts).length, edit.clips.length - 1);
  const xml = buildPremiereXml(edit);
  assert.equal(xml.match(/Chop •/g).length, 8);
  assert.match(xml, /DROP •/);
  chops[2].beatSec += 0.12;
  delete cuts[edit.clips[1].name];
  edit.musicSync.musicDropSec -= 0.2;
  chops.pop();
  const errors = lint().errors.join();
  for (const pattern of [/Chop sync/, /Transition into/, /Music drop sync/, /Missing chop cue/]) assert.match(errors, pattern);
});


test("style plugin discovery loads knowledge, assets, project binding and stricter rhythm validation", async () => {
  const { readFile } = await import("node:fs/promises");
  const styles = await listStyles();
  const plugin = styles.find(style => style.id === "juice-rhythm");
  assert.ok(plugin.plugin.knowledge.endsWith("knowledge.md"));
  const project = await loadProjectStyle("beetroot-juice");
  assert.equal(project.baseStyleId, plugin.id);
  const response = await handleRpcMessage({
    jsonrpc: "2.0", id: 4, method: "tools/call",
    params: { name: "ae_get_style", arguments: { styleId: plugin.id } },
  });
  assert.equal(response.result.isError, false);
  const details = JSON.parse(response.result.content[0].text);
  assert.match(details.knowledge, /Full music pass/);
  assert.equal(details.assets[0].entries.length, 12);

  const edit = JSON.parse(await readFile(plugin.plugin.references[0]));
  assert.equal(edit.style.id, plugin.id);
  assert.equal(validateEdlAgainstStyle(edit, project.style).ok, true);
  delete edit.musicSync.cuts;
  assert.match(validateEdlAgainstStyle(edit, project.style).errors.join(), /requires a full music rhythm pass/);
});

test("analysis discovery exposes executable modes and style-specific guidance to agents", async () => {
  const { ANALYSIS_TOOLS } = await import("../engine/analysis-tools.mjs");
  const { describeStyle } = await import("../engine/style-loader.mjs");
  for (const summary of await listStyles()) {
    const style = await describeStyle(await loadStyle(summary.id));
    assert.ok(style.analysis.suggestedModes.includes("qc"));
    for (const mode of style.analysis.suggestedModes) assert.ok(Object.hasOwn(ANALYSIS_TOOLS, mode));
  }
  const juice = await describeStyle(await loadStyle("juice-rhythm"));
  assert.deepEqual(juice.analysis.suggestedModes, ["rhythm", "motion", "hands", "qc"]);
  const discovered = await handleRpcMessage({
    jsonrpc: "2.0", id: 5, method: "tools/call",
    params: { name: "ae_list_analysis_tools", arguments: {} },
  });
  assert.equal(discovered.result.isError, false);
  const payload = JSON.parse(discovered.result.content[0].text);
  assert.deepEqual(Object.keys(payload).sort(), Object.keys(ANALYSIS_TOOLS).sort());
});


test("Premiere-specific slip preserves timeline extent after measured import rounding", () => {
  const edl = { fps: 30, duration: 2, clips: [
    { name: "Retime", file: "/tmp/source.mp4", compStart: 0, compDuration: 2, srcIn: 0.5, srcOut: 2,
      premiereSlipFrames: -1 }
  ] };
  const xml = buildPremiereXml(edl);
  assert.match(xml, /<start>0<\/start>\s*<end>60<\/end>\s*<in>19<\/in>\s*<out>79<\/out>/);
});

test("portable EDL relinking verifies media and creates a new EDL without overwriting sources", async () => {
  const { mkdtemp, readFile, writeFile, mkdir, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join, isAbsolute } = await import("node:path");
  const { relinkEdl } = await import("../engine/relink-edl.mjs");
  const directory = await mkdtemp(join(tmpdir(), "ae-relink-"));
  try {
    const media = join(directory, "camera files");
    const audio = join(directory, "audio files");
    await mkdir(media);
    await mkdir(audio);
    await writeFile(join(media, "clip.MP4"), "fixture");
    await writeFile(join(audio, "beat.wav"), "fixture");
    const source = join(directory, "reference.json");
    const target = join(directory, "local.json");
    const reference = { clips: [{ file: "media/clip.MP4" }], audioPath: "media/beat.wav" };
    await writeFile(source, JSON.stringify(reference));
    await assert.rejects(relinkEdl(source, target, { mediaDir: media }), /Missing local media/);
    const report = await relinkEdl(source, target, { mediaDir: media, audioDir: audio });
    assert.equal(report.linked.length, 2);
    const local = JSON.parse(await readFile(target, "utf8"));
    assert.equal(local.clips[0].file, join(media, "clip.MP4"));
    assert.ok(isAbsolute(local.audioPath));
    assert.deepEqual(JSON.parse(await readFile(source, "utf8")), reference);
    await assert.rejects(relinkEdl(source, target, { mediaDir: media, audioDir: audio }), /EEXIST/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("tracked beetroot reference media paths are relative and can be relinked", async () => {
  const { readFile, readdir } = await import("node:fs/promises");
  const { isAbsolute } = await import("node:path");
  for (const filename of (await readdir("projects")).filter(name => /^beetroot-juice.*\.edl\.json$/.test(name))) {
    const edit = JSON.parse(await readFile("projects/" + filename));
    for (const path of [edit.audioPath, ...edit.clips.map(clip => clip.file)]) {
      assert.ok(!isAbsolute(path), filename + ": " + path);
      assert.match(path, /^media\/beetroot-juice\//);
    }
  }
});
