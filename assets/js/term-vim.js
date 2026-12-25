/* ==========================================================================
   Neovim-Inspired Modal Editor Engine (term-vim.js)
   Supports Normal / Insert / Visual / V-Line / Command / Replace modes,
   counts, motions, operators, text objects, undo/redo, jump list (C-o/C-i),
   split windows (Ctrl-w), netrw directory explorer, LSP-style gd & K, Telescope.
   ========================================================================== */

(function () {
  "use strict";

  const THEMES = ["tokyonight", "kanagawa", "catppuccin", "gruvbox", "nord", "amber"];

  const HELP_CONTENT = [
    `================================================================================`,
    `*neovim-help.txt*    Daichi Yashima Terminal Portfolio — Vim Quick Reference`,
    `================================================================================`,
    ``,
    `1. JUMPING, NETRW & WINDOWS`,
    `   gd  /  gf  /  <C-]>   Go to definition: open file, paper, or URL under cursor`,
    `   gx                    Open URL under cursor in a new browser tab`,
    `   K                     Hover preview for paper abstract or target file`,
    `   <C-o> / <C-i>         Jump backward / forward in jumplist`,
    `   -  /  <Space>e / :Ex  Open netrw directory explorer (in-buffer, no sidebar)`,
    `   :Vex / :Sex           Open netrw in vertical / horizontal split`,
    `   <C-w>v / <C-w>s       Vertical (:vsp) / horizontal (:sp) split`,
    `   <C-w>h/j/k/l          Move focus left / down / up / right between splits`,
    `   <C-w>w / <C-w>W       Cycle next / previous split window`,
    `   <C-w>q / <C-w>o       Close current window / close all other windows (:only)`,
    `   <C-w>x / <C-w>p       Swap with next window / jump to previous window`,
    `   <Space>ff / <C-p>     Telescope fuzzy finder across all files & papers`,
    `   <Space>?  / g?        Toggle Which-Key cheat sheet`,
    `   ]b / [b / gt / gT     Next / previous open buffer`,
    ``,
    `   Inside netrw:`,
    `   <CR> / gd             Open file or enter directory`,
    `   -                     Go up to parent directory`,
    `   v / o                 Open entry in vertical / horizontal split`,
    `   gh                    Toggle hidden dotfiles`,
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
    `   :q  :q!  :qa  :wq     Close window / quit back to zsh`,
    `   :e <file|dir>         Open file or netrw directory`,
    `   :vsp / :sp [file]     Vertical / horizontal split`,
    `   :%s/old/new/g         Substitute across entire buffer`,
    `   :colo <theme>         Switch colorscheme (tokyonight, kanagawa, catppuccin,`,
    `                         gruvbox, nord, amber)`,
    `   :set rnu! / wrap! / crt!   Toggle relative numbers, line wrap, CRT glow`,
    `   :home                 Return to main academic site`,
    ``,
  ].join("\n");

  const WHICHKEY_GROUPS = [
    {
      title: "Jump & Netrw",
      items: [
        ["gd / gf", "Go to file, paper, or URL"],
        ["K", "Hover preview abstract/file"],
        ["- / :Ex", "Open netrw dir listing"],
        ["Ctrl-o / Ctrl-i", "Jumplist back / forward"],
        ["Space f f", "Telescope fuzzy finder"],
        ["]b / [b", "Next / prev buffer"],
      ],
    },
    {
      title: "Windows (Ctrl-w)",
      items: [
        ["Ctrl-w v / s", "Vertical / horizontal split"],
        ["Ctrl-w h j k l", "Move focus across splits"],
        ["Ctrl-w w / p", "Next / previous window"],
        ["Ctrl-w q / o", "Close split / only (:only)"],
        ["Ctrl-w x", "Swap split with next"],
        [":Vex / :Sex", "Split netrw explorer"],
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
        [":w / :q / :wq", "Write / close window"],
        [":e <file|dir>", "Open file or netrw dir"],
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
    } else if (filetype === "netrw") {
      if (line.startsWith('"')) {
        paint(0, n, "tok-comment");
      } else if (line.endsWith("/")) {
        paint(0, n, "tok-h1");
      } else if (line.startsWith(".")) {
        paint(0, n, "tok-key");
      } else {
        paint(0, n, "tok-ref");
      }
      return cls;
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
      this.winRoot = null;
      this.activeWinId = null;
      this.prevWinId = null;
      this._nextWinId = 1;
      this.netrwShowHidden = true;
      this.mode = "NORMAL"; // NORMAL | INSERT | VISUAL | V-LINE | COMMAND | REPLACE
      this.countStr = "";
      this.operator = ""; // d | c | y | > | <
      this.pendingPrefix = ""; // g | f | F | t | T | r | z | space | [ | ] | i | a | C-w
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

      // Modals state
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
      // Click inside any split window focuses it and moves cursor; double-click triggers gd/netrw open
      this.elViewport.addEventListener("mousedown", (e) => {
        if (!this.active) return;
        this.hideHover();
        const winEl = e.target.closest(".vim-win[data-win-id]");
        if (winEl) {
          const clickedId = parseInt(winEl.dataset.winId, 10);
          if (!Number.isNaN(clickedId) && clickedId !== this.activeWinId) {
            this.focusWindow(clickedId);
          }
        }
        const lineEl = e.target.closest(".vim-line[data-row]");
        if (!lineEl) {
          this.render();
          return;
        }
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
        this.syncActiveWinCursorFromBuf();
        this.render();
      });

      this.elViewport.addEventListener("dblclick", (e) => {
        if (!this.active || this.mode !== "NORMAL") return;
        const buf = this.curBuf();
        if (buf && buf.isNetrw) {
          this.activateNetrwLine("current");
          return;
        }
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
      const w = this.activeWin();
      if (w && this.buffers[w.bufIdx]) {
        this.activeBufIdx = w.bufIdx;
        return this.buffers[w.bufIdx];
      }
      return this.buffers[this.activeBufIdx] || null;
    }

    // ---- Split Window Tree Management ----
    getAllWindows(node) {
      const root = node === undefined ? this.winRoot : node;
      if (!root) return [];
      if (root.type === "win") return [root];
      const out = [];
      for (const ch of root.children) {
        out.push(...this.getAllWindows(ch));
      }
      return out;
    }

    activeWin() {
      const wins = this.getAllWindows();
      if (!wins.length) return null;
      const found = wins.find((w) => w.id === this.activeWinId);
      if (found) return found;
      this.activeWinId = wins[0].id;
      return wins[0];
    }

    syncActiveWinCursorFromBuf() {
      const w = this.activeWin();
      const buf = w && this.buffers[w.bufIdx];
      if (!w || !buf) return;
      w.row = buf.row;
      w.col = buf.col;
      w.desiredCol = buf.desiredCol;
    }

    attachBufToActiveWin(bufIdx) {
      const buf = this.buffers[bufIdx];
      if (!buf) return;
      this.activeBufIdx = bufIdx;
      if (!this.winRoot) {
        const w = {
          type: "win",
          id: this._nextWinId++,
          bufIdx,
          row: buf.row,
          col: buf.col,
          desiredCol: buf.desiredCol,
          scrollTop: 0,
        };
        this.winRoot = w;
        this.activeWinId = w.id;
      } else {
        const w = this.activeWin();
        w.bufIdx = bufIdx;
        w.row = buf.row;
        w.col = buf.col;
        w.desiredCol = buf.desiredCol;
      }
    }

    saveAllWindowScrolls() {
      if (!this.elViewport) return;
      const winMap = new Map(this.getAllWindows().map((w) => [w.id, w]));
      this.elViewport.querySelectorAll(".vim-win[data-win-id]").forEach((el) => {
        const id = parseInt(el.dataset.winId, 10);
        const body = el.querySelector(".vim-win-body");
        const w = winMap.get(id);
        if (w && body) w.scrollTop = body.scrollTop;
      });
    }

    focusWindow(winId) {
      const wins = this.getAllWindows();
      const target = wins.find((w) => w.id === winId);
      if (!target) return;
      this.syncActiveWinCursorFromBuf();
      this.saveAllWindowScrolls();
      if (this.activeWinId && this.activeWinId !== winId) {
        this.prevWinId = this.activeWinId;
      }
      this.activeWinId = target.id;
      this.activeBufIdx = target.bufIdx;
      const buf = this.buffers[target.bufIdx];
      if (buf) {
        buf.row = this.clamp(target.row, 0, Math.max(0, buf.lines.length - 1));
        buf.col = this.clamp(target.col, 0, Math.max(0, (buf.lines[buf.row] || "").length - 1));
        buf.desiredCol = target.desiredCol || buf.col;
      }
      this.mode = "NORMAL";
      this.visualAnchor = null;
      this.clearPending();
      this.recomputeSearchMatches();
      this.render();
    }

    splitWindow(dir, targetPath) {
      this.syncActiveWinCursorFromBuf();
      this.saveAllWindowScrolls();
      const curW = this.activeWin();
      if (!curW) return;

      const newWin = {
        type: "win",
        id: this._nextWinId++,
        bufIdx: curW.bufIdx,
        row: curW.row,
        col: curW.col,
        desiredCol: curW.desiredCol,
        scrollTop: curW.scrollTop,
      };

      const insertInto = (node) => {
        if (node.type === "win") {
          if (node.id === curW.id) {
            return { type: "split", dir, children: [node, newWin] };
          }
          return node;
        }
        const directIdx = node.children.findIndex(
          (ch) => ch.type === "win" && ch.id === curW.id
        );
        if (directIdx >= 0 && node.dir === dir) {
          const nextChildren = [...node.children];
          nextChildren.splice(directIdx + 1, 0, newWin);
          return { ...node, children: nextChildren };
        }
        return { ...node, children: node.children.map(insertInto) };
      };

      this.winRoot = insertInto(this.winRoot);
      this.prevWinId = curW.id;
      this.activeWinId = newWin.id;
      this.activeBufIdx = newWin.bufIdx;

      if (targetPath) {
        this.openFile(targetPath);
      } else {
        this.render();
      }
    }

    closeWindow(winId, force) {
      const wins = this.getAllWindows();
      if (wins.length <= 1) {
        this.quitBuffer(force, true);
        return;
      }

      const idToClose = winId || this.activeWinId;
      const idxInList = wins.findIndex((w) => w.id === idToClose);
      this.saveAllWindowScrolls();

      const removeFrom = (node) => {
        if (!node) return null;
        if (node.type === "win") {
          return node.id === idToClose ? null : node;
        }
        const nextChildren = node.children.map(removeFrom).filter(Boolean);
        if (nextChildren.length === 0) return null;
        if (nextChildren.length === 1) return nextChildren[0];
        return { ...node, children: nextChildren };
      };

      this.winRoot = removeFrom(this.winRoot);
      const remaining = this.getAllWindows();
      if (!remaining.length) {
        this.quitBuffer(force, true);
        return;
      }

      const nextWin =
        remaining.find((w) => w.id === this.prevWinId) ||
        remaining[Math.min(Math.max(0, idxInList - 1), remaining.length - 1)] ||
        remaining[0];
      this.activeWinId = nextWin.id;
      this.activeBufIdx = nextWin.bufIdx;
      const buf = this.buffers[nextWin.bufIdx];
      if (buf) {
        buf.row = this.clamp(nextWin.row, 0, Math.max(0, buf.lines.length - 1));
        buf.col = this.clamp(nextWin.col, 0, Math.max(0, (buf.lines[buf.row] || "").length - 1));
      }
      this.recomputeSearchMatches();
      this.render();
    }

    onlyWindow() {
      const curW = this.activeWin();
      if (!curW) return;
      this.syncActiveWinCursorFromBuf();
      this.saveAllWindowScrolls();
      this.winRoot = curW;
      this.prevWinId = null;
      this.setMessage(":only — closed other windows", "is-muted");
      this.render();
    }

    cycleWindow(delta) {
      const wins = this.getAllWindows();
      if (wins.length <= 1) return;
      const idx = wins.findIndex((w) => w.id === this.activeWinId);
      const next = wins[(idx + delta + wins.length) % wins.length];
      if (next) this.focusWindow(next.id);
    }

    swapWindowNext() {
      const wins = this.getAllWindows();
      if (wins.length <= 1) return;
      this.syncActiveWinCursorFromBuf();
      const idx = wins.findIndex((w) => w.id === this.activeWinId);
      const cur = wins[idx];
      const nxt = wins[(idx + 1) % wins.length];
      const tmp = { bufIdx: cur.bufIdx, row: cur.row, col: cur.col, desiredCol: cur.desiredCol, scrollTop: cur.scrollTop };
      cur.bufIdx = nxt.bufIdx;
      cur.row = nxt.row;
      cur.col = nxt.col;
      cur.desiredCol = nxt.desiredCol;
      cur.scrollTop = nxt.scrollTop;
      nxt.bufIdx = tmp.bufIdx;
      nxt.row = tmp.row;
      nxt.col = tmp.col;
      nxt.desiredCol = tmp.desiredCol;
      nxt.scrollTop = tmp.scrollTop;
      this.focusWindow(cur.id);
    }

    moveWindowFocus(dir) {
      const wins = this.getAllWindows();
      if (wins.length <= 1) return;
      const curEl = this.elViewport.querySelector(`.vim-win[data-win-id="${this.activeWinId}"]`);
      if (!curEl) {
        this.cycleWindow(dir === "h" || dir === "k" ? -1 : 1);
        return;
      }
      const curRect = curEl.getBoundingClientRect();
      const curCx = (curRect.left + curRect.right) / 2;
      const curCy = (curRect.top + curRect.bottom) / 2;

      let bestId = null;
      let bestScore = Infinity;

      this.elViewport.querySelectorAll(".vim-win[data-win-id]").forEach((el) => {
        const id = parseInt(el.dataset.winId, 10);
        if (id === this.activeWinId) return;
        const r = el.getBoundingClientRect();
        const cx = (r.left + r.right) / 2;
        const cy = (r.top + r.bottom) / 2;

        let primaryDist = Infinity;
        let overlap = 0;

        if (dir === "h") {
          if (r.right <= curRect.left + 6) {
            primaryDist = curRect.left - r.right;
            overlap = Math.max(0, Math.min(curRect.bottom, r.bottom) - Math.max(curRect.top, r.top));
          }
        } else if (dir === "l") {
          if (r.left >= curRect.right - 6) {
            primaryDist = r.left - curRect.right;
            overlap = Math.max(0, Math.min(curRect.bottom, r.bottom) - Math.max(curRect.top, r.top));
          }
        } else if (dir === "k") {
          if (r.bottom <= curRect.top + 6) {
            primaryDist = curRect.top - r.bottom;
            overlap = Math.max(0, Math.min(curRect.right, r.right) - Math.max(curRect.left, r.left));
          }
        } else if (dir === "j") {
          if (r.top >= curRect.bottom - 6) {
            primaryDist = r.top - curRect.bottom;
            overlap = Math.max(0, Math.min(curRect.right, r.right) - Math.max(curRect.left, r.left));
          }
        }

        if (primaryDist < Infinity) {
          const perpDist = dir === "h" || dir === "l" ? Math.abs(cy - curCy) : Math.abs(cx - curCx);
          const score = primaryDist * 10 + (overlap > 0 ? perpDist * 0.1 : perpDist + 10000);
          if (score < bestScore) {
            bestScore = score;
            bestId = id;
          }
        }
      });

      if (bestId !== null) {
        this.focusWindow(bestId);
      }
    }

    handleWinCmd(k) {
      if (k === "h" || k === "ArrowLeft") {
        this.moveWindowFocus("h");
      } else if (k === "j" || k === "ArrowDown") {
        this.moveWindowFocus("j");
      } else if (k === "k" || k === "ArrowUp") {
        this.moveWindowFocus("k");
      } else if (k === "l" || k === "ArrowRight") {
        this.moveWindowFocus("l");
      } else if (k === "w") {
        this.cycleWindow(1);
      } else if (k === "W") {
        this.cycleWindow(-1);
      } else if (k === "p") {
        if (this.prevWinId) this.focusWindow(this.prevWinId);
      } else if (k === "v") {
        this.splitWindow("v");
      } else if (k === "s") {
        this.splitWindow("h");
      } else if (k === "n") {
        this.splitWindow("h", this.vfs.HOME + "/scratch.txt");
      } else if (k === "q" || k === "c") {
        this.closeWindow(this.activeWinId, false);
      } else if (k === "o") {
        this.onlyWindow();
      } else if (k === "x") {
        this.swapWindowNext();
      } else if (k === "=") {
        this.setMessage("Windows equalized", "is-muted");
        this.render();
      } else {
        this.render();
      }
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
      this.render();
    }

    suspend() {
      this.active = false;
      this.closeTelescope();
      this.closeWhichKey();
      this.hideHover();
      this.elPane.classList.remove("active");
    }

    syncBuffersFromVfs() {
      const oldToNew = new Map();
      const kept = [];
      for (let i = 0; i < this.buffers.length; i++) {
        const buf = this.buffers[i];
        if (buf.path === "[Help]") {
          oldToNew.set(i, kept.length);
          kept.push(buf);
          continue;
        }
        if (buf.isNetrw) {
          if (this.vfs.isDir(buf.netrwDir)) {
            this.populateNetrwBuffer(buf, buf.netrwDir);
            buf.row = this.clamp(buf.row, 0, buf.lines.length - 1);
            buf.col = 0;
            oldToNew.set(i, kept.length);
            kept.push(buf);
          }
          continue;
        }
        if (this.vfs.isFile(buf.path)) {
          const raw = this.vfs.readFile(buf.path) || "";
          buf.lines = raw === "" ? [""] : raw.replace(/\r\n/g, "\n").split("\n");
          buf.row = this.clamp(buf.row, 0, buf.lines.length - 1);
          buf.col = this.clamp(buf.col, 0, Math.max(0, (buf.lines[buf.row] || "").length - 1));
          buf.modified = false;
          buf.isNew = false;
          oldToNew.set(i, kept.length);
          kept.push(buf);
        }
      }
      this.buffers = kept;
      if (this.buffers.length === 0) {
        this.activeBufIdx = -1;
        this.winRoot = null;
        this.activeWinId = null;
      } else {
        for (const w of this.getAllWindows()) {
          if (oldToNew.has(w.bufIdx)) {
            w.bufIdx = oldToNew.get(w.bufIdx);
          } else {
            w.bufIdx = 0;
            w.row = 0;
            w.col = 0;
          }
        }
        const aw = this.activeWin();
        this.activeBufIdx = aw ? aw.bufIdx : 0;
      }
      if (this.active) {
        if (this.buffers.length === 0) {
          this.openFile(this.vfs.HOME + "/README.md");
        } else {
          this.recomputeSearchMatches();
          this.render();
        }
      }
    }

    populateNetrwBuffer(buf, dirPath) {
      const cleanDir = dirPath === "/" ? "/" : dirPath.replace(/\/+$/, "");
      const dispDir = this.vfs.displayPath(cleanDir);
      const entries = this.vfs.listDir(cleanDir, this.netrwShowHidden) || [];

      const lines = [
        `" ============================================================================`,
        `" Netrw Directory Listing                                        (netrw v171)`,
        `"   ${dispDir === "~" ? "~/" : dispDir + "/"}`,
        `" ============================================================================`,
      ];
      const netrwEntries = {};

      if (cleanDir !== "/") {
        netrwEntries[lines.length] = {
          name: "../",
          type: "parent",
          path: this.vfs.parentDir(cleanDir),
        };
        lines.push("../");
      }
      netrwEntries[lines.length] = {
        name: "./",
        type: "self",
        path: cleanDir,
      };
      lines.push("./");

      for (const e of entries) {
        const displayName = e.type === "dir" ? e.name + "/" : e.name;
        netrwEntries[lines.length] = { ...e, displayName };
        lines.push(displayName);
      }

      buf.path = cleanDir;
      buf.netrwDir = cleanDir;
      buf.isNetrw = true;
      buf.readonly = true;
      buf.modified = false;
      buf.filetype = "netrw";
      buf.lines = lines;
      buf.netrwEntries = netrwEntries;
    }

    openNetrw(dirPath, highlightPath) {
      const targetDir = this.vfs.isDir(dirPath)
        ? dirPath
        : this.vfs.parentDir(dirPath || this.vfs.HOME);

      let idx = this.buffers.findIndex((b) => b.isNetrw && b.netrwDir === targetDir);
      let buf;
      if (idx >= 0) {
        buf = this.buffers[idx];
        this.populateNetrwBuffer(buf, targetDir);
      } else {
        buf = {
          path: targetDir,
          netrwDir: targetDir,
          isNetrw: true,
          lines: [],
          netrwEntries: {},
          row: 4,
          col: 0,
          desiredCol: 0,
          modified: false,
          readonly: true,
          isNew: false,
          filetype: "netrw",
          undoStack: [],
          redoStack: [],
        };
        this.populateNetrwBuffer(buf, targetDir);
        this.buffers.push(buf);
        idx = this.buffers.length - 1;
      }

      let targetRow = -1;
      if (highlightPath) {
        for (const [rStr, entry] of Object.entries(buf.netrwEntries)) {
          if (entry.path === highlightPath && entry.type !== "parent" && entry.type !== "self") {
            targetRow = parseInt(rStr, 10);
            break;
          }
        }
      }
      if (targetRow < 0) {
        const firstReal = Object.keys(buf.netrwEntries)
          .map((n) => parseInt(n, 10))
          .find((r) => buf.netrwEntries[r].type !== "parent" && buf.netrwEntries[r].type !== "self");
        targetRow = firstReal !== undefined ? firstReal : Math.min(4, buf.lines.length - 1);
      }
      buf.row = this.clamp(targetRow, 0, buf.lines.length - 1);
      buf.col = 0;
      buf.desiredCol = 0;

      this.attachBufToActiveWin(idx);
      this.recomputeSearchMatches();
      this.setMessage(`"${this.vfs.displayPath(targetDir)}/" [netrw]`, "is-muted");
      this.render();
      this.scrollCursorIntoView();
    }

    openNetrwForCurrent(splitDir) {
      const cur = this.curBuf();
      let dir = this.vfs.HOME;
      let highlight = null;
      if (cur) {
        if (cur.isNetrw) {
          dir = cur.netrwDir === "/" ? "/" : this.vfs.parentDir(cur.netrwDir);
          highlight = cur.netrwDir;
        } else if (cur.path && cur.path !== "[Help]") {
          dir = this.vfs.parentDir(cur.path);
          highlight = cur.path;
        }
      }
      if (splitDir) {
        this.splitWindow(splitDir);
        this.openNetrw(dir, highlight);
      } else {
        this.pushJump();
        this.openNetrw(dir, highlight);
      }
    }

    activateNetrwLine(mode) {
      const buf = this.curBuf();
      if (!buf || !buf.isNetrw) return;
      const entry = buf.netrwEntries && buf.netrwEntries[buf.row];
      if (!entry) return;

      if (entry.type === "self") {
        this.openNetrw(buf.netrwDir);
        return;
      }
      if (entry.type === "parent") {
        if (mode === "v" || mode === "h") {
          this.splitWindow(mode);
          this.openNetrw(entry.path, buf.netrwDir);
        } else {
          this.openNetrw(entry.path, buf.netrwDir);
        }
        return;
      }
      if (entry.type === "dir") {
        if (mode === "v" || mode === "h") {
          this.splitWindow(mode);
          this.openNetrw(entry.path);
        } else {
          this.pushJump();
          this.openNetrw(entry.path);
        }
        return;
      }
      // File entry
      if (mode === "v" || mode === "h") {
        this.splitWindow(mode, entry.path);
      } else {
        this.pushJump();
        this.openFile(entry.path);
      }
    }

    openFile(absPath, targetLine) {
      if (this.vfs.isDir(absPath)) {
        this.openNetrw(absPath);
        return;
      }

      const existingIdx = this.buffers.findIndex((b) => !b.isNetrw && b.path === absPath);
      if (existingIdx >= 0) {
        const buf = this.buffers[existingIdx];
        if (typeof targetLine === "number") {
          buf.row = this.clamp(targetLine, 0, buf.lines.length - 1);
          buf.col = 0;
        }
        this.attachBufToActiveWin(existingIdx);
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
      this.attachBufToActiveWin(this.buffers.length - 1);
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
      let idx = this.buffers.findIndex((b) => b.path === "[Help]");
      if (idx < 0) {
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
        idx = this.buffers.length - 1;
      }
      this.attachBufToActiveWin(idx);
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
      if (buf.isNetrw) {
        const entry = buf.netrwEntries && buf.netrwEntries[buf.row];
        if (entry && entry.type === "file") {
          return { type: "file", path: entry.path, line: 0 };
        }
        return null;
      }
      const line = buf.lines[buf.row] || "";
      const tok = this.tokenUnderCursor(false);
      return this.vfs.resolveTarget(tok, line, buf.path);
    }

    execGotoDefinition(urlsOnly) {
      const buf = this.curBuf();
      if (buf && buf.isNetrw && !urlsOnly) {
        this.activateNetrwLine("current");
        return;
      }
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
      const activeWinEl = this.elViewport.querySelector(".vim-win.is-active");
      const curRowEl = (activeWinEl || this.elViewport).querySelector(".vim-line.current");
      if (curRowEl) {
        const vpRect = this.elViewport.getBoundingClientRect();
        const rowRect = curRowEl.getBoundingClientRect();
        let top = rowRect.bottom - vpRect.top + 6;
        if (top + 180 > vpRect.height) {
          top = Math.max(8, rowRect.top - vpRect.top - 180);
        }
        const left = Math.max(16, Math.min(rowRect.left - vpRect.left + 48, vpRect.width - 340));
        this.elHover.style.top = top + "px";
        this.elHover.style.left = left + "px";
      }
      this.hoverOpen = true;
    }

    hideHover() {
      if (this.hoverOpen) {
        this.elHover.classList.add("hidden");
        this.hoverOpen = false;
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
        // Pending Ctrl-w accepts Ctrl-w Ctrl-w, Ctrl-w Ctrl-h/j/k/l/v/s/q/o/p
        if (this.pendingPrefix === "C-w") {
          this.clearPending();
          this.handleWinCmd(k);
          return;
        }
        if (k === "w") {
          this.clearPending();
          this.pendingPrefix = "C-w";
          this.render();
          return;
        }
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
        if (k === "l") {
          if (buf.isNetrw) {
            this.openNetrw(buf.netrwDir);
          } else {
            this.render();
          }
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

      // Pending Ctrl-w window command
      if (this.pendingPrefix === "C-w") {
        this.clearPending();
        this.handleWinCmd(k);
        return;
      }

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
        if (k === "h" && buf.isNetrw) {
          this.clearPending();
          this.netrwShowHidden = !this.netrwShowHidden;
          this.openNetrw(buf.netrwDir);
          this.setMessage(
            `netrw: ${this.netrwShowHidden ? "showing" : "hiding"} dotfiles`,
            "is-muted"
          );
          this.render();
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
          this.openNetrwForCurrent(null);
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

      // Netrw shortcuts & universal '-' (parent directory / netrw)
      if (!this.operator && !isVisual && k === "-") {
        this.clearPending();
        this.openNetrwForCurrent(null);
        return;
      }

      if (!this.operator && !isVisual && buf.isNetrw) {
        if (k === "Enter") {
          this.clearPending();
          this.activateNetrwLine("current");
          return;
        }
        if (k === "v") {
          this.clearPending();
          this.activateNetrwLine("v");
          return;
        }
        if (k === "o") {
          this.clearPending();
          this.activateNetrwLine("h");
          return;
        }
        if (k === "R") {
          this.clearPending();
          this.openNetrw(buf.netrwDir);
          return;
        }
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
      if (name === "Ex" || name === "Explore" || name === "E") {
        if (arg) {
          this.pushJump();
          const cur = this.curBuf();
          const baseDir = cur && cur.path && cur.path !== "[Help]"
            ? (cur.isNetrw ? cur.netrwDir : this.vfs.parentDir(cur.path))
            : this.vfs.HOME;
          this.openNetrw(this.vfs.normalizePath(arg, baseDir));
        } else {
          this.openNetrwForCurrent(null);
        }
        return;
      }
      if (name === "Vex" || name === "Vexplore") {
        if (arg) {
          const cur = this.curBuf();
          const baseDir = cur && cur.path && cur.path !== "[Help]"
            ? (cur.isNetrw ? cur.netrwDir : this.vfs.parentDir(cur.path))
            : this.vfs.HOME;
          this.splitWindow("v", this.vfs.normalizePath(arg, baseDir));
        } else {
          this.openNetrwForCurrent("v");
        }
        return;
      }
      if (name === "Sex" || name === "Sexplore") {
        if (arg) {
          const cur = this.curBuf();
          const baseDir = cur && cur.path && cur.path !== "[Help]"
            ? (cur.isNetrw ? cur.netrwDir : this.vfs.parentDir(cur.path))
            : this.vfs.HOME;
          this.splitWindow("h", this.vfs.normalizePath(arg, baseDir));
        } else {
          this.openNetrwForCurrent("h");
        }
        return;
      }
      if (name === "vsp" || name === "vsplit") {
        const target = arg ? this.vfs.normalizePath(arg, this.vfs.HOME) : null;
        this.splitWindow("v", target);
        return;
      }
      if (name === "sp" || name === "split") {
        const target = arg ? this.vfs.normalizePath(arg, this.vfs.HOME) : null;
        this.splitWindow("h", target);
        return;
      }
      if (name === "on" || name === "only") {
        this.onlyWindow();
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
      // Refresh any open netrw buffers in case a new file was written
      for (const b of this.buffers) {
        if (b.isNetrw) this.populateNetrwBuffer(b, b.netrwDir);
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
      const removedIdx = this.activeBufIdx;
      this.buffers.splice(removedIdx, 1);
      if (this.buffers.length === 0) {
        this.activeBufIdx = -1;
        this.winRoot = null;
        this.activeWinId = null;
        if (this.cb.onExitToShell) this.cb.onExitToShell();
        return;
      }
      const fallbackIdx = Math.max(0, removedIdx - 1);
      for (const w of this.getAllWindows()) {
        if (w.bufIdx === removedIdx) {
          w.bufIdx = fallbackIdx;
          w.row = 0;
          w.col = 0;
        } else if (w.bufIdx > removedIdx) {
          w.bufIdx--;
        }
      }
      const aw = this.activeWin();
      this.activeBufIdx = aw ? aw.bufIdx : fallbackIdx;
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
        this.winRoot = null;
        this.activeWinId = null;
        this.prevWinId = null;
        if (this.cb.onExitToShell) this.cb.onExitToShell();
        return;
      }
      // If multiple split windows are open, :q closes only the active split window
      if (this.getAllWindows().length > 1) {
        this.closeWindow(this.activeWinId, force);
        return;
      }
      const buf = this.curBuf();
      if (buf && buf.modified && !force) {
        this.setMessage("E37: No write since last change (add ! to override)", "is-error");
        return;
      }
      this.buffers = [];
      this.activeBufIdx = -1;
      this.winRoot = null;
      this.activeWinId = null;
      this.prevWinId = null;
      if (this.cb.onExitToShell) this.cb.onExitToShell();
    }

    switchBuffer(delta) {
      if (this.buffers.length <= 1) return;
      const nextIdx = (this.activeBufIdx + delta + this.buffers.length) % this.buffers.length;
      this.attachBufToActiveWin(nextIdx);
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
    activeWinBodyEl() {
      return this.elViewport.querySelector(".vim-win.is-active > .vim-win-body");
    }

    scrollCursorIntoView() {
      const vp = this.activeWinBodyEl();
      if (!vp) return;
      const curEl = vp.querySelector(".vim-line.current");
      if (!curEl) return;
      const top = curEl.offsetTop;
      const bottom = top + curEl.offsetHeight;
      const pad = 44;
      if (top - pad < vp.scrollTop) {
        vp.scrollTop = Math.max(0, top - pad);
      } else if (bottom + pad > vp.scrollTop + vp.clientHeight) {
        vp.scrollTop = bottom + pad - vp.clientHeight;
      }
      const aw = this.activeWin();
      if (aw) aw.scrollTop = vp.scrollTop;
    }

    scrollCursorAlign(kind) {
      const vp = this.activeWinBodyEl();
      if (!vp) return;
      const curEl = vp.querySelector(".vim-line.current");
      if (!curEl) return;
      if (kind === "z") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - vp.clientHeight / 2);
      } else if (kind === "t") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - 8);
      } else if (kind === "b") {
        vp.scrollTop = Math.max(0, curEl.offsetTop - vp.clientHeight + 36);
      }
      const aw = this.activeWin();
      if (aw) aw.scrollTop = vp.scrollTop;
    }

    // ---- Rendering ----
    render() {
      if (!this.active) return;
      const buf = this.curBuf();
      if (!buf) return;

      this.syncActiveWinCursorFromBuf();
      this.renderBufferline();
      this.renderViewport();
      this.renderStatusline(buf);
      this.renderCmdline();
    }

    renderBufferline() {
      let html = "";
      this.buffers.forEach((b, i) => {
        const name = b.path === "[Help]"
          ? "[Help]"
          : b.isNetrw
          ? (this.vfs.displayPath(b.netrwDir) === "~" ? "~/" : b.netrwDir.split("/").pop() + "/")
          : b.path.split("/").pop();
        const active = i === this.activeBufIdx ? "active" : "";
        const mod = b.modified ? `<span class="vim-tab-mod">●</span>` : "";
        html +=
          `<div class="vim-tab ${active}" data-bidx="${i}">` +
          `<span class="vim-tab-icon">${b.isNetrw ? "▤" : "◈"}</span>` +
          `<span>${escapeHtml(name)}</span>${mod}` +
          `<span class="vim-tab-close" data-bclose="${i}" title="Close buffer">×</span>` +
          `</div>`;
      });

      html +=
        `<div class="vim-bufferline-right">` +
        `<button type="button" class="vim-bufferline-btn" data-act="netrw" title="Netrw (:Ex / -)">:Ex</button>` +
        `<button type="button" class="vim-bufferline-btn" data-act="find" title="Telescope (Space+ff)">Find</button>` +
        `<button type="button" class="vim-bufferline-btn" data-act="help" title="Keybindings (Space+?)">Keys</button>` +
        `</div>`;

      this.elBufferline.innerHTML = html;

      this.elBufferline.querySelectorAll(".vim-tab").forEach((tab) => {
        tab.addEventListener("click", (e) => {
          if (e.target.dataset.bclose !== undefined) {
            const idx = parseInt(e.target.dataset.bclose, 10);
            this.attachBufToActiveWin(idx);
            this.closeCurrentBuffer(false);
            return;
          }
          this.attachBufToActiveWin(parseInt(tab.dataset.bidx, 10));
          this.recomputeSearchMatches();
          this.render();
        });
      });

      this.elBufferline.querySelectorAll(".vim-bufferline-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.dataset.act;
          if (act === "netrw") this.openNetrwForCurrent(null);
          if (act === "find") this.openTelescope();
          if (act === "help") this.openWhichKey();
        });
      });
    }

    renderWindowNodeHtml(node, multiWin, visRange, isVLine, searchByRow) {
      if (!node) return "";
      if (node.type === "split") {
        const cls = node.dir === "v" ? "vim-split is-v" : "vim-split is-h";
        const childrenHtml = node.children
          .map((ch) => this.renderWindowNodeHtml(ch, multiWin, visRange, isVLine, searchByRow))
          .join("");
        return `<div class="${cls}">${childrenHtml}</div>`;
      }

      const buf = this.buffers[node.bufIdx];
      if (!buf) return "";
      const isActive = node.id === this.activeWinId;
      const curRow = isActive ? buf.row : this.clamp(node.row || 0, 0, Math.max(0, buf.lines.length - 1));
      const curCol = isActive ? buf.col : this.clamp(node.col || 0, 0, Math.max(0, (buf.lines[curRow] || "").length - 1));

      const parts = [];
      for (let r = 0; r < buf.lines.length; r++) {
        const isCurRow = r === curRow;
        const lineText = buf.lines[r];

        let gutterHtml = "";
        if (this.opts.number || this.opts.relativenumber) {
          const num =
            this.opts.relativenumber && !isCurRow ? Math.abs(r - curRow) : r + 1;
          gutterHtml = `<span class="vim-gutter">${num}</span>`;
        }

        const codeHtml = this.renderLineCode(
          lineText,
          r,
          buf,
          isCurRow,
          curCol,
          isActive,
          isActive ? visRange : null,
          isVLine,
          isActive ? searchByRow.get(r) : null
        );

        parts.push(
          `<div class="vim-line${isCurRow && isActive ? " current" : ""}" data-row="${r}">${gutterHtml}<span class="vim-code">${codeHtml}</span></div>`
        );
      }

      const padTildes = Math.max(4, 18 - buf.lines.length);
      for (let i = 0; i < padTildes; i++) {
        parts.push(
          `<div class="vim-line"><span class="vim-gutter tilde">~</span><span class="vim-code"></span></div>`
        );
      }

      let winbarHtml = "";
      if (multiWin) {
        const label =
          buf.path === "[Help]"
            ? "[Help]"
            : buf.isNetrw
            ? this.vfs.displayPath(buf.netrwDir) + "/"
            : this.vfs.displayPath(buf.path);
        const mod = buf.modified ? " [+]" : "";
        winbarHtml = `<div class="vim-winbar"><span>${escapeHtml(label + mod)}</span><span>${isActive ? "●" : ""}</span></div>`;
      }

      return `<div class="vim-win${isActive ? " is-active" : ""}" data-win-id="${node.id}">${winbarHtml}<div class="vim-win-body">${parts.join("")}</div></div>`;
    }

    renderViewport() {
      this.saveAllWindowScrolls();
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

      const wins = this.getAllWindows();
      const multiWin = wins.length > 1;
      this.elViewport.innerHTML = this.renderWindowNodeHtml(
        this.winRoot,
        multiWin,
        visRange,
        isVLine,
        searchByRow
      );

      // Restore per-window scroll positions
      const winMap = new Map(wins.map((w) => [w.id, w]));
      this.elViewport.querySelectorAll(".vim-win[data-win-id]").forEach((el) => {
        const id = parseInt(el.dataset.winId, 10);
        const body = el.querySelector(".vim-win-body");
        const w = winMap.get(id);
        if (w && body) body.scrollTop = w.scrollTop || 0;
      });
    }

    renderLineCode(lineText, row, buf, isCurRow, curCol, isActiveWin, visRange, isVLine, rowMatches) {
      const len = lineText.length;
      const baseCls = tokenizeLineClasses(lineText, buf.filetype);
      const needsExtraSlot = isActiveWin && isCurRow && (len === 0 || (this.mode === "INSERT" && curCol >= len) || (this.mode === "REPLACE" && curCol >= len));
      const total = needsExtraSlot ? Math.max(len, curCol + 1) : Math.max(len, 1);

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

        // Cursor overlay (active window only)
        if (isActiveWin && isCurRow && c === curCol) {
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

      const prefDisp =
        this.pendingPrefix === " "
          ? "<Spc>"
          : this.pendingPrefix === "C-w"
          ? "^W"
          : this.pendingPrefix;
      const showcmd = `${this.countStr}${this.operator}${prefDisp}`;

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
        (buf.path === "[Help]"
          ? "[Help]"
          : buf.isNetrw
          ? this.vfs.displayPath(buf.netrwDir) + "/"
          : this.vfs.displayPath(buf.path)) +
        (buf.modified ? " [+]" : "") +
        (buf.readonly ? " [RO]" : "");

      const branchLabel =
        typeof this.vfs.getBranchLabel === "function"
          ? this.vfs.getBranchLabel()
          : "master";

      this.elStatusline.innerHTML =
        `<span class="sl-mode ${modeClassMap[this.mode] || ""}">${this.mode}</span>` +
        `<span class="sl-branch">⎇ ${escapeHtml(branchLabel)}</span>` +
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
