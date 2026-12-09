# Branding Studio

**A whole brand in one place: identity, packaging, photoreal 3D mockups, a brand book, every social format, and one download with everything.** Live at **https://bghryct.github.io/BrandingStudio/**

A browser-based branding studio. Shape the identity (name, logo, colour, type), design it across a product range (cans, glass bottles, perfume flacons, cosmetic squeeze tubes, folding cartons, pouches, tubes, jar labels, tote bags, apparel, cups, mugs, water bottles, umbrellas, lanyards, notebooks, stationery, posters, roll-up banners, flyers, billboards, shop signs, menus, a van wrap), make every social and digital format, and cut a brand film from the logo, the products in 3D, posts, photos and video. Each product is a parametric dieline with correct panels, folds, glue flaps and bleed. You lay out artwork flat on the dieline with a full vector editor and see it on a three.js model of the product. Export print-ready PDFs with the die on named spot layers, SVG and PNG, stills, and MP4 / WebM / GIF animations.

Branding Studio is a sibling of [Book Design Studio](https://bghryct.github.io/BookDesignStudio/) and shares its typesetting engine, renderer, brushes, lighting rig and PDF writer.

Everything runs client-side, with no server, account or upload. Projects autosave in the browser (IndexedDB) and save as portable `.brand.json` files with images and fonts embedded, so the app is a static site you can host for free on GitHub Pages.

---

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`, which builds the site with Vite and publishes it to GitHub Pages (repository **Settings → Pages → Source: GitHub Actions**). The build uses relative asset paths (`base: './'` in `vite.config.ts`), so the same `dist/` also works on a custom domain or from a sub-folder of any static host.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build in dist/
npm run preview    # serve dist/
```

Node 20+ is recommended (CI uses Node 22).

---

## Workflow

The top bar follows the work: **Create** (Identity, Design, 3D Mockup) · **Present** (Board, Brand book, Social, Film) · **Deliver**. `⌘1`–`⌘8` switch views and `?` lists every shortcut. A first visit opens on a start screen. *Start from your idea* takes a name (or suggests some, from the rest of the brief), what it is, a category and one or two personality words (bold, calm, playful, luxurious, natural, technical, retro, minimal) and presents three brand directions, each a palette with CMYK and spot references, a type pairing, a mark and a wordmark style with a line on why; the chosen one becomes a project with the category's product range designed in it. Or start from one of six finished starter brands, a blank brand or a project file.

- **Identity**: the brand's name and tagline. *Naming* draws name ideas from a short brief (what it is, keywords, category, personality) and sorts them the way a naming studio presents a long list: real words, compounds, blends, words borrowed from another language with what they mean, coined names and descriptive names, each set in the wordmark's type with a line on why it might work and its length in letters and syllables; star names onto a shortlist (saved with the project), search the web for any of them, or try one on the logo and every design with Use. They are ideas, not clearances. *Strategy* says who the brand is for and where it stands: up to four personas (name, age, what they do, something they would say, needs, frustrations, where they meet the brand), a positioning map with the competition (drag the brand and up to six competitors to where they sit, on axes you name), a positioning statement written for you until you write your own, and how the brand's colour reads among the competitors' colours. It starts from archetypes for the brand's category, to replace with real customers and competitors. The logo large on light, brand-colour and reversed grounds in six layouts and twenty marks; colour as large swatches with HEX, RGB, CMYK and spot, a harmony generator (complementary, analogous, triadic, split, monochrome) from the primary, and WCAG contrast for text on every colour; type in three roles with live specimens and ten curated pairings. Every change follows through to every design. *Copy & voice* holds the brand's words (product names, what it is, claim, story, small print, website and contact details) with a live preview; every generated design, social post, the brand book and the email signature use them, and a brand without its own copy gets suggestions written from its name. *Brand pattern* repeats the mark in three colourways and places it behind any design in one click. *Icons* is the brand's icon set: about a hundred line icons (Lucide) in six groups (shop and service, values and claims such as vegan or recyclable, drinks, food, beauty, apparel), suggested from what the brand makes and drawn in its manner: the line weight follows the wordmark, the ends follow the mark, the colours the palette, as line, duotone or badge; any icon goes onto the open design as a vector in one click. *Logo animation* makes a four-second sting from the logo (rise, pop, wipe or focus; on the brand colour, light or dark; landscape, square or portrait) as MP4, WebM or GIF, previewed live; product films in 3D can end on it.
- **Design**: the flat editor on real dielines (below). *Make a range* (Product tab) turns a pack into a range: several flavours (scents for perfume, colourways for apparel, bags and print), each with its own name and colour. The pack's lead colour, with every tint, shade and mix of it (pattern dots, gradients, duotones), becomes each flavour's; a second colour that would vanish against the new one steps aside, type and logos that would lose contrast turn light or dark, the name on the pack is swapped, each gets the next barcode number, and a drink or jar's contents can take the flavour's colour. Typing a flavour (Raspberry, Yuzu, Vanilla, Oud…) suggests its colour, tuned to the brand's tone. The range is previewed flat and as a 3D line-up before it is added.
- **3D Mockup**: photoreal models with one-click looks (clean studio, ice cold, golden hour, dark luxe, spotlight, neon night, sunset, noir, beauty, backlit, gallery, wood, marble, cut-out), fifteen lighting presets with matching reflections, backdrops, refreshments (condensation, ice, a poured drink), animations, stills, path-traced photos and video. Social posts appear on a phone, tablet, laptop or monitor the way each platform shows them; posters hang in a mitred frame; roll-ups stand on their cassette.
- **Board**: logo, palette, type and the whole range on one board (PNG, SVG). *Mood board* sets the brand's atmosphere on a collage: the client's reference images (added or dropped onto it), the colour story in its proportions, the brand pattern and a texture, a colour field, the headline type, the tone words, the claim and the icons; without images, 3D shots and close-ups of the range fill the picture tiles.
- **Brand book**: guidelines a studio would hand a client — cover, contents, brand story (mission, vision, values, voice and tone, editable), strategy (personas, the positioning map, the statement and the colour landscape), logo and its six variations, clear space and minimum sizes, misuse, colour with proportions and WCAG pairings, typefaces and type scale, graphic elements, iconography (the set, its construction grid, looks and sizes), photography direction (light, colour grade, framing and subjects read from the brand's tone and palette, with what to do and avoid, crops and delivery; given the mood board's pictures or 3D shots, the grade and the logo and claim shown on a real picture), illustration direction (one of five styles, bold flat colour, soft organic shapes, fine line, geometric construction or cut paper, read from the tone of voice or chosen; the brand's motifs drawn in it as a scene, a motif library and spot illustrations, with its line, colour, shape and texture, do and don't, three sizes and a post that uses it), applications (flat artwork or 3D mockups), social, stationery and contact. Choose sections and their order; A4, US Letter or 16:9 slides; export a PDF or page PNGs.
- **Social**: every platform's formats grouped by platform, each laid out from the kit in five layout families (statement, product hero, colour block, editorial, call to action) that adapt from stories to leaderboards, and video call backgrounds for Zoom, Teams and Meet in three styles (studio, colour wall, evening) that keep the middle clear for the person on camera; platform safe zones; another layout or a 3D product shot in one click; PNG or JPG at 1× or 2×. *Animate* makes a motion version of any post for stories, reels and video feeds: the set comes first, then pictures, the words line by line and the logo last, in the logo animation's four styles (rise, pop, wipe, focus), 6, 10 or 15 seconds long, holding, looping seamlessly or ending on the logo animation, as MP4, WebM or GIF at the format's own size, previewed live; *Export all* animates every post at once.
- **Film**: cut a brand film for reels, stories, feeds, YouTube or the pitch. *Make a brand film* builds a first cut from what the brand has: the logo sting, the tagline on a title card, up to four products in 3D (each with its own camera move, the first pouring if it's a drink, its name as a caption), mood-board photos, animated posts and the logo again to close. Clips are the logo sting (four motions, three grounds), title cards in the brand's type and colours, 3D product films (turntable, hero orbit, push in, float, pour and each product's own move, lit as in the 3D view), social posts animated (a post of another shape floats over a soft blur of itself), photos with a slow camera move (push in, pull out, pan) and the client's own footage (trimmed, muted, filling the frame or fitted over a blur). Each clip comes in by a cut, fade, slide, zoom or a wipe in the brand colour and can carry a caption in the brand's type, placed clear of the platforms' own buttons. Music plays under the film, looped if it's short, faded out at the end. A live preview plays the cut; the timeline below reorders by dragging and changes transitions with a click; drop videos, photos or music anywhere to add them. Export at 9:16, 4:5, 1:1 or 16:9 as MP4 (H.264 with AAC sound), WebM (VP9 with Opus) or a silent GIF, rendered frame by frame at 30 fps.
- **Deliver**: one ZIP in numbered folders with a README index: the logo pack (every layout in colour, black, white and on brand colour as SVG and PNG, favicon.ico and app icons, a social avatar, an email signature to copy into Apple Mail, Outlook or Gmail, the logo animation in three frames, the brand's icons as SVG in colour, black and white, PNG and a web sprite, and its illustrations: the scene at 3:2, 4:5 and 16:9 and each motif, as SVG and PNG), colour files (ASE, GPL, CSV, CSS, SCSS, JSON tokens, Tailwind, a swatch sheet, the brand pattern as seamless tiles), the brand book, print-ready PDFs, flat artwork, 3D stills at chosen angles and sizes (also as cut-outs), the brand film and 3D videos (MP4, WebM or GIF, optionally ending on the logo animation), social posts with their motion versions and captions.txt (the words for every post: captions and hashtags, bios, video titles, subject lines, ad headlines within each platform's limits, also one click away on each post in Social), a one-page website (plain HTML and CSS with the brand's own fonts, logos and cut-out 3D shots of the range, previewed on desktop and phone before download, with a newsletter email template in the brand) and the project file. Presets: everything, print, social, web, presentation.

## Products

All geometry is in points internally. Fields accept and display mm, cm, in, pt, pc or px. Every product has its own options panel (Product tab), a spec sheet and printed grounds, and a matching 3D model.

| Family | Template | What is modelled |
|---|---|---|
| Cans | Beverage can | 355 ml standard, 330 ml, 473 ml / 500 ml tall, 250 ml slim, 330 / 355 ml sleek. Body wrap with seam overlap, the printable band between the necks, white base coat or bare aluminium (inks print transparent over metal), gloss / satin / matte varnish, lid colour, condensation droplets. |
| Bottles | Glass bottle | Bordeaux, Burgundy, champagne, longneck, soda, spirits, decanter, gin, oil and apothecary profiles, and for skincare a 30 ml Boston-round serum bottle and a 200 ml lotion bottle, in heavy glass with real wall thickness, deep punts and refracting bases. Front, back and neck labels (the neck label unwraps as a true conical arc). On a label that wraps further than 100° of the bottle, the type keeps to the middle 100° (marked in the spec), so names stay legible in the three-quarter 3D view; grounds and bands still run edge to edge. Label shapes: rectangle, rounded, oval, arch, shield. Label stocks: white, cream, kraft, black, metallic, clear. Glass: flint, amber, green, blue, frosted, black. Optional liquid with colour, fill level and meniscus. Closures: ribbed foil capsule, crimped crown, knurled screw cap, natural cork (optionally with a dripping wax seal), bar-top stopper in wood, metal, crystal or marble, champagne cork with foil hood and wire cage, swing top, a serum dropper (metal collar, ribbed rubber bulb in any colour, glass pipette) and a lotion pump (ribbed collar, actuator with spout, dip tube). |
| Beauty | Perfume bottle | Rectangular, round, faceted, Art Deco stepped, pebble, sphere, column and bevelled square flacons in thick glass over a heavy base, with the fragrance, dip tube, crimped collar and atomizer, and a cube, cylinder, sphere, tall, faceted, bevelled, carved pebble or sculpted cap in gold, silver, black, white, cut crystal, Carrara marble, black onyx, oak, walnut or colour. Decoration as a paper label, a screen print or an etched (frosted) mark. Front and optional back decoration. |
| | Squeeze tube | Cosmetic tube for creams, cleansers and sunscreen, 15 to 200 ml (Ø19 to Ø45 mm). The art is the tube's circumference by its length, front and back side by side, the crimp seal along the top with an eye-mark zone. In 3D the tube is round at the cap and flattens into a ridged crimp seal, the print following the material onto the flat end; on a flip-top with a parting line, a ribbed screw cap or a tall nozzle cap (white, black, silver, gold or any colour); white, milky, paper-based or aluminium-laminate tube in gloss, satin, matte or soft-touch. It stands on its cap or lies on its back, tipped onto the seal, with the design laid along it. |
| Boxes | Tuck boxes | Reverse tuck end (RTE) and straight tuck end (STE) from length × width × depth. Glue flap, dust flaps, tuck flaps with lock shoulders, board caliper allowances. Boards: SBS, kraft, GC1, black, E-flute corrugated. Finishes: matte, gloss, soft-touch, uncoated. The 3D model folds up from the flat net. |
| | Mailer box | Roll-end-front-tuck mailer: double walls, lid with tuck and dust flaps, ears. |
| | Pillow box | Pillow box whose curved creases fold in to close the ends. |
| | Sleeve & tray | A printed sleeve on a sliding tray. |
| Packaging | Paper tube | Body wrap, lid wrap and a top disc, in kraft, white or black. |
| | Cup noodles | Tapered paper or foam cup (the wrap unwraps as an arc) and a peel-off lid with pull tab, in regular, big and mini sizes, printed paper or foil lid, optional shrink film. In 3D the lid peels back to show the noodles. |
| | Stand-up pouch | Front and back with a bottom gusset, zipper line and tear notch, on matte, gloss, kraft, metallised or black film. |
| | Jar label | Wrap label and lid label, with a gold, silver, black, white or wood lid and coloured contents. |
| Bags | Tote bag | Front and back print areas with gusset and handles, in cotton, canvas or jute, in any fabric colour. |
| | Paper carrier bag | SOS retail bag from W × G × H: glue flap, gussets with their centre crease, a turn-in top and folded base flaps, twisted rope or flat tape handles, in kraft, white or black paper. Folds up in 3D. |
| Apparel | T-shirt and hoodie | S–XL, front, back and left-sleeve print areas, fabric colour. Screen print, DTG or embroidery (raised thread relief). |
| | Cap | A six-panel structured cap: an oval crown that fills out between its topstitched seams, embroidered eyelets and a top button, a pre-curved visor with rows of stitching that arches seen from the front, and an arched back opening over a strap with a slide buckle. Front, side and back print areas, crown and visor colours, embroidery or print. |
| Drinkware | Coffee cup | 8, 12 and 16 oz conical wrap (it unwraps as an annular sector), white, kraft or black board, lid, optional sleeve. |
| | Mug | 11 or 15 oz wrap with handle side marked, glaze and inside colour, gloss or matte. |
| | Water bottle | 350, 500 or 750 ml insulated bottle printed all round its straight wall, powder-coated, gloss or brushed steel, with a carry-loop, bamboo or steel cap. |
| Merchandise | Umbrella | A compact, standard or golf umbrella with eight panels cut from their flat pattern: two designs alternating, one design on every panel, or one printed panel among plain ones, on black, navy, white, red or a custom canopy. The designer offers colour blocks with the logo and the mark between, the logo on the fabric with colour panels, or the brand colour with its pattern. In 3D the canopy billows between its ribs over the stretchers and runner, with a ferrule, and a wooden or black crook or a straight handle. |
| | Lanyard | A 15, 20 or 25 mm dye-sublimated strap, 900 mm long, with the logo repeated along it on the brand colour, the light ground or the dark, and an ID-1 badge with the logo under its slot, a name and role, and the website. In 3D it lies in a loop with its crimp, swivel, trigger hook and split ring holding the badge. |
| Stationery | Business card | EU, US, JP and square sizes, landscape or portrait, round corners, standard, thick or duplex board, coloured edge. |
| | Letterhead | A4 or US Letter on white, cotton, cream or kraft; in 3D it carries a typed sample letter (3D only, can be switched off). |
| | Envelope | DL, C5, C4 and US #10 wallet envelopes with a straight, pointed or curved seal flap and an optional left address window. A real die-cut net with side flaps, back flap, side glue, seal gum, folds and bleed, the return address on the flap or the front, and an optional printed inside. In 3D the flap opens over the pocket and the window shows the letter. |
| | Compliments slip | DL (99 × 210 mm) or A6, one or two sided. |
| | Sticker / label | Die-cut circle, square, rounded rectangle or oval at 50 or 75 mm with bleed, on matte or gloss paper, clear vinyl (with a white underprint) or kraft. Shown on its liner and peeled off. |
| | Swing tag | 50 × 90, 40 × 70 or 55 × 85 mm with square, rounded or clipped corners, a 5 mm hole with an optional eyelet, printed both sides on card, kraft or black, with a string in any colour. |
| | Notebook | A5, A6, B5 or pocket hardcover with 96 to 240 pages: a printed, bookcloth or kraft case wrap (back, spine, front, with turn-ins and joints), lined, dotted, squared or blank pages, endpaper colour, an elastic closure and a ribbon marker. In 3D the cover opens onto the first page. |
| | Greeting card | Folded A6 (from A5) or 148 mm square: front, back, inside left and inside right around a scored fold. In 3D one card stands showing the front while another opens its inside spread. |
| Signage | Poster | A3, A2, A1, 50 × 70 cm, 18 × 24 in and 24 × 36 in, portrait or landscape, framed or unframed. |
| | Roll-up banner | 850, 1000 or 1200 × 2000 mm, with the part hidden in the cassette marked. |
| | Flyer | Double-sided A6, A5, A4, DL, US Letter and Half Letter. |
| | Billboard | 48-sheet (6 × 3 m), 96-sheet, US bulletin and 30-sheet roadside boards on a monopole with a catwalk or on legs, with floodlights that can be on; or a 6-sheet street lightbox. |
| | Shop sign | A fascia over a shop window (2.4, 3.6 or 4.8 m) or a hanging blade sign, round or rectangular and printed both sides, on a wrought-iron bracket. Painted or lit, on brick or rendered wall. |
| | Menu | A bifold or flat card at A4, A5, DL or US Letter on white, cotton or kraft stock. The designer fills it with sections, dishes and prices that suit the brand (café, bar, kitchen, spa, shop), its own range as one section, and a feature block in the brand colour. In 3D the bifold opens. |
| | Van wrap | The livery for a small, medium or high-roof panel van on white, silver, graphite or black paint: both sides die-cut in the van's own silhouette (the cab windows cut out, the door gaps and wheel arches marked, and the right side mirrored so both read forwards), the rear doors and the bonnet. The designer offers a sweep of colour behind the cab, a band that rises towards the rear, or the whole van in colour, with the logo, what the brand does, and its website and phone number. In 3D the van has glass, wheels, bumpers, lamps and mirrors. |
| Social | Social & digital | Instagram post, portrait and story/reel, Facebook post and cover, X post and header, LinkedIn post and banner, YouTube thumbnail and channel art, Pinterest pin, link preview (Open Graph), email header, website hero, video call background (Zoom, Teams, Meet; shown in 3D as a meeting on a laptop) and four display-ad sizes, at each platform's exact pixel size, with the platform's own interface areas shaded. Shown on a phone, tablet, laptop or monitor in 3D. A social media kit adds ten formats at once. |

Each dieline carries panels (with a role such as front, back, side, lid or band, a safe area and a reading direction), folds (score, perf, crease), glue zones, dimensions and a 3D net. Elements can be **anchored to a panel**, so they follow it when the product is resized.

## Editor

- A flat artwork editor on the dieline, with cut, fold, bleed, safe-area, glue and panel-name overlays (each toggleable) and every surface of a product on one canvas.
- Item types: text, images, shapes (rectangle, ellipse, polygon, star, triangle, arc, pill, burst, arch), rules, pen paths with Bézier handles and a node editor, linear and radial gradients plus soft mesh gradients, 17 generative patterns (among them the brand mark repeat, a monogram canvas of the brand's own mark, also suggested in the brand book), natural-media brushes and eraser, live logos, EAN-13 / UPC-A barcodes with check digits, nutrition panels, and imported SVG. A nutrition panel is the US FDA *Nutrition Facts* label or the EU / UK nutrition table, set in Inter to the element's width: enter the amounts per serving and it rounds them the regulators' way (calories to 5 or 10, "Less than 1g", EU decimals), works out the % Daily Values, kJ, per 100 g or ml and salt from sodium, and starts from the pack it is placed on (one can, 355 ml, the US label for ounce-sized cans).
- Align and distribute, snapping to panels, folds, safe areas and other items, rulers and guides (`⌘;` show/hide, `⌥⌘;` lock), layers, blend modes, locking, copy and paste across products, undo and redo.
- Typesetting uses the Book Design Studio engine: Knuth–Plass line breaking, hyphenation, optical kerning, OpenType features, variable-font axes, paragraph and character styles, auto-fit to frame, and the brand tokens `{brand}`, `{tagline}` and `{product}`.
- Finishes per item: hot-foil (gold, silver, copper, holographic), spot UV, emboss, blind deboss and white underprint. They appear in 3D and print on their own spot plates.

## Brand kit

- **Logo**: a generated mark (monogram circle and square, hexagon, shield, arch, leaf, waves, sun, sparkle, drop, bolt, diamond, mountain, flower, flame, crown, heart, orbit, spark) with lockup, stacked, wordmark, mark, badge and monogram variants, or your own uploaded SVG or PNG.
- **Palette**: named colours with HEX and CMYK builds and a spot reference. The nearest of about 70 Pantone-style approximations is suggested, and you can choose to print brand colours as spot separations.
- **Typefaces**: headline and body faces from 12 bundled open-licensed families, or your own fonts: OTF, TTF, WOFF, WOFF2 and font collections (.ttc / .otc, every style in them) in any script. Korean, Japanese and Chinese text wraps with proper line-break rules (no line starts with closing punctuation). Characters a typeface lacks (Korean typed in a Latin brand face, say) are set in a loaded font that has them, matched for weight, so they stay vector in the PDF; the Type panel says which. Text frames can also be set vertically (Type › Direction › Vertical), with vertical punctuation, kinsoku and upright short numbers. A font the shaping engine can't read is set by the browser instead, and PDFs print it as a high-resolution image.
- **Apply the kit across the range**: recolour and re-font every product by palette and type role, or redesign every product from the kit.
- **Ink check**: when type, a logo or a rule barely shows on what it's printed on (usually after the fabric, board, film or can finish changed: a black wordmark on a tee switched to black), the Product panel names the items and shows them before and after; *Re-ink* prints them in the brand colour that reads on that ground, as the starter designer would. It compares lightness and hue, so a teal mark on red fabric is left alone; photos, gradients, foils and deliberately faint items are skipped.
- **Starter brands**: Citrus & Co. (sparkling water), Nordhavn (coffee roastery), Maison Lumière (perfume), Verdant (botanicals), Hopline (craft beer) and POP/KOLLEKTIV (streetwear), each with a kit, copy, a look and a product range.
- **Generative designer** (`src/engine/designer.ts`) lays out hero, back-of-pack (story, ingredients, nutrition, barcode, web), side, lid and band panels for any product from the kit and copy (a can's second back zone carries its nutrition panel; a noodle cup's wrap gets preparation steps, the barcode and the nutrition table on either side of the seam, turned square to the rim), in several layouts (circle, band, frame, split, stack). Panels that read upside down on the net are designed upside down.
- **Brand board**: logo, palette with CMYK and spot values, type specimens and the whole range on one sheet, the range as flat artwork or as 3D mockups, exported as PNG or SVG. Beside it, the mood board.
- **Presentation template**: a .pptx for PowerPoint, Keynote and Google Slides with the brand's colours as the theme, its typefaces as the theme fonts, the logo on the slide master, nine layouts (title, contents, section on the brand pattern, two columns, statement, title only, picture with caption, closing, blank) and sample slides, from Templates in the Brand book view or in the Deliver package.
- **Letter template**: a .docx for Word, Pages and Google Docs on the letterhead's paper size: the logo in the first-page header, a lighter header with page numbers after it, the contact details in the footer, the brand's typefaces and colours as Word styles (Normal, Address, Subject, Title, headings) and a sample letter laid out for a windowed DL envelope. From Templates in the Brand book view or in the Deliver package.
- **Invoice template**: an .xlsx for Excel, Numbers and Google Sheets: the logo, "Invoice" in the headline face, your details, a bill-to block and line items whose amounts, subtotal, tax (the rate is typed into its label) and total are formulas, in the brand's colours, set up to print on one page of the letterhead's paper size.

## 3D mockups (`src/three/`)

- Physically based materials: aluminium with a printed or bare-metal wrap (anisotropic grain, a spun anisotropic lid), refractive glass with a punt, a thick base and the drink inside with a meniscus, paper-backed labels; paperboard and kraft with fibre normal maps, cut edges and rounded creases, and gloss, matte, soft-touch and uncoated coatings that look different; pouches with crimped seals, a zipper bead and cut tear notches; fabric with jersey, fleece and canvas weave normal maps and sheen; foil (metalness), spot UV (clearcoat) and emboss / deboss (bump) driven from the artwork's finish masks.
- T-shirt, hoodie and tote are cloth-simulated in Blender (`tools/blender/cloth.py`), with the print areas mapped from the flat pattern. The garments hang on an invisible ghost-mannequin form with a body-deep chest (about 19–20 cm), hollow at the neck, cuffs and hem.
- Studio lighting from HDRIs baked in Blender (`tools/blender/studio_hdri.py` → `public/env`): soft studio, strip lights and daylight (or *Auto*, following the lighting preset), turned with the key light; Neutral, AgX or ACES tone mapping.
- Art is re-rasterised for the view as the camera comes closer (and before every still and video), so type stays sharp in close-ups. The camera cannot be zoomed into a product, and the clip planes hug the shot so nothing fights for depth.
- *Refreshing* for cans, bottles and cups: condensation (droplets of mixed sizes that refract the print and catch the highlights, frost haze, running drips; amount, size, frost, drips), ice cubes on the floor and a bed of crushed ice (Blender-made, `tools/blender/ice.py`), and a glass on set with cola, lager, juice, water or sparkling water and ice.
- Folding cartons are built from the dieline's hinge tree and fold up live (a Fold slider, or the *Fold up* animation).
- Lighting presets (studio, soft box, window, golden hour, dramatic, top-down, overcast, gallery, night) with key, warmth and exposure. *Black & white* turns the view, stills, photos and videos monochrome (the *Noir* look switches it on). Backdrops: studio sweep, solid, gradient, oak table, linen, concrete, paper, marble, felt or transparent. Contact shadows.
- Show one product or the whole range as a line-up, only the products of one kind in order (a flavour range side by side), or one category together. A set of flat things (business cards, letterhead, envelopes, compliments slips, stickers, swing tags, a lanyard, a notebook) is laid out as a flat lay: the largest piece in the middle, the others overlapping its edges at a slight turn, turning as one on the turntable. Things lying flat are exposed for, as a photographer would, so their print keeps the brand's colours under a high key light. Orbit camera, reset, auto-framing for any aspect.
- Animations: turntable, hero orbit, roll in (cans and other cylinders), fold up (cartons), slide open (sleeve), open lid, card flip, sway, float, push in, *Pour* (the can or bottle tilts over the glass: a flowing stream, the level rising with a meniscus, bubbles, a foam head for beer, a splash) and *Fizz* (an idle beside the full glass), with speed, looping and a time scrubber; a Pour slider poses a mid-pour still.
- *Photo (path-traced)*: renders the current shot with [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) under the same HDRI, for real refraction through glass, drinks and ice, real water drops for condensation and soft studio shadows. It accumulates 32 to 1024 samples with progress, time left and Cancel. A guided filter then removes the remaining grain, using the albedo, normals and depth of the same view so print and type stay sharp. The live view stays rasterised. On an Apple M1 at 1600 × 1200 and 128 samples, a single product takes about 1.5 to 3 minutes; a pour or a can on crushed ice takes 5 to 7 minutes.
- Stills up to 4096 px (PNG with alpha on a transparent backdrop). Video renders frame by frame and encodes in the browser: MP4 (H.264 via WebCodecs with a MediaRecorder fallback), WebM (VP9 / VP8, with alpha where supported) and GIF, in landscape 3:2, wide 16:9, portrait 4:5, square or story 9:16.

## Export (`src/export/`)

- **Print PDF**: one page per surface with TrimBox and BleedBox, CMYK (palette builds preserved) or RGB, embedded and subset fonts or outlined text, and vector artwork wherever possible. The die is on Separation spot colours **CutContour**, **Fold** and **Glue**, each on its own optional-content layer. Dimensions, panel names and safe areas go on a non-printing *Info* layer. Foil, spot UV, emboss, deboss and white print on named spot plates, with optional brand-colour spots. Crop and bleed marks, registration, colour bars and a slug line.
- **SVG**: artwork, CutContour and Fold as separately named groups (layers in Illustrator, Affinity and Figma), with live or outlined text. **PNG** at any dpi, on white or transparent.
- **Project**: `.brand.json` with images, uploaded fonts and the film's videos and music embedded. Projects autosave to IndexedDB and restore on reload; opening a file or starting a new brand is undoable. Damaged or older projects are repaired when opened. If a project ever stops the app while opening, the next start is in safe mode: the project is downloaded and kept aside (File › Open the project safe mode kept) instead of being reopened. Add `?safe` to the address to force this.

## Architecture

```
src/
  products/   parametric dielines: geom (polygons, offsets, cylinder/cone unwraps), cans, bottles,
              perfume, cartons, packaging, apparel, drinkware, stationery; index = registry + derived paths
  model/      project types, element factory, brand presets, defaults, brand operations (apply kit)
  engine/     fonts + text layout (Knuth–Plass), hyphenation, brushes, generators (patterns, logo,
              barcode, nutrition, rules), the generative designer
  render/     element → display-list primitives (compile), SVG / Canvas backends, product textures,
              brand board
  three/      ProductScene, lighting, backdrop, contact shadow, finishing (composite PBR maps),
              material builders, animation timeline, one model module per product family
  export/     PDF (pdf-lib + fontkit, spot separations, OCG layers), SVG / PNG, video (WebCodecs, GIF)
  store/      zustand + immer store, undo history, IndexedDB autosave
  ui/         React UI: top bar, toolbar, canvas editor, panels, 3D viewer, brand board, dialogs
```

The same display list renders the SVG editor, the Canvas textures for 3D and PNG, and the PDF, so all three agree.

Stack: Vite 6, React 18, TypeScript (strict), Tailwind CSS v4, zustand + immer, three.js, three-gpu-pathtracer, pdf-lib + @pdf-lib/fontkit, mp4-muxer, webm-muxer, gifenc and lucide-react.

## Keyboard

| Key | Action |
|---|---|
| `V` `A` `T` `R` `E` `L` `P` | Select, node, text, rectangle, ellipse, line, pen |
| `B` `X` `I` `K` `G` `O` | Brush, eraser, image, pattern, gradient, logo |
| `H` / hold `Space`, `Z` | Hand, zoom |
| `[` `]` | Brush size |
| `⌘Z` / `⇧⌘Z` | Undo / redo |
| `⌘C` `⌘V` `⌘D` | Copy, paste, duplicate |
| `⌘]` `⌘[` (`⇧` to front/back) | Arrange |
| Arrows (`⇧` ×10) | Nudge |
| `⌘0` `⌘+` `⌘−` | Fit, zoom in, zoom out |
| `⌘;` / `⌥⌘;` | Show / lock guides |

## Fonts

The bundled fonts in `public/fonts` are under the SIL Open Font License 1.1 (licence texts alongside): Inter, Red Hat Display, Oswald, Space Grotesk, Syne, Bungee, Madimi One, Fraunces, EB Garamond, Cinzel, IBM Plex Mono and UnifrakturMaguntia. `scripts/fetch-fonts.sh` re-downloads them from the google/fonts repository (it needs `curl` and `fonttools`).

## Known limitations

- Pantone references are approximations for naming and proofing, not licensed colour data. Confirm spot colours with your printer.
- Dielines are accurate parametric templates for design and proofing. Check them against your converter's die before production.
- The bottle neck label is designed flat, and text on it is not set along the arc.
- Apparel and the tote use one cloth simulation per product (size M), scaled for other sizes and bag dimensions.
- In the live view, liquids, glass and ice use three.js's screen-space transmission. Refraction is approximate, a glass shows what is behind it rather than a second, far wall, and ice on a white set reads more frosted than clear. *Photo* traces them properly.
- *Photo* runs on the GPU in the page. Glass and ice keep a little fine grain at 128 samples. Micro-relief normal maps (knit, weave, paper tooth) are left out of photos, because the tracer samples textures without mipmaps. three-gpu-pathtracer's WebGL renderer is pinned at 0.0.24: newer releases need three.js r185 and move to WebGPU.

## Licence

Apache License 2.0, see [LICENSE](LICENSE). Bundled fonts keep their own OFL licences.
