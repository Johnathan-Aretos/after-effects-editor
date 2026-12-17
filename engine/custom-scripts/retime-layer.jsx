#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Retime Layer Source");
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var layerName = args.layerName;
        var srcIn = args.srcIn;
        var srcOut = args.srcOut;
        if (!layerName || srcIn === undefined || srcOut === undefined) {
            writeResult({ error: "Provide layerName, srcIn, and srcOut" });
            return;
        }

        var layer = comp.layer(layerName);
        if (!layer) {
            writeResult({ error: "Layer not found: " + layerName + " in " + comp.name });
            return;
        }

        var compStart = layer.inPoint;
        var compEnd = layer.outPoint;
        var compDur = compEnd - compStart;
        var stretch = (compDur / (srcOut - srcIn)) * 100.0;
        if (stretch < 5) stretch = 5;
        if (stretch > 400) stretch = 400;

        layer.stretch = stretch;
        layer.startTime = compStart - (srcIn * (stretch / 100.0));
        layer.inPoint = compStart;
        layer.outPoint = compEnd;

        writeResult({
            success: true,
            compName: comp.name,
            layerName: layer.name,
            srcIn: srcIn,
            srcOut: srcOut,
            inPoint: Math.round(layer.inPoint * 100) / 100,
            outPoint: Math.round(layer.outPoint * 100) / 100,
            speedX: Math.round((100.0 / stretch) * 100) / 100
        });
    } catch (e) {
        try { writeResult({ error: e.toString(), line: e.line }); }
        catch (e2) { writeError(e.toString(), "line:" + e.line); }
    } finally {
        app.endUndoGroup();
    }
})();
