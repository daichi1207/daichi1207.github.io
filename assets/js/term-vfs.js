/* ==========================================================================
   Virtual Filesystem (VFS) & Symbol Index for daichiyashima@tty0
   Dynamically hydrates from Jekyll-generated #site-data JSON.
   ========================================================================== */

(function () {
  "use strict";

  const HOME = "/home/daichiyashima";
  const STORAGE_KEY = "daichi_term_vfs_overlay_v1";

  function loadSiteData() {
    const el = document.getElementById("site-data");
    if (!el) return { basePath: "", siteUrl: "", author: {}, publications: [] };
    try {
      return JSON.parse(el.textContent);
    } catch (e) {
      console.error("Failed to parse #site-data", e);
      return { basePath: "", siteUrl: "", author: {}, publications: [] };
    }
  }

  function wrapText(text, width) {
    if (!text) return "";
    const paragraphs = String(text).replace(/\r\n/g, "\n").split(/\n\n+/);
    return paragraphs
      .map((para) => {
        const words = para.replace(/\s+/g, " ").trim().split(" ");
        const lines = [];
        let cur = "";
        for (const w of words) {
          if (!cur) {
            cur = w;
          } else if (cur.length + 1 + w.length <= width) {
            cur += " " + w;
          } else {
            lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
        return lines.join("\n");
      })
      .join("\n\n");
  }

  function shortCodeName(pub) {
    const title = pub.title || "";
    const colonIdx = title.indexOf(":");
    if (colonIdx > 0 && colonIdx <= 24) {
      return title.slice(0, colonIdx).trim();
    }
    if (pub.slug === "yashimaRAL25") return "RelaX-Former";
    return pub.slug;
  }

  function buildDefaultFiles(data, options) {
    const opts = options || {};
    const a = data.author || {};
    const base = data.basePath || "";
    const pubs = Array.isArray(data.publications) ? data.publications : [];
    const selectedPubs = pubs.filter((p) => p.selected);

    const files = {};
    const dirs = new Set([
      "/",
      "/home",
      HOME,
      HOME + "/papers",
      HOME + "/lab",
      HOME + "/.config",
      HOME + "/.config/nvim",
      HOME + "/.secrets",
    ]);

    const symbols = Object.create(null);
    const paperMeta = Object.create(null);

    // Register core path symbols for smart `gd`
    const registerSym = (key, target) => {
      if (!key) return;
      symbols[key.toLowerCase()] = target;
    };

    registerSym("readme", { type: "file", path: HOME + "/README.md" });
    registerSym("about", { type: "file", path: HOME + "/about.md" });
    registerSym("bio", { type: "file", path: HOME + "/about.md" });
    registerSym("news", { type: "file", path: HOME + "/news.log" });
    registerSym("cv", { type: "file", path: HOME + "/cv.md" });
    registerSym("resume", { type: "file", path: HOME + "/cv.md" });
    registerSym("links", { type: "file", path: HOME + "/links.toml" });
    registerSym("contact", { type: "file", path: HOME + "/links.toml" });
    registerSym("papers", { type: "file", path: HOME + "/papers/INDEX.md" });
    registerSym("publications", { type: "file", path: HOME + "/papers/INDEX.md" });
    registerSym("domestic", { type: "file", path: HOME + "/papers/domestic.md" });
    registerSym("research", { type: "file", path: HOME + "/lab/research.md" });
    registerSym("experience", { type: "file", path: HOME + "/lab/experience.md" });
    registerSym("talks", { type: "file", path: HOME + "/lab/talks.md" });
    registerSym("media", { type: "file", path: HOME + "/lab/media.md" });
    registerSym("press", { type: "file", path: HOME + "/lab/media.md" });
    registerSym("fellowships", { type: "file", path: HOME + "/cv.md", line: 45 });
    registerSym("service", { type: "file", path: HOME + "/cv.md", line: 53 });
    registerSym("init.lua", { type: "file", path: HOME + "/.config/nvim/init.lua" });
    registerSym("zshrc", { type: "file", path: HOME + "/.zshrc" });
    registerSym("konami", { type: "file", path: HOME + "/.secrets/konami.txt" });

    registerSym("home", { type: "route", url: base + "/" });
    registerSym("site", { type: "route", url: base + "/" });
    registerSym("cv.pdf", { type: "url", url: base + "/files/cv.pdf" });
    registerSym("github", { type: "url", url: "https://github.com/" + (a.github || "daichi1207") });
    registerSym("twitter", { type: "url", url: "https://twitter.com/" + (a.twitter || "naisekizero") });
    registerSym("scholar", { type: "url", url: a.googlescholar || "https://scholar.google.com" });
    registerSym("orcid", { type: "url", url: a.orcid || "https://orcid.org" });
    registerSym("email", { type: "url", url: "mailto:" + (a.email || "ydaichi1207@keio.jp") });

    // Featured lines for README
    const featuredLines = selectedPubs.map((p) => {
      const code = shortCodeName(p);
      return `  - [${p.venue}] ${code} :: papers/${p.slug}.md`;
    });

    files[HOME + "/README.md"] = [
      `# Daichi Yashima`,
      ``,
      `Ph.D. Student in Computer Science, Keio University`,
      `Visiting Researcher, Carnegie Mellon University`,
      ``,
      `## Files`,
      ``,
      `  about.md`,
      `  papers/INDEX.md`,
      `  news.log`,
      `  cv.md`,
      `  lab/research.md`,
      `  lab/experience.md`,
      `  lab/talks.md`,
      `  lab/media.md`,
      `  links.toml`,
      ``,
      ...(featuredLines.length
        ? [`## Selected Publications`, ``, ...featuredLines, ``]
        : []),
      `## Links`,
      ``,
      `  - Site     :: ${base || ""}/`,
      `  - CV       :: ${base || ""}/files/cv.pdf`,
      `  - Scholar  :: ${a.googlescholar || ""}`,
      `  - GitHub   :: https://github.com/${a.github || "daichi1207"}`,
      ``,
    ].join("\n");

    const aboutBodyLines =
      Array.isArray(opts.aboutParagraphs) && opts.aboutParagraphs.length
        ? opts.aboutParagraphs.flatMap((p) => [wrapText(p, 76), ``])
        : [
            `I am a Ph.D. student in Computer Science at Keio University, advised by`,
            `Prof. Komei Sugiura (https://komeisugiura.jp/index_en.html).`,
            `I am supported by the JSPS Research Fellowship for Young Scientists (DC1).`,
            `I started my Ph.D. in April 2026 after completing the Master's program in`,
            `one year. I am currently a Visiting Researcher at Carnegie Mellon University,`,
            `hosted by Prof. David Held (https://davheld.github.io/).`,
            ``,
            `## Research Focus`,
            ``,
            `My research focuses on robot learning, aiming to develop general-purpose`,
            `policies that can perform complex tasks across diverse real-world`,
            `environments. I am particularly interested in learning transferable`,
            `representations that enable data-efficient generalization in robotic`,
            `manipulation and mobile manipulation.`,
            ``,
          ];

    files[HOME + "/about.md"] = [
      `# About Daichi Yashima`,
      ``,
      ...aboutBodyLines,
      `## See Also`,
      ``,
      `  -> papers/INDEX.md`,
      `  -> lab/research.md`,
      `  -> lab/experience.md`,
      `  -> cv.md`,
      `  -> links.toml`,
      ``,
    ].join("\n");

    files[HOME + "/news.log"] =
      Array.isArray(opts.newsItems) && opts.newsItems.length
        ? [`# ~/news.log`, ``, ...opts.newsItems, ``].join("\n")
        : [
            `# ~/news.log — chronological event stream`,
            ``,
            `[2026-09] ACCEPT  Two papers accepted to ACCV 2026.  -> papers/kobayashiACCV26.md  papers/takagiACCV26.md`,
            `[2026-09] ACCEPT  Two papers accepted to CoRL 2026.  -> papers/yashimaCoRL26.md  papers/senoCoRL26.md`,
            `[2026-08] ORAL    Our paper accepted to EMNLP 2026 (Oral).  -> papers/koyamaEMNLP26.md`,
            `[2026-07] EVENT   Co-organizing LIMIT Workshop at ECCV 2026.  https://eccv2026-limit-workshop.limitlab.xyz/`,
            `[2026-06] ACCEPT  Our paper accepted to IROS 2026.`,
            `[2026-06] ACCEPT  Our paper accepted to INTERSPEECH 2026.  -> papers/suzukiInterspeech26.md`,
            `[2026-04] AWARD   Awarded JSPS Research Fellowship for Young Scientists (DC1).`,
            `[2026-04] CAREER  Started Ph.D. at Keio University (early graduation from Master's by 1 year).`,
            `[2026-03] ACCEPT  Our paper accepted to ICPR 2026.  -> papers/yashimaICPR26.md`,
            `[2026-02] ACCEPT  Papers accepted to CVPR 2026 & CVPR 2026 Findings.  -> papers/yashimaCVPR26.md  papers/amemiyaCVPR26.md`,
            `[2025-03] ACCEPT  Our paper accepted to IEEE RA-L.  -> papers/yashimaRAL25.md`,
            `[2025-02] ACCEPT  Our paper accepted to IEEE RA-L.  -> papers/KatsumataRAL25.md`,
            ``,
          ].join("\n");

    files[HOME + "/cv.md"] = [
      `# Curriculum Vitae — Daichi Yashima`,
      ``,
      `PDF Version: ${base || ""}/files/cv.pdf  (press gd to open PDF)`,
      `Email:       mailto:${a.email || "ydaichi1207@keio.jp"}`,
      ``,
      `## Education`,
      ``,
      `  2026.04 - Present   Ph.D. in Computer Science, Keio University`,
      `                      Advisor: Prof. Komei Sugiura (SMILab)`,
      `  2025.04 - 2026.03   M.S. in Computer Science, Keio University`,
      `                      (Completed in 1 year via early graduation)`,
      ``,
      `## Research Experience`,
      ``,
      `  2026.09 - Current   Carnegie Mellon University — Visiting Researcher`,
      `                      Host: Prof. David Held (https://davheld.github.io/)`,
      `  2025.01 - 2026.03   SMILab, Keio University — Research Assistant`,
      `  2025.12 - 2026.03   AIRoA, Tokyo — Intern Research Scientist`,
      `  2025.01 - 2025.11   HSRTX, Tokyo University — Research Assistant`,
      `  2024.09 - 2026.08   LLM-jp, NII LLMC — Research Assistant`,
      ``,
      `## Industry Experience`,
      ``,
      `  2024.08 - Current   ZenTech, Tokyo — Co-Founder, Lead AI Engineer`,
      `  2022.12 - 2026.07   Wanderlust, Tokyo — Co-Founder, Software Engineer`,
      `  2022.05 - 2024.04   At the future — Co-Founder`,
      `  2022.04 - 2023.10   Cryptoeconomics Lab, Tokyo — Smart Contract Engineer`,
      `  2022.03 - 2022.06   SHINTA VR, Jakarta — Smart Contract Engineer`,
      ``,
      `## Fellowships & Grants`,
      ``,
      `  * JSPS Research Fellowship for Young Scientists (DC1)`,
      `    JPY 220K/month · Apr. 2026 to Mar. 2029`,
      `  * JST BOOST (Broadening Opportunities for Outstanding young`,
      `    researchers and doctoral students in STrategic areas)`,
      ``,
      `## Academic Service`,
      ``,
      `  Workshop Organizer:`,
      `    - LIMIT Workshop @ ECCV 2026  https://eccv2026-limit-workshop.limitlab.xyz/`,
      `  Reviewer:`,
      `    - ARR, ACCV, CoRL, ICRA, NeurIPS`,
      ``,
      `## Related Files  (gd to jump)`,
      ``,
      `  -> papers/INDEX.md`,
      `  -> papers/domestic.md`,
      `  -> lab/talks.md`,
      `  -> lab/media.md`,
      `  -> links.toml`,
      ``,
    ].join("\n");

    files[HOME + "/links.toml"] = [
      `# ~/links.toml — place cursor on any line and press gd (or gx) to open`,
      ``,
      `[profile]`,
      `name        = "${a.name || "Daichi Yashima"}"`,
      `role        = "Ph.D. Student · Keio University"`,
      `fellowship  = "JSPS Research Fellow (DC1)"`,
      `homepage    = "${base || ""}/"`,
      `cv_pdf      = "${base || ""}/files/cv.pdf"`,
      ``,
      `[contact]`,
      `email       = "mailto:${a.email || "ydaichi1207@keio.jp"}"`,
      ``,
      `[academic]`,
      `scholar     = "${a.googlescholar || ""}"`,
      `orcid       = "${a.orcid || ""}"`,
      `advisor     = "https://komeisugiura.jp/index_en.html"`,
      `cmu_host    = "https://davheld.github.io/"`,
      `workshop    = "https://eccv2026-limit-workshop.limitlab.xyz/"`,
      ``,
      `[social]`,
      `github      = "https://github.com/${a.github || "daichi1207"}"`,
      `twitter     = "https://twitter.com/${a.twitter || "naisekizero"}"`,
      ``,
    ].join("\n");

    files[HOME + "/lab/research.md"] = [
      `# Research Agenda`,
      ``,
      `## Core Question`,
      ``,
      `How can robots learn general-purpose policies that transfer reliably across`,
      `unseen objects, instructions, and physical environments without requiring`,
      `massive task-specific data collection?`,
      ``,
      `## Active Directions`,
      ``,
      `  1. Policy Mobilization & Flow-Based Robot Control`,
      `     - MoFlo: Language-Conditioned Flow Matching for Policy Mobilization`,
      `       -> papers/yashimaCoRL26.md`,
      `     - NarrativeFlow / Robot Velocity Fields`,
      `       -> papers/kobayashiACCV26.md  papers/senoCoRL26.md`,
      ``,
      `  2. Efficient Multimodal Video & Embodied Representations`,
      `     - ReMoRa: Compressed motion representations for long-video MLLMs`,
      `       -> papers/yashimaCVPR26.md`,
      `     - ABMamba: Deep State Space Models for linear-complexity video MLLMs`,
      `       -> papers/yashimaICPR26.md`,
      ``,
      `  3. Open-Vocabulary Mobile Manipulation & Multimodal Retrieval`,
      `     - RelaX-Former: Double relaxed contrastive learning for DSRs`,
      `       -> papers/yashimaRAL25.md`,
      `     - NaiLIA: Dense intent & palette query retrieval`,
      `       -> papers/amemiyaCVPR26.md`,
      ``,
      `See all publications in papers/INDEX.md`,
      ``,
    ].join("\n");

    files[HOME + "/lab/experience.md"] = [
      `# Experience Log`,
      ``,
      `## Research`,
      ``,
      `  [Sep 2026 - Current]  Carnegie Mellon University`,
      `                        Visiting Researcher (Host: Prof. David Held)`,
      `                        https://davheld.github.io/`,
      ``,
      `  [Jan 2025 - Mar 2026] SMILab, Keio University`,
      `                        Research Assistant (Advisor: Prof. Komei Sugiura)`,
      `                        https://komeisugiura.jp/index_en.html`,
      ``,
      `  [Dec 2025 - Mar 2026] AIRoA, Tokyo`,
      `                        Intern Research Scientist`,
      ``,
      `  [Jan 2025 - Nov 2025] HSRTX, Tokyo University`,
      `                        Research Assistant`,
      ``,
      `  [Sep 2024 - Aug 2026] LLM-jp, NII LLMC`,
      `                        Research Assistant`,
      ``,
      `## Industry & Startups`,
      ``,
      `  [Aug 2024 - Current]  ZenTech, Tokyo              — Co-Founder, Lead AI Engineer`,
      `  [Dec 2022 - Jul 2026] Wanderlust, Tokyo           — Co-Founder, Software Engineer`,
      `  [May 2022 - Apr 2024] At the future               — Co-Founder`,
      `  [Apr 2022 - Oct 2023] Cryptoeconomics Lab, Tokyo  — Smart Contract Engineer`,
      `  [Mar 2022 - Jun 2022] SHINTA VR, Jakarta          — Smart Contract Engineer`,
      ``,
    ].join("\n");

    files[HOME + "/lab/talks.md"] = [
      `# Talks & Paper Readings`,
      ``,
      `## Invited Talks`,
      ``,
      `  * 2026-08-08 · MIRU 2026, Nagasaki, Japan`,
      `    "ReMoRa: Multimodal Large Language Model based on Refined Motion`,
      `     Representation for Long-Video Understanding"`,
      `    -> papers/yashimaCVPR26.md`,
      ``,
      `  * 2025-08-22 · CV Study Group #135, AIST, Tsukuba, Japan`,
      `    "Multimodal Large Language Models based on Deep State Space Models`,
      `     for Video Understanding"`,
      `    -> papers/yashimaICPR26.md`,
      ``,
      `## Paper Reading Slides  (press gd on URL to open SpeakerDeck)`,
      ``,
      `  * Mobi-pi: Mobilizing Your Robot Learning Policy`,
      `    https://speakerdeck.com/keio_smilab/mobi-mobilizing-your-robot-learning-policy`,
      ``,
      `  * MemER: Scaling Up Memory for Robot Control via Experience Retrieval`,
      `    https://speakerdeck.com/keio_smilab/journal-club-memer-scaling-up-memory-for-robot-control-via-experience-retrieval`,
      ``,
      `  * FlowAR: Scale-wise Autoregressive Image Generation Meets Flow Matching`,
      `    https://speakerdeck.com/keio_smilab/flowar-scale-wise-autoregressive-image-generation-meets-flow-matching`,
      ``,
      `  * Scalable Diffusion Models with Transformers`,
      `    https://speakerdeck.com/keio_smilab/journal-club-scalable-diffusion-models-with-transformers`,
      ``,
    ].join("\n");

    files[HOME + "/lab/media.md"] = [
      `# Media Coverage`,
      ``,
      `  * 2026-11-10 · Nikkei Robotics (日経Robotics)`,
      `    "画素の動き情報をヒントにロボ行動生成の性能向上、慶大がFlow Matchingの新応用"`,
      `    Featured: Flow as Flow, MoFlo, and NarrativeFlow`,
      `    https://xtech.nikkei.com/atcl/nxt/mag/rob/18/012600001/00200/`,
      `    -> papers/senoCoRL26.md  papers/yashimaCoRL26.md  papers/kobayashiACCV26.md`,
      ``,
    ].join("\n");

    // Generate individual paper files & papers/INDEX.md
    const indexSelected = [];
    const indexByYear = new Map();

    for (const pub of pubs) {
      const slug = pub.slug;
      const path = `${HOME}/papers/${slug}.md`;
      const code = shortCodeName(pub);

      paperMeta[path] = pub;
      registerSym(slug, { type: "file", path });
      registerSym("@" + slug, { type: "file", path });
      registerSym(code, { type: "file", path });

      const linksLines = [];
      if (pub.paperurl) linksLines.push(`  paper:   ${pub.paperurl}`);
      if (pub.projecturl) linksLines.push(`  project: ${pub.projecturl}`);
      if (pub.codeurl) linksLines.push(`  code:    ${pub.codeurl}`);
      if (pub.dataseturl) linksLines.push(`  dataset: ${pub.dataseturl}`);

      const venueLine = pub.venue_info
        ? `${pub.venue} (${pub.venue_info})`
        : pub.venue || "";

      files[path] = [
        `# ${pub.title}`,
        ``,
        `  venue:   ${venueLine}`,
        `  date:    ${pub.date}`,
        `  authors: ${pub.authors}`,
        ...(pub.selected ? [`  status:  ★ Selected Publication`] : []),
        ``,
        `## Links  (move cursor here and press gd to open in browser)`,
        ``,
        ...(linksLines.length ? linksLines : [`  (links coming soon)`]),
        ``,
        `## Abstract`,
        ``,
        wrapText(pub.abstract || pub.excerpt || "", 76),
        ``,
        `## Citation`,
        ``,
        wrapText(pub.citation || "", 76),
        ``,
        `---`,
        `Back to index: papers/INDEX.md  (or press Ctrl-o)`,
        ``,
      ].join("\n");

      const entryLine = `  * [${(pub.venue || "").padEnd(18)}] ${pub.title}`;
      const refLine = `    -> papers/${slug}.md   (${pub.authors})`;
      if (pub.selected) {
        indexSelected.push(entryLine, refLine, ``);
      }
      const yr = pub.year || "Other";
      if (!indexByYear.has(yr)) indexByYear.set(yr, []);
      indexByYear.get(yr).push(entryLine, refLine, ``);
    }

    const indexLines = [
      `# Publications Index`,
      ``,
      `Move cursor onto any paper or \`papers/*.md\` line and press:`,
      `  - \`gd\`  open paper details, abstract, links & citation`,
      `  - \`K\`   quick hover preview of the abstract`,
      `  - \`<C-o>\` jump back to previous location`,
      ``,
      `## Selected Publications`,
      ``,
      ...indexSelected,
      `## All Publications`,
      ``,
    ];

    for (const [yr, lines] of indexByYear.entries()) {
      indexLines.push(`### ${yr}`, ``, ...lines);
    }

    indexLines.push(
      `## Workshops & Domestic Conferences`,
      ``,
      `  -> papers/domestic.md`,
      ``
    );

    files[HOME + "/papers/INDEX.md"] = indexLines.join("\n");

    files[HOME + "/papers/domestic.md"] = [
      `# Workshops & Domestic Conferences`,
      ``,
      `  01. K. Tokura, R. Korekata, D. Yashima, K. Katsumata, K. Amemiya, M. Goko, K. Sugiura`,
      `      "STARE: Scene Text-Aware multimodal Retrieval for Everyday objects"`,
      `      ACCV 2026 MM4SciReal Workshop · https://arxiv.org/abs/2611.06089`,
      `      Project: https://stare-projectpage.pages.dev/`,
      ``,
      `  02. 妹尾幸樹, 八島大地, 髙木裕輔, 戸倉健登, 杉浦孔明 — RSJ 2026, 1D2-01`,
      `      物理速度場と確率速度場の統合による Flow Matching に基づく物体操作`,
      ``,
      `  03. 髙木裕輔, 神原元就, 八島大地, 妹尾幸樹, 戸倉健登, 杉浦孔明 — RSJ 2026, 1D2-02`,
      `      深層状態空間モデルに基づく軽量VLAによる物体操作`,
      ``,
      `  04. 小林菖太, 妹尾幸樹, 八島大地, 杉浦孔明 — RSJ 2026, 3A2-03`,
      `      Flow Matchingおよび変化キャプショニングに基づく物体操作の学習`,
      ``,
      `  05. K. Amemiya, D. Yashima, K. Katsumata, K. Sugiura — MIRU 2026, DS-03`,
      `      Nail Design Image Retrieval with Dense Intent Descriptions and Palette Queries`,
      ``,
      `  06. K. Tokura, M. Goko, K. Amemiya, D. Yashima, et al. — MIRU 2026, IS2-131`,
      `      Scene Text-Guided Object Retrieval and Manipulation from Free-Form Instructions`,
      ``,
      `  07. K. Seno, D. Yashima, Y. Takagi, K. Tokura, K. Sugiura — MIRU 2026, IS1-188`,
      `      Generating Robot Flow Based on Flow Matching for Object Manipulation`,
      ``,
      `  08. Y. Takagi, M. Kambara, D. Yashima, K. Seno, et al. — MIRU 2026, IS2-182`,
      `      Efficient Vision-Language-Action Model Using Deep State Space Models`,
      ``,
      `  09. S. Koyama, Y. Wada, D. Yashima, K. Sugiura — MIRU 2026, OS1E-03 (33.5%)`,
      `      To What Extent Does MLLM-as-a-Judge Exhibit Cross-Model Preference Bias?`,
      ``,
      `  10. 八島大地, 栗田修平, 小田悠介, 杉浦孔明 — JSAI 2026, 1Yin-A-15`,
      `      圧縮動画表現に基づくMLLMによる動画理解`,
      ``,
      `  11. 八島大地, 是方諒介, 杉浦孔明 — JSAI 2025, 1Win4-50`,
      `      二重緩和損失を用いたマルチモーダル検索に基づく生活支援ロボットによる物体操作`,
      ``,
      `  12. 八島大地, 是方諒介, 杉浦孔明 — RSJ 2024, 3D2-07`,
      `      Multimodal LLMと二重緩和損失に基づく実世界検索エンジン`,
      `      Slides: https://speakerdeck.com/keio_smilab/rsj24-open-vocabulary-mobile-manipulation-based-on-dual-relaxed-contrastive-learning-with-dense-labeling`,
      ``,
      `See full list on the main page: ${base || ""}/#other-publications`,
      ``,
    ].join("\n");

    files[HOME + "/.config/nvim/init.lua"] = [
      `-- ~/.config/nvim/init.lua`,
      `-- Neovim configuration for daichi1207.github.io/term`,
      ``,
      `vim.g.mapleader = " "`,
      ``,
      `-- Options`,
      `vim.opt.number = true`,
      `vim.opt.relativenumber = true`,
      `vim.opt.cursorline = true`,
      `vim.opt.wrap = false`,
      `vim.opt.hlsearch = true`,
      ``,
      `-- Colorscheme (try :colorscheme kanagawa | catppuccin | gruvbox | nord | amber)`,
      `vim.cmd.colorscheme("tokyonight")`,
      ``,
      `-- Keymaps (all live in this browser Neovim!)`,
      `local map = vim.keymap.set`,
      `map("n", "gd",         "<cmd>LspGotoDefinition<cr>", { desc = "Jump to file, paper, or URL" })`,
      `map("n", "K",          "<cmd>LspHover<cr>",          { desc = "Preview file or paper abstract" })`,
      `map("n", "<C-o>",      "<C-o>",                      { desc = "Jump backward in jumplist" })`,
      `map("n", "<C-i>",      "<C-i>",                      { desc = "Jump forward in jumplist" })`,
      `map("n", "<leader>ff", "<cmd>Telescope find_files<cr>", { desc = "Fuzzy find files & papers" })`,
      `map("n", "-",          "<cmd>Explore<cr>",            { desc = "Open netrw parent directory" })`,
      `map("n", "<leader>e",  "<cmd>Explore<cr>",            { desc = "Open netrw directory explorer" })`,
      `map("n", "<leader>?",  "<cmd>WhichKey<cr>",          { desc = "Show keybinding cheat sheet" })`,
      `map("n", "]b",         "<cmd>bnext<cr>",             { desc = "Next buffer" })`,
      `map("n", "[b",         "<cmd>bprev<cr>",             { desc = "Previous buffer" })`,
      ``,
      `-- Jump back to README.md or try :help`,
      ``,
    ].join("\n");

    files[HOME + "/.zshrc"] = [
      `# ~/.zshrc — daichiyashima@tty0`,
      `export EDITOR="nvim"`,
      `export VISUAL="nvim"`,
      `export LAB="SMILab, Keio University"`,
      `export FLAKE="github:daichi1207/dotfiles"`,
      ``,
      `alias v="nvim"`,
      `alias ll="ls -la"`,
      `alias gs="git status"`,
      `alias papers="nvim ~/papers/INDEX.md"`,
      `alias cv="nvim ~/cv.md"`,
      `alias back="exit"`,
      ``,
      `# Tip: try 'neofetch', 'tree', 'grep CoRL papers', 'fortune', or 'matrix'`,
      `# Tip: there might be something hidden in .secrets/`,
      ``,
    ].join("\n");

    files[HOME + "/.secrets/konami.txt"] = [
      `┌──────────────────────────────────────────────────────────────┐`,
      `│  [SECRET UNLOCKED] You found ~/.secrets/konami.txt!          │`,
      `└──────────────────────────────────────────────────────────────┘`,
      ``,
      `Nice eye — not many visitors run \`ls -la\` or \`find\`!`,
      ``,
      `Hidden commands to try in zsh:`,
      `  * fork         — fork this site on GitHub to build your own`,
      `  * neofetch     — system specs for daichiyashima@tty0`,
      `  * nyancat      — rainbow pop-tart cat in space (press any key to exit)`,
      `  * matrix       — digital rain (press any key to exit)`,
      `  * sl           — steam locomotive when you mistype ls`,
      `  * cowsay hi    — ascii wisdom`,
      `  * fortune      — robotics & vim aphorisms`,
      `  * theme amber  — vintage phosphor terminal (pair with :set crt)`,
      `  * :(){ :|:& };: — definitely do not run this`,
      ``,
      `And in Neovim:`,
      `  * :set crt     — toggle subtle CRT scanlines`,
      `  * :%s/foo/bar/g — regex substitute across the buffer`,
      `  * <Space>ff    — Telescope fuzzy finder across all papers`,
      `  * :w notes.md  — edits actually persist in localStorage!`,
      ``,
      `Stay curious. — Daichi`,
      ``,
    ].join("\n");

    return { files, dirs, symbols, paperMeta, data };
  }

  function createVFS() {
    const data = loadSiteData();
    const baseState = buildDefaultFiles(data);
    let activeBase = baseState;
    let files = { ...baseState.files };
    let dirs = new Set(baseState.dirs);

    const gitState = {
      branch: "master",
      detached: false,
      headSha: null,
      headShort: null,
      headSubject: null,
      headDate: null,
    };

    // Load user overlay from localStorage
    function loadOverlay() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed.files) {
          for (const [k, v] of Object.entries(parsed.files)) {
            if (v === null) {
              delete files[k];
            } else {
              files[k] = v;
            }
          }
        }
        if (Array.isArray(parsed.dirs)) {
          parsed.dirs.forEach((d) => dirs.add(d));
        }
      } catch (_) {}
    }

    function saveOverlay() {
      if (gitState.detached) return;
      try {
        const diffFiles = {};
        for (const [k, v] of Object.entries(files)) {
          if (baseState.files[k] !== v) diffFiles[k] = v;
        }
        for (const k of Object.keys(baseState.files)) {
          if (!(k in files)) diffFiles[k] = null;
        }
        const extraDirs = [...dirs].filter((d) => !baseState.dirs.has(d));
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ files: diffFiles, dirs: extraDirs })
        );
      } catch (_) {}
    }

    loadOverlay();

    function normalizePath(input, cwd) {
      if (!input || input === "~") return HOME;
      let p = input.trim();
      if (p.startsWith("~/")) {
        p = HOME + p.slice(1);
      } else if (!p.startsWith("/")) {
        p = (cwd || HOME) + "/" + p;
      }
      const parts = p.split("/");
      const out = [];
      for (const seg of parts) {
        if (!seg || seg === ".") continue;
        if (seg === "..") {
          out.pop();
        } else {
          out.push(seg);
        }
      }
      return "/" + out.join("/");
    }

    function displayPath(absPath) {
      if (absPath === HOME) return "~";
      if (absPath.startsWith(HOME + "/")) return "~" + absPath.slice(HOME.length);
      return absPath;
    }

    function relativeFromHome(absPath) {
      if (absPath.startsWith(HOME + "/")) return absPath.slice(HOME.length + 1);
      return absPath;
    }

    function parentDir(absPath) {
      const idx = absPath.lastIndexOf("/");
      if (idx <= 0) return "/";
      return absPath.slice(0, idx);
    }

    function isDir(absPath) {
      return dirs.has(absPath);
    }

    function isFile(absPath) {
      return Object.prototype.hasOwnProperty.call(files, absPath);
    }

    function exists(absPath) {
      return isDir(absPath) || isFile(absPath);
    }

    function readFile(absPath) {
      return isFile(absPath) ? files[absPath] : null;
    }

    function writeFile(absPath, content) {
      const parent = parentDir(absPath);
      if (!isDir(parent)) {
        mkdirp(parent);
      }
      files[absPath] = String(content);
      saveOverlay();
    }

    function mkdirp(absPath) {
      const parts = absPath.split("/").filter(Boolean);
      let cur = "";
      dirs.add("/");
      for (const seg of parts) {
        cur += "/" + seg;
        dirs.add(cur);
      }
      saveOverlay();
    }

    function removeFile(absPath) {
      if (isFile(absPath)) {
        delete files[absPath];
        saveOverlay();
        return true;
      }
      return false;
    }

    function listDir(absPath, includeHidden) {
      if (!isDir(absPath)) return null;
      const prefix = absPath === "/" ? "/" : absPath + "/";
      const seen = new Map();

      for (const d of dirs) {
        if (d === absPath || !d.startsWith(prefix)) continue;
        const rest = d.slice(prefix.length);
        const name = rest.split("/")[0];
        if (!name || (!includeHidden && name.startsWith("."))) continue;
        seen.set(name, { name, type: "dir", path: prefix + name });
      }
      for (const f of Object.keys(files)) {
        if (!f.startsWith(prefix)) continue;
        const rest = f.slice(prefix.length);
        if (rest.includes("/")) continue;
        if (!includeHidden && rest.startsWith(".")) continue;
        seen.set(rest, {
          name: rest,
          type: "file",
          path: f,
          size: files[f].length,
        });
      }
      return [...seen.values()].sort((a, b) => {
        if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    function listAllFiles(includeHidden) {
      return Object.keys(files)
        .filter((p) => {
          if (includeHidden) return true;
          return !p.split("/").some((seg) => seg.startsWith("."));
        })
        .sort();
    }

    function reset() {
      activeBase = baseState;
      files = { ...baseState.files };
      dirs = new Set(baseState.dirs);
      gitState.branch = "master";
      gitState.detached = false;
      gitState.headSha = null;
      gitState.headShort = null;
      gitState.headSubject = null;
      gitState.headDate = null;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
    }

    function getStatus() {
      const modified = [];
      const deleted = [];
      const untracked = [];
      for (const k of Object.keys(activeBase.files)) {
        if (!Object.prototype.hasOwnProperty.call(files, k)) {
          deleted.push(k);
        } else if (files[k] !== activeBase.files[k]) {
          modified.push(k);
        }
      }
      for (const k of Object.keys(files)) {
        if (!Object.prototype.hasOwnProperty.call(activeBase.files, k)) {
          untracked.push(k);
        }
      }
      modified.sort();
      deleted.sort();
      untracked.sort();
      return { modified, deleted, untracked };
    }

    function isDirty() {
      const st = getStatus();
      return st.modified.length > 0 || st.deleted.length > 0 || st.untracked.length > 0;
    }

    function getBaselineFile(absPath) {
      return Object.prototype.hasOwnProperty.call(activeBase.files, absPath)
        ? activeBase.files[absPath]
        : null;
    }

    function restoreFile(absPath) {
      if (!Object.prototype.hasOwnProperty.call(activeBase.files, absPath)) {
        return false;
      }
      const parent = parentDir(absPath);
      if (!isDir(parent)) mkdirp(parent);
      files[absPath] = activeBase.files[absPath];
      saveOverlay();
      return true;
    }

    function restoreAll() {
      let count = 0;
      for (const [k, v] of Object.entries(activeBase.files)) {
        if (files[k] !== v) {
          const parent = parentDir(k);
          if (!isDir(parent)) mkdirp(parent);
          files[k] = v;
          count++;
        }
      }
      saveOverlay();
      return count;
    }

    function checkoutSnapshot(commitInfo, snapshotPubs, options) {
      const snapData = {
        ...data,
        publications: Array.isArray(snapshotPubs) ? snapshotPubs : data.publications,
      };
      activeBase = buildDefaultFiles(snapData, options);
      files = { ...activeBase.files };
      dirs = new Set(activeBase.dirs);
      gitState.branch = null;
      gitState.detached = true;
      gitState.headSha = commitInfo.sha;
      gitState.headShort = commitInfo.sha ? commitInfo.sha.slice(0, 7) : null;
      gitState.headSubject = commitInfo.subject || "";
      gitState.headDate = commitInfo.date || "";
    }

    function checkoutMaster(discardLocal) {
      activeBase = baseState;
      files = { ...baseState.files };
      dirs = new Set(baseState.dirs);
      gitState.branch = "master";
      gitState.detached = false;
      gitState.headSha = null;
      gitState.headShort = null;
      gitState.headSubject = null;
      gitState.headDate = null;
      if (discardLocal) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (_) {}
      } else {
        loadOverlay();
      }
    }

    function getBranchLabel() {
      const name = gitState.detached
        ? gitState.headShort || "HEAD"
        : gitState.branch || "master";
      return isDirty() ? name + "*" : name;
    }

    // Smart `gd` target resolver
    function resolveTarget(token, lineText, currentPath) {
      const cwd = currentPath ? parentDir(currentPath) : HOME;
      const cleanToken = (token || "").replace(/^[("'`<[{]+|[)"'`>\]},;.:]+$/g, "");

      // Helper to test a single candidate string
      const tryCandidate = (raw) => {
        if (!raw) return null;
        const c = raw.replace(/^[("'`<[{]+|[)"'`>\]},;]+$/g, "").replace(/\.$/, "");
        if (!c) return null;

        // External URL or mailto
        if (/^(https?:\/\/|mailto:)/i.test(c)) {
          return { type: "url", url: c };
        }

        // Site root or PDF route
        const base = data.basePath || "";
        if (c === "/" || c === (base + "/") || c === "/#other-publications" || c.startsWith("/#")) {
          return { type: "route", url: c };
        }
        if (c.endsWith(".pdf") && (c.startsWith("/") || c.startsWith(base + "/"))) {
          return { type: "url", url: c };
        }

        // File with optional #anchor
        const [pathPart, anchor] = c.split("#");
        if (pathPart) {
          const candidates = [
            normalizePath(pathPart, cwd),
            normalizePath(pathPart, HOME),
            normalizePath("papers/" + pathPart, HOME),
            normalizePath("papers/" + pathPart + ".md", HOME),
            normalizePath("lab/" + pathPart, HOME),
          ];
          for (const abs of candidates) {
            if (isFile(abs)) {
              let line = 0;
              if (anchor) {
                const lines = files[abs].split("\n");
                const needle = anchor.toLowerCase().replace(/-/g, " ");
                const idx = lines.findIndex((l) => l.toLowerCase().includes(needle));
                if (idx >= 0) line = idx;
              }
              return { type: "file", path: abs, line };
            }
          }
        }

        // Symbol table lookup
        const sym = activeBase.symbols[c.toLowerCase()];
        if (sym) return { ...sym };

        return null;
      };

      // 1. Try exact token under cursor first
      let res = tryCandidate(cleanToken);
      if (res) return res;

      // 2. Scan the full line for URLs, file paths, or known symbols
      if (lineText) {
        // Explicit URL on line
        const urlMatch = lineText.match(/(?:https?:\/\/|mailto:)[^\s)"'`<>]+/i);
        if (urlMatch) return { type: "url", url: urlMatch[0].replace(/[.,;]+$/, "") };

        // Explicit PDF or site route on line
        const routeMatch = lineText.match(/(?:^|[\s"'(=])((?:\/[a-zA-Z0-9._/-]*\.pdf)|(?:\/(?:#[a-z0-9-]+)?))(?=$|[\s"'),])/);
        if (routeMatch && routeMatch[1]) {
          const r = routeMatch[1];
          if (r.endsWith(".pdf")) return { type: "url", url: r };
          if (r === "/" || r.startsWith("/#")) return { type: "route", url: r };
        }

        // Explicit file path on line (e.g., papers/yashimaCVPR26.md, about.md, .config/nvim/init.lua)
        const pathMatches = lineText.match(/(?:~\/|\.?[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:md|log|toml|lua|txt|zshrc)/g);
        if (pathMatches) {
          for (const pm of pathMatches) {
            res = tryCandidate(pm);
            if (res) return res;
          }
        }

        // Check words on line against known symbols
        const words = lineText.match(/[@a-zA-Z0-9._-]+/g) || [];
        for (const w of words) {
          const sym = activeBase.symbols[w.toLowerCase()];
          if (sym && w.length >= 2) return { ...sym };
        }
      }

      return null;
    }

    function getHoverInfo(target) {
      if (!target) return null;
      if (target.type === "file") {
        const meta = activeBase.paperMeta[target.path];
        if (meta) {
          return {
            title: `${meta.title}`,
            body: [
              `${meta.venue}${meta.venue_info ? " (" + meta.venue_info + ")" : ""}`,
              `${meta.authors}`,
              ``,
              meta.excerpt || (meta.abstract || "").slice(0, 260) + "...",
            ].join("\n"),
            hint: `gd -> open ${relativeFromHome(target.path)}`,
          };
        }
        const content = readFile(target.path) || "";
        const preview = content.split("\n").slice(0, 10).join("\n");
        return {
          title: displayPath(target.path),
          body: preview,
          hint: `gd -> open ${relativeFromHome(target.path)}`,
        };
      }
      if (target.type === "url") {
        return {
          title: "External Link",
          body: target.url,
          hint: "gd / gx -> open in new tab",
        };
      }
      if (target.type === "route") {
        return {
          title: "Site Route",
          body: target.url === "/" ? "Main academic homepage (daichi1207.github.io)" : target.url,
          hint: "gd -> navigate to page",
        };
      }
      return null;
    }

    return {
      HOME,
      data,
      gitState,
      normalizePath,
      displayPath,
      relativeFromHome,
      parentDir,
      isDir,
      isFile,
      exists,
      readFile,
      writeFile,
      mkdirp,
      removeFile,
      listDir,
      listAllFiles,
      reset,
      getStatus,
      isDirty,
      getBaselineFile,
      restoreFile,
      restoreAll,
      checkoutSnapshot,
      checkoutMaster,
      getBranchLabel,
      resolveTarget,
      getHoverInfo,
      get paperMeta() {
        return activeBase.paperMeta;
      },
    };
  }

  window.TermVFS = createVFS();
})();
