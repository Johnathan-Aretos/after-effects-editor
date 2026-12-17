# Motion Typography Playbook (`after-effects-editor`)

A production reference for **font selection, Bold+Italic pairings, pixel sizing, mobile safe zones, and contrast rules** across vertical short-form (`1080×1920`) and widescreen (`1920×1080`) edits in After Effects & Premiere Pro.

Machine-readable companion for AI agents & linters: [`styles/typography-catalog.json`](../styles/typography-catalog.json).

---

## 1. The 3-Tier Font Stack (Free → Adobe CC → Paid Boutique)

### Tier 1 — 100% Free & Commercial-Safe (SIL OFL / Fontshare)
Legally bulletproof for monetized YouTube, client ads, and commercial Reels.

| Font Family | Source / Install | Best Weights in AE | Ideal Genres & Role |
| --- | --- | --- | --- |
| **Montserrat** | Google Fonts (`brew install --cask font-montserrat`) | `Montserrat-Bold`, `Montserrat-MediumItalic`, `Montserrat-Black` | **#1 all-around short-form workhorse.** Pairs `Bold` + `MediumItalic` cleanly for wellness/recipe lockups; `Black` survives heavy TikTok/Shorts compression. |
| **Asta Sans** | Google Fonts (`brew install --cask font-asta-sans`) | `AstaSans-Medium`, `AstaSans-SemiBold`, `AstaSans-Bold` | Crisp, warm-modern humanist sans — feels calmer and more editorial than generic geometric sans. |
| **Plus Jakarta Sans** | Google Fonts (`brew install --cask font-plus-jakarta-sans`) | `PlusJakartaSans-Bold`, `PlusJakartaSans-Italic`, `PlusJakartaSans-Medium` | Modern SaaS, wellness routines, friendly tech UI, clean educational explainers. |
| **Inter** | Google Fonts (`brew install --cask font-inter`) | `Inter-Regular`, `Inter-Medium`, `Inter-Bold` | Apple-adjacent UI precision, tabular numbers, micro-kickers, clean subtitles. |
| **Satoshi** | [Fontshare](https://www.fontshare.com/fonts/satoshi) *(Free commercial)* | `Satoshi-Medium`, `Satoshi-Bold`, `Satoshi-Black` | Boutique-studio neo-grotesque feel at \$0 — scales effortlessly from mobile captions to huge title cards. |
| **Clash Display** | [Fontshare](https://www.fontshare.com/fonts/clash-display) *(Free commercial)* | `ClashDisplay-Semibold`, `ClashDisplay-Bold` | High-fashion / avant-garde hero hooks, music videos, punchy brand openers. |
| **Outfit** | Google Fonts (`brew install --cask font-outfit`) | `Outfit-Medium`, `Outfit-SemiBold`, `Outfit-Bold` | Airy, minimalist geometric sans for slow-living, lifestyle, and wellness. |
| **Poppins** | Google Fonts (`brew install --cask font-poppins`) | `Poppins-SemiBold`, `Poppins-Bold`, `Poppins-MediumItalic` | Friendly, sturdy round geometry — stays legible over busy kitchen/food footage. |
| **DM Sans** | Google Fonts (`brew install --cask font-dm-sans`) | `DMSans-Regular`, `DMSans-Medium`, `DMSans-Bold` | Clean, low-ego minimalist labels & recipe ingredients. |
| **Bebas Neue** | Google Fonts (`brew install --cask font-bebas-neue`) | `BebasNeue-Regular` | Tall condensed ALL-CAPS impact — fits long words across vertical 9:16 screens without wrapping. |
| **Anton** | Google Fonts (`brew install --cask font-anton`) | `Anton-Regular` | Heavy poster-weight viral hooks & high-retention social cards. |
| **Playfair Display** | Google Fonts (`brew install --cask font-playfair-display`) | `PlayfairDisplay-Bold`, `PlayfairDisplay-Italic` | Luxury, slow-living, editorial hooks (use **large** `64px+` only — thin hairlines compress poorly when small). |
| **Lora** | Google Fonts (`brew install --cask font-lora`) | `Lora-Regular`, `Lora-MediumItalic`, `Lora-Bold` | Contemporary brushed serif for documentaries, video essays, and warm storytelling. |
| **Caveat** | Google Fonts (`brew install --cask font-caveat`) | `Caveat-Bold` | Organic handwritten script accent for recipe hooks and personal notes. |
| **JetBrains Mono** | Google Fonts (`brew install --cask font-jetbrains-mono`) | `JetBrainsMono-Medium` | Tech specs, timestamps, code, data counters, chapter numbers. |

---

### Tier 2 — Adobe Fonts *(Already Included FREE with Creative Cloud!)*
Since After Effects 2026 & Premiere Pro 2026 include **Adobe Fonts**, you can activate these in 1 click inside the Creative Cloud app at **\$0 extra cost**:

| Font Family | Why Motion Studios Love It | Best Use |
| --- | --- | --- |
| **Proxima Nova** | The broadcast/social industry standard for clean readability — sits right between Futura and Akzidenz. | Wellness/recipe lockups (`Bold` + `Medium Italic`), lower-thirds, high-trust captions. |
| **Neue Haas Grotesk** | The authentic restoration of Helvetica — sharper, warmer, and way more refined than system Helvetica. | Apple-clean craft reels, minimalist tech, documentary titles. |
| **Futura PT** | Razor-sharp geometric precision (`Medium`, `Demi`, `Heavy`). | Sleek cooking/product videos, bold modern hooks, luxury minimalism. |
| **Acumin Pro** | Massive 90-style superfamily (Condensed → Wide, Thin → Ultra Black) for complex editorial hierarchy. | Multi-channel brand systems where one family covers every layout. |
| **FreightDisp Pro** | Gorgeous editorial display serif with expressive italics (`FreightDispProMedium-Italic`). | Cinematic wellness, luxury food, high-end YouTube essays. |
| **Brandon Grotesque** | Warm, slightly rounded geometric sans with unmistakable human charm. | Lifestyle brands, friendly product explainers, boutique hospitality. |
| **IvyPresto Display** | High-fashion luxury editorial serif (similar vibe to Pangram Pangram Editorial New). | Luxury hooks, fashion/aesthetic Reels, pairing *Italic* serif + clean sans. |

---

### Tier 3 — Paid Boutique Foundries *(When You Want a Signature Channel Identity)*
Worth buying a single-desktop license (\$30–\$150/cut or family pack) when you want a channel to look unmistakably *unlike* Canva/CapCut templates:

| Font Family | Foundry | Approx. Cost | Signature Look |
| --- | --- | --- | --- |
| **PP Neue Montreal** | [Pangram Pangram](https://pangrampangram.com) | Free personal trial / ~\$30+ commercial cut | **The #1 modern motion design workhorse.** Tight, crisp, human neo-grotesque — works on 80% of projects. |
| **PP Editorial New** | [Pangram Pangram](https://pangrampangram.com) | Free personal trial / ~\$30+ commercial cut | Sweeping editorial serif with iconic italics — incredible paired with `PP Neue Montreal`. |
| **Monument Grotesk** / **ABC Diatype** | [Dinamo](https://abcdinamo.com) | Paid commercial license | Precision Swiss rigor with subtle modern character — elite title sequences & tech brands. |
| **Founders Grotesk** / **Domaine Display** | [Klim Type Foundry](https://klim.co.nz) | Paid commercial license | Museum-grade craft; `Domaine Display` serif + clean sans screams luxury editorial. |
| **Circular** | [Lineto](https://lineto.com) | Paid commercial license | Iconic warm geometric sans (Spotify/Airbnb era) — ultra-approachable, premium brand feel. |
| **GT America** | [Grilli Type](https://www.grillitype.com) | Paid commercial license | Bridges American Gothic + Swiss Grotesque; effortless across Condensed, Standard, and Extended widths. |

---

## 2. Proven Typography Pairings & Lockup Recipes

Never use more than **2 fonts (or 2 contrasting weights of 1 family)** per video.

| Style / Channel Vibe | Line 1 (Primary) | Line 2 (Secondary) | Color & Protection | Recommended AE Text Preset |
| --- | --- | --- | --- | --- |
| **Wellness / Recipe Pro** *(Ref: `@JuicingTutorials`)* | `Montserrat-Bold` (Title Case / ALL-CAPS hook) | `Montserrat-MediumItalic` (lowercase, ~80% size) | Pure `#FFFFFF` + soft dark drop shadow only (no pills/strokes) | `apple-word-blur` (hook/outro) + `apple-mask-reveal` (ingredients) |
| **Apple Clean ASMR / Educational** | `AstaSans-Medium` or `Neue Haas Grotesk` | `Inter-Regular` (small tracked kicker `24px` + clean insight `44px`) | `#F5F5F7` + muted `#D2D2D7` + subtle soft drop shadow | `apple-word-blur` / `apple-mask-reveal` |
| **Luxury Food / Slow Living** | `PlayfairDisplay-Italic` or `FreightDisp Pro Italic` | `PlusJakartaSans-Medium` or `Proxima Nova` | Warm off-white `#FAF6F0` + soft shadow (optional subtle 15% dark gradient scrim) | `editorial-char-glide` / `apple-word-blur` |
| **Viral High-Retention Reels** | `Montserrat-Black` or `Anton-Regular` (ALL-CAPS) | `AstaSans-Bold` or `Montserrat-Bold` (`#FFE047` accent) | `#FFFFFF` + `#FFE047` accent + crisp shadow or subtle 4–6px dark stroke | `kinetic-word-pop` / `overshoot-pop` |
| **SaaS / Tech Product Launch** | `PlusJakartaSans-Bold` or `PP Neue Montreal` | `Inter-Medium` + `JetBrainsMono-Medium` (data/specs) | `#F8FAFC` + brand accent + clean glass pill (`bgEnable: true`) | `apple-mask-reveal` / `smooth-glide` |
| **YouTube Documentary / Essay** | `Lora-Bold` or `PlayfairDisplay-Bold` | `Inter-Regular` | `#F4EFE6` warm paper white + gentle shadow | `editorial-char-glide` |

---

## 3. Exact Sizing & Safe Zones (`1080×1920` Vertical 9:16)

Mobile viewers watch on a ~6-inch screen in bright environments while scrolling fast. **Sizing and placement matter more than the font itself.**

### Universal Cross-Platform Safe Box (TikTok + Instagram Reels + YouTube Shorts)
Keep all essential text strictly inside this box on a `1080×1920` canvas:
- **Safe Width:** `840px – 880px` (`x: 90px` to `930px` — leaves **150px clear on the right** for Like/Comment/Share buttons!)
- **Top Clearance:** Keep below **`250px – 350px`** (`yPct >= 14%`, ideal top hooks at `15%–20%` or eye-level `35%–40%`)
- **Bottom Clearance:** Keep above **`1340px – 1440px`** (`yPct <= 70%–75%` — clears Shorts title, progress bar, Reels captions, and TikTok descriptions!)
- **Eye-Level Focal Sweet Spot (Wellness / Recipe Lockups):** **`yPct: 35% – 41%`** (sits directly above the cutting board/subject action and clears *every* platform UI element on earth!)

### Mobile-Tested Font Size Scale (`1080×1920`)

| Text Role | Recommended Size (`px`) | Absolute Minimum (`px`) | Max Words / Line | Vertical Stack Gap (`yPct`) |
| --- | --- | --- | --- | --- |
| **Hero Hook (Bold / ALL-CAPS)** | **62 – 84 px** | 54 px | 3 – 5 words | `~4.4%` (`85px`) between lines |
| **Ingredient / Section Title (Bold)** | **56 – 64 px** | 48 px | 2 – 4 words | `~4.4%` (`84px`) to italic sub |
| **Benefit / Educational Subtitle (Italic/Medium)** | **44 – 52 px** | 38 px | 4 – 7 words | Single line preferred (max 2) |
| **Outro CTA (Stacked Bold)** | **54 – 64 px** | 48 px | 2 – 4 words | `~4.4%` (`84px`) between lines |
| **Micro-Kicker (`01 BEETROOT`)** | **26 – 32 px** | 24 px | 2 – 3 words | `~3.4%` (`65px`) to main line |
| **Burned-In Running Captions** | **42 – 54 px** | 36 px | 3 – 5 words | 1 – 2 lines max |

### Widescreen (`1920×1080` 16:9 YouTube / SaaS) Scale
- **Hero Title Cards:** `76 – 110 px`
- **Chapter Headings / Lower-Third Titles:** `44 – 58 px`
- **Lower-Third Subtitles / Callouts:** `30 – 38 px`
- **Safe Margin:** `7% – 8%` (`135px` sides, `85px` top/bottom)

---

## 4. Legibility, Compression & Pacing Rules

1. **No Thin Weights Over Video:** Avoid `Thin` (100), `ExtraLight` (200), or `Light` (300) over moving footage — TikTok/Reels/Shorts H.264/VP9 compression shreds 1px strokes. Stay at **Regular (400)** minimum for large text and **Medium (500) – Black (900)** for overlays.
2. **Protect White Text with ONE Clean Technique:**
   - *Editorial / Wellness / Apple:* Soft drop shadow only (`Opacity 130–165`, `Distance 4–6`, `Softness 14–22`). Never combine heavy strokes + pills + glow.
   - *Bright / Busy Footage:* Add a subtle, feather-soft 15–25% dark gradient scrim behind the text zone rather than slapping an ugly opaque black box on top.
   - *High-Retention Viral:* Either a crisp dark stroke (`4–6px`) + drop shadow OR an auto-sizing frosted glass pill (`bgEnable: true` in `AE-Text-Animator`).
3. **Reading Speed Budget:** Viewers read ~3–4 words per second comfortably while watching visual action. Hold a 6-word educational line for **at least `2.5s – 3.5s`** (excluding fade-in/fade-out time).
4. **Animate Per-Word, Not Whole-Block:** Use `pro-text` (`apple-word-blur`, `apple-mask-reveal`, `kinetic-word-pop`, `editorial-char-glide`) so individual words flow smoothly with real cubic-bezier curves instead of sliding the whole text layer like a PowerPoint slide.
