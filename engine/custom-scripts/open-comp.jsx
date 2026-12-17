#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    try {
        var args = readArgs();
        var name = args.compName;
        if (!name) {
            writeResult({ error: "Provide compName" });
            return;
        }
        var comp = getCompByName(name);
        if (!comp) {
            writeResult({ error: "Composition not found: " + name });
            return;
        }
        comp.openInViewer();
        writeResult({
            success: true,
            compName: comp.name,
            compId: comp.id,
            duration: comp.duration,
            numLayers: comp.numLayers
        });
    } catch (e) {
        writeResult({ error: e.toString(), line: e.line });
    }
})();
