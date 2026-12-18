// Select capabilities based on the creative technique. Every style gets export QA.
const PROFILES = {
  "juice-rhythm": ["rhythm", "motion", "hands", "qc"],
  "recipe-reel-clean": ["motion", "hands", "rhythm", "qc"],
  "apple-asmr-editorial": ["motion", "hands", "rhythm", "qc"],
  "luxury-editorial-serif-sans": ["motion", "scenes", "qc"],
  "wellness-editorial-bold-italic": ["motion", "transcribe", "qc"],
  "viral-craft-hook": ["motion", "hands", "rhythm", "scenes", "qc"],
  "shortform-punchy": ["rhythm", "scenes", "transcribe", "qc"],
  "saas-clean": ["scenes", "transcribe", "qc"],
  "editorial-doc": ["transcribe", "scenes", "qc"],
};

export function analysisGuidance(style) {
  return {
    suggestedModes: style.analysisModes ?? PROFILES[style.id] ?? ["qc"],
    conditionalModes: {
      rhythm: "Use neural beats for music-led edits and onset-only on isolated physical sounds.",
      motion: "Use on footage with motion or action. Compare candidates with raw frames.",
      hands: "Use when hands are central to the story. Occlusion and tools can hide landmarks.",
      scenes: "Use on finished references or edited footage. Similar shots can evade detection.",
      transcribe: "Use when there is speech. Review words and timestamps before captioning.",
      stems: "Use only when independently adjusting instruments helps the sound design. Audition artifacts.",
      otio: "Use when handing off a timeline to another application. Check its retimes and media relink.",
      qc: "Use on final exports. Confirm reported measurements and inspect the picture and audio.",
    },
    playbook: "docs/media-analysis.md",
  };
}
