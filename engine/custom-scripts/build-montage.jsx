#include "../ae-skills/scripts/lib/json2.jsx"
#include "../ae-skills/scripts/lib/utils.jsx"

(function () {
    app.beginUndoGroup("AE Editor: Build Montage");
    try {
        var args = readArgs();
        var compName = args.compName || "AI Montage Edit";
        var width = args.width || 1080;
        var height = args.height || 1920;
        var fps = args.fps || 29.97;
        var duration = args.duration || 44.4;
        var clips = args.clips || [];
        var titles = args.titles || [];
        var style = args.style || {};
        var palette = style.palette || {};
        var typo = style.typography || {};
        var motion = style.motion || {};

        if (args.dryRun === true) {
            writeResult({
                success: true,
                dryRun: true,
                compName: compName,
                width: width,
                height: height,
                fps: fps,
                duration: duration,
                clipCount: clips.length,
                titleCount: titles.length,
                hasAudio: Boolean(args.audioPath)
            });
            return;
        }

        // Reuse or create footage bin folder
        var binName = args.mediaFolder || "01_Footage";
        var bin = null;
        for (var fi = 1; fi <= app.project.numItems; fi++) {
            var it = app.project.item(fi);
            if (it instanceof FolderItem && it.name === binName) {
                bin = it;
                break;
            }
        }
        if (!bin) {
            bin = app.project.items.addFolder(binName);
        }

        // Cache imported footage by file path
        var footageCache = {};
        function getOrImportFootage(filePath) {
            if (footageCache[filePath]) return footageCache[filePath];
            var targetFile = new File(filePath);
            if (!targetFile.exists) {
                throw new Error("Media file not found: " + filePath);
            }
            // Check if already imported in project
            for (var pi = 1; pi <= app.project.numItems; pi++) {
                var item = app.project.item(pi);
                if (item instanceof FootageItem && item.file && item.file.fsName === targetFile.fsName) {
                    footageCache[filePath] = item;
                    return item;
                }
            }
            var io = new ImportOptions(targetFile);
            var imported = app.project.importFile(io);
            imported.parentFolder = bin;
            footageCache[filePath] = imported;
            return imported;
        }

        // Create comp
        var comp = app.project.items.addComp(compName, width, height, 1.0, duration, fps);
        comp.bgColor = hexToRGB(palette.background || "#181412");
        comp.openInViewer();

        // 1. Add clips (in reverse so clip 1 sits cleanly in timeline order or bottom-to-top)
        var placedClips = [];
        for (var c = 0; c < clips.length; c++) {
            var spec = clips[c];
            var footage = getOrImportFootage(spec.file);
            var layer = comp.layers.add(footage);
            layer.name = spec.name || ("Clip_" + (c + 1));

            var srcIn = spec.srcIn !== undefined ? spec.srcIn : 0;
            var srcOut = spec.srcOut !== undefined ? spec.srcOut : footage.duration;
            if (srcOut > footage.duration) srcOut = footage.duration;
            if (srcOut <= srcIn + 0.05) srcOut = Math.min(footage.duration, srcIn + 1.0);

            var compStart = spec.compStart !== undefined ? spec.compStart : 0;
            var compDur = spec.compDuration !== undefined ? spec.compDuration : (srcOut - srcIn);

            var stretch = (compDur / (srcOut - srcIn)) * 100.0;
            if (stretch < 5) stretch = 5;
            if (stretch > 400) stretch = 400;

            layer.stretch = stretch;
            layer.startTime = compStart - (srcIn * (stretch / 100.0));
            layer.inPoint = compStart;
            layer.outPoint = Math.min(duration, compStart + compDur);

            if (spec.mute !== false && layer.hasAudio) {
                layer.audioEnabled = false;
            } else if (layer.hasAudio && spec.audioLevelDb !== undefined) {
                try {
                    var clipAudio = layer.property("ADBE Audio Group").property("ADBE Audio Levels");
                    clipAudio.setValue([spec.audioLevelDb, spec.audioLevelDb]);
                } catch (eCA) {}
            }

            // Fill comp cleanly
            var baseScale = Math.max(width / layer.width, height / layer.height) * 100.0;
            var extraScale = spec.scaleMultiplier !== undefined ? spec.scaleMultiplier : 1.0;
            baseScale = baseScale * extraScale;

            var xf = layer.property("ADBE Transform Group");
            var xOff = spec.xOffset || 0;
            var yOff = spec.yOffset || 0;
            xf.property("ADBE Position").setValue([width / 2 + xOff, height / 2 + yOff]);

            var scaleProp = xf.property("ADBE Scale");
            if (spec.scaleZoom && spec.scaleZoom.length === 2) {
                var s0 = baseScale * (spec.scaleZoom[0] / 100.0);
                var s1 = baseScale * (spec.scaleZoom[1] / 100.0);
                scaleProp.setValueAtTime(compStart, [s0, s0]);
                scaleProp.setValueAtTime(Math.min(duration, compStart + compDur), [s1, s1]);
            } else {
                scaleProp.setValue([baseScale, baseScale]);
            }

            // Optional subtle cross-fade in on first/last clip
            if (spec.fadeIn && spec.fadeIn > 0) {
                var opIn = xf.property("ADBE Opacity");
                opIn.setValueAtTime(compStart, 0);
                opIn.setValueAtTime(compStart + spec.fadeIn, 100);
            }
            if (spec.fadeOut && spec.fadeOut > 0) {
                var opOut = xf.property("ADBE Opacity");
                var endT = Math.min(duration, compStart + compDur);
                opOut.setValueAtTime(Math.max(compStart, endT - spec.fadeOut), 100);
                opOut.setValueAtTime(endT, 0);
            }

            layer.label = (c % 2 === 0) ? 9 : 10; // Alternating timeline clip labels
            placedClips.push({
                name: layer.name,
                inPoint: Math.round(layer.inPoint * 100) / 100,
                outPoint: Math.round(layer.outPoint * 100) / 100,
                speedX: Math.round((100.0 / stretch) * 100) / 100
            });
        }

        // 2. Subtle Color Grade Adjustment Layer
        if (args.colorGrade !== false) {
            var grade = comp.layers.addSolid([1, 1, 1], "Grade_Warm_Fresh", width, height, 1.0, duration);
            grade.adjustmentLayer = true;
            grade.label = 13;
            var fxParade = grade.property("ADBE Effect Parade");
            try {
                var bc = fxParade.addProperty("ADBE Brightness & Contrast 2");
                bc.property("ADBE Brightness & Contrast 2-0001").setValue(5);
                bc.property("ADBE Brightness & Contrast 2-0002").setValue(10);
            } catch (eBC) {}
            try {
                var vib = fxParade.addProperty("ADBE Vibrance");
                vib.property("ADBE Vibrance-0001").setValue(16);
                vib.property("ADBE Vibrance-0002").setValue(5);
            } catch (eVib) {}
        }

        // 2b. Optional ultra-soft feathered contrast scrim behind text zone (zero hard edges)
        if (args.editorialScrim === true) {
            var scrim = comp.layers.addSolid([0.04, 0.03, 0.03], "Scrim_Soft_Contrast", width, height, 1.0, duration);
            scrim.label = 8;
            var scrimMask = scrim.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
            var scrimShape = new Shape();
            var bandTop = Math.round(height * (args.scrimTopPct !== undefined ? args.scrimTopPct : 0.25));
            var bandBot = Math.round(height * (args.scrimBottomPct !== undefined ? args.scrimBottomPct : 0.48));
            scrimShape.vertices = [[-100, bandTop], [width + 100, bandTop], [width + 100, bandBot], [-100, bandBot]];
            scrimShape.closed = true;
            scrimMask.property("ADBE Mask Shape").setValue(scrimShape);
            scrimMask.property("ADBE Mask Feather").setValue([0, 220]);
            scrim.property("ADBE Transform Group").property("ADBE Opacity").setValue(args.scrimOpacity !== undefined ? args.scrimOpacity : 22);
        }

        // 3. Titles & Ingredient Labels
        var placedTitles = [];
        var easeIn = new KeyframeEase(0, 75);
        var easeOut = new KeyframeEase(0, 33);

        for (var t = 0; t < titles.length; t++) {
            var tSpec = titles[t];
            var txt = comp.layers.addText(tSpec.text || "");
            txt.name = tSpec.name || ("Title_" + (t + 1));
            var tStart = tSpec.startTime !== undefined ? tSpec.startTime : 0;
            var tDur = tSpec.duration !== undefined ? tSpec.duration : 2.2;
            var tEnd = Math.min(duration, tStart + tDur);
            txt.inPoint = tStart;
            txt.outPoint = tEnd;
            txt.label = 1;

            var textProp = txt.property("ADBE Text Properties").property("ADBE Text Document");
            var doc = textProp.value;
            var isHeadline = tSpec.role === "headline";
            doc.fontSize = tSpec.fontSize || (isHeadline ? (typo.headlineSize || 66) : (typo.subtitleSize || 46));
            doc.fillColor = hexToRGB(tSpec.color || (isHeadline ? (palette.primary || "#FFFFFF") : (palette.text || "#FFFFFF")));
            var chosenFont = tSpec.font || (isHeadline ? typo.headlineFont : typo.bodyFont);
            if (chosenFont) {
                try { doc.font = chosenFont; } catch (eFont) {}
            }
            if (typo.tracking !== undefined) {
                doc.tracking = isHeadline ? 0 : typo.tracking;
            }
            doc.justification = ParagraphJustification.CENTER_JUSTIFY;
            textProp.setValue(doc);

            var yPct = tSpec.yPct !== undefined ? tSpec.yPct : (isHeadline ? 14 : 74);
            var posX = width / 2;
            var posY = Math.round(height * (yPct / 100.0));
            var tXf = txt.property("ADBE Transform Group");
            var tPos = tXf.property("ADBE Position");
            var tOpa = tXf.property("ADBE Opacity");

            var fIn = tSpec.fadeIn !== undefined ? tSpec.fadeIn : (motion.enterDuration || 0.35);
            var fOut = tSpec.fadeOut !== undefined ? tSpec.fadeOut : (motion.exitDuration || 0.25);
            var drift = tSpec.offsetY !== undefined ? tSpec.offsetY : (motion.offsetY !== undefined ? motion.offsetY : 20);

            tPos.setValueAtTime(tStart, [posX, posY + drift]);
            tPos.setValueAtTime(Math.min(tEnd, tStart + fIn), [posX, posY]);
            for (var pk = 1; pk <= tPos.numKeys; pk++) {
                tPos.setTemporalEaseAtKey(pk, [easeIn], [easeOut]);
            }

            tOpa.setValueAtTime(tStart, 0);
            tOpa.setValueAtTime(Math.min(tEnd, tStart + fIn), 100);
            if (tEnd - fOut > tStart + fIn) {
                tOpa.setValueAtTime(tEnd - fOut, 100);
                tOpa.setValueAtTime(tEnd, 0);
            }
            for (var ok = 1; ok <= tOpa.numKeys; ok++) {
                tOpa.setTemporalEaseAtKey(ok, [easeIn], [easeOut]);
            }

            // Soft drop shadow for clean legibility over warm wood/produce
            try {
                var ds = txt.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
                ds.property("ADBE Drop Shadow-0002").setValue(130); // Opacity (0-255)
                ds.property("ADBE Drop Shadow-0003").setValue(135); // Direction
                ds.property("ADBE Drop Shadow-0004").setValue(4);   // Distance
                ds.property("ADBE Drop Shadow-0005").setValue(14);  // Softness
            } catch (eDS) {}

            if (motion.motionBlur) {
                txt.motionBlur = true;
            }

            placedTitles.push({
                name: txt.name,
                text: tSpec.text,
                inPoint: Math.round(tStart * 100) / 100,
                outPoint: Math.round(tEnd * 100) / 100
            });
        }

        // 4. Audio track
        var audioAdded = false;
        if (args.audioPath) {
            var audioItem = getOrImportFootage(args.audioPath);
            var audioLayer = comp.layers.add(audioItem);
            audioLayer.name = "Music_Track";
            audioLayer.startTime = 0;
            audioLayer.inPoint = 0;
            audioLayer.outPoint = Math.min(duration, audioItem.duration);
            audioLayer.moveToEnd();
            audioLayer.label = 7;
            // Smooth audio bed level + fade-out at end
            try {
                var baseDb = args.musicLevelDb !== undefined ? args.musicLevelDb : 0;
                var fadeSec = args.audioFadeOutSeconds !== undefined ? args.audioFadeOutSeconds : 1.2;
                var levels = audioLayer.property("ADBE Audio Group").property("ADBE Audio Levels");
                levels.setValueAtTime(0, [baseDb, baseDb]);
                levels.setValueAtTime(Math.max(0, duration - fadeSec), [baseDb, baseDb]);
                levels.setValueAtTime(duration, [-42, -42]);
            } catch (eAud) {}
            audioAdded = true;
        }

        if (motion.motionBlur) {
            comp.motionBlur = true;
        }

        writeResult({
            success: true,
            compName: comp.name,
            compId: comp.id,
            width: comp.width,
            height: comp.height,
            fps: comp.frameRate,
            duration: comp.duration,
            clipCount: placedClips.length,
            titleCount: placedTitles.length,
            audioAdded: audioAdded,
            clips: placedClips,
            titles: placedTitles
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
