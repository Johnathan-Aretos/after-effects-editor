#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Motion Composer");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var preset = args.preset || "smooth-glide";
        var inDur = args.inDuration !== undefined ? args.inDuration : 0.4;
        var outDur = args.outDuration !== undefined ? args.outDuration : 0.3;
        var distance = args.distance !== undefined ? args.distance : 55;
        var overshoot = args.overshoot !== undefined ? args.overshoot : 1.12;
        var dryRun = args.dryRun === true;

        // Resolve target layers
        var targets = [];
        var targetSpec = args.target || {};
        if (targetSpec.names && targetSpec.names.length > 0) {
            var nameMap = {};
            for (var ni = 0; ni < targetSpec.names.length; ni++) nameMap[targetSpec.names[ni]] = true;
            for (var i = 1; i <= comp.numLayers; i++) {
                var l = comp.layer(i);
                if (!l.locked && nameMap[l.name]) targets.push(l);
            }
        } else if (targetSpec.type) {
            for (var i2 = 1; i2 <= comp.numLayers; i2++) {
                var l2 = comp.layer(i2);
                if (!l2.locked && getLayerType(l2) === targetSpec.type) targets.push(l2);
            }
        } else if (targetSpec.all === true) {
            for (var i3 = 1; i3 <= comp.numLayers; i3++) {
                var l3 = comp.layer(i3);
                if (!l3.locked && l3.hasVideo && !l3.adjustmentLayer && !l3.nullLayer) targets.push(l3);
            }
        } else {
            var sel = comp.selectedLayers;
            for (var si = 0; si < sel.length; si++) {
                if (!sel[si].locked) targets.push(sel[si]);
            }
        }

        if (targets.length === 0) {
            writeResult({
                success: false,
                error: "No unlocked target layers found. Select layers or pass target: { type: 'text' } or { names: [...] }."
            });
            return;
        }

        if (dryRun) {
            var names = [];
            for (var dn = 0; dn < targets.length; dn++) names.push(targets[dn].name);
            writeResult({
                success: true,
                dryRun: true,
                compName: comp.name,
                preset: preset,
                wouldModify: targets.length,
                layers: names,
                params: { inDuration: inDur, outDuration: outDur, distance: distance, overshoot: overshoot }
            });
            return;
        }

        function upsertSlider(layer, name, val) {
            var fx = layer.property("ADBE Effect Parade");
            var eff = fx.property(name);
            if (!eff) {
                eff = fx.addProperty("ADBE Slider Control");
                eff.name = name;
            }
            eff.property("ADBE Slider Control-0001").setValue(val);
            return eff;
        }

        function removeEffectByName(layer, name) {
            var fx = layer.property("ADBE Effect Parade");
            var eff = fx.property(name);
            if (eff) eff.remove();
        }

        function clearKeysAndExpr(prop) {
            if (!prop) return;
            try { prop.expression = ""; } catch (e1) {}
            try {
                while (prop.numKeys > 0) prop.removeKey(prop.numKeys);
            } catch (e2) {}
        }

        // Reusable AE expression snippets locked to inPoint / outPoint
        var EXPR_FADE_IN_OUT = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var tIn = time - inPoint;",
            "var tOut = outPoint - time;",
            "var aIn = easeOut(tIn, 0, dIn, 0, 1);",
            "var aOut = easeOut(tOut, 0, dOut, 0, 1);",
            "value * Math.min(aIn, aOut);"
        ].join("\n");

        var EXPR_GLIDE_POS = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var dist = effect('MC - Distance (px)')('Slider');",
            "var tIn = Math.min(1, Math.max(0, (time - inPoint) / dIn));",
            "var tOut = Math.min(1, Math.max(0, (outPoint - time) / dOut));",
            "var eIn = 1 - Math.pow(1 - tIn, 3);",
            "var eOut = 1 - Math.pow(1 - tOut, 3);",
            "var yOff = dist * (1 - eIn) - (dist * 0.45) * (1 - eOut);",
            "[value[0], value[1] + yOff];"
        ].join("\n");

        var EXPR_WHIP_POS = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var dist = effect('MC - Distance (px)')('Slider') * 4.5;",
            "var tIn = Math.min(1, Math.max(0, (time - inPoint) / dIn));",
            "var tOut = Math.min(1, Math.max(0, (outPoint - time) / dOut));",
            "var eIn = 1 - Math.pow(1 - tIn, 4);",
            "var eOut = 1 - Math.pow(1 - tOut, 4);",
            "var xOff = dist * (1 - eIn) - dist * (1 - eOut);",
            "[value[0] + xOff, value[1]];"
        ].join("\n");

        var EXPR_OVERSHOOT_SCALE = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var peak = effect('MC - Overshoot')('Slider');",
            "var tIn = time - inPoint;",
            "var tOut = outPoint - time;",
            "var sIn = 1;",
            "if (tIn < dIn * 0.65) { sIn = easeOut(tIn, 0, dIn * 0.65, 0, peak); }",
            "else if (tIn < dIn) { sIn = ease(tIn, dIn * 0.65, dIn, peak, 1); }",
            "var sOut = tOut < dOut ? easeIn(tOut, 0, dOut, 0, 1) : 1;",
            "var m = Math.min(sIn, sOut);",
            "[value[0] * m, value[1] * m];"
        ].join("\n");

        var EXPR_ELASTIC_SCALE = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var amp = Math.max(0.02, effect('MC - Overshoot')('Slider') - 1.0);",
            "var tIn = time - inPoint;",
            "var tOut = outPoint - time;",
            "var sIn = 1;",
            "if (tIn < dIn * 0.4) { sIn = easeOut(tIn, 0, dIn * 0.4, 0, 1); }",
            "else { var td = tIn - dIn * 0.4; sIn = 1 + amp * Math.sin(td * 16) / Math.exp(td * 7); }",
            "var sOut = tOut < dOut ? easeIn(tOut, 0, dOut, 0, 1) : 1;",
            "var m = Math.max(0, sIn * sOut);",
            "[value[0] * m, value[1] * m];"
        ].join("\n");

        var EXPR_BLUR = [
            "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
            "var dOut = Math.max(0.01, effect('MC - Out Duration (s)')('Slider'));",
            "var bIn = easeOut(time - inPoint, 0, dIn, 26, 0);",
            "var bOut = easeOut(outPoint - time, 0, dOut, 26, 0);",
            "Math.max(bIn, bOut);"
        ].join("\n");

        var EXPR_TYPEWRITER = [
            "var dIn = Math.max(0.05, effect('MC - In Duration (s)')('Slider') * 2.5);",
            "var txt = value.toString();",
            "var t = Math.max(0, time - inPoint);",
            "var n = Math.floor(linear(t, 0, dIn, 0, txt.length));",
            "var blink = (t < dIn + 0.8 && Math.floor(time * 4) % 2 === 0) ? '|' : '';",
            "txt.substring(0, n) + blink;"
        ].join("\n");

        var modified = [];
        for (var k = 0; k < targets.length; k++) {
            var layer = targets[k];
            var xf = layer.property("ADBE Transform Group");
            var pos = xf.property("ADBE Position");
            var scl = xf.property("ADBE Scale");
            var opa = xf.property("ADBE Opacity");

            if (preset === "clear") {
                try { pos.expression = ""; } catch (ec1) {}
                try { scl.expression = ""; } catch (ec2) {}
                try { opa.expression = ""; } catch (ec3) {}
                removeEffectByName(layer, "MC - In Duration (s)");
                removeEffectByName(layer, "MC - Out Duration (s)");
                removeEffectByName(layer, "MC - Distance (px)");
                removeEffectByName(layer, "MC - Overshoot");
                removeEffectByName(layer, "MC - Blur");
                if (getLayerType(layer) === "text") {
                    try { layer.property("ADBE Text Properties").property("ADBE Text Document").expression = ""; } catch (ec4) {}
                }
                modified.push(layer.name);
                continue;
            }

            // Preserve resting position/opacity values before clearing old keyframes
            var restPos = pos.valueAtTime(Math.min(layer.outPoint, layer.inPoint + (layer.outPoint - layer.inPoint) * 0.5), false);
            var restScl = scl.valueAtTime(Math.min(layer.outPoint, layer.inPoint + (layer.outPoint - layer.inPoint) * 0.5), false);

            clearKeysAndExpr(pos);
            clearKeysAndExpr(scl);
            clearKeysAndExpr(opa);
            pos.setValue(restPos);
            scl.setValue(restScl);
            opa.setValue(100);
            removeEffectByName(layer, "MC - Blur");

            upsertSlider(layer, "MC - In Duration (s)", inDur);
            upsertSlider(layer, "MC - Out Duration (s)", outDur);
            upsertSlider(layer, "MC - Distance (px)", distance);
            upsertSlider(layer, "MC - Overshoot", overshoot);

            if (preset === "smooth-glide") {
                pos.expression = EXPR_GLIDE_POS;
                opa.expression = EXPR_FADE_IN_OUT;
            } else if (preset === "whip-slide") {
                pos.expression = EXPR_WHIP_POS;
                opa.expression = EXPR_FADE_IN_OUT;
                layer.motionBlur = true;
                comp.motionBlur = true;
            } else if (preset === "overshoot-pop") {
                scl.expression = EXPR_OVERSHOOT_SCALE;
                opa.expression = EXPR_FADE_IN_OUT;
            } else if (preset === "elastic-scale") {
                scl.expression = EXPR_ELASTIC_SCALE;
                opa.expression = EXPR_FADE_IN_OUT;
            } else if (preset === "blur-fade") {
                pos.expression = EXPR_GLIDE_POS;
                opa.expression = EXPR_FADE_IN_OUT;
                var blurFx = layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
                blurFx.name = "MC - Blur";
                blurFx.property("ADBE Gaussian Blur 2-0001").expression = EXPR_BLUR;
            } else if (preset === "tracking-expand") {
                opa.expression = EXPR_FADE_IN_OUT;
                scl.expression = [
                    "var dIn = Math.max(0.01, effect('MC - In Duration (s)')('Slider'));",
                    "var m = easeOut(time - inPoint, 0, dIn, 0.94, 1.0);",
                    "[value[0] * m, value[1] * m];"
                ].join("\n");
            } else if (preset === "typewriter") {
                opa.expression = EXPR_FADE_IN_OUT;
                if (getLayerType(layer) === "text") {
                    layer.property("ADBE Text Properties").property("ADBE Text Document").expression = EXPR_TYPEWRITER;
                }
            } else {
                throw new Error("Unknown motion-composer preset: " + preset);
            }

            modified.push(layer.name);
        }

        writeResult({
            success: true,
            compName: comp.name,
            preset: preset,
            modifiedCount: modified.length,
            layers: modified
        });
    } catch (e) {
        try {
            writeResult({ error: e.toString(), line: e.line, fileName: e.fileName });
        } catch (e2) {
            writeError(e.toString(), "line:" + e.line);
        }
    } finally {
        app.endUndoGroup();
    }
})();
