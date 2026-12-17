#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Swap Channel Theme");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var style = args.style || {};
        var palette = style.palette || {};
        var typo = style.typography || {};
        var motion = style.motion || {};
        var captions = style.captions || {};
        var effects = style.effects || {};
        var dryRun = args.dryRun === true;

        var textLayers = [];
        var rigLayer = null;
        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            if (lyr.name === "STYLE_CONTROLLER") {
                rigLayer = lyr;
            } else if (!lyr.locked && getLayerType(lyr) === "text") {
                textLayers.push(lyr);
            }
        }

        if (dryRun) {
            var previewNames = [];
            for (var p = 0; p < textLayers.length; p++) previewNames.push(textLayers[p].name);
            writeResult({
                success: true,
                dryRun: true,
                compName: comp.name,
                targetStyle: style.id || "custom",
                wouldUpdateRig: Boolean(rigLayer),
                wouldUpdateTextLayers: textLayers.length,
                textLayers: previewNames,
                headlineFont: typo.headlineFont,
                bodyFont: typo.bodyFont
            });
            return;
        }

        // 1. Update STYLE_CONTROLLER if present
        if (rigLayer) {
            var rigFx = rigLayer.property("ADBE Effect Parade");
            var colorPairs = [
                ["Color - Background", palette.background],
                ["Color - Surface", palette.surface],
                ["Color - Primary", palette.primary],
                ["Color - Accent", palette.accent],
                ["Color - Text", palette.text],
                ["Color - Text Muted", palette.textMuted]
            ];
            for (var c = 0; c < colorPairs.length; c++) {
                if (colorPairs[c][1]) {
                    var cf = rigFx.property(colorPairs[c][0]);
                    if (cf) cf.property("ADBE Color Control-0001").setValue(hexToRGB(colorPairs[c][1]));
                }
            }
            var sliderPairs = [
                ["Enter Duration (s)", motion.enterDuration],
                ["Exit Duration (s)", motion.exitDuration],
                ["Stagger (frames)", motion.staggerFrames],
                ["Offset Y (px)", motion.offsetY]
            ];
            for (var s = 0; s < sliderPairs.length; s++) {
                if (sliderPairs[s][1] !== undefined) {
                    var sf = rigFx.property(sliderPairs[s][0]);
                    if (sf) sf.property("ADBE Slider Control-0001").setValue(sliderPairs[s][1]);
                }
            }
            rigLayer.comment = "Style Pack: " + (style.id || "custom") + " (" + (style.name || "") + ")";
        }

        // 2. Update every unlocked text layer to match the new channel/style theme
        var updated = [];
        for (var t = 0; t < textLayers.length; t++) {
            var tl = textLayers[t];
            var lname = tl.name.toLowerCase();
            var isHeadline = lname.indexOf("title") !== -1 || lname.indexOf("head") !== -1 || lname.indexOf("hook") !== -1;

            var textProp = tl.property("ADBE Text Properties").property("ADBE Text Document");
            var hadExpr = textProp.expression && textProp.expression.length > 0;
            var savedExpr = textProp.expression;
            if (hadExpr) textProp.expression = "";

            var doc = textProp.value;
            var targetFont = isHeadline ? typo.headlineFont : typo.bodyFont;
            if (targetFont) {
                try { doc.font = targetFont; } catch (eF) {}
            }
            doc.fillColor = hexToRGB(isHeadline ? (palette.primary || "#FFFFFF") : (palette.text || "#FFFFFF"));
            if (typo.tracking !== undefined) {
                doc.tracking = isHeadline ? 0 : typo.tracking;
            }
            if (captions.strokeWidth && captions.strokeWidth > 0 && !isHeadline) {
                doc.applyStroke = true;
                doc.strokeWidth = captions.strokeWidth;
                doc.strokeColor = hexToRGB(captions.strokeColor || "#000000");
                doc.strokeOverFill = false;
            } else {
                doc.applyStroke = false;
            }
            textProp.setValue(doc);
            if (hadExpr) textProp.expression = savedExpr;

            // Update Motion Composer sliders if present on this layer
            var fx = tl.property("ADBE Effect Parade");
            var mcIn = fx.property("MC - In Duration (s)");
            if (mcIn && motion.enterDuration !== undefined) {
                mcIn.property("ADBE Slider Control-0001").setValue(motion.enterDuration);
            }
            var mcOut = fx.property("MC - Out Duration (s)");
            if (mcOut && motion.exitDuration !== undefined) {
                mcOut.property("ADBE Slider Control-0001").setValue(motion.exitDuration);
            }
            var mcDist = fx.property("MC - Distance (px)");
            if (mcDist && motion.offsetY !== undefined) {
                mcDist.property("ADBE Slider Control-0001").setValue(motion.offsetY);
            }

            // Sync subtle glow effect if enabled/disabled in style
            var glowFx = fx.property("Theme - Glow");
            if (effects.subtleGlow) {
                if (!glowFx) {
                    glowFx = fx.addProperty("ADBE Glo2");
                    glowFx.name = "Theme - Glow";
                    try {
                        glowFx.property("ADBE Glo2-0002").setValue(75); // Threshold
                        glowFx.property("ADBE Glo2-0003").setValue(24); // Radius
                        glowFx.property("ADBE Glo2-0004").setValue(0.45); // Intensity
                    } catch (eG) {}
                }
            } else if (glowFx) {
                glowFx.remove();
            }

            updated.push({
                name: tl.name,
                role: isHeadline ? "headline" : "body",
                font: targetFont || "(unchanged)"
            });
        }

        writeResult({
            success: true,
            compName: comp.name,
            appliedStyle: style.id || "custom",
            updatedRig: Boolean(rigLayer),
            updatedTextCount: updated.length,
            textLayers: updated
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
