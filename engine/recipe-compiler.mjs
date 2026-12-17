/**
 * Compiles high-level editing recipes + a resolved Style Pack
 * into concrete AE script invocations (either built-in ae-skills scripts
 * or custom engine-grade JSX builders).
 */

export const RECIPES = [
  {
    id: "style-rig",
    description: "Create or update a STYLE_CONTROLLER null with the Style Pack's color and motion controls.",
    script: "style-rig",
  },
  {
    id: "animate-text",
    description: "Animate all (or targeted) text layers in the active comp using the Style Pack's easing, offset, duration, and stagger.",
    script: "batch-execute",
  },
  {
    id: "lower-third",
    description: "Build a style-driven animated lower-third (accent bar + surface card + title + subtitle).",
    script: "build-lower-third",
  },
  {
    id: "title-card",
    description: "Build a full-frame style-driven title/hook card respecting safe margins, typography, and motion tokens.",
    script: "build-title-card",
  },
  {
    id: "text-pills",
    description: "Attach expression-driven auto-background pills behind text layers using the Style Pack's caption pill tokens.",
    script: "auto-background",
  },
  {
    id: "responsive-reframe",
    description: "Create a reframed nested comp matching the Style Pack's target aspect ratio (e.g. 1080x1920 for short-form).",
    script: "responsive-layout",
  },
  {
    id: "motion-composer",
    description: "Apply an expression-driven, inPoint/outPoint-locked transition preset (smooth-glide, overshoot-pop, elastic-scale, blur-fade, whip-slide, tracking-expand, typewriter, clear) with live Effect Controls sliders.",
    script: "motion-composer",
  },
  {
    id: "swap-theme",
    description: "Instantly swap a comp's fonts, colors, overlay effects, and Motion Composer pacing sliders to a different channel/brand Style Pack in one undo group.",
    script: "swap-theme",
  },
  {
    id: "pro-text",
    description: "Apply MIT AE-Text-Animator per-word/per-character cubic-bezier presets (apple-word-blur, apple-mask-reveal, kinetic-word-pop, editorial-char-glide, spring-bounce) using native AE Text Animators + Expression Selectors.",
    script: "pro-text-animator",
  },
];

export function compileRecipe(recipeId, style, params = {}) {
  const dryRun = params.dryRun === true;

  switch (recipeId) {
    case "style-rig": {
      return {
        script: "style-rig",
        args: {
          styleId: style.id,
          styleName: style.name,
          palette: style.palette,
          motion: style.motion,
          compName: params.compName,
          dryRun,
        },
      };
    }

    case "animate-text": {
      const target = params.target ?? { type: "text" };
      const actions = [
        {
          op: params.mode === "in-out" ? "animate-in-out" : "animate-in",
          duration: params.duration ?? style.motion.enterDuration,
          offsetY: params.offsetY ?? style.motion.offsetY,
          offsetX: params.offsetX ?? style.motion.offsetX,
          ease: params.ease ?? style.motion.defaultEase,
        },
      ];
      const stagger = params.staggerFrames ?? style.motion.staggerFrames;
      if (stagger && stagger !== 0) {
        actions.push({ op: "stagger", frames: stagger });
      }
      return {
        script: "batch-execute",
        args: {
          ...(params.compName ? { compName: params.compName } : {}),
          target,
          actions,
          dryRun,
        },
      };
    }

    case "lower-third": {
      if (!params.title) {
        throw new Error('lower-third recipe requires a "title" parameter.');
      }
      return {
        script: "build-lower-third",
        args: {
          title: style.typography.allCapsHeadlines
            ? String(params.title).toUpperCase()
            : String(params.title),
          subtitle: params.subtitle ? String(params.subtitle) : "",
          startTime: params.startTime,
          duration: params.duration ?? style.pacing.holdSeconds + style.motion.enterDuration + style.motion.exitDuration,
          style: {
            id: style.id,
            palette: style.palette,
            typography: style.typography,
            motion: style.motion,
            format: style.format,
            lowerThird: style.lowerThird,
          },
          dryRun,
        },
      };
    }

    case "title-card": {
      if (!params.headline) {
        throw new Error('title-card recipe requires a "headline" parameter.');
      }
      return {
        script: "build-title-card",
        args: {
          headline: style.typography.allCapsHeadlines
            ? String(params.headline).toUpperCase()
            : String(params.headline),
          subtitle: params.subtitle ? String(params.subtitle) : "",
          includeBackground: params.includeBackground !== false,
          startTime: params.startTime,
          duration: params.duration ?? style.pacing.holdSeconds + style.motion.enterDuration + style.motion.exitDuration,
          style: {
            id: style.id,
            palette: style.palette,
            typography: style.typography,
            motion: style.motion,
            format: style.format,
          },
          dryRun,
        },
      };
    }

    case "text-pills": {
      return {
        script: "auto-background",
        args: {
          padding: params.padding ?? style.captions.pillPadding,
          color: params.color ?? style.captions.pillColor,
          ...(params.layerNames ? { layerNames: params.layerNames } : {}),
          dryRun,
        },
      };
    }

    case "responsive-reframe": {
      return {
        script: "responsive-layout",
        args: {
          width: params.width ?? style.format.width,
          height: params.height ?? style.format.height,
          mode: params.mode ?? "fill",
          dryRun,
        },
      };
    }

    case "motion-composer": {
      const defaultPreset =
        style.motion.defaultPreset ??
        (style.motion.overshoot ? "overshoot-pop" : "smooth-glide");
      return {
        script: "motion-composer",
        args: {
          ...(params.compName ? { compName: params.compName } : {}),
          ...(params.target ? { target: params.target } : {}),
          preset: params.preset ?? defaultPreset,
          inDuration: params.inDuration ?? style.motion.enterDuration,
          outDuration: params.outDuration ?? style.motion.exitDuration,
          distance: params.distance ?? style.motion.offsetY,
          overshoot: params.overshoot ?? (style.motion.overshoot ? 1.12 : 1.0),
          dryRun,
        },
      };
    }

    case "swap-theme": {
      return {
        script: "swap-theme",
        args: {
          ...(params.compName ? { compName: params.compName } : {}),
          style,
          dryRun,
        },
      };
    }

    case "pro-text": {
      const defaultPreset =
        style.motion.overshoot ? "kinetic-word-pop" : "apple-word-blur";
      return {
        script: "pro-text-animator",
        args: {
          ...(params.compName ? { compName: params.compName } : {}),
          ...(params.target ? { target: params.target } : {}),
          preset: params.preset ?? defaultPreset,
          ...(params.overrides ? { overrides: params.overrides } : {}),
          dryRun,
        },
      };
    }

    default:
      throw new Error(
        `Unknown recipe "${recipeId}". Available recipes: ${RECIPES.map((r) => r.id).join(", ")}`
      );
  }
}
