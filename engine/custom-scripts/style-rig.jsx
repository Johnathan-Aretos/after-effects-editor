#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Style Rig");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var rigName = "STYLE_CONTROLLER";
        var palette = args.palette || {};
        var motion = args.motion || {};
        var dryRun = args.dryRun === true;

        var existing = null;
        for (var i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name === rigName) {
                existing = comp.layer(i);
                break;
            }
        }

        var colorKeys = [
            ["Color - Background", palette.background || "#0F1117"],
            ["Color - Surface", palette.surface || "#1C212E"],
            ["Color - Primary", palette.primary || "#FFFFFF"],
            ["Color - Accent", palette.accent || "#4F8CFF"],
            ["Color - Text", palette.text || "#FFFFFF"],
            ["Color - Text Muted", palette.textMuted || "#94A3B8"]
        ];

        var sliderKeys = [
            ["Enter Duration (s)", motion.enterDuration !== undefined ? motion.enterDuration : 0.4],
            ["Exit Duration (s)", motion.exitDuration !== undefined ? motion.exitDuration : 0.3],
            ["Stagger (frames)", motion.staggerFrames !== undefined ? motion.staggerFrames : 3],
            ["Offset Y (px)", motion.offsetY !== undefined ? motion.offsetY : 50]
        ];

        if (dryRun) {
            writeResult({
                success: true,
                dryRun: true,
                compName: comp.name,
                action: existing ? "update" : "create",
                layerName: rigName,
                styleId: args.styleId || "custom",
                colorControls: colorKeys.length,
                sliderControls: sliderKeys.length
            });
            return;
        }

        var rig = existing;
        if (!rig) {
            rig = comp.layers.addNull();
            rig.name = rigName;
            rig.guideLayer = true;
            rig.label = 11; // Orange controller label
            rig.moveToBeginning();
        }
        rig.comment = "Style Pack: " + (args.styleId || "custom") + " (" + (args.styleName || "") + ")";

        var fxGroup = rig.property("ADBE Effect Parade");

        function upsertEffect(matchName, displayName, propMatchName, val) {
            var fx = fxGroup.property(displayName);
            if (!fx) {
                fx = fxGroup.addProperty(matchName);
                fx.name = displayName;
            }
            fx.property(propMatchName).setValue(val);
        }

        for (var c = 0; c < colorKeys.length; c++) {
            upsertEffect("ADBE Color Control", colorKeys[c][0], "ADBE Color Control-0001", hexToRGB(colorKeys[c][1]));
        }
        for (var s = 0; s < sliderKeys.length; s++) {
            upsertEffect("ADBE Slider Control", sliderKeys[s][0], "ADBE Slider Control-0001", sliderKeys[s][1]);
        }

        writeResult({
            success: true,
            compName: comp.name,
            action: existing ? "updated" : "created",
            layerName: rig.name,
            layerIndex: rig.index,
            styleId: args.styleId || "custom",
            controls: colorKeys.length + sliderKeys.length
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
