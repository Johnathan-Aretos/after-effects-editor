#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    try {
        var args = readArgs();
        var comp = args.compName ? getCompByName(args.compName) : getActiveComp();
        if (!comp) return;

        var notes = [];

        function getActiveLayersAt(t) {
            var active = [];
            for (var i = 1; i <= comp.numLayers; i++) {
                var l = comp.layer(i);
                if (!l.enabled) continue;
                if (t >= l.inPoint - 0.001 && t <= l.outPoint + 0.001) {
                    var info = {
                        index: l.index,
                        name: l.name,
                        type: getLayerType(l),
                        inPoint: Math.round(l.inPoint * 100) / 100,
                        outPoint: Math.round(l.outPoint * 100) / 100
                    };
                    if (info.type === "footage" && l.source && l.source.file) {
                        var stretchFactor = (l.stretch || 100) / 100.0;
                        var srcAtT = (t - l.startTime) / stretchFactor;
                        info.file = l.source.file.fsName;
                        info.sourceTimeAtMarker = Math.round(srcAtT * 100) / 100;
                        info.speedX = Math.round((1.0 / stretchFactor) * 100) / 100;
                    }
                    active.push(info);
                }
            }
            return active;
        }

        // 1. Read Composition Markers (pressed via * or Layer > Markers > Add Marker with no layer selected)
        var compMarkers = comp.markerProperty;
        if (compMarkers && compMarkers.numKeys > 0) {
            for (var k = 1; k <= compMarkers.numKeys; k++) {
                var t = compMarkers.keyTime(k);
                var mv = compMarkers.keyValue(k);
                notes.push({
                    scope: "comp",
                    time: Math.round(t * 100) / 100,
                    duration: Math.round((mv.duration || 0) * 100) / 100,
                    comment: mv.comment || "(empty marker)",
                    activeLayers: getActiveLayersAt(t)
                });
            }
        }

        // 2. Read Layer Markers (when user puts a marker directly on a specific clip or text layer)
        for (var li = 1; li <= comp.numLayers; li++) {
            var layer = comp.layer(li);
            var lm = layer.property("ADBE Marker");
            if (lm && lm.numKeys > 0) {
                for (var lk = 1; lk <= lm.numKeys; lk++) {
                    var lt = lm.keyTime(lk);
                    var lmv = lm.keyValue(lk);
                    notes.push({
                        scope: "layer",
                        layerName: layer.name,
                        layerIndex: layer.index,
                        time: Math.round(lt * 100) / 100,
                        duration: Math.round((lmv.duration || 0) * 100) / 100,
                        comment: lmv.comment || "(empty marker)",
                        activeLayers: getActiveLayersAt(lt)
                    });
                }
            }
        }

        // Sort notes chronologically
        bubbleSort(notes, function (a, b) { return a.time - b.time; });

        writeResult({
            success: true,
            compName: comp.name,
            duration: Math.round(comp.duration * 100) / 100,
            noteCount: notes.length,
            notes: notes
        });
    } catch (e) {
        writeResult({ error: e.toString(), line: e.line });
    }
})();
