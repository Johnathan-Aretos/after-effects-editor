#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Update Text Layout");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var updates = args.updates || [];
        var modified = [];

        for (var i = 0; i < updates.length; i++) {
            var u = updates[i];
            var layer = comp.layer(u.name);
            if (!layer || !(layer instanceof TextLayer)) continue;

            if (u.fontSize !== undefined) {
                var tp = layer.property("ADBE Text Properties").property("ADBE Text Document");
                var doc = tp.value;
                doc.fontSize = u.fontSize;
                tp.setValue(doc);
            }
            if (u.yPct !== undefined) {
                var posProp = layer.property("ADBE Transform Group").property("ADBE Position");
                var cur = posProp.valueAtTime(layer.inPoint + (layer.outPoint - layer.inPoint) * 0.5, false);
                while (posProp.numKeys > 0) posProp.removeKey(posProp.numKeys);
                posProp.setValue([cur[0], Math.round(comp.height * (u.yPct / 100.0))]);
            }
            modified.push(layer.name);
        }

        writeResult({
            success: true,
            compName: comp.name,
            modifiedCount: modified.length,
            layers: modified
        });
    } catch (e) {
        try { writeResult({ error: e.toString(), line: e.line }); }
        catch (e2) { writeError(e.toString(), "line:" + e.line); }
    } finally {
        app.endUndoGroup();
    }
})();
