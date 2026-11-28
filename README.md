# Diazepam metabolism · Pharmacology Atlas

[Open the interactive atlas](https://killdozing.github.io/diazepam-metabolism-3d/)

Explore six clinically annotated reactions in an interactive Three.js map. The complete pathway opens immediately. Select a compound to trace its precursors and products, play the three-step guide, compare elimination half-lives, or work through three questions with explanations.

## Run it offline

1. Open the live atlas and choose **Download HTML**.
2. Save **diazepam-metabolism-offline.html** and open it in a browser with JavaScript enabled. You can disconnect before opening it for the first time.

The single file includes the 3D engine, both fonts, the clinical data, and the full interface. The bibliography is readable offline. Its links open external publications when a connection is available.

For a copy from the repository, download the raw **index.html** from GitHub and open it. It contains the same application. To serve the repository locally with Python 3, run:

```sh
python3 -m http.server 8000
```

Open **http://localhost:8000/** in your browser.

## Explore the atlas

- **Pathway explorer.** Drag the background to rotate. Select a sphere or its label to trace directly connected reactions. The compound selector and the expandable reaction list also work with a keyboard. On a phone, selecting a compound takes you to its details.
- **Guided steps.** Choose oxidation, oxazepam formation or conjugation in any order. Play, pause, resume or replay the guide. Select **Overview** to restore all routes. The dashed arrow marks the minor route from temazepam. Moving particles appear only during playback and respect reduced-motion preferences.
- **Map controls.** Use the zoom and reset controls. With the map background focused, the arrow keys rotate, + and − zoom, and Home restores the view. A 2D map is available at any time and opens automatically when WebGL is unavailable.
- **Study tools.** The compound detail panel separates formation from subsequent metabolism and excretion. The comparison table preserves each label’s study context. Each knowledge check explains its answer and links to its source. Progress lasts for the current page session.

## Metabolic pathways

| Precursor | Product | Transformation | Enzyme annotation |
| --- | --- | --- | --- |
| Diazepam | Nordiazepam (nordazepam; N-desmethyldiazepam) | N-demethylation | CYP2C19 and CYP3A4 |
| Diazepam | Temazepam | 3-hydroxylation | CYP3A4 |
| Nordiazepam | Oxazepam | 3-hydroxylation | CYP3A4, with other CYP contributions reported in vitro |
| Temazepam | Oxazepam | N-demethylation; minor route relative to direct conjugation | CYP3A4, with other CYP contributions reported in vitro |
| Temazepam | Temazepam glucuronide | Glucuronidation; predominant route | UGTs |
| Oxazepam | Oxazepam glucuronide | Glucuronidation | UGTs |

The glucuronides are inactive and undergo urinary excretion. The four unconjugated compounds shown are pharmacologically active. There is no direct diazepam → oxazepam edge in this schematic. The two oxazepam precursors represent alternative routes, not two molecules combining.

The [2023 FDA Valium label][fda] explicitly describes the two initial transformations and both downstream routes to oxazepam. [Current Valium labeling][valium] retains the CYP-dependent oxidation, conjugation, excretion and terminal half-life information. The CYP3A4 annotations on the downstream steps are supported by [human enzyme studies][cyp]; they are not claims of exclusive CYP3A4 activity.

### Formation versus elimination

UGTs conjugate temazepam and oxazepam; they do **not** form those compounds from their upstream precursors. Panels distinguish incoming formation reactions from outgoing metabolism and excretion.

The UGT details are qualified as in vitro findings, rather than an exhaustive list or an in vivo contribution estimate:

- [Oxazepam][oxa-ugt]: UGT2B15 conjugates the S-enantiomer; UGT2B7 and UGT1A9 conjugate the R-enantiomer.
- [Temazepam][tema-ugt]: UGT2B7/UGT1A9 and UGT1A6/UGT2B15 are implicated for R- and S-temazepam, respectively; exact in vivo shares are not established.

Temazepam's direct conjugation route is essential context. Its [product label][temazepam] describes predominantly the temazepam O-conjugate, with a minor N-desmethyl conjugate, and reports no active metabolites in the cited ADME study. The diagram retains the minor temazepam → oxazepam pathway from diazepam labeling without implying substantial circulating oxazepam after temazepam administration.

## Half-life values and interpretation

| Compound | Displayed elimination half-life | Source and context |
| --- | --- | --- |
| Diazepam | Up to 48 hours | Valium labeling; terminal elimination phase. Age, hepatic disease and interactions can prolong elimination beyond this value. |
| Nordiazepam | Up to 100 hours | Valium labeling; terminal elimination of the active metabolite. |
| Temazepam | 3.5–18.4 hours; mean 8.8 hours | Temazepam labeling; terminal half-life after temazepam administration; study population and method affect estimates. |
| Oxazepam | 5.7–10.9 hours; mean approximately 8.2 hours | Oxazepam labeling; single-dose study in 12 volunteers. This study range is not a universal clinical range. |

The glucuronides have no half-life assigned in this teaching model. Half-life describes plasma elimination, not duration of sedation. Values after directly administering temazepam or oxazepam do not predict their full concentration–time course when formed from diazepam. Patient factors and continued formation from longer-lived precursors matter.

Animation timing, node size, spacing, opacity and particle speed are illustrative and do not encode concentrations, branching fractions or reaction rates. The guide highlights successive transformations for teaching. The pathways can operate concurrently in vivo. Spheres represent compounds, not molecular structures or one molecule splitting into several products.

## Development

Use Node.js 18 or newer. The published and offline versions are the same committed file, **index.html**. Source files live in **src/**. The builder embeds the reviewed JSON, styles, scripts, licensed fonts and Three.js r128. Run these commands from the repository root after editing:

```sh
npm ci
npm run build
npm test
node scripts/build.mjs --check
```

The package lock pins all build inputs. Commit the rebuilt **index.html** alongside its source. The GitHub Pages site serves this file directly.

For browser regression checks, install Playwright in your development environment, install its Chromium browser with `npx playwright install chromium`, then run `node tests/browser-smoke.cjs`. Use `PLAYWRIGHT_MODULE` or `BROWSER_EXECUTABLE` to select an existing installation. The suite exercises the real download, a cold offline opening, navigation, playback, mobile layout, and fallback with WebGL disabled.

Pharmacology and label-reported half-lives reviewed November 27, 2026. Clinical pathways and compound-specific sources are maintained together in **src/pharmacology.json**.

## References

1. [FDA Valium prescribing information (2023), Clinical Pharmacology][fda].
2. [Valium prescribing information (2026), §12.3 Pharmacokinetics, DailyMed][valium].
3. [Temazepam prescribing information (updated November 6, 2025), Clinical Pharmacology, DailyMed][temazepam].
4. [Oxazepam prescribing information (updated July 11, 2025), Clinical Pharmacology, DailyMed][oxazepam].
5. [Ono et al. (1996), human CYP studies, *Xenobiotica*, 26:1155–1166][cyp]. DOI: 10.3109/00498259609050260.
6. [Court et al. (2002), oxazepam UGT stereoselectivity, *Drug Metabolism and Disposition*, 30:1257–1265][oxa-ugt]. DOI: 10.1124/dmd.30.11.1257.
7. [Bardhi et al. (2025), temazepam glucuronidation, *Drug Metabolism and Disposition*, 53:100104][tema-ugt]. DOI: 10.1016/j.dmd.2025.100104.

[fda]: https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/013263Orig1s100lbl.pdf
[valium]: https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=260e2041-2bb3-482f-850e-b5d47a7bdbe6
[temazepam]: https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=bbb6e233-dc6b-43a7-8203-d91421d89921
[oxazepam]: https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=67f821fa-5663-4d69-82c9-5ee13a09f324
[cyp]: https://pubmed.ncbi.nlm.nih.gov/8948091/
[oxa-ugt]: https://pubmed.ncbi.nlm.nih.gov/12386133/
[tema-ugt]: https://pubmed.ncbi.nlm.nih.gov/40543327/
