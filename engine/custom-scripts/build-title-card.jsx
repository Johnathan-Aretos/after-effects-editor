#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Build Title Card");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var headline = args.headline || "TITLE CARD";
        var subtitle = args.subtitle || "";
        var includeBg = args.includeBackground !== false;
        var style = args.style || {};
        var palette = style.palette || {};
        var typo = style.typography || {};
        var motion = style.motion || {};

        var startTime = args.startTime !== undefined ? args.startTime : comp.time;
        var enterDur = motion.enterDuration !== undefined ? motion.enterDuration : 0.5;
        var exitDur = motion.exitDuration !== undefined ? motion.exitDuration : 0.35;
        var totalDur = args.duration !== undefined ? args.duration : (enterDur + exitDur + 2.5);
        var outTime = Math.min(comp.duration, startTime + totalDur);

        if (args.dryRun === true) {
            writeResult({
                success: true,
                dryRun: true,
                compName: comp.name,
                recipe: "title-card",
                styleId: style.id || "custom",
                headline: headline,
                subtitle: subtitle,
                includeBackground: includeBg,
                startTime: startTime,
                outTime: outTime
            });
            return;
        }

        var cx = comp.width / 2;
        var cy = comp.height / 2;
        var created = [];

        if (includeBg) {
            var bgSolid = comp.layers.addSolid(
                hexToRGB(palette.background || "#0F1117"),
                "Title_BG",
                comp.width,
                comp.height,
                comp.pixelAspect,
                outTime - startTime
            );
            bgSolid.startTime = startTime;
            created.push(bgSolid.name);
        }

        // Headline text
        var headLayer = comp.layers.addText(headline);
        headLayer.name = "Title_Headline";
        headLayer.inPoint = startTime;
        headLayer.outPoint = outTime;
        var hProp = headLayer.property("ADBE Text Properties").property("ADBE Text Document");
        var hDoc = hProp.value;
        hDoc.fontSize = typo.headlineSize || 84;
        hDoc.fillColor = hexToRGB(palette.primary || "#FFFFFF");
        if (typo.headlineFont) {
            try { hDoc.font = typo.headlineFont; } catch (ef) {}
        }
        if (typo.tracking !== undefined) {
            hDoc.tracking = typo.tracking;
        }
        hDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
        hProp.setValue(hDoc);
        var headY = subtitle ? cy - 20 : cy + (hDoc.fontSize * 0.25);
        headLayer.property("ADBE Transform Group").property("ADBE Position").setValue([cx, headY]);
        created.push(headLayer.name);

        // Accent rule under headline
        var rule = comp.layers.addShape();
        rule.name = "Title_Accent_Rule";
        rule.inPoint = startTime;
        rule.outPoint = outTime;
        var rGroup = rule.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        var rRect = rGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
        rRect.property("ADBE Vector Rect Size").setValue([Math.round(comp.width * 0.14), 6]);
        rRect.property("ADBE Vector Rect Roundness").setValue(3);
        var rFill = rGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
        rFill.property("ADBE Vector Fill Color").setValue(hexToRGB(palette.accent || "#4F8CFF"));
        rule.property("ADBE Transform Group").property("ADBE Position").setValue([cx, headY + 28]);
        created.push(rule.name);

        var animLayers = [headLayer, rule];

        if (subtitle) {
            var subLayer = comp.layers.addText(subtitle);
            subLayer.name = "Title_Subtitle";
            subLayer.inPoint = startTime;
            subLayer.outPoint = outTime;
            var sProp = subLayer.property("ADBE Text Properties").property("ADBE Text Document");
            var sDoc = sProp.value;
            sDoc.fontSize = typo.subtitleSize || 36;
            sDoc.fillColor = hexToRGB(palette.textMuted || "#94A3B8");
            if (typo.bodyFont) {
                try { sDoc.font = typo.bodyFont; } catch (ef2) {}
            }
            sDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
            sProp.setValue(sDoc);
            subLayer.property("ADBE Transform Group").property("ADBE Position").setValue([cx, headY + 38 + sDoc.fontSize * 1.1]);
            created.push(subLayer.name);
            animLayers.push(subLayer);
        }

        // Staggered entrance animation
        var offsetY = motion.offsetY !== undefined ? motion.offsetY : 50;
        var staggerSec = framesToSeconds(motion.staggerFrames !== undefined ? motion.staggerFrames : 3, comp);
        var easeIn = new KeyframeEase(0, motion.defaultEase === "snappy" ? 85 : 70);
        var easeOut = new KeyframeEase(0, 33);

        for (var i = 0; i < animLayers.length; i++) {
            var lyr = animLayers[i];
            var t0 = startTime + i * staggerSec;
            var t1 = Math.min(outTime, t0 + enterDur);
            var pos = lyr.property("ADBE Transform Group").property("ADBE Position");
            var opa = lyr.property("ADBE Transform Group").property("ADBE Opacity");
            var rest = pos.value;

            pos.setValueAtTime(t0, [rest[0], rest[1] + offsetY]);
            pos.setValueAtTime(t1, rest);
            opa.setValueAtTime(t0, 0);
            opa.setValueAtTime(t1, 100);

            if (outTime - exitDur > t1) {
                opa.setValueAtTime(outTime - exitDur, 100);
                opa.setValueAtTime(outTime, 0);
            }

            for (var pk = 1; pk <= pos.numKeys; pk++) {
                pos.setTemporalEaseAtKey(pk, [easeIn], [easeOut]);
            }
            for (var ok = 1; ok <= opa.numKeys; ok++) {
                opa.setTemporalEaseAtKey(ok, [easeIn], [easeOut]);
            }
            if (motion.motionBlur) {
                lyr.motionBlur = true;
            }
        }
        if (motion.motionBlur) comp.motionBlur = true;

        writeResult({
            success: true,
            compName: comp.name,
            recipe: "title-card",
            styleId: style.id || "custom",
            createdLayers: created,
            startTime: startTime,
            outTime: outTime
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
