#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Build Lower-Third");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var title = args.title || "Speaker Name";
        var subtitle = args.subtitle || "";
        var style = args.style || {};
        var palette = style.palette || {};
        var typo = style.typography || {};
        var motion = style.motion || {};
        var format = style.format || {};
        var lt = style.lowerThird || {};

        var startTime = args.startTime !== undefined ? args.startTime : comp.time;
        var enterDur = motion.enterDuration !== undefined ? motion.enterDuration : 0.45;
        var exitDur = motion.exitDuration !== undefined ? motion.exitDuration : 0.3;
        var totalDur = args.duration !== undefined ? args.duration : (enterDur + exitDur + 2.5);
        var outTime = Math.min(comp.duration, startTime + totalDur);

        if (args.dryRun === true) {
            writeResult({
                success: true,
                dryRun: true,
                compName: comp.name,
                recipe: "lower-third",
                styleId: style.id || "custom",
                title: title,
                subtitle: subtitle,
                startTime: startTime,
                outTime: outTime,
                wouldCreateLayers: subtitle ? 5 : 4
            });
            return;
        }

        var safePct = (format.safeMarginPct !== undefined ? format.safeMarginPct : 8) / 100.0;
        var marginX = Math.round(comp.width * safePct);
        var marginY = Math.round(comp.height * safePct);
        var padX = lt.paddingX !== undefined ? lt.paddingX : 28;
        var padY = lt.paddingY !== undefined ? lt.paddingY : 16;
        var accentW = lt.accentBarWidth !== undefined ? lt.accentBarWidth : 6;
        var radius = lt.cornerRadius !== undefined ? lt.cornerRadius : 10;
        var surfOpacity = lt.surfaceOpacity !== undefined ? lt.surfaceOpacity : 90;

        var titleSize = Math.round((typo.subtitleSize || 38) * 1.15);
        var subSize = Math.round((typo.subtitleSize || 38) * 0.72);
        var boxW = Math.min(comp.width - marginX * 2, Math.max(380, Math.round(Math.max(title.length * titleSize * 0.62, subtitle.length * subSize * 0.58) + padX * 2 + accentW + 18)));
        var boxH = Math.round(titleSize + (subtitle ? subSize + 14 : 0) + padY * 2);

        var anchorMode = lt.anchor || "bottom-left";
        var baseX = marginX;
        var baseY = comp.height - marginY - boxH;
        if (anchorMode === "bottom-center") {
            baseX = Math.round((comp.width - boxW) / 2);
        } else if (anchorMode === "top-left") {
            baseY = marginY;
        }

        // Controller null
        var ctrl = comp.layers.addNull();
        ctrl.name = "LT_CTRL_" + title.substring(0, 16);
        ctrl.inPoint = startTime;
        ctrl.outPoint = outTime;
        ctrl.property("ADBE Transform Group").property("ADBE Position").setValue([baseX, baseY]);

        // Surface card
        var bg = comp.layers.addShape();
        bg.name = "LT_BG";
        bg.inPoint = startTime;
        bg.outPoint = outTime;
        var bgGroup = bg.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        bgGroup.name = "Card";
        var bgRect = bgGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
        bgRect.property("ADBE Vector Rect Size").setValue([boxW, boxH]);
        bgRect.property("ADBE Vector Rect Position").setValue([boxW / 2, boxH / 2]);
        bgRect.property("ADBE Vector Rect Roundness").setValue(radius);
        var bgFill = bgGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
        bgFill.property("ADBE Vector Fill Color").setValue(hexToRGB(palette.surface || "#1C212E"));
        bg.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
        bg.property("ADBE Transform Group").property("ADBE Opacity").setValue(surfOpacity);
        bg.parent = ctrl;

        // Accent bar
        var bar = comp.layers.addShape();
        bar.name = "LT_Accent";
        bar.inPoint = startTime;
        bar.outPoint = outTime;
        var barGroup = bar.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        barGroup.name = "AccentBar";
        var barRect = barGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
        barRect.property("ADBE Vector Rect Size").setValue([accentW, boxH]);
        barRect.property("ADBE Vector Rect Position").setValue([accentW / 2, boxH / 2]);
        barRect.property("ADBE Vector Rect Roundness").setValue(Math.min(radius, accentW / 2));
        var barFill = barGroup.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
        barFill.property("ADBE Vector Fill Color").setValue(hexToRGB(palette.accent || "#4F8CFF"));
        bar.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
        bar.parent = ctrl;

        // Title text
        var titleLayer = comp.layers.addText(title);
        titleLayer.name = "LT_Title";
        titleLayer.inPoint = startTime;
        titleLayer.outPoint = outTime;
        var titleProp = titleLayer.property("ADBE Text Properties").property("ADBE Text Document");
        var titleDoc = titleProp.value;
        titleDoc.fontSize = titleSize;
        titleDoc.fillColor = hexToRGB(palette.text || "#FFFFFF");
        if (typo.headlineFont) {
            try { titleDoc.font = typo.headlineFont; } catch (ef) {}
        }
        titleDoc.justification = ParagraphJustification.LEFT_JUSTIFY;
        titleProp.setValue(titleDoc);
        titleLayer.property("ADBE Transform Group").property("ADBE Position").setValue([accentW + padX, padY + titleSize * 0.85]);
        titleLayer.parent = ctrl;

        var createdNames = [ctrl.name, bg.name, bar.name, titleLayer.name];

        if (subtitle) {
            var subLayer = comp.layers.addText(subtitle);
            subLayer.name = "LT_Subtitle";
            subLayer.inPoint = startTime;
            subLayer.outPoint = outTime;
            var subProp = subLayer.property("ADBE Text Properties").property("ADBE Text Document");
            var subDoc = subProp.value;
            subDoc.fontSize = subSize;
            subDoc.fillColor = hexToRGB(palette.textMuted || "#94A3B8");
            if (typo.bodyFont) {
                try { subDoc.font = typo.bodyFont; } catch (ef2) {}
            }
            subDoc.justification = ParagraphJustification.LEFT_JUSTIFY;
            subProp.setValue(subDoc);
            subLayer.property("ADBE Transform Group").property("ADBE Position").setValue([accentW + padX, padY + titleSize + subSize * 0.95]);
            subLayer.parent = ctrl;
            createdNames.push(subLayer.name);
        }

        // Animate controller in & out
        var offsetY = motion.offsetY !== undefined ? motion.offsetY : 40;
        var pos = ctrl.property("ADBE Transform Group").property("ADBE Position");
        var opa = ctrl.property("ADBE Transform Group").property("ADBE Opacity");

        pos.setValueAtTime(startTime, [baseX, baseY + offsetY]);
        pos.setValueAtTime(startTime + enterDur, [baseX, baseY]);
        if (outTime - exitDur > startTime + enterDur) {
            pos.setValueAtTime(outTime - exitDur, [baseX, baseY]);
            pos.setValueAtTime(outTime, [baseX, baseY + offsetY * 0.5]);
        }

        opa.setValueAtTime(startTime, 0);
        opa.setValueAtTime(startTime + enterDur * 0.7, 100);
        if (outTime - exitDur > startTime + enterDur) {
            opa.setValueAtTime(outTime - exitDur, 100);
            opa.setValueAtTime(outTime, 0);
        }

        var easeIn = new KeyframeEase(0, motion.defaultEase === "snappy" ? 85 : 70);
        var easeOut = new KeyframeEase(0, 33);
        for (var k = 1; k <= pos.numKeys; k++) {
            pos.setTemporalEaseAtKey(k, [easeIn], [easeOut]);
        }
        for (var ok = 1; ok <= opa.numKeys; ok++) {
            opa.setTemporalEaseAtKey(ok, [easeIn], [easeOut]);
        }

        if (motion.motionBlur) {
            bg.motionBlur = true;
            bar.motionBlur = true;
            titleLayer.motionBlur = true;
            comp.motionBlur = true;
        }

        writeResult({
            success: true,
            compName: comp.name,
            recipe: "lower-third",
            styleId: style.id || "custom",
            createdLayers: createdNames,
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
