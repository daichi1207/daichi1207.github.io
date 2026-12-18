/* ==========================================================================
   Neovim-Inspired Modal Editor Engine (term-vim.js)
   Supports Normal / Insert / Visual / V-Line / Command / Replace modes,
   counts, motions, operators, text objects, undo/redo, jump list (C-o/C-i),
   LSP-style gd (go-to-definition) & K (hover), Telescope, NvimTree, WhichKey.
   ========================================================================== */

(function () {
  "use strict";

  const THEMES = ["tokyonight", "kanagawa", "catppuccin", "gruvbox", "nord", "amber"];

  const HELP_CONTENT = [
    `================================================================================`,
    `*neovim-help.txt*    Daichi Yashima Terminal Portfolio — Vim Quick Reference`,
    `================================================================================`,
    ``,
    `1. JUMPING & NAVIGATION (LSP-STYLE)`,
    `   gd  /  gf  /  <C-]>   Go to definition: open file, paper, or URL under cursor`,
    `   gx                    Open URL under cursor in a new browser tab`,
    `   K                     Hover preview for paper abstract or target file`,
    `   <C-o>                 Jump backward in jumplist`,
    `   <C-i>                 Jump forward in jumplist`,
    `   <Space>ff / <C-p>     Telescope fuzzy finder across all files & papers`,
    `   <Space>e  / :Ex       Toggle file explorer sidebar`,
    `   <Space>?  / g?        Toggle Which-Key cheat sheet`,
    `   ]b / [b / gt / gT     Next / previous open buffer`,
    ``,
    `2. MOTIONS`,
    `   h j k l               Left, down, up, right (supports counts: 5j, 3w)`,
    `   w b e / W B E         Word / WORD forward, backward, end`,
    `   0 ^ $ g_              Line start, first non-blank, line end`,
    `   f<c> F<c> t<c> T<c>   Find / till character on line (; repeat, , reverse)`,
    `   gg / G / <N>G         First line, last line, line N`,
    `   { / }                 Previous / next paragraph`,
    `   %                     Jump to matching bracket () [] {}`,
    `   <C-d> / <C-u>         Half-page down / up`,
    `   zz / zt / zb          Center / top / bottom current line`,
    ``,
    `3. EDITING & MODES`,
    `   i I a A o O           Enter INSERT mode (Esc or Ctrl-[ returns to NORMAL)`,
    `   v / V                 Enter VISUAL / VISUAL-LINE mode`,
    `   d<m> c<m> y<m>        Delete, change, yank over motion or text object`,
    `   dd cc yy D C Y        Whole-line / to-end-of-line operators`,
    `   diw ciw yiw di" ci(   Inner/around word, quote, and bracket text objects`,
    `   x X r<c> ~ J >> <<    Char delete, replace, toggle case, join, indent`,
    `   p / P                 Put (paste) after / before cursor`,
    `   u / <C-r>             Undo / redo`,
    ``,
    `4. SEARCH & EX COMMANDS`,
    `   /pattern  ?pattern    Search forward / backward (n / N next / prev)`,
    `   *  #                  Search word under cursor forward / backward`,
    `   :w [file]             Save edits (persists in browser localStorage!)`,
    `   :q  :q!  :wq  :x      Quit back to zsh shell (or close buffer)`,
    `   :e <file>             Open file (supports Tab completion)`,
    `   :%s/old/new/g         Substitute across entire buffer`,
    `   :colo <theme>         Switch colorscheme (tokyonight, kanagawa, catppuccin,`,
    `                         gruvbox, nord, amber)`,
    `   :set rnu! / wrap! / crt!   Toggle relative numbers, line wrap, CRT glow`,
    `   :home                 Return to main academic site`,
    ``,
    `Try pressing gd on README.md or papers/INDEX.md, or :q to return to zsh.`,
    ``,
  ].join("\n");

  const WHICHKEY_GROUPS = [
    {
      title: "Jump & Explore",
      items: [
        ["gd / gf", "Go to file, paper, or URL"],
        ["K", "Hover preview abstract/file"],
        ["Ctrl-o / Ctrl-i", "Jumplist back / forward"],
        ["Space f f", "Telescope fuzzy finder"],
        ["Space e", "Toggle file tree (:Ex)"],
        ["]b / [b", "Next / prev buffer"],
      ],
    },
    {
      title: "Motions",
      items: [
        ["h j k l", "Move (prefix with count: 5j)"],
        ["w b e", "Word motions"],
        ["0 ^ $", "Line start / first / end"],
        ["gg / G", "Top / bottom of file"],
        ["f<c> / ;", "Find char on line / repeat"],
        ["/pat · n N", "Search · next / prev"],
      ],
    },
    {
      title: "Editing",
      items: [
        ["i a o O", "Insert mode (Esc exits)"],
        ["v / V", "Visual / Visual-Line"],
        ["dd / yy / p", "Delete / yank / paste line"],
        ["ciw / di\"", "Text object change / delete"],
        ["u / Ctrl-r", "Undo / redo"],
        [":%s/a/b/g", "Search & replace"],
      ],
    },
    {
      title: "Commands & Themes",
      items: [
        [":w / :q / :wq", "Write / quit to zsh"],
        [":e <file>", "Open file (Tab completes)"],
        [":colo <name>", "Switch theme (6 themes)"],
        [":set crt!", "Toggle CRT scanlines"],
        [":help", "Full help buffer"],
        [":home", "Back to main site"],
      ],
    },
  ];

  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function detectFiletype(path) {
    if (!path) return "text";
    if (path === "[Help]") return "help";
    if (path.endsWith(".md")) return "markdown";
    if (path.endsWith(".lua")) return "lua";
    if (path.endsWith(".toml")) return "toml";
    if (path.endsWith(".log")) return "log";
    if (path.endsWith(".zshrc") || path.endsWith(".bashrc") || path.endsWith(".sh")) return "sh";
    return "text";
  }

  function isWordChar(ch) {
    return /[A-Za-z0-9_]/.test(ch);
  }

  function isPathChar(ch) {
    return /[A-Za-z0-9_./~:@#?&=%+-]/.test(ch);
  }

  function tokenizeLineClasses(line, filetype) {
    const n = line.length;
    const cls = new Array(n).fill("");
    const paint = (start, end, name) => {
      for (let i = Math.max(0, start); i < Math.min(n, end); i++) {
        cls[i] = name;
      }
    };

    if (filetype === "markdown" || filetype === "help") {
      if (/^#\s/.test(line)) {
        paint(0, n, "tok-h1");
      } else if (/^##\s/.test(line)) {
        paint(0, n, "tok-h2");
      } else if (/^###\s/.test(line)) {
        paint(0, n, "tok-h3");
      } else if (/^\s*>/.test(line)) {
        paint(0, n, "tok-quote");
      } else if (/^[-=]{3,}\s*$/.test(line)) {
        paint(0, n, "tok-hr");
      } else {
        // Bullet or arrow
        const bullet = line.match(/^(\s*)([*\-•]|->|\d+\.)(\s)/);
        if (bullet) {
          paint(bullet[1].length, bullet[1].length + bullet[2].length, "tok-bullet");
        }
        // Key labels like `venue:` / `authors:` / `paper:`
        const kv = line.match(/^(\s+)([a-zA-Z_]+:)(\s)/);
        if (kv) {
          paint(kv[1].length, kv[1].length + kv[2].length, "tok-key");
        }
        // Venue brackets like [CVPR 2026]
        let m;
        const bracketRe = /\[([^\]]+)\]/g;
        while ((m = bracketRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-tag");
        }
        // Inline code
        const codeRe = /`[^`]+`/g;
        while ((m = codeRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-code");
        }
        // Bold
        const boldRe = /\*\*[^*]+\*\*/g;
        while ((m = boldRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-bold");
        }
      }
    } else if (filetype === "log") {
      if (/^\s*#/.test(line)) {
        paint(0, n, "tok-comment");
      } else {
        let m;
        const dateRe = /\[\d{4}-\d{2}\]/g;
        while ((m = dateRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-date");
        }
        const tagRe = /\b(ACCEPT|ORAL|EVENT|AWARD|CAREER|INFO|WARN)\b/g;
        while ((m = tagRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-tag");
        }
      }
    } else if (filetype === "toml") {
      if (/^\s*#/.test(line)) {
        paint(0, n, "tok-comment");
      } else if (/^\s*\[[^\]]+\]\s*$/.test(line)) {
        paint(0, n, "tok-h2");
      } else {
        const eq = line.indexOf("=");
        if (eq > 0) {
          paint(0, eq, "tok-key");
          paint(eq + 1, n, "tok-str");
        }
      }
    } else if (filetype === "lua") {
      if (/^\s*--/.test(line)) {
        paint(0, n, "tok-comment");
      } else {
        let m;
        const strRe = /"[^"]*"|'[^']*'/g;
        while ((m = strRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-str");
        }
        const kwRe = /\b(local|function|end|if|then|else|return|true|false|nil)\b/g;
        while ((m = kwRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-key");
        }
        const commentIdx = line.indexOf("--");
        if (commentIdx >= 0) paint(commentIdx, n, "tok-comment");
      }
    } else if (filetype === "sh") {
      if (/^\s*#/.test(line)) {
        paint(0, n, "tok-comment");
      } else {
        let m;
        const kwRe = /\b(export|alias)\b/g;
        while ((m = kwRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-key");
        }
        const strRe = /"[^"]*"|'[^']*'/g;
        while ((m = strRe.exec(line)) !== null) {
          paint(m.index, m.index + m[0].length, "tok-str");
        }
      }
    }

    // Highlight jumpable URLs and file paths on top of base syntax
    let m;
    const urlRe = /(?:https?:\/\/|mailto:)[^\s)"'`<>]+/g;
    while ((m = urlRe.exec(line)) !== null) {
      paint(m.index, m.index + m[0].length, "tok-url");
    }

    const pdfOrRootRe = /(?:\/files\/cv\.pdf|\/#other-publications)/g;
    while ((m = pdfOrRootRe.exec(line)) !== null) {
      paint(m.index, m.index + m[0].length, "tok-ref");
    }

    const fileRefRe = /(?:~\/|\.?[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:md|log|toml|lua|txt|zshrc)/g;
    while ((m = fileRefRe.exec(line)) !== null) {
      // Avoid overwriting inside an https:// URL
      if (cls[m.index] !== "tok-url") {
        paint(m.index, m.index + m[0].length, "tok-ref");
      }
    }

    return cls;
  }

  class VimEditor {
    constructor(vfs, callbacks) {
      this.vfs = vfs;
      this.cb = callbacks || {};

      // DOM elements
      this.elPane = document.getElementById("vim-pane");
      this.elBufferline = document.getElementById("vim-bufferline");
      this.elTree = document.getElementById("vim-tree");
      this.elViewport = document.getElementById("vim-viewport");
      this.elHover = document.getElementById("vim-hover");
      this.elStatusline = document.getElementById("vim-statusline");
      this.elCmdline = document.getElementById("vim-cmdline");

      // Modals
      this.elTelescope = document.getElementById("telescope-modal");
      this.elTelescopeInput = document.getElementById("telescope-input");
      this.elTelescopeResults = document.getElementById("telescope-results");
      this.elTelescopePreview = document.getElementById("telescope-preview");
      this.elWhichKey = document.getElementById("whichkey-modal");
      this.elWhichKeyGrid = document.getElementById("whichkey-grid");

      // Core state
      this.active = false;
      this.buffers = [];
      this.activeBufIdx = -1;
      this.mode = "NORMAL"; // NORMAL | INSERT | VISUAL | V-LINE | COMMAND | REPLACE
      this.countStr = "";
      this.operator = ""; // d | c | y | > | <
      this.pendingPrefix = ""; // g | f | F | t | T | r | z | space | [ | ] | i | a
      this.lastFind = null; // { type: 'f'|'F'|'t'|'T', ch }

      // Visual anchor
      this.visualAnchor = null; // { row, col }

      // Registers & jumplist
      this.register = { text: "", linewise: false };
      this.jumpList = [];
      this.jumpIdx = -1;

      // Search
      this.search = { pattern: "", dir: 1, matches: [], activeIdx: -1 };

      // Command line
      this.cmdPrefix = ":"; // : | / | ?
      this.cmdText = "";
      this.cmdHistory = [];
      this.cmdHistIdx = -1;
      this.message = "";
      this.messageType = ""; // '' | 'is-error' | 'is-info' | 'is-warn' | 'is-muted'

      // Options
      this.opts = {
        number: true,
        relativenumber: true,
        wrap: false,
        hlsearch: true,
        crt: false,
      };

      // Tree & Modals state
      this.treeOpen = false;
      this.treeFocused = false;
      this.treeItems = [];
      this.treeIdx = 0;
      this.treeExpanded = new Set([this.vfs.HOME, this.vfs.HOME + "/papers", this.vfs.HOME + "/lab"]);

      this.telescopeOpen = false;
      this.telescopeItems = [];
      this.telescopeIdx = 0;
      this.whichKeyOpen = false;
      this.hoverOpen = false;

      this.initWhichKeyContent();
      this.bindEvents();
    }

    initWhichKeyContent() {
      this.elWhichKeyGrid.innerHTML = WHICHKEY_GROUPS.map((g) => {
        const rows = g.items
          .map(
            ([k, d]) =>
              `<div class="wk-row"><span class="wk-key">${escapeHtml(k)}</span><span class="wk-desc">${escapeHtml(d)}</span></div>`
          )
          .join("");
        return `<div class="wk-group"><div class="wk-group-title">${escapeHtml(g.title)}</div>${rows}</div>`;
      }).join("");
    }

    bindEvents() {
      // Click inside editor moves cursor; double-click triggers gd on link
      this.elViewport.addEventListener("mousedown", (e) => {
        if (!this.active) return;
        this.treeFocused = false;
        this.hideHover();
        const lineEl = e.target.closest(".vim-line[data-row]");
        if (!lineEl) return;
        const row = parseInt(lineEl.dataset.row, 10);
        const buf = this.curBuf();
        if (!buf || Number.isNaN(row)) return;
        buf.row = this.clamp(row, 0, buf.lines.length - 1);

        // Estimate column from click x relative to .vim-code
        const codeEl = lineEl.querySelector(".vim-code");
        if (codeEl) {
          const rect = codeEl.getBoundingClientRect();
          const charW = this.measureCharWidth();
          const estCol = Math.max(0, Math.floor((e.clientX - rect.left) / charW));
          const maxCol =
            this.mode === "INSERT"
              ? buf.lines[buf.row].length
              : Math.max(0, buf.lines[buf.row].length - 1);
          buf.col = this.clamp(estCol, 0, maxCol);
          buf.desiredCol = buf.col;
        }
        this.render();
      });

      this.elViewport.addEventListener("dblclick", (e) => {
        if (!this.active || this.mode !== "NORMAL") return;
        if (e.target.closest(".tok-ref, .tok-url")) {
          this.execGotoDefinition(false);
        }
      });

      // Telescope modal input
      this.elTelescopeInput.addEventListener("input", () => {
        this.updateTelescopeResults();
      });

      this.elTelescopeInput.addEventListener("keydown", (e) => {
        this.handleTelescopeKey(e);
      });

      this.elTelescope.addEventListener("mousedown", (e) => {
        if (e.target === this.elTelescope) {
          this.closeTelescope();
        } else if (e.target !== this.elTelescopeInput && !e.target.closest(".telescope-results li")) {
          setTimeout(() => this.elTelescopeInput.focus(), 0);
        }
      });

      this.elWhichKey.addEventListener("mousedown", (e) => {
        if (e.target === this.elWhichKey) this.closeWhichKey();
      });
    }

    measureCharWidth() {
      if (!this._charW) {
        const span = document.createElement("span");
        span.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font:inherit;";
        span.textContent = "MMMMMMMMMM";
        this.elViewport.appendChild(span);
        this._charW = span.getBoundingClientRect().width / 10 || 8.4;
        span.remove();
      }
      return this._charW;
    }

    clamp(v, lo, hi) {
      return Math.max(lo, Math.min(hi, v));
    }

    curBuf() {
      return this.buffers[this.activeBufIdx] || null;
    }

    setMessage(text, type) {
      this.message = text || "";
      this.messageType = type || "";
    }

    enter(filePath) {
      this.active = true;
      this.elPane.classList.add("active");
      this.mode = "NORMAL";
      this.clearPending();
      if (filePath) {
        this.openFile(filePath);
      } else if (this.buffers.length === 0) {
        this.openFile(this.vfs.HOME + "/README.md");
      } else {
        this.render();
      }
      this.setMessage(
        `-- NORMAL --  gd: jump to file/URL · K: hover · Space+ff: find · :q: zsh`,
        "is-muted"
      );
      this.render();
    }

    suspend() {
      this.active = false;
      this.closeTelescope();
      this.closeWhichKey();
      this.hideHover();
      this.elPane.classList.remove("active");
    }

    openFile(absPath, targetLine) {
      const existingIdx = this.buffers.findIndex((b) => b.path === absPath);
      if (existingIdx >= 0) {
        this.activeBufIdx = existingIdx;
        const buf = this.curBuf();
        if (typeof targetLine === "number") {
          buf.row = this.clamp(targetLine, 0, buf.lines.length - 1);
          buf.col = 0;
        }
        this.recomputeSearchMatches();
        this.render();
        this.scrollCursorIntoView();
        return;
      }

      const exists = this.vfs.isFile(absPath);
      const raw = exists ? this.vfs.readFile(absPath) : "";
      const lines = raw === "" ? [""] : raw.replace(/\r\n/g, "\n").split("\n");
      const buf = {
        path: absPath,
        lines,
        row: typeof targetLine === "number" ? this.clamp(targetLine, 0, lines.length - 1) : 0,
        col: 0,
        desiredCol: 0,
        modified: false,
        readonly: false,
        isNew: !exists,
        filetype: detectFiletype(absPath),
        undoStack: [],
        redoStack: [],
      };
      this.buffers.push(buf);
      this.activeBufIdx = this.buffers.length - 1;
      this.recomputeSearchMatches();
      this.setMessage(
        exists
          ? `"${this.vfs.displayPath(absPath)}" ${lines.length}L, ${raw.length}B`
          : `"${this.vfs.displayPath(absPath)}" [New File]`,
        "is-muted"
      );
      this.render();
      this.scrollCursorIntoView();
    }

    openHelpBuffer() {
      const idx = this.buffers.findIndex((b) => b.path === "[Help]");
      if (idx >= 0) {
        this.activeBufIdx = idx;
      } else {
        this.buffers.push({
          path: "[Help]",
          lines: HELP_CONTENT.split("\n"),
          row: 0,
          col: 0,
          desiredCol: 0,
          modified: false,
          readonly: true,
          filetype: "help",
          undoStack: [],
          redoStack: [],
        });
        this.activeBufIdx = this.buffers.length - 1;
      }
      this.setMessage(`:help — press :bd or :q to close`, "is-info");
      this.render();
      this.scrollCursorIntoView();
    }

    pushJump() {
      const buf = this.curBuf();
      if (!buf) return;
      const entry = { path: buf.path, row: buf.row, col: buf.col };
      const top = this.jumpList[this.jumpIdx];
      if (top && top.path === entry.path && top.row === entry.row) return;
      this.jumpList = this.jumpList.slice(0, this.jumpIdx + 1);
      this.jumpList.push(entry);
      if (this.jumpList.length > 80) this.jumpList.shift();
      this.jumpIdx = this.jumpList.length - 1;
    }

    jumpBack() {
      if (this.jumpIdx < 0) {
        this.setMessage("Jumplist is empty", "is-warn");
        this.render();
        return;
      }
      const cur = this.curBuf();
      if (this.jumpIdx === this.jumpList.length - 1 && cur) {
        const last = this.jumpList[this.jumpIdx];
        if (last.path !== cur.path || last.row !== cur.row) {
          this.jumpList.push({ path: cur.path, row: cur.row, col: cur.col });
        } else {
          this.jumpIdx = Math.max(0, this.jumpIdx - 1);
        }
      } else {
        this.jumpIdx = Math.max(0, this.jumpIdx - 1);
      }
      const dest = this.jumpList[this.jumpIdx];
      if (dest) this.restoreJump(dest, "C-o");
    }

    jumpForward() {
      if (this.jumpIdx >= this.jumpList.length - 1) {
        this.setMessage("At newest jump", "is-warn");
        this.render();
        return;
      }
      this.jumpIdx++;
      this.restoreJump(this.jumpList[this.jumpIdx], "C-i");
    }

    restoreJump(dest, tag) {
      if (dest.path === "[Help]") {
        this.openHelpBuffer();
      } else {
        this.openFile(dest.path, dest.row);
      }
      const buf = this.curBuf();
      if (buf) {
        buf.row = this.clamp(dest.row, 0, buf.lines.length - 1);
        buf.col = this.clamp(dest.col, 0, Math.max(0, buf.lines[buf.row].length - 1));
      }
      this.setMessage(`${tag} -> ${this.vfs.displayPath(dest.path)}:${dest.row + 1}`, "is-muted");
      this.render();
      this.scrollCursorIntoView();
    }

    snapshotUndo() {
      const buf = this.curBuf();
      if (!buf) return;
      buf.undoStack.push({
        lines: buf.lines.slice(),
        row: buf.row,
        col: buf.col,
        modified: buf.modified,
      });
      if (buf.undoStack.length > 150) buf.undoStack.shift();
      buf.redoStack = [];
    }

    undo() {
      const buf = this.curBuf();
      if (!buf || !buf.undoStack.length) {
        this.setMessage("Already at oldest change", "is-warn");
        return;
      }
      buf.redoStack.push({
        lines: buf.lines.slice(),
        row: buf.row,
        col: buf.col,
        modified: buf.modified,
      });
      const prev = buf.undoStack.pop();
      buf.lines = prev.lines;
      buf.row = this.clamp(prev.row, 0, buf.lines.length - 1);
      buf.col = this.clamp(prev.col, 0, Math.max(0, buf.lines[buf.row].length - 1));
      buf.modified = prev.modified;
      this.recomputeSearchMatches();
      this.setMessage("1 change undone", "is-muted");
    }

    redo() {
      const buf = this.curBuf();
      if (!buf || !buf.redoStack.length) {
        this.setMessage("Already at newest change", "is-warn");
        return;
      }
      buf.undoStack.push({
        lines: buf.lines.slice(),
        row: buf.row,
        col: buf.col,
        modified: buf.modified,
      });
      const next = buf.redoStack.pop();
      buf.lines = next.lines;
      buf.row = this.clamp(next.row, 0, buf.lines.length - 1);
      buf.col = this.clamp(next.col, 0, Math.max(0, buf.lines[buf.row].length - 1));
      buf.modified = next.modified;
      this.recomputeSearchMatches();
      this.setMessage("1 change redone", "is-muted");
    }

    clearPending() {
      this.countStr = "";
      this.operator = "";
      this.pendingPrefix = "";
    }

    getCount(defaultVal) {
      if (!this.countStr) return defaultVal;
      const n = parseInt(this.countStr, 10);
      return Number.isNaN(n) || n <= 0 ? defaultVal : Math.min(n, 9999);
    }

    // Extract token under cursor for gd / K / *
    tokenUnderCursor(wordOnly) {
      const buf = this.curBuf();
      if (!buf) return "";
      const line = buf.lines[buf.row] || "";
      if (!line.length) return "";
      const col = this.clamp(buf.col, 0, line.length - 1);
      const pred = wordOnly ? isWordChar : isPathChar;
      if (!pred(line[col])) return "";
      let s = col;
      let e = col;
      while (s > 0 && pred(line[s - 1])) s--;
      while (e < line.length - 1 && pred(line[e + 1])) e++;
      return line.slice(s, e + 1);
    }

    currentLineTarget() {
      const buf = this.curBuf();
      if (!buf) return null;
      const line = buf.lines[buf.row] || "";
      const tok = this.tokenUnderCursor(false);
      return this.vfs.resolveTarget(tok, line, buf.path);
    }

    execGotoDefinition(urlsOnly) {
      const target = this.currentLineTarget();
      if (!target) {
        this.setMessage("E447: No file, symbol, or URL found on this line", "is-warn");
        this.render();
        return;
      }
      if (urlsOnly && target.type !== "url" && target.type !== "route") {
        this.setMessage("gx: No URL on this line (use gd for local files)", "is-warn");
        this.render();
        return;
      }
      if (target.type === "file") {
        this.pushJump();
        this.openFile(target.path, target.line || 0);
        this.setMessage(`gd -> ${this.vfs.displayPath(target.path)}`, "is-info");
        this.render();
      } else if (target.type === "url") {
        window.open(target.url, "_blank", "noopener,noreferrer");
        this.setMessage(`gd -> opened ${target.url}`, "is-info");
        this.render();
      } else if (target.type === "route") {
        this.setMessage(`gd -> navigating to ${target.url}`, "is-info");
        this.render();
        setTimeout(() => {
          window.location.href = target.url;
        }, 120);
      }
    }

    showHover() {
      const target = this.currentLineTarget();
      const info = this.vfs.getHoverInfo(target);
      if (!info) {
        this.setMessage("K: No hover information on this line", "is-muted");
        this.render();
        return;
      }
      this.elHover.innerHTML =
        `<div class="vim-hover-title">${escapeHtml(info.title)}</div>` +
        `<div>${escapeHtml(info.body)}</div>` +
        `<div class="vim-hover-hint">${escapeHtml(info.hint)} · Esc to close</div>`;
      this.elHover.classList.remove("hidden");

      // Position near current cursor row
      const curRowEl = this.elViewport.querySelector(".vim-line.current");
      if (curRowEl) {
        const vpRect = this.elViewport.getBoundingClientRect();
        const rowRect = curRowEl.getBoundingClientRect();
        let top = rowRect.bottom - vpRect.top + 6;
        if (top + 180 > vpRect.height) {
          top = Math.max(8, rowRect.top - vpRect.top - 180);
        }
        this.elHover.style.top = top + "px";
        this.elHover.style.left = "66px";
      }
      this.hoverOpen = true;
    }

    hideHover() {
      if (this.hoverOpen) {
        this.elHover.classList.add("hidden");
        this.hoverOpen = false;
      }
    }

    // ---- File Tree (:Ex / Space+e) ----
    toggleTree() {
      this.treeOpen = !this.treeOpen;
      this.elTree.classList.toggle("hidden", !this.treeOpen);
      this.treeFocused = this.treeOpen;
      if (this.treeOpen) {
        this.buildTreeItems();
        const cur = this.curBuf();
        if (cur) {
          const idx = this.treeItems.findIndex((it) => it.path === cur.path);
          if (idx >= 0) this.treeIdx = idx;
        }
        this.renderTree();
      }
    }

    buildTreeItems() {
      const items = [];
      const walk = (dirPath, depth) => {
        const entries = this.vfs.listDir(dirPath, true) || [];
        for (const e of entries) {
          items.push({ ...e, depth });
          if (e.type === "dir" && this.treeExpanded.has(e.path)) {
            walk(e.path, depth + 1);
          }
        }
      };
      walk(this.vfs.HOME, 0);
      this.treeItems = items;
      this.treeIdx = this.clamp(this.treeIdx, 0, Math.max(0, items.length - 1));
    }

    renderTree() {
      if (!this.treeOpen) return;
      this.elTree.classList.toggle("focused", this.treeFocused);
      const curPath = this.curBuf()?.path;
      let html = `<div class="vim-tree-title"><span>EXPLORER ~</span><span>j/k · ⏎ · q</span></div>`;
      this.treeItems.forEach((it, idx) => {
        const indent = "&nbsp;".repeat(it.depth * 2);
        const icon =
          it.type === "dir" ? (this.treeExpanded.has(it.path) ? "▾ " : "▸ ") : "  ";
        const cls = [
          "vim-tree-item",
          it.type === "dir" ? "is-dir" : "",
          idx === this.treeIdx && this.treeFocused ? "selected" : "",
          it.path === curPath ? "is-current" : "",
        ]
          .filter(Boolean)
          .join(" ");
        html += `<div class="${cls}" data-tree-idx="${idx}">${indent}${icon}${escapeHtml(it.name)}</div>`;
      });
      this.elTree.innerHTML = html;

      this.elTree.querySelectorAll(".vim-tree-item").forEach((el) => {
        el.addEventListener("click", () => {
          const idx = parseInt(el.dataset.treeIdx, 10);
          this.treeIdx = idx;
          this.activateTreeItem();
        });
      });
    }

    activateTreeItem() {
      const it = this.treeItems[this.treeIdx];
      if (!it) return;
      if (it.type === "dir") {
        if (this.treeExpanded.has(it.path)) this.treeExpanded.delete(it.path);
        else this.treeExpanded.add(it.path);
        this.buildTreeItems();
        this.renderTree();
      } else {
        this.pushJump();
        this.openFile(it.path);
        this.treeFocused = false;
        this.renderTree();
      }
    }

    handleTreeKey(e) {
      const k = e.key;
      if (k === "j" || k === "ArrowDown") {
        this.treeIdx = this.clamp(this.treeIdx + 1, 0, Math.max(0, this.treeItems.length - 1));
        this.renderTree();
      } else if (k === "k" || k === "ArrowUp") {
        this.treeIdx = this.clamp(this.treeIdx - 1, 0, Math.max(0, this.treeItems.length - 1));
        this.renderTree();
      } else if (k === "Enter" || k === "l" || k === "o") {
        this.activateTreeItem();
      } else if (k === "h") {
        const it = this.treeItems[this.treeIdx];
        if (it && it.type === "dir") {
          this.treeExpanded.delete(it.path);
          this.buildTreeItems();
          this.renderTree();
        }
      } else if (k === "q" || k === "Escape") {
        this.toggleTree();
      } else if (e.ctrlKey && k === "w") {
        this.treeFocused = false;
        this.renderTree();
      }
    }

    // ---- Telescope Fuzzy Finder ----
    openTelescope() {
      this.telescopeOpen = true;
      this.elTelescope.classList.remove("hidden");
      this.elTelescopeInput.value = "";
      this.telescopeIdx = 0;
      this.updateTelescopeResults();
      this.elTelescopeInput.focus();
      requestAnimationFrame(() => this.elTelescopeInput.focus());
    }

    closeTelescope() {
      if (!this.telescopeOpen) return;
      this.telescopeOpen = false;
      this.elTelescope.classList.add("hidden");
      this.elTelescopeInput.blur();
    }

    handleTelescopeKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeTelescope();
        return true;
      }
      if (e.key === "ArrowDown" || (e.ctrlKey && (e.key === "j" || e.key === "n"))) {
        e.preventDefault();
        if (this.telescopeItems.length) {
          this.telescopeIdx = (this.telescopeIdx + 1) % this.telescopeItems.length;
          this.renderTelescopeList();
        }
        return true;
      }
      if (e.key === "ArrowUp" || (e.ctrlKey && (e.key === "k" || e.key === "p"))) {
        e.preventDefault();
        if (this.telescopeItems.length) {
          this.telescopeIdx =
            (this.telescopeIdx - 1 + this.telescopeItems.length) % this.telescopeItems.length;
          this.renderTelescopeList();
        }
        return true;
      }
      if (e.ctrlKey && e.key === "d") {
        e.preventDefault();
        this.elTelescopePreview.scrollTop += 140;
        return true;
      }
      if (e.ctrlKey && e.key === "u") {
        e.preventDefault();
        this.elTelescopePreview.scrollTop = Math.max(0, this.elTelescopePreview.scrollTop - 140);
        return true;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const chosen = this.telescopeItems[this.telescopeIdx];
        this.closeTelescope();
        if (chosen) {
          this.pushJump();
          this.openFile(chosen.path);
        }
        return true;
      }
      return false;
    }

    updateTelescopeResults() {
      const q = this.elTelescopeInput.value.trim().toLowerCase();
      const all = this.vfs.listAllFiles(true).map((path) => {
        const rel = this.vfs.relativeFromHome(path);
        const meta = this.vfs.paperMeta[path];
        const tag = meta ? meta.venue : "";
        const haystack = (rel + " " + (meta ? meta.title + " " + meta.venue : "")).toLowerCase();
        return { path, rel, tag, haystack };
      });

      const scored = [];
      for (const item of all) {
        if (!q) {
          scored.push({ ...item, score: 0 });
        } else if (item.haystack.includes(q)) {
          const bonus = item.rel.toLowerCase().includes(q) ? 0 : 50;
          scored.push({ ...item, score: bonus + item.haystack.indexOf(q) });
        } else {
          // Fuzzy subsequence check
          let qi = 0;
          for (let i = 0; i < item.haystack.length && qi < q.length; i++) {
            if (item.haystack[i] === q[qi]) qi++;
          }
          if (qi === q.length) scored.push({ ...item, score: 200 });
        }
      }
      scored.sort((a, b) => a.score - b.score || a.rel.localeCompare(b.rel));
      this.telescopeItems = scored;
      this.telescopeIdx = 0;
      this.renderTelescopeList();
    }

    renderTelescopeList() {
      this.elTelescopeResults.innerHTML = this.telescopeItems
        .map((it, idx) => {
          const sel = idx === this.telescopeIdx ? "selected" : "";
          const tag = it.tag ? `<span class="tr-tag">[${escapeHtml(it.tag)}]</span>` : "";
          return `<li class="${sel}" data-tidx="${idx}">${escapeHtml(it.rel)}${tag}</li>`;
        })
        .join("");

      this.elTelescopeResults.querySelectorAll("li").forEach((li) => {
        li.addEventListener("click", () => {
          const idx = parseInt(li.dataset.tidx, 10);
          const chosen = this.telescopeItems[idx];
          this.closeTelescope();
          if (chosen) {
            this.pushJump();
            this.openFile(chosen.path);
          }
        });
      });

      const selectedEl = this.elTelescopeResults.querySelector("li.selected");
      if (selectedEl && typeof selectedEl.scrollIntoView === "function") {
        selectedEl.scrollIntoView({ block: "nearest" });
      }

      const cur = this.telescopeItems[this.telescopeIdx];
      if (cur) {
        const content = this.vfs.readFile(cur.path) || "";
        this.elTelescopePreview.textContent = content.split("\n").slice(0, 60).join("\n");
        this.elTelescopePreview.scrollTop = 0;
      } else {
        this.elTelescopePreview.textContent = "(no matches)";
      }
    }

    openWhichKey() {
      this.whichKeyOpen = true;
      this.elWhichKey.classList.remove("hidden");
    }

    closeWhichKey() {
      this.whichKeyOpen = false;
      this.elWhichKey.classList.add("hidden");
    }

    // ---- Main Key Dispatcher ----
    handleKeyDown(e) {
      if (!this.active) return false;
      if (this.telescopeOpen) {
        this.elTelescopeInput.focus();
        this.handleTelescopeKey(e);
        return true;
      }

      if (this.whichKeyOpen) {
        if (e.key === "Escape" || e.key === "?" || e.key === "q") {
          e.preventDefault();
          this.closeWhichKey();
        }
        return true;
      }

      // Allow browser copy/refresh shortcuts with Meta (Cmd on macOS)
      if (e.metaKey) return false;

      if (this.treeFocused) {
        e.preventDefault();
        this.handleTreeKey(e);
        return true;
      }

      if (this.mode === "COMMAND") {
        e.preventDefault();
        this.handleCommandKey(e);
        return true;
      }

      if (this.mode === "INSERT") {
        e.preventDefault();
        this.handleInsertKey(e);
        return true;
      }

      if (this.mode === "REPLACE") {
        e.preventDefault();
        this.handleReplaceKey(e);
        return true;
      }

      // NORMAL / VISUAL / V-LINE
      e.preventDefault();
      this.hideHover();
      this.handleNormalOrVisualKey(e);
      return true;
    }

    handleInsertKey(e) {
      const buf = this.curBuf();
      if (!buf) return;
      const k = e.key;

      if (k === "Escape" || (e.ctrlKey && (k === "[" || k === "c"))) {
        this.mode = "NORMAL";
        buf.col = Math.max(0, Math.min(buf.col - 1, Math.max(0, buf.lines[buf.row].length - 1)));
        buf.desiredCol = buf.col;
        this.setMessage("", "");
        this.render();
        return;
      }

      if (buf.readonly) {
        this.setMessage("E21: Cannot make changes, buffer is readonly", "is-error");
        this.mode = "NORMAL";
        this.render();
        return;
      }

      const line = buf.lines[buf.row];

      if (k === "Enter") {
        const indent = (line.match(/^(\s*)/) || ["", ""])[1];
        const before = line.slice(0, buf.col);
        const after = line.slice(buf.col);
        buf.lines[buf.row] = before;
        buf.lines.splice(buf.row + 1, 0, indent + after);
        buf.row++;
        buf.col = indent.length;
        buf.modified = true;
      } else if (k === "Backspace") {
        if (buf.col > 0) {
          buf.lines[buf.row] = line.slice(0, buf.col - 1) + line.slice(buf.col);
          buf.col--;
          buf.modified = true;
        } else if (buf.row > 0) {
          const prev = buf.lines[buf.row - 1];
          buf.col = prev.length;
          buf.lines[buf.row - 1] = prev + line;
          buf.lines.splice(buf.row, 1);
          buf.row--;
          buf.modified = true;
        }
      } else if (k === "Delete") {
        if (buf.col < line.length) {
          buf.lines[buf.row] = line.slice(0, buf.col) + line.slice(buf.col + 1);
          buf.modified = true;
        } else if (buf.row < buf.lines.length - 1) {
          buf.lines[buf.row] = line + buf.lines[buf.row + 1];
          buf.lines.splice(buf.row + 1, 1);
          buf.modified = true;
        }
      } else if (k === "Tab") {
        buf.lines[buf.row] = line.slice(0, buf.col) + "  " + line.slice(buf.col);
        buf.col += 2;
        buf.modified = true;
      } else if (e.ctrlKey && k === "w") {
        // Delete word before cursor
        let s = buf.col;
        while (s > 0 && /\s/.test(line[s - 1])) s--;
        while (s > 0 && !/\s/.test(line[s - 1])) s--;
        buf.lines[buf.row] = line.slice(0, s) + line.slice(buf.col);
        buf.col = s;
        buf.modified = true;
      } else if (e.ctrlKey && k === "u") {
        buf.lines[buf.row] = line.slice(buf.col);
        buf.col = 0;
        buf.modified = true;
      } else if (k === "ArrowLeft") {
        buf.col = Math.max(0, buf.col - 1);
      } else if (k === "ArrowRight") {
        buf.col = Math.min(line.length, buf.col + 1);
      } else if (k === "ArrowUp") {
        if (buf.row > 0) {
          buf.row--;
          buf.col = Math.min(buf.col, buf.lines[buf.row].length);
        }
      } else if (k === "ArrowDown") {
        if (buf.row < buf.lines.length - 1) {
          buf.row++;
          buf.col = Math.min(buf.col, buf.lines[buf.row].length);
        }
      } else if (k.length === 1 && !e.ctrlKey && !e.altKey) {
        buf.lines[buf.row] = line.slice(0, buf.col) + k + line.slice(buf.col);
        buf.col++;
        buf.modified = true;
      }

      buf.desiredCol = buf.col;
      this.recomputeSearchMatches();
      this.render();
      this.scrollCursorIntoView();
    }

    handleReplaceKey(e) {
      const buf = this.curBuf();
      if (!buf) return;
      const k = e.key;
      if (k === "Escape" || (e.ctrlKey && (k === "[" || k === "c"))) {
        this.mode = "NORMAL";
        this.setMessage("", "");
        this.render();
        return;
      }
      if (k === "Backspace") {
        buf.col = Math.max(0, buf.col - 1);
      } else if (k.length === 1 && !e.ctrlKey && !e.altKey && !buf.readonly) {
        const line = buf.lines[buf.row];
        if (buf.col < line.length) {
          buf.lines[buf.row] = line.slice(0, buf.col) + k + line.slice(buf.col + 1);
        } else {
          buf.lines[buf.row] = line + k;
        }
        buf.col++;
        buf.modified = true;
      }
      this.render();
    }

    handleNormalOrVisualKey(e) {
      const buf = this.curBuf();
      if (!buf) return;
      const k = e.key;
      const isVisual = this.mode === "VISUAL" || this.mode === "V-LINE";

      // Escape resets state / exits visual
      if (k === "Escape" || (e.ctrlKey && (k === "[" || k === "c"))) {
        this.clearPending();
        if (isVisual) {
          this.mode = "NORMAL";
          this.visualAnchor = null;
        }
        this.setMessage("", "");
        this.render();
        return;
      }

      // Ctrl shortcuts
      if (e.ctrlKey) {
        this.clearPending();
        if (k === "o") {
          this.jumpBack();
          return;
        }
        if (k === "i") {
          this.jumpForward();
          return;
        }
        if (k === "r") {
          this.redo();
          this.render();
          return;
        }
        if (k === "p") {
          this.openTelescope();
          return;
        }
        if (k === "d" || k === "f") {
          const step = k === "f" ? 22 : 11;
          buf.row = this.clamp(buf.row + step, 0, buf.lines.length - 1);
          this.clampColToLine();
          this.render();
          this.scrollCursorIntoView();
          return;
        }
        if (k === "u" || k === "b") {
          const step = k === "b" ? 22 : 11;
          buf.row = this.clamp(buf.row - step, 0, buf.lines.length - 1);
          this.clampColToLine();
          this.render();
          this.scrollCursorIntoView();
          return;
        }
        if (k === "]") {
          this.execGotoDefinition(false);
          return;
        }
        return;
      }

      // Ignore bare modifiers
      if (k === "Shift" || k === "Control" || k === "Alt" || k === "Meta") return;

      // Handle pending single-char prefixes (f/F/t/T/r)
      if (["f", "F", "t", "T"].includes(this.pendingPrefix)) {
        if (k.length === 1) {
          const type = this.pendingPrefix;
          this.pendingPrefix = "";
          this.lastFind = { type, ch: k };
          const targetPos = this.computeFindMotion(type, k, this.getCount(1));
          this.applyMotionOrOperator(targetPos, false, type === "f" || type === "t");
        } else {
          this.clearPending();
        }
        this.render();
        this.scrollCursorIntoView();
        return;
      }

      if (this.pendingPrefix === "r") {
        this.pendingPrefix = "";
        if (k.length === 1 && !buf.readonly) {
          const count = this.getCount(1);
          const line = buf.lines[buf.row];
          if (buf.col + count <= line.length) {
            this.snapshotUndo();
            buf.lines[buf.row] =
              line.slice(0, buf.col) + k.repeat(count) + line.slice(buf.col + count);
            buf.col = buf.col + count - 1;
            buf.modified = true;
          }
        }
        this.clearPending();
        this.render();
        return;
      }

      // Pending text-object modifier after operator (e.g. diw, ci", da()
      if (this.operator && (this.pendingPrefix === "i" || this.pendingPrefix === "a")) {
        const around = this.pendingPrefix === "a";
        const op = this.operator;
        this.clearPending();
        const range = this.computeTextObject(k, around);
        if (range) {
          this.applyOperatorRange(op, range.start, range.end, false);
        }
        this.render();
        this.scrollCursorIntoView();
        return;
      }

      // Pending 'g' prefix
      if (this.pendingPrefix === "g") {
        this.pendingPrefix = "";
        if (k === "d" || k === "f") {
          this.clearPending();
          this.execGotoDefinition(false);
          return;
        }
        if (k === "x") {
          this.clearPending();
          this.execGotoDefinition(true);
          return;
        }
        if (k === "g") {
          const targetRow = this.countStr ? this.clamp(this.getCount(1) - 1, 0, buf.lines.length - 1) : 0;
          if (!this.operator) this.pushJump();
          this.applyMotionOrOperator({ row: targetRow, col: 0 }, true, false);
          this.render();
          this.scrollCursorIntoView();
          return;
        }
        if (k === "_") {
          const line = buf.lines[buf.row];
          const trimmed = line.replace(/\s+$/, "");
          const col = Math.max(0, trimmed.length - 1);
          this.applyMotionOrOperator({ row: buf.row, col }, false, true);
          this.render();
          return;
        }
        if (k === "t") {
          this.clearPending();
          this.switchBuffer(1);
          return;
        }
        if (k === "T") {
          this.clearPending();
          this.switchBuffer(-1);
          return;
        }
        if (k === "?") {
          this.clearPending();
          this.openWhichKey();
          return;
        }
        this.clearPending();
        this.render();
        return;
      }

      // Pending 'z' prefix (zz, zt, zb)
      if (this.pendingPrefix === "z") {
        this.clearPending();
        if (k === "z" || k === "t" || k === "b") {
          this.scrollCursorAlign(k);
        }
        this.render();
        return;
      }

      // Pending '[' or ']' prefix ([b / ]b)
      if (this.pendingPrefix === "[" || this.pendingPrefix === "]") {
        const dir = this.pendingPrefix === "]" ? 1 : -1;
        this.clearPending();
        if (k === "b") {
          this.switchBuffer(dir);
        }
        this.render();
        return;
      }

      // Pending Leader (<Space>)
      if (this.pendingPrefix === " ") {
        if (k === "f") {
          this.pendingPrefix = " f";
          this.render();
          return;
        }
        this.clearPending();
        if (k === "e") {
          this.toggleTree();
        } else if (k === "?") {
          this.openWhichKey();
        } else if (k === "h") {
          this.openHelpBuffer();
        }
        this.render();
        return;
      }

      if (this.pendingPrefix === " f") {
        this.clearPending();
        if (k === "f" || k === "g") {
          this.openTelescope();
        }
        this.render();
        return;
      }

      // Visual mode operators
      if (isVisual) {
        if (k === "v" && this.mode === "VISUAL") {
          this.mode = "NORMAL";
          this.visualAnchor = null;
          this.render();
          return;
        }
        if (k === "V" && this.mode === "V-LINE") {
          this.mode = "NORMAL";
          this.visualAnchor = null;
          this.render();
          return;
        }
        if (k === "d" || k === "x" || k === "c" || k === "y" || k === ">" || k === "<" || k === "~") {
          this.execVisualOperator(k);
          this.render();
          this.scrollCursorIntoView();
          return;
        }
      }

      // Numeric count accumulation ('0' is motion if no count started)
      if (/^[1-9]$/.test(k) || (k === "0" && this.countStr !== "")) {
        this.countStr += k;
        this.render();
        return;
      }

      // Text-object trigger while operator is pending
      if (this.operator && (k === "i" || k === "a")) {
        this.pendingPrefix = k;
        this.render();
        return;
      }

      // Doubled operators: dd, cc, yy, >>, <<
      if (this.operator && k === this.operator) {
        const op = this.operator;
        const count = this.getCount(1);
        this.clearPending();
        const endRow = this.clamp(buf.row + count - 1, 0, buf.lines.length - 1);
        this.applyOperatorRange(op, { row: buf.row, col: 0 }, { row: endRow, col: 0 }, true);
        this.render();
        this.scrollCursorIntoView();
        return;
      }

      // Prefix starters
      if (["g", "f", "F", "t", "T", "z", "[", "]"].includes(k)) {
        this.pendingPrefix = k;
        this.render();
        return;
      }
      if (!this.operator && k === "r") {
        this.pendingPrefix = "r";
        this.render();
        return;
      }
      if (!this.operator && !isVisual && k === " ") {
        this.pendingPrefix = " ";
        this.render();
        return;
      }

      // Operator starters (Normal mode)
      if (!this.operator && !isVisual && ["d", "c", "y", ">", "<"].includes(k)) {
        this.operator = k;
        this.render();
        return;
      }

      // Command / Search triggers
      if (!this.operator && (k === ":" || k === "/" || k === "?")) {
        this.clearPending();
        this.mode = "COMMAND";
        this.cmdPrefix = k;
        this.cmdText = "";
        this.cmdHistIdx = this.cmdHistory.length;
        this.render();
        return;
      }

      // Enter on a jumpable line jumps (super ergonomic!)
      if (!this.operator && !isVisual && k === "Enter") {
        const target = this.currentLineTarget();
        if (target) {
          this.execGotoDefinition(false);
        } else {
          buf.row = this.clamp(buf.row + 1, 0, buf.lines.length - 1);
          buf.col = this.firstNonBlank(buf.lines[buf.row]);
          this.render();
          this.scrollCursorIntoView();
        }
        return;
      }

      // Hover preview (K)
      if (!this.operator && !isVisual && k === "K") {
        this.clearPending();
        this.showHover();
        return;
      }

      // Search next/prev & word under cursor
      if (!this.operator) {
        if (k === "n" || k === "N") {
          this.clearPending();
          this.jumpSearchMatch(k === "n" ? 1 : -1);
          this.render();
          this.scrollCursorIntoView();
          return;
        }
        if (k === "*" || k === "#") {
          this.clearPending();
          const w = this.tokenUnderCursor(true);
          if (w) {
            this.runSearch(w, k === "*" ? 1 : -1, true);
          }
          this.render();
          this.scrollCursorIntoView();
          return;
        }
      }

      // Visual mode entry
      if (!this.operator && !isVisual && (k === "v" || k === "V")) {
        this.clearPending();
        this.mode = k === "v" ? "VISUAL" : "V-LINE";
        this.visualAnchor = { row: buf.row, col: buf.col };
        this.render();
        return;
      }

      // Single-key Normal mode edits
      if (!this.operator && !isVisual) {
        if (this.handleNormalEdits(k)) {
          this.render();
          this.scrollCursorIntoView();
          return;
        }
      }

      // Motions!
      const count = this.getCount(1);
      const motion = this.computeMotion(k, count);
      if (motion) {
        if (!this.operator && (k === "G" || k === "{" || k === "}")) {
          this.pushJump();
        }
        this.applyMotionOrOperator(motion.pos, motion.linewise, motion.inclusive);
        this.render();
        this.scrollCursorIntoView();
        return;
      }

      // Unrecognized key clears pending
      this.clearPending();
      this.render();
    }

    handleNormalEdits(k) {
      const buf = this.curBuf();
      const count = this.getCount(1);
      const line = buf.lines[buf.row];

      const enterInsert = (newRow, newCol) => {
        if (buf.readonly) {
          this.setMessage("E21: Buffer is readonly", "is-error");
          return true;
        }
        this.snapshotUndo();
        this.clearPending();
        buf.row = newRow;
        buf.col = newCol;
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
        return true;
      };

      if (k === "i") return enterInsert(buf.row, buf.col);
      if (k === "I") return enterInsert(buf.row, this.firstNonBlank(line));
      if (k === "a") return enterInsert(buf.row, Math.min(line.length, buf.col + (line.length ? 1 : 0)));
      if (k === "A") return enterInsert(buf.row, line.length);
      if (k === "R") {
        if (buf.readonly) {
          this.setMessage("E21: Buffer is readonly", "is-error");
          return true;
        }
        this.snapshotUndo();
        this.clearPending();
        this.mode = "REPLACE";
        this.setMessage("-- REPLACE --", "is-warn");
        return true;
      }
      if (k === "o" || k === "O") {
        if (buf.readonly) {
          this.setMessage("E21: Buffer is readonly", "is-error");
          return true;
        }
        this.snapshotUndo();
        this.clearPending();
        const indent = (line.match(/^(\s*)/) || ["", ""])[1];
        const insertAt = k === "o" ? buf.row + 1 : buf.row;
        buf.lines.splice(insertAt, 0, indent);
        buf.row = insertAt;
        buf.col = indent.length;
        buf.modified = true;
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
        return true;
      }
      if (k === "s") {
        if (buf.readonly) return true;
        this.snapshotUndo();
        this.clearPending();
        buf.lines[buf.row] = line.slice(0, buf.col) + line.slice(buf.col + count);
        buf.modified = true;
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
        return true;
      }
      if (k === "S") {
        if (buf.readonly) return true;
        this.snapshotUndo();
        this.clearPending();
        const indent = (line.match(/^(\s*)/) || ["", ""])[1];
        buf.lines[buf.row] = indent;
        buf.col = indent.length;
        buf.modified = true;
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
        return true;
      }
      if (k === "x" || k === "Delete") {
        if (buf.readonly || !line.length) return true;
        this.snapshotUndo();
        this.clearPending();
        const del = line.slice(buf.col, buf.col + count);
        this.setRegister(del, false);
        buf.lines[buf.row] = line.slice(0, buf.col) + line.slice(buf.col + count);
        this.clampColToLine();
        buf.modified = true;
        return true;
      }
      if (k === "X") {
        if (buf.readonly || buf.col === 0) return true;
        this.snapshotUndo();
        this.clearPending();
        const start = Math.max(0, buf.col - count);
        this.setRegister(line.slice(start, buf.col), false);
        buf.lines[buf.row] = line.slice(0, start) + line.slice(buf.col);
        buf.col = start;
        buf.modified = true;
        return true;
      }
      if (k === "D") {
        if (buf.readonly) return true;
        this.snapshotUndo();
        this.clearPending();
        this.setRegister(line.slice(buf.col), false);
        buf.lines[buf.row] = line.slice(0, buf.col);
        this.clampColToLine();
        buf.modified = true;
        return true;
      }
      if (k === "C") {
        if (buf.readonly) return true;
        this.snapshotUndo();
        this.clearPending();
        this.setRegister(line.slice(buf.col), false);
        buf.lines[buf.row] = line.slice(0, buf.col);
        buf.col = buf.lines[buf.row].length;
        buf.modified = true;
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
        return true;
      }
      if (k === "Y") {
        this.clearPending();
        this.setRegister(line, true);
        this.setMessage("1 line yanked", "is-muted");
        return true;
      }
      if (k === "~") {
        if (buf.readonly || !line.length) return true;
        this.snapshotUndo();
        this.clearPending();
        let chars = line.split("");
        for (let i = 0; i < count && buf.col + i < chars.length; i++) {
          const c = chars[buf.col + i];
          chars[buf.col + i] = c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase();
        }
        buf.lines[buf.row] = chars.join("");
        buf.col = this.clamp(buf.col + count, 0, Math.max(0, line.length - 1));
        buf.modified = true;
        return true;
      }
      if (k === "J") {
        if (buf.readonly || buf.row >= buf.lines.length - 1) return true;
        this.snapshotUndo();
        this.clearPending();
        const next = buf.lines[buf.row + 1].trimStart();
        const cur = buf.lines[buf.row];
        const joinCol = cur.length;
        buf.lines[buf.row] = cur + (cur && next ? " " : "") + next;
        buf.lines.splice(buf.row + 1, 1);
        buf.col = joinCol;
        buf.modified = true;
        return true;
      }
      if (k === "p" || k === "P") {
        if (buf.readonly || !this.register.text) return true;
        this.snapshotUndo();
        this.clearPending();
        if (this.register.linewise) {
          const insLines = this.register.text.split("\n");
          const at = k === "p" ? buf.row + 1 : buf.row;
          buf.lines.splice(at, 0, ...insLines);
          buf.row = at;
          buf.col = this.firstNonBlank(buf.lines[buf.row]);
        } else {
          const at = k === "p" ? Math.min(line.length, buf.col + (line.length ? 1 : 0)) : buf.col;
          const parts = (line.slice(0, at) + this.register.text + line.slice(at)).split("\n");
          buf.lines.splice(buf.row, 1, ...parts);
          buf.col = Math.max(0, at + this.register.text.length - 1);
          this.clampColToLine();
        }
        buf.modified = true;
        return true;
      }
      if (k === "u") {
        this.clearPending();
        this.undo();
        return true;
      }

      return false;
    }

    firstNonBlank(line) {
      const m = line.match(/\S/);
      return m ? m.index : 0;
    }

    clampColToLine() {
      const buf = this.curBuf();
      if (!buf) return;
      const len = buf.lines[buf.row].length;
      buf.col = this.clamp(buf.col, 0, Math.max(0, len - 1));
    }

    computeMotion(k, count) {
      const buf = this.curBuf();
      const lines = buf.lines;
      let row = buf.row;
      let col = buf.col;
      const line = lines[row];

      if (k === "h" || k === "ArrowLeft") {
        return { pos: { row, col: Math.max(0, col - count) }, linewise: false, inclusive: false };
      }
      if (k === "l" || k === "ArrowRight") {
        const max = Math.max(0, line.length - 1);
        return { pos: { row, col: Math.min(max, col + count) }, linewise: false, inclusive: true };
      }
      if (k === "j" || k === "ArrowDown") {
        const nr = Math.min(lines.length - 1, row + count);
        const nc = this.clamp(buf.desiredCol, 0, Math.max(0, lines[nr].length - 1));
        return { pos: { row: nr, col: nc }, linewise: true, inclusive: false, keepDesired: true };
      }
      if (k === "k" || k === "ArrowUp") {
        const nr = Math.max(0, row - count);
        const nc = this.clamp(buf.desiredCol, 0, Math.max(0, lines[nr].length - 1));
        return { pos: { row: nr, col: nc }, linewise: true, inclusive: false, keepDesired: true };
      }
      if (k === "0" || k === "Home") {
        return { pos: { row, col: 0 }, linewise: false, inclusive: false };
      }
      if (k === "^") {
        return { pos: { row, col: this.firstNonBlank(line) }, linewise: false, inclusive: false };
      }
      if (k === "$" || k === "End") {
        return { pos: { row, col: Math.max(0, line.length - 1) }, linewise: false, inclusive: true };
      }
      if (k === "G") {
        const nr = this.countStr ? this.clamp(count - 1, 0, lines.length - 1) : lines.length - 1;
        return { pos: { row: nr, col: this.firstNonBlank(lines[nr]) }, linewise: true, inclusive: false };
      }
      if (k === "w" || k === "W") {
        let r = row, c = col;
        const big = k === "W";
        for (let i = 0; i < count; i++) {
          const ln = lines[r];
          if (c < ln.length) {
            const cls = big ? (ch) => !/\s/.test(ch) : isWordChar;
            const startKind = /\s/.test(ln[c]) ? 0 : cls(ln[c]) ? 1 : 2;
            if (startKind !== 0) {
              while (c < ln.length && !/\s/.test(ln[c]) && (cls(ln[c]) ? 1 : 2) === startKind) c++;
            }
            while (c < ln.length && /\s/.test(ln[c])) c++;
          }
          if (c >= ln.length) {
            if (r < lines.length - 1) {
              r++;
              c = this.firstNonBlank(lines[r]);
            } else {
              c = Math.max(0, ln.length - 1);
            }
          }
        }
        return { pos: { row: r, col: c }, linewise: false, inclusive: false };
      }
      if (k === "b" || k === "B") {
        let r = row, c = col;
        const big = k === "B";
        const cls = big ? (ch) => !/\s/.test(ch) : isWordChar;
        for (let i = 0; i < count; i++) {
          if (c === 0) {
            if (r > 0) {
              r--;
              c = lines[r].length;
            } else break;
          }
          const ln = lines[r];
          c = Math.max(0, c - 1);
          while (c > 0 && /\s/.test(ln[c])) c--;
          const kind = cls(ln[c]) ? 1 : 2;
          while (c > 0 && !/\s/.test(ln[c - 1]) && (cls(ln[c - 1]) ? 1 : 2) === kind) c--;
        }
        return { pos: { row: r, col: c }, linewise: false, inclusive: false };
      }
      if (k === "e" || k === "E") {
        let r = row, c = col;
        const big = k === "E";
        const cls = big ? (ch) => !/\s/.test(ch) : isWordChar;
        for (let i = 0; i < count; i++) {
          let ln = lines[r];
          c++;
          while (r < lines.length - 1 && c >= ln.length) {
            r++;
            ln = lines[r];
            c = 0;
          }
          while (c < ln.length && /\s/.test(ln[c])) c++;
          if (c < ln.length) {
            const kind = cls(ln[c]) ? 1 : 2;
            while (c + 1 < ln.length && !/\s/.test(ln[c + 1]) && (cls(ln[c + 1]) ? 1 : 2) === kind) c++;
          } else {
            c = Math.max(0, ln.length - 1);
          }
        }
        return { pos: { row: r, col: c }, linewise: false, inclusive: true };
      }
      if (k === "{" || k === "}") {
        const dir = k === "}" ? 1 : -1;
        let r = row;
        for (let i = 0; i < count; i++) {
          r += dir;
          while (r > 0 && r < lines.length - 1 && lines[r].trim() === "") r += dir;
          while (r > 0 && r < lines.length - 1 && lines[r].trim() !== "") r += dir;
        }
        r = this.clamp(r, 0, lines.length - 1);
        return { pos: { row: r, col: 0 }, linewise: true, inclusive: false };
      }
      if (k === "%") {
        const pairs = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{" };
        const opens = "([{";
        let idx = col;
        while (idx < line.length && !pairs[line[idx]]) idx++;
        if (idx < line.length && pairs[line[idx]]) {
          const ch = line[idx];
          const match = pairs[ch];
          const dir = opens.includes(ch) ? 1 : -1;
          let depth = 0;
          for (let r = row; r >= 0 && r < lines.length; r += dir) {
            const ln = lines[r];
            const start = r === row ? idx : dir === 1 ? 0 : ln.length - 1;
            for (let c = start; c >= 0 && c < ln.length; c += dir) {
              if (ln[c] === ch) depth++;
              else if (ln[c] === match) {
                depth--;
                if (depth === 0) {
                  return { pos: { row: r, col: c }, linewise: false, inclusive: true };
                }
              }
            }
          }
        }
        return null;
      }
      if (k === ";" || k === ",") {
        if (!this.lastFind) return null;
        let type = this.lastFind.type;
        if (k === ",") {
          const flip = { f: "F", F: "f", t: "T", T: "t" };
          type = flip[type];
        }
        const pos = this.computeFindMotion(type, this.lastFind.ch, count);
        return { pos, linewise: false, inclusive: type === "f" || type === "t" };
      }
      if (k === "H" || k === "M" || k === "L") {
        const rowH = 22;
        const topRow = Math.floor(this.elViewport.scrollTop / rowH);
        const visRows = Math.max(1, Math.floor(this.elViewport.clientHeight / rowH));
        let nr = topRow;
        if (k === "M") nr = topRow + Math.floor(visRows / 2);
        if (k === "L") nr = topRow + visRows - 2;
        nr = this.clamp(nr, 0, lines.length - 1);
        return { pos: { row: nr, col: this.firstNonBlank(lines[nr]) }, linewise: true, inclusive: false };
      }

      return null;
    }

    computeFindMotion(type, ch, count) {
      const buf = this.curBuf();
      const line = buf.lines[buf.row];
      const forward = type === "f" || type === "t";
      const till = type === "t" || type === "T";
      let pos = buf.col;
      let found = -1;
      for (let i = 0; i < count; i++) {
        const idx = forward
          ? line.indexOf(ch, pos + 1)
          : line.lastIndexOf(ch, pos - 1);
        if (idx < 0) break;
        found = idx;
        pos = idx;
      }
      if (found < 0) return { row: buf.row, col: buf.col };
      const finalCol = till ? (forward ? found - 1 : found + 1) : found;
      return { row: buf.row, col: this.clamp(finalCol, 0, Math.max(0, line.length - 1)) };
    }

    computeTextObject(ch, around) {
      const buf = this.curBuf();
      const line = buf.lines[buf.row];
      if (!line.length) return null;

      if (ch === "w" || ch === "W") {
        const pred = ch === "W" ? (c) => !/\s/.test(c) : isWordChar;
        let s = buf.col;
        let e = buf.col;
        const inWord = pred(line[s]);
        while (s > 0 && pred(line[s - 1]) === inWord) s--;
        while (e < line.length - 1 && pred(line[e + 1]) === inWord) e++;
        if (around) {
          if (e + 1 < line.length && /\s/.test(line[e + 1])) {
            while (e + 1 < line.length && /\s/.test(line[e + 1])) e++;
          } else {
            while (s > 0 && /\s/.test(line[s - 1])) s--;
          }
        }
        return { start: { row: buf.row, col: s }, end: { row: buf.row, col: e + 1 } };
      }

      if (ch === '"' || ch === "'" || ch === "`") {
        let s = line.lastIndexOf(ch, buf.col);
        let e = line.indexOf(ch, Math.max(buf.col, s + 1));
        if (s < 0 || e <= s) {
          s = line.indexOf(ch, buf.col);
          if (s >= 0) e = line.indexOf(ch, s + 1);
        }
        if (s >= 0 && e > s) {
          return {
            start: { row: buf.row, col: around ? s : s + 1 },
            end: { row: buf.row, col: around ? e + 1 : e },
          };
        }
        return null;
      }

      const bracketMap = {
        "(": ["(", ")"], ")": ["(", ")"], b: ["(", ")"],
        "[": ["[", "]"], "]": ["[", "]"],
        "{": ["{", "}"], "}": ["{", "}"], B: ["{", "}"],
        "<": ["<", ">"], ">": ["<", ">"],
      };
      if (bracketMap[ch]) {
        const [op, cl] = bracketMap[ch];
        let s = -1, e = -1;
        let depth = 0;
        for (let i = buf.col; i >= 0; i--) {
          if (line[i] === cl && i !== buf.col) depth++;
          else if (line[i] === op) {
            if (depth === 0) { s = i; break; }
            depth--;
          }
        }
        if (s >= 0) {
          depth = 0;
          for (let i = s + 1; i < line.length; i++) {
            if (line[i] === op) depth++;
            else if (line[i] === cl) {
              if (depth === 0) { e = i; break; }
              depth--;
            }
          }
        }
        if (s >= 0 && e > s) {
          return {
            start: { row: buf.row, col: around ? s : s + 1 },
            end: { row: buf.row, col: around ? e + 1 : e },
          };
        }
      }
      return null;
    }

    applyMotionOrOperator(targetPos, linewise, inclusive) {
      const buf = this.curBuf();
      if (!targetPos) {
        this.clearPending();
        return;
      }

      if (this.operator) {
        const op = this.operator;
        this.clearPending();
        let start = { row: buf.row, col: buf.col };
        let end = { row: targetPos.row, col: targetPos.col };
        if (end.row < start.row || (end.row === start.row && end.col < start.col)) {
          [start, end] = [end, start];
        }
        if (!linewise && inclusive) {
          end.col = Math.min(buf.lines[end.row].length, end.col + 1);
        }
        this.applyOperatorRange(op, start, end, linewise);
        return;
      }

      this.clearPending();
      const prevRow = buf.row;
      buf.row = targetPos.row;
      buf.col = targetPos.col;
      if (buf.row === prevRow) {
        buf.desiredCol = buf.col;
      }
    }

    applyOperatorRange(op, start, end, linewise) {
      const buf = this.curBuf();
      if (op !== "y" && buf.readonly) {
        this.setMessage("E21: Buffer is readonly", "is-error");
        return;
      }

      if (op === ">" || op === "<") {
        this.snapshotUndo();
        for (let r = start.row; r <= end.row; r++) {
          if (op === ">") {
            buf.lines[r] = "  " + buf.lines[r];
          } else {
            buf.lines[r] = buf.lines[r].replace(/^ {1,2}/, "");
          }
        }
        buf.modified = true;
        return;
      }

      if (linewise) {
        const sliced = buf.lines.slice(start.row, end.row + 1);
        this.setRegister(sliced.join("\n"), true);
        if (op === "y") {
          this.setMessage(`${sliced.length} line${sliced.length > 1 ? "s" : ""} yanked`, "is-muted");
          return;
        }
        this.snapshotUndo();
        if (op === "c") {
          const indent = (buf.lines[start.row].match(/^(\s*)/) || ["", ""])[1];
          buf.lines.splice(start.row, end.row - start.row + 1, indent);
          buf.row = start.row;
          buf.col = indent.length;
          buf.modified = true;
          this.mode = "INSERT";
          this.setMessage("-- INSERT --", "is-info");
          return;
        }
        // op === 'd'
        buf.lines.splice(start.row, end.row - start.row + 1);
        if (buf.lines.length === 0) buf.lines.push("");
        buf.row = this.clamp(start.row, 0, buf.lines.length - 1);
        buf.col = this.firstNonBlank(buf.lines[buf.row]);
        buf.modified = true;
        return;
      }

      // Charwise
      let text = "";
      if (start.row === end.row) {
        text = buf.lines[start.row].slice(start.col, end.col);
      } else {
        const parts = [
          buf.lines[start.row].slice(start.col),
          ...buf.lines.slice(start.row + 1, end.row),
          buf.lines[end.row].slice(0, end.col),
        ];
        text = parts.join("\n");
      }
      this.setRegister(text, false);

      if (op === "y") {
        this.setMessage(`Yanked ${text.length} chars`, "is-muted");
        return;
      }

      this.snapshotUndo();
      const head = buf.lines[start.row].slice(0, start.col);
      const tail = buf.lines[end.row].slice(end.col);
      buf.lines.splice(start.row, end.row - start.row + 1, head + tail);
      buf.row = start.row;
      buf.col = start.col;
      buf.modified = true;

      if (op === "c") {
        this.mode = "INSERT";
        this.setMessage("-- INSERT --", "is-info");
      } else {
        this.clampColToLine();
      }
    }

    execVisualOperator(k) {
      const buf = this.curBuf();
      const range = this.getVisualRange();
      const linewise = this.mode === "V-LINE";
      this.mode = "NORMAL";
      this.visualAnchor = null;
      if (!range) return;

      if (k === "~") {
        if (buf.readonly) return;
        this.snapshotUndo();
        for (let r = range.start.row; r <= range.end.row; r++) {
          const ln = buf.lines[r];
          const c0 = linewise || r > range.start.row ? 0 : range.start.col;
          const c1 = linewise || r < range.end.row ? ln.length : range.end.col + 1;
          const seg = ln
            .slice(c0, c1)
            .split("")
            .map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()))
            .join("");
          buf.lines[r] = ln.slice(0, c0) + seg + ln.slice(c1);
        }
        buf.modified = true;
        return;
      }

      const op = k === "x" ? "d" : k;
      const end = linewise
        ? range.end
        : { row: range.end.row, col: range.end.col + 1 };
      this.applyOperatorRange(op, range.start, end, linewise);
    }

    getVisualRange() {
      const buf = this.curBuf();
      if (!buf || !this.visualAnchor) return null;
      let a = { row: this.visualAnchor.row, col: this.visualAnchor.col };
      let b = { row: buf.row, col: buf.col };
      if (b.row < a.row || (b.row === a.row && b.col < a.col)) {
        [a, b] = [b, a];
      }
      return { start: a, end: b };
    }

    setRegister(text, linewise) {
      this.register = { text, linewise };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
    }

    // ---- Command-Line Mode (: / ?) ----
    handleCommandKey(e) {
      const k = e.key;
      if (k === "Escape" || (e.ctrlKey && (k === "[" || k === "c"))) {
        this.mode = "NORMAL";
        this.cmdText = "";
        this.setMessage("", "");
        this.render();
        return;
      }
      if (k === "Enter") {
        const prefix = this.cmdPrefix;
        const text = this.cmdText;
        this.mode = "NORMAL";
        this.cmdText = "";
        if (text.trim()) {
          this.cmdHistory.push(prefix + text);
        }
        if (prefix === ":") {
          this.execExCommand(text.trim());
        } else {
          this.runSearch(text, prefix === "/" ? 1 : -1, false);
        }
        this.render();
        this.scrollCursorIntoView();
        return;
      }
      if (k === "Backspace") {
        if (this.cmdText.length === 0) {
          this.mode = "NORMAL";
        } else {
          this.cmdText = this.cmdText.slice(0, -1);
        }
        this.render();
        return;
      }
      if (k === "Tab" && this.cmdPrefix === ":") {
        this.completeExCommand();
        this.render();
        return;
      }
      if (k === "ArrowUp") {
        if (this.cmdHistIdx > 0) {
          this.cmdHistIdx--;
          const item = this.cmdHistory[this.cmdHistIdx];
          if (item && item[0] === this.cmdPrefix) this.cmdText = item.slice(1);
        }
        this.render();
        return;
      }
      if (k === "ArrowDown") {
        if (this.cmdHistIdx < this.cmdHistory.length - 1) {
          this.cmdHistIdx++;
          const item = this.cmdHistory[this.cmdHistIdx];
          if (item && item[0] === this.cmdPrefix) this.cmdText = item.slice(1);
        } else {
          this.cmdHistIdx = this.cmdHistory.length;
          this.cmdText = "";
        }
        this.render();
        return;
      }
      if (k.length === 1 && !e.ctrlKey && !e.altKey) {
        this.cmdText += k;
        // Live incremental search highlight!
        if (this.cmdPrefix === "/" || this.cmdPrefix === "?") {
          this.search.pattern = this.cmdText;
          this.recomputeSearchMatches();
        }
        this.render();
      }
    }

    completeExCommand() {
      const raw = this.cmdText;
      const m = raw.match(/^(e|edit|colorscheme|colo|set)\s+(.*)$/);
      if (m) {
        const cmd = m[1];
        const arg = m[2];
        if (cmd === "colorscheme" || cmd === "colo") {
          const hit = THEMES.find((t) => t.startsWith(arg.toLowerCase()));
          if (hit) this.cmdText = `${cmd} ${hit}`;
        } else if (cmd === "e" || cmd === "edit") {
          const files = this.vfs.listAllFiles(true).map((p) => this.vfs.relativeFromHome(p));
          const hit = files.find((f) => f.toLowerCase().startsWith(arg.toLowerCase()));
          if (hit) this.cmdText = `${cmd} ${hit}`;
        } else if (cmd === "set") {
          const opts = ["number", "nonumber", "relativenumber", "norelativenumber", "rnu", "nornu", "wrap", "nowrap", "crt", "nocrt", "hlsearch", "nohlsearch"];
          const hit = opts.find((o) => o.startsWith(arg.toLowerCase()));
          if (hit) this.cmdText = `set ${hit}`;
        }
      } else {
        const cmds = ["write", "quit", "wq", "edit", "bnext", "bprev", "bdelete", "ls", "help", "colorscheme", "set", "nohlsearch", "Ex", "Telescope", "home", "term"];
        const hit = cmds.find((c) => c.startsWith(raw));
        if (hit) this.cmdText = hit;
      }
    }

    execExCommand(cmd) {
      if (!cmd) return;
      const buf = this.curBuf();

      // :<number> jump to line
      if (/^\d+$/.test(cmd)) {
        this.pushJump();
        buf.row = this.clamp(parseInt(cmd, 10) - 1, 0, buf.lines.length - 1);
        buf.col = this.firstNonBlank(buf.lines[buf.row]);
        return;
      }

      // :!<shell cmd>
      if (cmd.startsWith("!")) {
        const shCmd = cmd.slice(1).trim();
        if (this.cb.onShellBang && shCmd) {
          const out = this.cb.onShellBang(shCmd);
          this.setMessage(out || `[ran: ${shCmd}]`, "is-info");
        }
        return;
      }

      // :s/pat/rep/flags or :%s/pat/rep/flags
      const subMatch = cmd.match(/^(%?)s\/([^/]+)\/([^/]*)(?:\/([gi]*))?$/);
      if (subMatch) {
        if (buf.readonly) {
          this.setMessage("E21: Buffer is readonly", "is-error");
          return;
        }
        const whole = subMatch[1] === "%";
        const pat = subMatch[2];
        const rep = subMatch[3];
        const flags = subMatch[4] || "";
        try {
          const re = new RegExp(pat, flags);
          this.snapshotUndo();
          let count = 0;
          const rStart = whole ? 0 : buf.row;
          const rEnd = whole ? buf.lines.length - 1 : buf.row;
          for (let r = rStart; r <= rEnd; r++) {
            const next = buf.lines[r].replace(re, (...args) => {
              count++;
              return rep;
            });
            buf.lines[r] = next;
          }
          if (count > 0) {
            buf.modified = true;
            this.setMessage(`${count} substitution${count > 1 ? "s" : ""}`, "is-info");
          } else {
            this.setMessage(`E486: Pattern not found: ${pat}`, "is-error");
          }
        } catch (err) {
          this.setMessage(`Regex error: ${err.message}`, "is-error");
        }
        return;
      }

      const parts = cmd.split(/\s+/);
      const name = parts[0];
      const arg = parts.slice(1).join(" ");

      if (name === "w" || name === "write") {
        this.writeBuffer(arg);
        return;
      }
      if (name === "q" || name === "quit") {
        this.quitBuffer(false, false);
        return;
      }
      if (name === "q!" || name === "quit!") {
        this.quitBuffer(true, false);
        return;
      }
      if (name === "qa" || name === "qall") {
        this.quitBuffer(false, true);
        return;
      }
      if (name === "qa!" || name === "qall!") {
        this.quitBuffer(true, true);
        return;
      }
      if (name === "wq" || name === "x") {
        if (this.writeBuffer(arg)) this.quitBuffer(true, false);
        return;
      }
      if (name === "wq!") {
        this.writeBuffer(arg);
        this.quitBuffer(true, false);
        return;
      }
      if (name === "e" || name === "edit") {
        if (!arg) {
          this.setMessage("Usage: :e <filename>", "is-warn");
          return;
        }
        this.pushJump();
        const abs = this.vfs.normalizePath(arg, this.vfs.HOME);
        this.openFile(abs);
        return;
      }
      if (name === "enew") {
        this.pushJump();
        this.openFile(this.vfs.HOME + "/scratch.txt");
        return;
      }
      if (name === "bn" || name === "bnext") {
        this.switchBuffer(1);
        return;
      }
      if (name === "bp" || name === "bprev") {
        this.switchBuffer(-1);
        return;
      }
      if (name === "bd" || name === "bdelete" || name === "bd!") {
        this.closeCurrentBuffer(name.endsWith("!"));
        return;
      }
      if (name === "ls" || name === "buffers") {
        const list = this.buffers
          .map((b, i) => `${i + 1}${i === this.activeBufIdx ? "%a" : "  "} "${this.vfs.displayPath(b.path)}"${b.modified ? " [+]" : ""}`)
          .join("  |  ");
        this.setMessage(list, "is-info");
        return;
      }
      if (name === "noh" || name === "nohlsearch") {
        this.search.pattern = "";
        this.search.matches = [];
        this.setMessage("Search highlight cleared", "is-muted");
        return;
      }
      if (name === "colo" || name === "colorscheme") {
        if (!arg) {
          this.setMessage(`Themes: ${THEMES.join("  ")}`, "is-info");
          return;
        }
        const t = arg.toLowerCase();
        if (THEMES.includes(t)) {
          if (this.cb.onTheme) this.cb.onTheme(t);
          this.setMessage(`colorscheme: ${t}`, "is-info");
        } else {
          this.setMessage(`E185: Cannot find color scheme '${arg}'. Available: ${THEMES.join(", ")}`, "is-error");
        }
        return;
      }
      if (name === "set") {
        this.execSetOption(arg);
        return;
      }
      if (name === "h" || name === "help") {
        this.pushJump();
        this.openHelpBuffer();
        return;
      }
      if (name === "Ex" || name === "Explore" || name === "NvimTreeToggle") {
        this.toggleTree();
        return;
      }
      if (name === "Telescope" || name === "Files") {
        this.openTelescope();
        return;
      }
      if (name === "term" || name === "sh" || name === "shell") {
        if (this.cb.onExitToShell) this.cb.onExitToShell();
        return;
      }
      if (name === "home") {
        window.location.href = (this.vfs.data.basePath || "") + "/";
        return;
      }

      this.setMessage(`E492: Not an editor command: ${cmd}`, "is-error");
    }

    execSetOption(arg) {
      const opt = (arg || "").trim();
      if (!opt) {
        this.setMessage(
          `number=${this.opts.number} rnu=${this.opts.relativenumber} wrap=${this.opts.wrap} crt=${this.opts.crt}`,
          "is-info"
        );
        return;
      }
      const toggle = opt.endsWith("!");
      const clean = toggle ? opt.slice(0, -1) : opt;
      const setOpt = (key, val) => {
        this.opts[key] = toggle ? !this.opts[key] : val;
      };
      if (clean === "rnu" || clean === "relativenumber") setOpt("relativenumber", true);
      else if (clean === "nornu" || clean === "norelativenumber") setOpt("relativenumber", false);
      else if (clean === "nu" || clean === "number") setOpt("number", true);
      else if (clean === "nonu" || clean === "nonumber") setOpt("number", false);
      else if (clean === "wrap") setOpt("wrap", true);
      else if (clean === "nowrap") setOpt("wrap", false);
      else if (clean === "crt") setOpt("crt", true);
      else if (clean === "nocrt") setOpt("crt", false);
      else if (clean === "hlsearch" || clean === "hls") setOpt("hlsearch", true);
      else if (clean === "nohlsearch" || clean === "nohls") setOpt("hlsearch", false);
      else {
        this.setMessage(`E518: Unknown option: ${opt}`, "is-error");
        return;
      }
      document.body.classList.toggle("vim-wrap", this.opts.wrap);
      document.body.classList.toggle("crt-mode", this.opts.crt);
      this.setMessage(`set ${opt}`, "is-info");
    }

    writeBuffer(newPathArg) {
      const buf = this.curBuf();
      if (!buf) return false;
      if (buf.readonly && !newPathArg) {
        this.setMessage("E45: 'readonly' option is set", "is-error");
        return false;
      }
      const targetPath = newPathArg
        ? this.vfs.normalizePath(newPathArg, this.vfs.HOME)
        : buf.path;
      const content = buf.lines.join("\n");
      this.vfs.writeFile(targetPath, content);
      buf.path = targetPath;
      buf.filetype = detectFiletype(targetPath);
      buf.modified = false;
      buf.isNew = false;
      this.setMessage(
        `"${this.vfs.displayPath(targetPath)}" ${buf.lines.length}L, ${content.length}B written`,
        "is-info"
      );
      if (this.treeOpen) {
        this.buildTreeItems();
        this.renderTree();
      }
      return true;
    }

    closeCurrentBuffer(force) {
      const buf = this.curBuf();
      if (!buf) return;
      if (buf.modified && !force) {
        this.setMessage("E37: No write since last change (add ! to override)", "is-error");
        return;
      }
      this.buffers.splice(this.activeBufIdx, 1);
      if (this.buffers.length === 0) {
        this.activeBufIdx = -1;
        if (this.cb.onExitToShell) this.cb.onExitToShell();
        return;
      }
      this.activeBufIdx = Math.max(0, this.activeBufIdx - 1);
      this.recomputeSearchMatches();
      this.render();
    }

    quitBuffer(force, all) {
      if (all) {
        const dirty = this.buffers.some((b) => b.modified);
        if (dirty && !force) {
          this.setMessage("E37: No write since last change (use :qa! to override)", "is-error");
          return;
        }
        this.buffers = [];
        this.activeBufIdx = -1;
        if (this.cb.onExitToShell) this.cb.onExitToShell();
        return;
      }
      const buf = this.curBuf();
      if (buf && buf.modified && !force) {
        this.setMessage("E37: No write since last change (add ! to override)", "is-error");
        return;
      }
      if (this.buffers.length > 1) {
        this.closeCurrentBuffer(true);
      } else {
        this.buffers = [];
        this.activeBufIdx = -1;
        if (this.cb.onExitToShell) this.cb.onExitToShell();
      }
    }

    switchBuffer(delta) {
      if (this.buffers.length <= 1) return;
      this.activeBufIdx = (this.activeBufIdx + delta + this.buffers.length) % this.buffers.length;
      this.recomputeSearchMatches();
      this.render();
      this.scrollCursorIntoView();
    }

    // ---- Search ----
    recomputeSearchMatches() {
      const buf = this.curBuf();
      this.search.matches = [];
      if (!buf || !this.search.pattern) return;
      let re;
      try {
        re = new RegExp(this.search.pattern, "gi");
      } catch (_) {
        const esc = this.search.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        re = new RegExp(esc, "gi");
      }
      buf.lines.forEach((ln, row) => {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(ln)) !== null) {
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          this.search.matches.push({ row, start: m.index, end: m.index + m[0].length });
        }
      });
    }

    runSearch(pattern, dir, wholeWord) {
      this.search.pattern = wholeWord
        ? "\\b" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b"
        : pattern;
      this.search.dir = dir;
      this.recomputeSearchMatches();
      if (!this.search.matches.length) {
        this.setMessage(`E486: Pattern not found: ${pattern}`, "is-error");
        return;
      }
      this.pushJump();
      this.jumpSearchMatch(1);
    }

    jumpSearchMatch(stepDir) {
      const buf = this.curBuf();
      if (!buf || !this.search.matches.length) {
        this.setMessage("No active search pattern", "is-warn");
        return;
      }
      const dir = this.search.dir * stepDir;
      const ms = this.search.matches;
      let idx = -1;
      let wrapped = false;

      if (dir > 0) {
        idx = ms.findIndex(
          (m) => m.row > buf.row || (m.row === buf.row && m.start > buf.col)
        );
        if (idx < 0) {
          idx = 0;
          wrapped = true;
        }
      } else {
        for (let i = ms.length - 1; i >= 0; i--) {
          if (ms[i].row < buf.row || (ms[i].row === buf.row && ms[i].start < buf.col)) {
            idx = i;
            break;
          }
        }
        if (idx < 0) {
          idx = ms.length - 1;
          wrapped = true;
        }
      }

      this.search.activeIdx = idx;
      buf.row = ms[idx].row;
      buf.col = ms[idx].start;
      buf.desiredCol = buf.col;
      const wrapMsg = wrapped
        ? dir > 0
          ? " (search hit BOTTOM, continuing at TOP)"
          : " (search hit TOP, continuing at BOTTOM)"
        : "";
      this.setMessage(`/${this.search.pattern}  [${idx + 1}/${ms.length}]${wrapMsg}`, "is-muted");
    }

    // ---- Scrolling ----
    scrollCursorIntoView() {
      const curEl = this.elViewport.querySelector(".vim-line.current");
      if (!curEl) return;
      const vp = this.elViewport;
      const top = curEl.offsetTop;
      const bottom = top + curEl.offsetHeight;
      const pad = 44;
      if (top - pad < vp.scrollTop) {
        vp.scrollTop = Math.max(0, top - pad);
      } else if (bottom + pad > vp.scrollTop + vp.clientHeight) {
        vp.scrollTop = bottom + pad - vp.clientHeight;
      }
    }

    scrollCursorAlign(kind) {
      const curEl = this.elViewport.querySelector(".vim-line.current");
      if (!curEl) return;
      const vp = this.elViewport;
      if (kind === "z") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - vp.clientHeight / 2);
      } else if (kind === "t") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - 8);
      } else if (kind === "b") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - vp.clientHeight + 36);
      }
    }

    // ---- Rendering ----
    render() {
      if (!this.active) return;
      const buf = this.curBuf();
      if (!buf) return;

      this.renderBufferline();
      this.renderViewport(buf);
      this.renderStatusline(buf);
      this.renderCmdline();
      if (this.treeOpen) this.renderTree();
    }

    renderBufferline() {
      let html = "";
      this.buffers.forEach((b, i) => {
        const name = b.path === "[Help]" ? "[Help]" : b.path.split("/").pop();
        const active = i === this.activeBufIdx ? "active" : "";
        const mod = b.modified ? `<span class="vim-tab-mod">●</span>` : "";
        html +=
          `<div class="vim-tab ${active}" data-bidx="${i}">` +
          `<span class="vim-tab-icon">◈</span>` +
          `<span>${escapeHtml(name)}</span>${mod}` +
          `<span class="vim-tab-close" data-bclose="${i}" title="Close buffer">×</span>` +
          `</div>`;
      });

      html +=
        `<div class="vim-bufferline-right">` +
        `<button type="button" class="vim-bufferline-btn" data-act="tree" title="Toggle Explorer (Space+e)">Explorer</button>` +
        `<button type="button" class="vim-bufferline-btn" data-act="find" title="Telescope (Space+ff)">Find</button>` +
        `<button type="button" class="vim-bufferline-btn" data-act="help" title="Keybindings (Space+?)">Keys</button>` +
        `</div>`;

      this.elBufferline.innerHTML = html;

      this.elBufferline.querySelectorAll(".vim-tab").forEach((tab) => {
        tab.addEventListener("click", (e) => {
          if (e.target.dataset.bclose !== undefined) {
            const idx = parseInt(e.target.dataset.bclose, 10);
            this.activeBufIdx = idx;
            this.closeCurrentBuffer(false);
            return;
          }
          this.activeBufIdx = parseInt(tab.dataset.bidx, 10);
          this.recomputeSearchMatches();
          this.render();
        });
      });

      this.elBufferline.querySelectorAll(".vim-bufferline-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.dataset.act;
          if (act === "tree") this.toggleTree();
          if (act === "find") this.openTelescope();
          if (act === "help") this.openWhichKey();
        });
      });
    }

    renderViewport(buf) {
      const visRange =
        this.mode === "VISUAL" || this.mode === "V-LINE" ? this.getVisualRange() : null;
      const isVLine = this.mode === "V-LINE";

      // Index search matches by row for fast lookup
      const searchByRow = new Map();
      if (this.opts.hlsearch && this.search.matches.length) {
        this.search.matches.forEach((m, idx) => {
          if (!searchByRow.has(m.row)) searchByRow.set(m.row, []);
          searchByRow.get(m.row).push({ ...m, isCur: idx === this.search.activeIdx });
        });
      }

      const parts = [];
      for (let r = 0; r < buf.lines.length; r++) {
        const isCurRow = r === buf.row;
        const lineText = buf.lines[r];

        // Gutter number
        let gutterHtml = "";
        if (this.opts.number || this.opts.relativenumber) {
          const num =
            this.opts.relativenumber && !isCurRow ? Math.abs(r - buf.row) : r + 1;
          gutterHtml = `<span class="vim-gutter">${num}</span>`;
        }

        const codeHtml = this.renderLineCode(
          lineText,
          r,
          buf,
          isCurRow,
          visRange,
          isVLine,
          searchByRow.get(r)
        );

        parts.push(
          `<div class="vim-line${isCurRow ? " current" : ""}" data-row="${r}">${gutterHtml}<span class="vim-code">${codeHtml}</span></div>`
        );
      }

      // Authentic Vim tilde lines below EOF
      const padTildes = Math.max(4, 18 - buf.lines.length);
      for (let i = 0; i < padTildes; i++) {
        parts.push(
          `<div class="vim-line"><span class="vim-gutter tilde">~</span><span class="vim-code"></span></div>`
        );
      }

      this.elViewport.innerHTML = parts.join("");
    }

    renderLineCode(lineText, row, buf, isCurRow, visRange, isVLine, rowMatches) {
      const len = lineText.length;
      const baseCls = tokenizeLineClasses(lineText, buf.filetype);
      const needsExtraSlot = isCurRow && (len === 0 || (this.mode === "INSERT" && buf.col >= len) || (this.mode === "REPLACE" && buf.col >= len));
      const total = needsExtraSlot ? Math.max(len, buf.col + 1) : Math.max(len, 1);

      const chars = [];
      const clsArr = [];

      for (let c = 0; c < total; c++) {
        const ch = c < len ? lineText[c] : " ";
        let cls = c < len ? baseCls[c] : "";

        // Search highlight
        if (rowMatches && c < len) {
          for (const m of rowMatches) {
            if (c >= m.start && c < m.end) {
              cls = (cls ? cls + " " : "") + (m.isCur ? "v-search-cur" : "v-search");
              break;
            }
          }
        }

        // Visual selection
        if (visRange && row >= visRange.start.row && row <= visRange.end.row) {
          let inVis = false;
          if (isVLine) {
            inVis = true;
          } else if (visRange.start.row === visRange.end.row) {
            inVis = c >= visRange.start.col && c <= visRange.end.col;
          } else if (row === visRange.start.row) {
            inVis = c >= visRange.start.col;
          } else if (row === visRange.end.row) {
            inVis = c <= visRange.end.col;
          } else {
            inVis = true;
          }
          if (inVis) cls = (cls ? cls + " " : "") + "v-visual";
        }

        // Cursor overlay
        if (isCurRow && c === buf.col && !this.treeFocused) {
          const curClass =
            this.mode === "INSERT"
              ? "v-cur-insert"
              : this.mode === "REPLACE"
              ? "v-cur-replace"
              : "v-cur-normal";
          cls = (cls ? cls + " " : "") + curClass;
        }

        chars.push(ch);
        clsArr.push(cls);
      }

      // Coalesce runs with identical class
      let html = "";
      let i = 0;
      while (i < total) {
        const curCls = clsArr[i];
        let j = i + 1;
        while (j < total && clsArr[j] === curCls) j++;
        const chunk = escapeHtml(chars.slice(i, j).join(""));
        html += curCls ? `<span class="${curCls}">${chunk}</span>` : chunk;
        i = j;
      }
      return html;
    }

    renderStatusline(buf) {
      const modeClassMap = {
        NORMAL: "",
        INSERT: "mode-insert",
        VISUAL: "mode-visual",
        "V-LINE": "mode-visual",
        COMMAND: "mode-command",
        REPLACE: "mode-replace",
      };
      const pct =
        buf.lines.length <= 1
          ? "All"
          : buf.row === 0
          ? "Top"
          : buf.row === buf.lines.length - 1
          ? "Bot"
          : Math.round(((buf.row + 1) / buf.lines.length) * 100) + "%";

      const showcmd = `${this.countStr}${this.operator}${this.pendingPrefix === " " ? "<Spc>" : this.pendingPrefix}`;

      // Live LSP-like gd hint badge!
      let gdBadge = "";
      if (this.mode === "NORMAL") {
        const target = this.currentLineTarget();
        if (target) {
          const label =
            target.type === "file"
              ? this.vfs.relativeFromHome(target.path)
              : target.url.length > 42
              ? target.url.slice(0, 39) + "..."
              : target.url;
          gdBadge = `<span class="sl-gd-badge">gd → ${escapeHtml(label)}</span>`;
        }
      }

      const fileDisp =
        (buf.path === "[Help]" ? "[Help]" : this.vfs.displayPath(buf.path)) +
        (buf.modified ? " [+]" : "") +
        (buf.readonly ? " [RO]" : "");

      this.elStatusline.innerHTML =
        `<span class="sl-mode ${modeClassMap[this.mode] || ""}">${this.mode}</span>` +
        `<span class="sl-branch">⎇ main</span>` +
        `<span class="sl-file">${escapeHtml(fileDisp)}</span>` +
        gdBadge +
        `<span class="sl-spacer"></span>` +
        (showcmd ? `<span class="sl-showcmd">${escapeHtml(showcmd)}</span>` : "") +
        `<span class="sl-meta">${escapeHtml(buf.filetype)} · utf-8</span>` +
        `<span class="sl-pos">${buf.row + 1}:${buf.col + 1} · ${pct}</span>`;
    }

    renderCmdline() {
      this.elCmdline.className = "vim-cmdline";
      if (this.mode === "COMMAND") {
        this.elCmdline.innerHTML = `${escapeHtml(this.cmdPrefix)}${escapeHtml(this.cmdText)}<span class="v-cur-normal">&nbsp;</span>`;
      } else {
        if (this.messageType) this.elCmdline.classList.add(this.messageType);
        this.elCmdline.textContent = this.message;
      }
    }
  }

  window.TermVimEditor = VimEditor;
})();
