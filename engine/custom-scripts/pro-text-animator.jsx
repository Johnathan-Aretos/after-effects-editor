#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"
#include "../ae-text-animator/textanimator.jsx"

(function () {
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;
        comp.openInViewer();

        var preset = args.preset || "apple-word-blur";
        var dryRun = args.dryRun === true;

        var PRESETS = {
            "apple-word-blur": {
                splitMode: "word",
                easing: "SMOOTH",
                duration: 0.55,
                stagger: 0.065,
                translateY: 22,
                blurStart: 18,
                opacityStart: 0,
                fadeInSeparate: true,
                fadeInDuration: 0.35,
                animateOut: true,
                outEasing: "EASE_IN",
                outDuration: 0.35,
                outStagger: 0.03,
                outTranslateY: -12,
                outBlur: 12,
                outOpacity: 0,
                maskReveal: false
            },
            "apple-mask-reveal": {
                splitMode: "word",
                easing: "SMOOTH",
                duration: 0.5,
                stagger: 0.05,
                translateY: 42,
                blurStart: 0,
                opacityStart: 0,
                fadeInSeparate: true,
                fadeInDuration: 0.28,
                animateOut: true,
                outEasing: "EASE_IN",
                outDuration: 0.32,
                outStagger: 0.025,
                outTranslateY: -32,
                outOpacity: 0,
                maskReveal: true,
                maskPadding: 8
            },
            "kinetic-word-pop": {
                splitMode: "word",
                easing: "EASE_OUT_BACK",
                duration: 0.38,
                stagger: 0.055,
                translateY: 28,
                scaleStart: 72,
                opacityStart: 0,
                animateOut: true,
                outEasing: "EASE_IN",
                outDuration: 0.22,
                outStagger: 0.02,
                outScale: 85,
                outOpacity: 0,
                maskReveal: false
            },
            "editorial-char-glide": {
                splitMode: "character",
                easing: "GENTLE",
                duration: 0.48,
                stagger: 0.022,
                translateY: 16,
                blurStart: 10,
                opacityStart: 0,
                animateOut: true,
                outEasing: "EASE_IN",
                outDuration: 0.3,
                outStagger: 0.012,
                outTranslateY: -10,
                outBlur: 8,
                outOpacity: 0,
                maskReveal: false
            },
            "spring-bounce": {
                splitMode: "word",
                easing: "CUSTOM_SPRING",
                duration: 0.48,
                stagger: 0.06,
                translateY: 36,
                scaleStart: 65,
                rotateZ: -5,
                opacityStart: 0,
                animateOut: true,
                outEasing: "EASE_IN",
                outDuration: 0.25,
                outStagger: 0.025,
                outTranslateY: -24,
                outOpacity: 0,
                maskReveal: false
            }
        };

        var baseCfg = PRESETS[preset];
        if (!baseCfg) {
            writeResult({ error: "Unknown pro-text-animator preset: " + preset });
            return;
        }

        // Resolve target text layers
        var targets = [];
        var targetSpec = args.target || { type: "text" };
        if (targetSpec.names && targetSpec.names.length > 0) {
            var nameMap = {};
            for (var ni = 0; ni < targetSpec.names.length; ni++) nameMap[targetSpec.names[ni]] = true;
            for (var i = 1; i <= comp.numLayers; i++) {
                var l = comp.layer(i);
                if (!l.locked && (l instanceof TextLayer) && nameMap[l.name]) targets.push(l);
            }
        } else if (targetSpec.selected === true) {
            var sel = comp.selectedLayers;
            for (var si = 0; si < sel.length; si++) {
                if (!sel[si].locked && (sel[si] instanceof TextLayer)) targets.push(sel[si]);
            }
        } else {
            for (var i2 = 1; i2 <= comp.numLayers; i2++) {
                var l2 = comp.layer(i2);
                if (!l2.locked && (l2 instanceof TextLayer)) targets.push(l2);
            }
        }

        if (targets.length === 0) {
            writeResult({ success: false, error: "No unlocked TextLayers found." });
            return;
        }

        if (dryRun) {
            var names = [];
            for (var d = 0; d < targets.length; d++) names.push(targets[d].name);
            writeResult({ success: true, dryRun: true, compName: comp.name, preset: preset, wouldModify: targets.length, layers: names });
            return;
        }

        function stripOldMotionComposer(layer) {
            var xf = layer.property("ADBE Transform Group");
            try { xf.property("ADBE Position").expression = ""; } catch (e1) {}
            try { xf.property("ADBE Scale").expression = ""; } catch (e2) {}
            try { xf.property("ADBE Opacity").expression = ""; } catch (e3) {}
            try { xf.property("ADBE Opacity").setValue(100); } catch (e4) {}
            var fx = layer.property("ADBE Effect Parade");
            var mcNames = ["MC - In Duration (s)", "MC - Out Duration (s)", "MC - Distance (px)", "MC - Overshoot", "MC - Blur"];
            for (var m = 0; m < mcNames.length; m++) {
                var ef = fx.property(mcNames[m]);
                if (ef) ef.remove();
            }
        }

        function deselectAll() {
            for (var j = 1; j <= comp.numLayers; j++) {
                try { comp.layer(j).selected = false; } catch (e) {}
            }
        }

        var results = [];
        for (var k = 0; k < targets.length; k++) {
            var layer = targets[k];
            stripOldMotionComposer(layer);
            deselectAll();
            layer.selected = true;

            var txt = "";
            try { txt = layer.property("ADBE Text Properties").property("ADBE Text Document").value.text; } catch (eT) {}
            var units = Math.max(1, unitCount(txt, baseCfg.splitMode));
            var inTotal = baseCfg.duration + baseCfg.stagger * Math.max(0, units - 1);
            var outTotal = baseCfg.animateOut ? (baseCfg.outDuration + (baseCfg.outStagger || 0.02) * Math.max(0, units - 1)) : 0;
            var layerSpan = Math.max(0.4, layer.outPoint - layer.inPoint);
            var hold = Math.max(0.15, layerSpan - inTotal - outTotal);

            var cfg = {};
            for (var key in baseCfg) {
                if (baseCfg.hasOwnProperty(key)) cfg[key] = baseCfg[key];
            }
            if (args.overrides) {
                for (var ok in args.overrides) {
                    if (args.overrides.hasOwnProperty(ok)) cfg[ok] = args.overrides[ok];
                }
            }
            // Start right at the layer's inPoint and hold cleanly until its outPoint
            cfg.delayStart = layer.inPoint;
            cfg.holdTime = hold;

            var status = TA_animate(cfg);
            results.push({ layer: layer.name, status: status });
        }

        deselectAll();
        writeResult({
            success: true,
            compName: comp.name,
            preset: preset,
            modifiedCount: results.length,
            results: results
        });
    } catch (e) {
        try { writeResult({ error: e.toString(), line: e.line }); }
        catch (e2) { writeError(e.toString(), "line:" + e.line); }
    }
})();
