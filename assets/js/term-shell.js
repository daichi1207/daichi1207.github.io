/* ==========================================================================
   Interactive Zsh-like Shell, Tmux Coordinator & Easter Eggs (term-shell.js)
   ========================================================================== */

(function () {
  "use strict";

  const THEME_STORAGE_KEY = "daichi_term_theme_v1";
  const THEMES = ["tokyonight", "kanagawa", "catppuccin", "gruvbox", "nord", "amber"];

  const FORTUNES = [
    "\"A policy that generalizes across one unseen kitchen is worth ten that memorize a lab bench.\"",
    "\"In Vim, you don't edit text — you compose sentences with motions and operators.\"",
    "\"How do you generate a truly random string? Put a fresh user in Vim and ask them to exit.\"",
    "\"Transferable representations beat brute-force trajectories.\"",
    "\"Tip: press `gd` on any paper or URL inside nvim, and `Ctrl-o` to jump right back.\"",
    "\"Tip: try `ls -la` or `find ~` — there may be a hidden file somewhere.\"",
    "\"Like this terminal? Run `fork` to fork daichi1207.github.io on GitHub and build your own.\"",
    "\"Flow matching: turning Gaussian noise into smooth robot motion, one ODE step at a time.\"",
  ];

  const MAN_PAGES = {
    vim: [
      "VIM(1)                  Daichi Portfolio Manual                  VIM(1)",
      "",
      "NAME",
      "       vim, nvim - modal text editor with LSP-style portfolio navigation",
      "",
      "SYNOPSIS",
      "       vim [file]",
      "",
      "KEY HIGHLIGHTS",
      "       gd / gf      Jump to file, paper, symbol, or URL under cursor",
      "       K            Floating hover preview of paper abstract or file",
      "       Ctrl-o / i   Jump backward / forward in jumplist",
      "       i a o O      Enter INSERT mode (Esc returns to NORMAL)",
      "       v / V        Character-wise / line-wise VISUAL selection",
      "       Space f f    Telescope fuzzy finder across all files & papers",
      "       - / :Ex      Open netrw directory listing (:Vex / :Sex for split)",
      "       Ctrl-w       Window splits (v/s split, h/j/k/l/w focus, q/o close)",
      "       Space ?      Show full Which-Key cheat sheet",
      "       :w / :q      Save edits to localStorage / quit back to zsh",
      "       :colo <name> Switch colorscheme (tokyonight, kanagawa, catppuccin,",
      "                    gruvbox, nord, amber)",
    ].join("\n"),
    gd: [
      "GD(7)                    Neovim Navigation                       GD(7)",
      "",
      "DESCRIPTION",
      "       In NORMAL mode inside vim/nvim, pressing `gd` (or `gf` / `Enter`)",
      "       resolves the file path, paper symbol, or URL on the current line:",
      "",
      "       * File paths (papers/yashimaCVPR26.md, about.md, cv.md) open in a",
      "         new Neovim buffer and record your origin in the jumplist.",
      "       * Paper symbols (ReMoRa, MoFlo, RelaX-Former, ABMamba, NaiLIA)",
      "         resolve straight to their paper markdown file.",
      "       * URLs (https://..., mailto:..., /files/cv.pdf) open in a new tab.",
      "       * Press `Ctrl-o` to jump right back where you came from!",
    ].join("\n"),
    cat: [
      "CAT(1)                       User Commands                       CAT(1)",
      "",
      "SYNOPSIS",
      "       cat <file> [file2 ...]",
      "",
      "DESCRIPTION",
      "       Print one or more files from the virtual filesystem with syntax",
      "       highlighting. Supports pipes (e.g. `cat news.log | grep CoRL`).",
    ].join("\n"),
    ls: [
      "LS(1)                        User Commands                        LS(1)",
      "",
      "SYNOPSIS",
      "       ls [-a] [-l] [-la] [path]",
      "",
      "OPTIONS",
      "       -a     Include hidden dotfiles (such as .zshrc and .secrets/)",
      "       -l     Use a long listing format with permissions and byte sizes",
    ].join("\n"),
    git: [
      "GIT(1)                    Read-Only Git Client                    GIT(1)",
      "",
      "SYNOPSIS",
      "       git <command> [<args>]",
      "",
      "DESCRIPTION",
      "       Read-only Git client backed by origin/master on GitHub.",
      "",
      "COMMANDS",
      "       status                  Show branch and local VFS edits",
      "       log [-n N] [--oneline]  Show commit history from origin/master",
      "       show [<ref>|<ref:path>] Show commit diff or file at a commit",
      "       diff [ref1 [ref2]]      Show local VFS diff or remote compare",
      "       checkout <sha|master>   Time-travel portfolio VFS to a commit",
      "       restore <file | .>      Revert local VFS edits back to HEAD",
      "       reset --hard [ref]      Reset working tree to HEAD / master / sha",
      "       branch [-a]             List local and remote branches",
      "       remote [-v]             Show remote repository URL",
      "       ls-tree [<ref>] [path]  List repo tree at a commit",
      "       fetch / pull            Refresh remote commit cache",
    ].join("\n"),
  };

  const GIT_SUBCOMMANDS = [
    "status", "log", "show", "diff", "checkout", "switch", "restore", "reset",
    "branch", "remote", "rev-parse", "ls-tree", "ls-files", "fetch", "pull", "help",
  ];

  const ALL_COMMANDS = [
    "help", "ls", "ll", "la", "cd", "pwd", "cat", "bat", "head", "tail", "wc",
    "vim", "nvim", "vi", "v", "tree", "grep", "rg", "find", "echo", "touch",
    "mkdir", "rm", "cp", "mv", "git", "gs", "neofetch", "fastfetch", "open",
    "theme", "crt", "man", "whoami", "hostname", "uname", "date", "uptime",
    "env", "history", "clear", "reset", "exit", "quit", "home", "sudo", "sl",
    "cowsay", "fortune", "matrix", "nyancat", "nyan", "papers", "cv",
  ];

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function tokenizeShell(line) {
    const tokens = [];
    let cur = "";
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === quote) quote = null;
        else if (ch === "\\" && quote === '"' && i + 1 < line.length) cur += line[++i];
        else cur += ch;
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (ch === "|" || ch === ">") {
        if (cur) {
          tokens.push(cur);
          cur = "";
        }
        if (ch === ">" && line[i + 1] === ">") {
          tokens.push(">>");
          i++;
        } else {
          tokens.push(ch);
        }
      } else if (/\s/.test(ch)) {
        if (cur) {
          tokens.push(cur);
          cur = "";
        }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  class TerminalApp {
    constructor() {
      this.vfs = window.TermVFS;
      this.cwd = this.vfs.HOME;
      this.prevCwd = this.vfs.HOME;
      this.bootTime = Date.now();
      this.activePane = "shell"; // 'shell' | 'vim'

      // Shell input state
      this.input = "";
      this.cursor = 0;
      this.history = [];
      this.histIdx = 0;
      this.rsearchMode = false;
      this.rsearchQuery = "";
      this.matrixRunning = false;
      this.slRunning = false;
      this.busy = false;

      // DOM refs
      this.elShellPane = document.getElementById("shell-pane");
      this.elShellOutput = document.getElementById("shell-output");
      this.elShellPrompt = document.getElementById("shell-prompt");
      this.elShellDisplay = document.getElementById("shell-line-display");
      this.elShellInputRow = document.getElementById("shell-input-row");
      this.elRsearch = document.getElementById("shell-rsearch");
      this.elRsearchQuery = document.getElementById("rsearch-query");
      this.elRsearchMatch = document.getElementById("rsearch-match");
      this.elFxCanvas = document.getElementById("fx-canvas");
      this.elMobileInput = document.getElementById("mobile-input");
      this.elMobileBar = document.getElementById("mobile-bar");

      // Vim instance
      this.vim = new window.TermVimEditor(this.vfs, {
        onExitToShell: () => this.switchToShell(),
        onTheme: (t) => this.applyTheme(t),
        onShellBang: (cmd) => this.execSingleCommandForText(cmd),
      });

      // Read-only Git engine
      this.git = new window.TermGit(this.vfs, {
        onVfsChanged: () => {
          this.vim.syncBuffersFromVfs();
          this.renderPromptAndInput();
        },
      });

      this.initTheme();
      this.bindEvents();
      this.printWelcome();
      this.renderPromptAndInput();
      this.handleInitialRoute();
    }

    initTheme() {
      let saved = "tokyonight";
      try {
        const s = localStorage.getItem(THEME_STORAGE_KEY);
        if (s && THEMES.includes(s)) saved = s;
      } catch (_) {}
      this.applyTheme(saved, true);
    }

    applyTheme(name, silent) {
      if (!THEMES.includes(name)) return false;
      document.body.setAttribute("data-theme", name);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, name);
      } catch (_) {}
      if (!silent) {
        this.vim.render();
      }
      return true;
    }

    handleInitialRoute() {
      const hash = (window.location.hash || "").toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const openParam = params.get("open");
      if (openParam) {
        const abs = this.vfs.normalizePath(openParam, this.vfs.HOME);
        this.switchToVim(abs);
      } else if (hash === "#vim" || hash === "#nvim") {
        this.switchToVim(this.vfs.HOME + "/README.md");
      }
    }

    bindEvents() {
      // Global keyboard handler
      window.addEventListener("keydown", (e) => {
        if (this.matrixRunning) {
          e.preventDefault();
          this.stopMatrix();
          return;
        }
        if (this.slRunning) {
          if (e.key === "Escape" || (e.ctrlKey && e.key === "c")) {
            e.preventDefault();
            this.slRunning = false;
          }
          return;
        }

        // Ignore if user is typing in Telescope search box
        if (document.activeElement === document.getElementById("telescope-input")) {
          return;
        }

        // Tmux pane toggle shortcut: Alt+1 / Alt+2
        if (e.altKey && e.key === "1") {
          e.preventDefault();
          this.switchToShell();
          return;
        }
        if (e.altKey && e.key === "2") {
          e.preventDefault();
          this.switchToVim();
          return;
        }

        if (this.activePane === "vim") {
          this.vim.handleKeyDown(e);
        } else {
          this.handleShellKeyDown(e);
        }
      });

      // Click canvas to exit matrix / nyancat
      this.elFxCanvas.addEventListener("click", () => {
        if (this.matrixRunning) this.stopMatrix();
      });

      // Clickable elements inside shell output
      this.elShellOutput.addEventListener("click", (e) => {
        if (this.busy) return;
        const el = e.target.closest("[data-cmd]");
        if (el) {
          const cmd = el.dataset.cmd;
          this.input = cmd;
          this.cursor = cmd.length;
          this.submitShellLine();
        }
      });

      // Focus hidden input on mobile taps
      this.elShellPane.addEventListener("click", (e) => {
        if (window.getSelection().toString()) return;
        if (e.target.closest("[data-cmd]")) return;
        this.focusMobileInput();
      });

      // Mobile virtual keyboard input handler
      this.elMobileInput.addEventListener("input", () => {
        const val = this.elMobileInput.value;
        this.elMobileInput.value = "";
        if (!val) return;
        for (const ch of val) {
          if (ch === "\n") {
            this.dispatchSyntheticKey("Enter");
          } else {
            this.dispatchSyntheticKey(ch);
          }
        }
      });

      // Mobile quick-key bar
      this.elMobileBar.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        if (btn.dataset.seq) {
          for (const ch of btn.dataset.seq) {
            this.dispatchSyntheticKey(ch);
          }
        } else if (btn.dataset.ctrl) {
          this.dispatchSyntheticKey(btn.dataset.ctrl, { ctrlKey: true });
        } else if (btn.dataset.key) {
          this.dispatchSyntheticKey(btn.dataset.key);
        }
      });
    }

    focusMobileInput() {
      if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
        this.elMobileInput.focus({ preventScroll: true });
      }
    }

    dispatchSyntheticKey(key, extra) {
      const ev = new KeyboardEvent("keydown", {
        key,
        ctrlKey: !!(extra && extra.ctrlKey),
        bubbles: true,
        cancelable: true,
      });
      window.dispatchEvent(ev);
    }

    switchToVim(filePath) {
      this.activePane = "vim";
      this.elShellPane.classList.remove("active");
      this.vim.enter(filePath);
    }

    switchToShell() {
      this.activePane = "shell";
      this.vim.suspend();
      this.elShellPane.classList.add("active");
      this.renderPromptAndInput();
      this.scrollShellBottom();
    }

    // ---- Shell Welcome Banner ----
    printWelcome() {
      const html = `
<div class="sh-banner">
  <div><span class="c-blue c-bold">daichiyashima@tty0</span> <span class="c-muted">:: daichi1207.github.io</span></div>
</div>`;
      this.appendHtml(html);
    }

    buildPromptHtml() {
      const disp = this.vfs.displayPath(this.cwd);
      const branch = this.vfs.getBranchLabel();
      return (
        `<span class="p-user">daichiyashima</span>` +
        `<span class="p-at">@</span>` +
        `<span class="p-host">tty0</span> ` +
        `<span class="p-path">${escapeHtml(disp)}</span> ` +
        `<span class="p-branch">(${escapeHtml(branch)})</span> ` +
        `<span class="p-sym">%</span> `
      );
    }

    renderPromptAndInput() {
      this.elShellPrompt.innerHTML = this.buildPromptHtml();
      const before = this.input.slice(0, this.cursor);
      const curChar = this.cursor < this.input.length ? this.input[this.cursor] : " ";
      const after = this.cursor < this.input.length ? this.input.slice(this.cursor + 1) : "";
      this.elShellDisplay.innerHTML =
        escapeHtml(before) +
        `<span class="shell-cursor">${escapeHtml(curChar)}</span>` +
        escapeHtml(after);
    }

    appendHtml(html) {
      const div = document.createElement("div");
      div.className = "shell-entry";
      div.innerHTML = html;
      this.elShellOutput.appendChild(div);
      this.scrollShellBottom();
    }

    appendText(text, cls) {
      const div = document.createElement("div");
      div.className = "shell-entry shell-line" + (cls ? " " + cls : "");
      div.textContent = text;
      this.elShellOutput.appendChild(div);
      this.scrollShellBottom();
    }

    scrollShellBottom() {
      this.elShellPane.scrollTop = this.elShellPane.scrollHeight;
    }

    // ---- Shell Key Handler ----
    handleShellKeyDown(e) {
      // Allow Cmd+C / Cmd+R / Cmd+V
      if (e.metaKey) return;
      if (this.busy) return;

      const k = e.key;

      // Reverse search mode (Ctrl+R)
      if (this.rsearchMode) {
        e.preventDefault();
        if (k === "Escape" || (e.ctrlKey && k === "g") || (e.ctrlKey && k === "c")) {
          this.exitRsearch(false);
        } else if (k === "Enter") {
          this.exitRsearch(true);
          this.submitShellLine();
        } else if (k === "ArrowRight" || k === "Tab") {
          this.exitRsearch(true);
        } else if (k === "Backspace") {
          this.rsearchQuery = this.rsearchQuery.slice(0, -1);
          this.updateRsearch();
        } else if (k.length === 1 && !e.ctrlKey && !e.altKey) {
          this.rsearchQuery += k;
          this.updateRsearch();
        }
        return;
      }

      if (e.ctrlKey) {
        if (k === "c") {
          e.preventDefault();
          this.appendHtml(this.buildPromptHtml() + escapeHtml(this.input) + `<span class="c-red">^C</span>`);
          this.input = "";
          this.cursor = 0;
          this.renderPromptAndInput();
        } else if (k === "l") {
          e.preventDefault();
          this.elShellOutput.innerHTML = "";
        } else if (k === "a") {
          e.preventDefault();
          this.cursor = 0;
          this.renderPromptAndInput();
        } else if (k === "e") {
          e.preventDefault();
          this.cursor = this.input.length;
          this.renderPromptAndInput();
        } else if (k === "u") {
          e.preventDefault();
          this.input = this.input.slice(this.cursor);
          this.cursor = 0;
          this.renderPromptAndInput();
        } else if (k === "k") {
          e.preventDefault();
          this.input = this.input.slice(0, this.cursor);
          this.renderPromptAndInput();
        } else if (k === "w") {
          e.preventDefault();
          let s = this.cursor;
          while (s > 0 && /\s/.test(this.input[s - 1])) s--;
          while (s > 0 && !/\s/.test(this.input[s - 1])) s--;
          this.input = this.input.slice(0, s) + this.input.slice(this.cursor);
          this.cursor = s;
          this.renderPromptAndInput();
        } else if (k === "p") {
          e.preventDefault();
          this.historyMove(-1);
        } else if (k === "n") {
          e.preventDefault();
          this.historyMove(1);
        } else if (k === "r") {
          e.preventDefault();
          this.rsearchMode = true;
          this.rsearchQuery = "";
          this.elRsearch.classList.remove("hidden");
          this.updateRsearch();
        }
        return;
      }

      if (k === "Enter") {
        e.preventDefault();
        this.submitShellLine();
      } else if (k === "Backspace") {
        e.preventDefault();
        if (this.cursor > 0) {
          this.input = this.input.slice(0, this.cursor - 1) + this.input.slice(this.cursor);
          this.cursor--;
          this.renderPromptAndInput();
        }
      } else if (k === "Delete") {
        e.preventDefault();
        if (this.cursor < this.input.length) {
          this.input = this.input.slice(0, this.cursor) + this.input.slice(this.cursor + 1);
          this.renderPromptAndInput();
        }
      } else if (k === "ArrowLeft") {
        e.preventDefault();
        this.cursor = Math.max(0, this.cursor - 1);
        this.renderPromptAndInput();
      } else if (k === "ArrowRight") {
        e.preventDefault();
        this.cursor = Math.min(this.input.length, this.cursor + 1);
        this.renderPromptAndInput();
      } else if (k === "Home") {
        e.preventDefault();
        this.cursor = 0;
        this.renderPromptAndInput();
      } else if (k === "End") {
        e.preventDefault();
        this.cursor = this.input.length;
        this.renderPromptAndInput();
      } else if (k === "ArrowUp") {
        e.preventDefault();
        this.historyMove(-1);
      } else if (k === "ArrowDown") {
        e.preventDefault();
        this.historyMove(1);
      } else if (k === "Tab") {
        e.preventDefault();
        this.handleTabCompletion();
      } else if (k.length === 1 && !e.altKey) {
        e.preventDefault();
        this.input = this.input.slice(0, this.cursor) + k + this.input.slice(this.cursor);
        this.cursor++;
        this.renderPromptAndInput();
      }
    }

    updateRsearch() {
      this.elRsearchQuery.textContent = this.rsearchQuery;
      const match = [...this.history]
        .reverse()
        .find((h) => h.toLowerCase().includes(this.rsearchQuery.toLowerCase()));
      this.elRsearchMatch.textContent = match || "";
      this._rsearchHit = match || "";
    }

    exitRsearch(accept) {
      this.rsearchMode = false;
      this.elRsearch.classList.add("hidden");
      if (accept && this._rsearchHit) {
        this.input = this._rsearchHit;
        this.cursor = this.input.length;
      }
      this.renderPromptAndInput();
    }

    historyMove(delta) {
      if (!this.history.length) return;
      this.histIdx = Math.max(0, Math.min(this.history.length, this.histIdx + delta));
      this.input = this.histIdx < this.history.length ? this.history[this.histIdx] : "";
      this.cursor = this.input.length;
      this.renderPromptAndInput();
    }

    handleTabCompletion() {
      const before = this.input.slice(0, this.cursor);
      const after = this.input.slice(this.cursor);
      const parts = before.split(/\s+/);
      const isFirst = parts.length <= 1;
      const word = parts[parts.length - 1] || "";

      let candidates = [];
      let prefix = "";

      if (isFirst) {
        candidates = ALL_COMMANDS.filter((c) => c.startsWith(word));
      } else if (parts[0] === "theme") {
        candidates = THEMES.filter((t) => t.startsWith(word));
      } else if (parts[0] === "git" && parts.length === 2) {
        candidates = GIT_SUBCOMMANDS.filter((s) => s.startsWith(word));
      } else {
        // Path completion
        const slashIdx = word.lastIndexOf("/");
        const dirPart = slashIdx >= 0 ? word.slice(0, slashIdx + 1) : "";
        const basePart = slashIdx >= 0 ? word.slice(slashIdx + 1) : word;
        prefix = dirPart;
        const absDir = dirPart ? this.vfs.normalizePath(dirPart, this.cwd) : this.cwd;
        const entries = this.vfs.listDir(absDir, basePart.startsWith(".")) || [];
        candidates = entries
          .filter((en) => en.name.startsWith(basePart))
          .map((en) => en.name + (en.type === "dir" ? "/" : ""));
      }

      if (candidates.length === 1) {
        const completed = prefix + candidates[0] + (candidates[0].endsWith("/") ? "" : " ");
        parts[parts.length - 1] = completed;
        const newBefore = parts.join(" ");
        this.input = newBefore + after;
        this.cursor = newBefore.length;
        this.renderPromptAndInput();
      } else if (candidates.length > 1) {
        // Common prefix
        let common = candidates[0];
        for (const c of candidates.slice(1)) {
          let i = 0;
          while (i < common.length && i < c.length && common[i] === c[i]) i++;
          common = common.slice(0, i);
        }
        if (common.length > (word.length - prefix.length)) {
          parts[parts.length - 1] = prefix + common;
          const newBefore = parts.join(" ");
          this.input = newBefore + after;
          this.cursor = newBefore.length;
          this.renderPromptAndInput();
        } else {
          this.appendHtml(this.buildPromptHtml() + escapeHtml(this.input));
          this.appendHtml(
            `<div class="sh-grid-ls">${candidates
              .map((c) => `<span class="${c.endsWith("/") ? "c-blue c-bold" : "c-dim"}">${escapeHtml(c)}</span>`)
              .join("")}</div>`
          );
        }
      }
    }

    async submitShellLine() {
      if (this.busy) return;
      const line = this.input.trim();
      this.appendHtml(this.buildPromptHtml() + escapeHtml(this.input));
      this.input = "";
      this.cursor = 0;

      if (line) {
        if (this.history[this.history.length - 1] !== line) {
          this.history.push(line);
        }
        this.histIdx = this.history.length;
        await this.executePipeline(line);
      }

      this.renderPromptAndInput();
      this.scrollShellBottom();
    }

    execSingleCommandForText(line) {
      const tokens = tokenizeShell(line);
      if (!tokens.length) return "";
      const res = this.runCommand(tokens[0], tokens.slice(1), null, true);
      if (res && typeof res.then === "function") return "(async command — run from zsh)";
      return res && res.text ? res.text.split("\n")[0] : "";
    }

    async executePipeline(line) {
      if (/^:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:?$/.test(line.trim())) {
        this.runForkBomb();
        return;
      }

      const tokens = tokenizeShell(line);
      if (!tokens.length) return;

      // Check for output redirection > or >>
      let redirectOp = null;
      let redirectTarget = null;
      const redirIdx = tokens.findIndex((t) => t === ">" || t === ">>");
      let mainTokens = tokens;
      if (redirIdx >= 0) {
        redirectOp = tokens[redirIdx];
        redirectTarget = tokens[redirIdx + 1];
        mainTokens = tokens.slice(0, redirIdx);
      }

      // Split on pipes |
      const stages = [];
      let cur = [];
      for (const t of mainTokens) {
        if (t === "|") {
          if (cur.length) stages.push(cur);
          cur = [];
        } else {
          cur.push(t);
        }
      }
      if (cur.length) stages.push(cur);

      let stdin = null;
      let lastRes = null;
      let loadingEl = null;

      try {
        for (let i = 0; i < stages.length; i++) {
          const [cmd, ...args] = stages[i];
          const capture = i < stages.length - 1 || !!redirectOp;
          let res = this.runCommand(cmd, args, stdin, capture);
          if (res && typeof res.then === "function") {
            this.busy = true;
            this.elShellInputRow.classList.add("hidden");
            if (!loadingEl) {
              loadingEl = document.createElement("div");
              loadingEl.className = "shell-entry shell-line c-muted";
              loadingEl.textContent = "fetching from origin...";
              this.elShellOutput.appendChild(loadingEl);
              this.scrollShellBottom();
            }
            res = await res;
          }
          lastRes = res;
          if (!lastRes || lastRes.stop) return;
          stdin = lastRes.text != null ? lastRes.text : "";
        }

        if (redirectOp && redirectTarget) {
          const abs = this.vfs.normalizePath(redirectTarget, this.cwd);
          const existing = redirectOp === ">>" && this.vfs.isFile(abs) ? this.vfs.readFile(abs) + "\n" : "";
          this.vfs.writeFile(abs, existing + (stdin || ""));
          return;
        }

        if (lastRes) {
          if (lastRes.html) this.appendHtml(lastRes.html);
          else if (lastRes.text) this.appendText(lastRes.text, lastRes.cls || "");
        }
      } finally {
        if (loadingEl) loadingEl.remove();
        if (this.busy) {
          this.busy = false;
          if (!this.slRunning) this.elShellInputRow.classList.remove("hidden");
        }
      }
    }

    runCommand(rawCmd, args, stdin, capture) {
      // Alias expansion
      let cmd = rawCmd;
      if (cmd === "ll") { cmd = "ls"; args = ["-la", ...args]; }
      else if (cmd === "la") { cmd = "ls"; args = ["-a", ...args]; }
      else if (cmd === "v" || cmd === "vi") { cmd = "vim"; }
      else if (cmd === "bat") { cmd = "cat"; }
      else if (cmd === "rg") { cmd = "grep"; }
      else if (cmd === "fastfetch") { cmd = "neofetch"; }
      else if (cmd === "papers") { cmd = "vim"; args = ["~/papers/INDEX.md"]; }
      else if (cmd === "cv") { cmd = "vim"; args = ["~/cv.md"]; }
      else if (cmd === "gs") { cmd = "git"; args = ["status", ...args]; }
      else if (cmd === "back") { cmd = "exit"; }

      switch (cmd) {
        case "help":
        case "?":
          return this.cmdHelp();
        case "ls":
          return this.cmdLs(args, capture);
        case "cd":
          return this.cmdCd(args);
        case "pwd":
          return { text: this.cwd };
        case "cat":
          return this.cmdCat(args, stdin, capture);
        case "head":
          return this.cmdHeadTail(args, stdin, false);
        case "tail":
          return this.cmdHeadTail(args, stdin, true);
        case "wc":
          return this.cmdWc(args, stdin);
        case "vim":
        case "nvim":
          return this.cmdVim(args);
        case "tree":
          return this.cmdTree(args, capture);
        case "grep":
          return this.cmdGrep(args, stdin, capture);
        case "find":
          return this.cmdFind(args, capture);
        case "echo":
          return { text: args.join(" ") };
        case "touch":
          return this.cmdTouch(args);
        case "mkdir":
          return this.cmdMkdir(args);
        case "rm":
          return this.cmdRm(args);
        case "cp":
          return this.cmdCpMv(args, false);
        case "mv":
          return this.cmdCpMv(args, true);
        case "git":
          return this.git.exec(args, this.cwd, capture);
        case "neofetch":
          return this.cmdNeofetch();
        case "open":
          return this.cmdOpen(args);
        case "theme":
          return this.cmdTheme(args);
        case "crt":
          document.body.classList.toggle("crt-mode");
          return { text: `CRT mode: ${document.body.classList.contains("crt-mode") ? "ON" : "OFF"}`, cls: "c-cyan" };
        case "man":
          return this.cmdMan(args);
        case "whoami":
          return { text: "daichiyashima" };
        case "hostname":
          return { text: "tty0" };
        case "uname":
          return {
            text: args.includes("-a")
              ? "NixOS tty0 6.12.0-embodied #1 SMP Robotics/MLLM aarch64 GNU/Linux"
              : "NixOS",
          };
        case "date":
          return { text: new Date().toString() };
        case "uptime": {
          const secs = Math.floor((Date.now() - this.bootTime) / 1000);
          return { text: `up ${Math.floor(secs / 60)}m ${secs % 60}s, 1 user, load average: 0.42, 0.28, 0.19` };
        }
        case "env":
          return {
            text: [
              `USER=daichiyashima`,
              `HOME=${this.vfs.HOME}`,
              `PWD=${this.cwd}`,
              `SHELL=/run/current-system/sw/bin/zsh`,
              `EDITOR=nvim`,
              `TERM=xterm-256color`,
              `LAB=SMILab, Keio University`,
              `THEME=${document.body.getAttribute("data-theme")}`,
            ].join("\n"),
          };
        case "history":
          return {
            text: this.history.map((h, i) => `  ${String(i + 1).padStart(3)}  ${h}`).join("\n"),
          };
        case "clear":
          this.elShellOutput.innerHTML = "";
          return { text: "" };
        case "reset":
          this.vfs.reset();
          this.vim.syncBuffersFromVfs();
          this.cwd = this.vfs.HOME;
          return { text: "Virtual filesystem restored to factory defaults.", cls: "c-green" };
        case "exit":
        case "quit":
        case "home":
          this.appendText("logout — returning to daichi1207.github.io...", "c-cyan");
          setTimeout(() => {
            window.location.href = (this.vfs.data.basePath || "") + "/";
          }, 180);
          return { stop: true };
        case "sudo":
          return {
            text: `daichiyashima is not in the sudoers file. This incident will be reported to Prof. Sugiura.`,
            cls: "c-red",
          };
        case "fork":
          return this.cmdFork(args);
        case "sl":
          this.runSlAnimation();
          return { stop: true };
        case "cowsay":
          return this.cmdCowsay(args.join(" ") || "try `vim papers/INDEX.md` and press gd!");
        case "fortune":
          return { text: FORTUNES[Math.floor(Math.random() * FORTUNES.length)], cls: "c-yellow" };
        case "matrix":
          this.startMatrix();
          return { stop: true };
        case "nyancat":
        case "nyan":
          this.startNyancat();
          return { stop: true };
        default:
          return {
            text: `zsh: command not found: ${rawCmd}  (type 'help' for commands)`,
            cls: "c-red",
          };
      }
    }

    cmdHelp() {
      const html = `
<div class="shell-line"><span class="c-blue c-bold">Navigation &amp; Files</span></div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="ls -la">ls [-la] [dir]</span>      list files (try <span class="c-yellow">-la</span> for hidden files)</div>
<div class="shell-line">  <span class="c-cyan">cd [dir]</span>            change directory (<span class="c-dim">~</span>, <span class="c-dim">..</span>, <span class="c-dim">papers</span>, <span class="c-dim">lab</span>)</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="cat about.md">cat &lt;file&gt;</span>          print file with syntax coloring</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="tree">tree [dir]</span>          display directory tree</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="grep CoRL papers">grep &lt;pat&gt; [path]</span>   search across files (pipes supported: <span class="c-dim">cat news.log | grep 2026</span>)</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="find ~">find [path]</span>         find files in virtual filesystem</div>
<div class="shell-line">  <span class="c-cyan">touch / mkdir / rm</span>  create or remove files (persists in localStorage; <span class="c-dim">reset</span> restores)</div>
<div class="shell-line" style="margin-top:6px;"><span class="c-yellow c-bold">Git (read-only · origin/master)</span></div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="git status">git status</span>          branch &amp; local edits &nbsp;·&nbsp; <span class="c-cyan sh-clickable" data-cmd="git log --oneline -n 10">git log</span>  remote commits</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="git show HEAD">git show &lt;ref&gt;</span>      inspect commit/file &nbsp;·&nbsp; <span class="c-cyan sh-clickable" data-cmd="git diff">git diff</span>  local or remote diff</div>
<div class="shell-line">  <span class="c-cyan">git checkout &lt;sha&gt;</span>  time-travel VFS to commit (<span class="c-dim">git checkout master</span> returns)</div>
<div class="shell-line">  <span class="c-cyan">git restore &lt;file&gt;</span>  discard local edits (<span class="c-dim">git reset --hard</span> resets all)</div>
<div class="shell-line" style="margin-top:6px;"><span class="c-purple c-bold">Neovim Emulator</span></div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="vim README.md">vim [file]</span>          open Neovim</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="papers">papers</span>              jump straight into <span class="c-dim">nvim ~/papers/INDEX.md</span></div>
<div class="shell-line">  <span class="c-dim">  Inside vim:</span> <span class="c-yellow">gd</span> jump to file/URL · <span class="c-yellow">K</span> hover · <span class="c-yellow">Ctrl-o</span> back · <span class="c-yellow">Space+ff</span> Telescope · <span class="c-yellow">:q</span> back to zsh</div>
<div class="shell-line" style="margin-top:6px;"><span class="c-green c-bold">Extras &amp; Fun</span></div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="neofetch">neofetch</span>            system info card &nbsp;·&nbsp; <span class="c-cyan sh-clickable" data-cmd="theme">theme [name]</span>  switch colorscheme</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="open cv">open &lt;target&gt;</span>       open cv, scholar, github, home &nbsp;·&nbsp; <span class="c-cyan sh-clickable" data-cmd="man vim">man [cmd]</span>  manual</div>
<div class="shell-line">  <span class="c-cyan sh-clickable" data-cmd="crt">crt</span> · <span class="c-cyan sh-clickable" data-cmd="fortune">fortune</span> · <span class="c-cyan sh-clickable" data-cmd="cowsay">cowsay</span> · <span class="c-cyan sh-clickable" data-cmd="nyancat">nyancat</span> · <span class="c-cyan sh-clickable" data-cmd="matrix">matrix</span> · <span class="c-cyan sh-clickable" data-cmd="home">exit</span> (return to main site)</div>`;
      return { html };
    }

    cmdLs(args, capture) {
      let showAll = false;
      let longFmt = false;
      const targets = [];
      for (const a of args) {
        if (a.startsWith("-")) {
          if (a.includes("a")) showAll = true;
          if (a.includes("l")) longFmt = true;
        } else {
          targets.push(a);
        }
      }
      const targetPath = this.vfs.normalizePath(targets[0] || ".", this.cwd);
      if (this.vfs.isFile(targetPath)) {
        const name = targetPath.split("/").pop();
        return { text: name };
      }
      const entries = this.vfs.listDir(targetPath, showAll);
      if (!entries) {
        return { text: `ls: cannot access '${targets[0]}': No such file or directory`, cls: "c-red" };
      }
      const plainText = entries.map((e) => e.name + (e.type === "dir" ? "/" : "")).join("\n");
      if (capture) return { text: plainText };

      if (longFmt) {
        const rows = entries.map((e) => {
          const perm = e.type === "dir" ? "drwxr-xr-x" : "-rw-r--r--";
          const sz = String(e.type === "dir" ? 4096 : e.size).padStart(6);
          const color =
            e.type === "dir"
              ? "c-blue c-bold"
              : e.name.startsWith(".")
              ? "c-purple"
              : e.name.endsWith(".md")
              ? "c-cyan"
              : "c-green";
          const clickCmd =
            e.type === "dir"
              ? `cd ${this.vfs.displayPath(e.path)}`
              : `vim ${this.vfs.displayPath(e.path)}`;
          return `<div class="shell-line"><span class="c-muted">${perm}  guest users ${sz} 2026</span>  <span class="${color} sh-clickable" data-cmd="${escapeHtml(clickCmd)}">${escapeHtml(e.name + (e.type === "dir" ? "/" : ""))}</span></div>`;
        });
        return { html: rows.join("") };
      }

      const items = entries.map((e) => {
        const color =
          e.type === "dir"
            ? "c-blue c-bold"
            : e.name.startsWith(".")
            ? "c-purple"
            : e.name.endsWith(".md")
            ? "c-cyan"
            : "c-green";
        const clickCmd =
          e.type === "dir"
            ? `cd ${this.vfs.displayPath(e.path)}`
            : `vim ${this.vfs.displayPath(e.path)}`;
        return `<span class="${color} sh-clickable" data-cmd="${escapeHtml(clickCmd)}">${escapeHtml(e.name + (e.type === "dir" ? "/" : ""))}</span>`;
      });
      return { html: `<div class="sh-grid-ls">${items.join("")}</div>` };
    }

    cmdCd(args) {
      let target = args[0] || "~";
      if (target === "-") target = this.prevCwd;
      const abs = this.vfs.normalizePath(target, this.cwd);
      if (!this.vfs.isDir(abs)) {
        return { text: `cd: no such directory: ${args[0]}`, cls: "c-red" };
      }
      this.prevCwd = this.cwd;
      this.cwd = abs;
      return { text: "" };
    }

    cmdCat(args, stdin, capture) {
      if (!args.length && stdin != null) {
        return { text: stdin };
      }
      if (!args.length) {
        return { text: "usage: cat <file> [file2 ...]", cls: "c-yellow" };
      }
      const chunks = [];
      for (const a of args) {
        const abs = this.vfs.normalizePath(a, this.cwd);
        if (this.vfs.isDir(abs)) {
          return { text: `cat: ${a}: Is a directory`, cls: "c-red" };
        }
        const content = this.vfs.readFile(abs);
        if (content == null) {
          return { text: `cat: ${a}: No such file or directory`, cls: "c-red" };
        }
        chunks.push({ abs, content });
      }
      const plain = chunks.map((c) => c.content).join("\n");
      if (capture) return { text: plain };

      // Syntax-tinted HTML output
      const html = chunks
        .map(({ content }) =>
          content
            .split("\n")
            .map((line) => this.tintCatLine(line))
            .join("\n")
        )
        .join("\n");
      return { html: `<div class="shell-line">${html}</div>` };
    }

    tintCatLine(line) {
      let esc = escapeHtml(line);
      if (/^#\s/.test(line)) return `<span class="c-blue c-bold">${esc}</span>`;
      if (/^##\s/.test(line)) return `<span class="c-purple c-bold">${esc}</span>`;
      if (/^###\s/.test(line)) return `<span class="c-cyan c-bold">${esc}</span>`;
      if (/^\s*&gt;/.test(esc)) return `<span class="c-muted c-italic">${esc}</span>`;
      if (/^\s*(#|--)/.test(line)) return `<span class="c-muted">${esc}</span>`;

      // Make file references clickable (`vim <path>`)
      esc = esc.replace(
        /\b((?:papers|lab)\/[a-zA-Z0-9_.-]+\.(?:md|log|toml|lua|txt)|(?:about|README|cv)\.md|news\.log|links\.toml)\b/g,
        (m) => `<span class="c-cyan sh-clickable" data-cmd="vim ~/${m}">${m}</span>`
      );
      // Make URLs clickable links
      esc = esc.replace(
        /(https?:\/\/[^\s)&lt;&gt;"']+)/g,
        (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer" class="c-blue" style="text-decoration:underline;">${u}</a>`
      );
      // Highlight [2026-09] timestamps
      esc = esc.replace(/(\[\d{4}-\d{2}\])/g, `<span class="c-yellow">$1</span>`);
      return esc;
    }

    cmdHeadTail(args, stdin, isTail) {
      let n = 10;
      const files = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === "-n" && args[i + 1]) {
          n = parseInt(args[++i], 10) || 10;
        } else if (/^-\d+$/.test(args[i])) {
          n = parseInt(args[i].slice(1), 10) || 10;
        } else {
          files.push(args[i]);
        }
      }
      let content = stdin;
      if (files.length) {
        const abs = this.vfs.normalizePath(files[0], this.cwd);
        content = this.vfs.readFile(abs);
        if (content == null) return { text: `${isTail ? "tail" : "head"}: ${files[0]}: No such file`, cls: "c-red" };
      }
      if (content == null) return { text: "" };
      const lines = content.split("\n");
      const sliced = isTail ? lines.slice(-n) : lines.slice(0, n);
      return { text: sliced.join("\n") };
    }

    cmdWc(args, stdin) {
      let content = stdin;
      let label = "";
      if (args.length) {
        const abs = this.vfs.normalizePath(args[0], this.cwd);
        content = this.vfs.readFile(abs);
        if (content == null) return { text: `wc: ${args[0]}: No such file`, cls: "c-red" };
        label = " " + args[0];
      }
      if (content == null) return { text: "" };
      const lines = content.split("\n").length;
      const words = content.trim() ? content.trim().split(/\s+/).length : 0;
      const bytes = content.length;
      return { text: `  ${lines}  ${words}  ${bytes}${label}` };
    }

    cmdVim(args) {
      let target = null;
      if (args.length) {
        target = this.vfs.normalizePath(args[0], this.cwd);
      }
      this.switchToVim(target);
      return { stop: true };
    }

    cmdTree(args, capture) {
      const root = this.vfs.normalizePath(args[0] || ".", this.cwd);
      if (!this.vfs.isDir(root)) {
        return { text: `tree: '${args[0]}': Not a directory`, cls: "c-red" };
      }
      const lines = [this.vfs.displayPath(root)];
      let dirCount = 0;
      let fileCount = 0;
      const walk = (dir, prefix) => {
        const entries = this.vfs.listDir(dir, false) || [];
        entries.forEach((e, idx) => {
          const isLast = idx === entries.length - 1;
          const branch = isLast ? "└── " : "├── ";
          lines.push(prefix + branch + e.name + (e.type === "dir" ? "/" : ""));
          if (e.type === "dir") {
            dirCount++;
            walk(e.path, prefix + (isLast ? "    " : "│   "));
          } else {
            fileCount++;
          }
        });
      };
      walk(root, "");
      lines.push("", `${dirCount} directories, ${fileCount} files`);
      if (capture) return { text: lines.join("\n") };
      return { text: lines.join("\n"), cls: "c-dim" };
    }

    cmdGrep(args, stdin, capture) {
      let ignoreCase = true;
      const positional = [];
      for (const a of args) {
        if (a.startsWith("-")) {
          if (a.includes("i")) ignoreCase = true;
        } else {
          positional.push(a);
        }
      }
      const pat = positional[0];
      if (!pat) return { text: "usage: grep <pattern> [file|dir]", cls: "c-yellow" };

      let re;
      try {
        re = new RegExp(pat, ignoreCase ? "gi" : "g");
      } catch (_) {
        re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ignoreCase ? "gi" : "g");
      }

      const hitsPlain = [];
      const hitsHtml = [];

      const searchText = (label, text) => {
        text.split("\n").forEach((ln, idx) => {
          re.lastIndex = 0;
          if (re.test(ln)) {
            const prefix = label ? `${label}:${idx + 1}: ` : "";
            hitsPlain.push(prefix + ln);
            re.lastIndex = 0;
            const highlighted = escapeHtml(ln).replace(
              new RegExp(escapeHtml(pat), ignoreCase ? "gi" : "g"),
              (m) => `<span class="c-orange c-bold">${m}</span>`
            );
            const labelHtml = label
              ? `<span class="c-purple sh-clickable" data-cmd="vim ${escapeHtml(label)}">${escapeHtml(label)}</span><span class="c-muted">:${idx + 1}:</span> `
              : "";
            hitsHtml.push(`<div class="shell-line">${labelHtml}${highlighted}</div>`);
          }
        });
      };

      if (positional.length === 1 && stdin != null) {
        searchText("", stdin);
      } else {
        const target = this.vfs.normalizePath(positional[1] || ".", this.cwd);
        if (this.vfs.isFile(target)) {
          searchText(this.vfs.displayPath(target), this.vfs.readFile(target));
        } else if (this.vfs.isDir(target)) {
          const prefix = target === "/" ? "/" : target + "/";
          for (const f of this.vfs.listAllFiles(false)) {
            if (f.startsWith(prefix)) {
              searchText(this.vfs.displayPath(f), this.vfs.readFile(f));
            }
          }
        } else {
          return { text: `grep: ${positional[1]}: No such file or directory`, cls: "c-red" };
        }
      }

      if (!hitsPlain.length) return { text: "(no matches)", cls: "c-muted" };
      if (capture) return { text: hitsPlain.join("\n") };
      return { html: hitsHtml.join("") };
    }

    cmdFind(args, capture) {
      let base = this.cwd;
      let namePat = null;
      for (let i = 0; i < args.length; i++) {
        if (args[i] === "-name" && args[i + 1]) {
          namePat = args[++i];
        } else if (!args[i].startsWith("-")) {
          base = this.vfs.normalizePath(args[i], this.cwd);
        }
      }
      const prefix = base === "/" ? "/" : base + "/";
      const re = namePat
        ? new RegExp("^" + namePat.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$", "i")
        : null;
      const results = this.vfs
        .listAllFiles(true)
        .filter((f) => f === base || f.startsWith(prefix))
        .filter((f) => !re || re.test(f.split("/").pop()))
        .map((f) => this.vfs.displayPath(f));

      if (capture) return { text: results.join("\n") };
      return {
        html: results
          .map((r) => `<div class="shell-line"><span class="c-cyan sh-clickable" data-cmd="vim ${escapeHtml(r)}">${escapeHtml(r)}</span></div>`)
          .join(""),
      };
    }

    cmdTouch(args) {
      if (!args.length) return { text: "usage: touch <file>", cls: "c-yellow" };
      for (const a of args) {
        const abs = this.vfs.normalizePath(a, this.cwd);
        if (!this.vfs.isFile(abs)) this.vfs.writeFile(abs, "");
      }
      return { text: "" };
    }

    cmdMkdir(args) {
      const clean = args.filter((a) => !a.startsWith("-"));
      if (!clean.length) return { text: "usage: mkdir <dir>", cls: "c-yellow" };
      for (const a of clean) {
        this.vfs.mkdirp(this.vfs.normalizePath(a, this.cwd));
      }
      return { text: "" };
    }

    cmdRm(args) {
      const joined = args.join(" ");
      if (joined.includes("-rf /") || joined.includes("-fr /")) {
        return {
          text: "Nice try! Refusing to delete the lab's robot policies (and root filesystem).",
          cls: "c-orange",
        };
      }
      const clean = args.filter((a) => !a.startsWith("-"));
      if (!clean.length) return { text: "usage: rm <file>", cls: "c-yellow" };
      for (const a of clean) {
        const abs = this.vfs.normalizePath(a, this.cwd);
        if (!this.vfs.removeFile(abs)) {
          return { text: `rm: cannot remove '${a}': No such file`, cls: "c-red" };
        }
      }
      return { text: "" };
    }

    cmdCpMv(args, isMove) {
      if (args.length < 2) {
        return { text: `usage: ${isMove ? "mv" : "cp"} <src> <dst>`, cls: "c-yellow" };
      }
      const src = this.vfs.normalizePath(args[0], this.cwd);
      let dst = this.vfs.normalizePath(args[1], this.cwd);
      const content = this.vfs.readFile(src);
      if (content == null) return { text: `${isMove ? "mv" : "cp"}: ${args[0]}: No such file`, cls: "c-red" };
      if (this.vfs.isDir(dst)) dst = dst + "/" + src.split("/").pop();
      this.vfs.writeFile(dst, content);
      if (isMove) this.vfs.removeFile(src);
      return { text: "" };
    }

    cmdNeofetch() {
      const theme = document.body.getAttribute("data-theme") || "tokyonight";
      const art = [
        "       ▄▄▄▄▄▄▄       ",
        "    ▄███████████▄    ",
        "   ████▀▀   ▀▀████   ",
        "  ████   ▄▄▄   ████  ",
        "  ████  █████  ████  ",
        "  ████   ▀▀▀   ████  ",
        "   ████▄▄   ▄▄████   ",
        "    ▀███████████▀    ",
        "       ▀▀▀▀▀▀▀       ",
        " daichi1207.github.io",
      ].join("\n");

      const info = [
        `<span class="c-green c-bold">daichiyashima</span>@<span class="c-blue c-bold">tty0</span>`,
        `<span class="c-muted">─────────────────────────────</span>`,
        `<span class="c-cyan c-bold">OS:</span>       NixOS`,
        `<span class="c-cyan c-bold">Role:</span>     Ph.D. Student · JSPS DC1`,
        `<span class="c-cyan c-bold">Affil:</span>    Keio University`,
        `<span class="c-cyan c-bold">Focus:</span>    Robot Learning`,
        `<span class="c-cyan c-bold">Shell:</span>    zsh`,
        `<span class="c-cyan c-bold">Theme:</span>    ${escapeHtml(theme)}`,
      ].join("\n");

      const swatches = [
        "var(--red)", "var(--orange)", "var(--yellow)", "var(--green)",
        "var(--cyan)", "var(--blue)", "var(--purple)", "var(--fg)",
      ]
        .map((c) => `<span class="nf-swatch" style="background:${c}"></span>`)
        .join("");

      return {
        html: `<div class="neofetch-wrap"><div class="neofetch-art">${escapeHtml(art)}</div><div class="neofetch-info">${info}<div class="nf-swatches">${swatches}</div></div></div>`,
      };
    }

    cmdOpen(args) {
      const target = (args[0] || "").trim();
      if (!target) {
        return { text: "usage: open <home | cv | scholar | github | twitter | orcid | paper>", cls: "c-yellow" };
      }
      const res = this.vfs.resolveTarget(target, target, this.cwd + "/README.md");
      if (!res) {
        return { text: `open: cannot resolve '${target}'`, cls: "c-red" };
      }
      if (res.type === "file") {
        this.switchToVim(res.path);
        return { stop: true };
      }
      if (res.type === "route") {
        window.location.href = res.url;
        return { stop: true };
      }
      if (res.type === "url") {
        window.open(res.url, "_blank", "noopener,noreferrer");
        return { text: `Opened ${res.url}`, cls: "c-green" };
      }
      return { text: "" };
    }

    cmdTheme(args) {
      if (!args.length) {
        const cur = document.body.getAttribute("data-theme");
        const chips = THEMES.map((t) =>
          `<span class="sh-kbd sh-clickable ${t === cur ? "c-yellow c-bold" : ""}" data-cmd="theme ${t}">${t}${t === cur ? "*" : ""}</span>`
        ).join(" ");
        return { html: `<div>Available themes: ${chips}</div>` };
      }
      const name = args[0].toLowerCase();
      if (this.applyTheme(name)) {
        return { text: `Switched theme to '${name}'.`, cls: "c-green" };
      }
      return { text: `Unknown theme '${name}'. Choose from: ${THEMES.join(", ")}`, cls: "c-red" };
    }

    cmdMan(args) {
      const topic = (args[0] || "vim").toLowerCase();
      if (MAN_PAGES[topic]) {
        return { text: MAN_PAGES[topic], cls: "c-dim" };
      }
      return {
        text: `No manual entry for ${topic}. Available pages: ${Object.keys(MAN_PAGES).join(", ")}`,
        cls: "c-yellow",
      };
    }

    cmdCowsay(msg) {
      const border = "─".repeat(msg.length + 2);
      const cow = [
        ` ┌${border}┐`,
        ` │ ${msg} │`,
        ` └${border}┘`,
        `        \\   ^__^`,
        `         \\  (oo)\\_______`,
        `            (__)\\       )\\/\\`,
        `                ||----w |`,
        `                ||     ||`,
      ].join("\n");
      return { text: cow, cls: "c-green" };
    }

    cmdFork(args) {
      if (args.includes("--bomb") || args.includes("-b")) {
        this.runForkBomb();
        return { stop: true };
      }
      const repo = this.vfs.data.repository || "daichi1207/daichi1207.github.io";
      const forkUrl = `https://github.com/${repo}/fork`;
      window.open(forkUrl, "_blank", "noopener,noreferrer");
      const html = [
        `<div class="shell-line"><span class="c-green c-bold">git fork</span> <span class="c-cyan">${escapeHtml(repo)}</span></div>`,
        `<div class="shell-line c-dim">Opening <a href="${escapeHtml(forkUrl)}" target="_blank" rel="noopener noreferrer" class="c-blue" style="text-decoration:underline;">${escapeHtml(forkUrl)}</a></div>`,
        `<div class="shell-line c-muted">Build your own terminal portfolio — PRs &amp; stars welcome.</div>`,
      ].join("");
      return { html };
    }

    runForkBomb() {
      this.slRunning = true;
      this.elShellInputRow.classList.add("hidden");
      let step = 0;
      let pid = 1337;
      const tick = () => {
        if (!this.slRunning || step >= 12) {
          this.slRunning = false;
          this.appendText(
            "zsh: fork: retry: Resource temporarily unavailable (ulimit -u saved your browser)",
            "c-red"
          );
          this.appendText(
            "Hint: if you actually wanted to fork this site, run `fork`.",
            "c-yellow"
          );
          this.elShellInputRow.classList.remove("hidden");
          this.renderPromptAndInput();
          this.scrollShellBottom();
          return;
        }
        const count = Math.min(4, 1 + Math.floor(step / 3));
        const batch = [];
        for (let i = 0; i < count; i++) {
          const parent = pid;
          pid += 1 + Math.floor(Math.random() * 17);
          batch.push(`[fork] pid ${parent} -> spawned child ${pid} (: | : &)`);
        }
        this.appendText(batch.join("  "), step > 8 ? "c-orange" : "c-dim");
        step++;
        setTimeout(tick, 75);
      };
      tick();
    }

    // ---- Fun Easter-Egg Animations ----
    runSlAnimation() {
      this.slRunning = true;
      const train = [
        "      ====        ________                ___________ ",
        "  _D _|  |_______/        \\__I_I_____===__|_________| ",
        "   |(_)---  |   H\\________/ |   |        =|___ ___|   ",
        "   /     |  |   H  |  |     |   |         ||_| |_||   ",
        "  |      |  |   H  |__--------------------| [___] |   ",
        "  | ________|___H__/__|_____/[][]~\\_______|       |   ",
        "  |/ |   |-----------I_____I [][] []  D   |=======|__ ",
        "__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ",
        " |/-=|___|=    ||    ||    ||    |_____/~\\___/        ",
        "  \\_/      \\O=====O=====O=====O_/      \\_/            ",
      ];
      const pre = document.createElement("pre");
      pre.className = "shell-entry c-cyan";
      pre.style.overflow = "hidden";
      pre.style.margin = "4px 0";
      this.elShellOutput.appendChild(pre);
      this.elShellInputRow.classList.add("hidden");

      let pos = 64;
      const step = () => {
        if (!this.slRunning || pos < -58) {
          this.slRunning = false;
          pre.remove();
          this.elShellInputRow.classList.remove("hidden");
          this.renderPromptAndInput();
          return;
        }
        pre.textContent = train
          .map((row) => (pos >= 0 ? " ".repeat(pos) + row : row.slice(-pos)))
          .join("\n");
        this.scrollShellBottom();
        pos -= 2;
        setTimeout(step, 35);
      };
      step();
    }

    startMatrix() {
      this.matrixRunning = true;
      const canvas = this.elFxCanvas;
      canvas.classList.remove("hidden");
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      const ctx = canvas.getContext("2d");
      const fontSize = 15;
      const cols = Math.floor(canvas.width / fontSize);
      const drops = Array.from({ length: cols }, () => Math.floor(Math.random() * -30));
      const glyphs = "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789VIMGD";

      const draw = () => {
        if (!this.matrixRunning) return;
        ctx.fillStyle = "rgba(13, 15, 24, 0.08)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--green").trim() || "#9ece6a";
        ctx.font = `${fontSize}px monospace`;
        for (let i = 0; i < drops.length; i++) {
          const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
          ctx.fillText(ch, i * fontSize, drops[i] * fontSize);
          if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
            drops[i] = 0;
          }
          drops[i]++;
        }
        ctx.fillStyle = "rgba(192, 202, 245, 0.7)";
        ctx.font = "12px monospace";
        ctx.fillText("press any key to return to zsh", 16, canvas.height - 16);
        this._matrixRaf = requestAnimationFrame(draw);
      };
      draw();
    }

    startNyancat() {
      this.matrixRunning = true;
      const canvas = this.elFxCanvas;
      canvas.classList.remove("hidden");
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      const ctx = canvas.getContext("2d");

      const PAL = {
        ".": null,
        "k": "#111111", // outline
        "t": "#ffcc99", // pop-tart crust
        "p": "#ff99cc", // frosting
        "s": "#ff3399", // sprinkles
        "g": "#999999", // cat grey
        "c": "#ff9999", // cheeks
        "w": "#ffffff", // eye glint
      };

      // 30x19 crisp pixel-art Nyan Cat
      const BODY_SPRITE = [
        "........kkkkkkkkkkkkkkkkk.....",
        ".......ktttttttttttttttttk....",
        "......kttpppppppppppppppttk...",
        ".....kttppsppppppppspppppttk..",
        ".....kttpppppppppppppppppttk..",
        ".....kttpppppsppppppkppkkttk..",
        ".....kttpppppppppppkggkggk....",
        ".....kttpppsppppppkgggggggk...",
        ".....kttpppppppppkgggggggggk..",
        ".....kttpppppppspkggwkgwkgk...",
        ".....kttpppspppppkggkkgkkgk...",
        ".....kttpppppppppkgcgkggcggk..",
        ".....kttpppppspppkgkggggkgk...",
        "......kttpppppppppkggggggk....",
        ".......ktttttttttttkkkkkk.....",
        "........kkkkkkkkkkkkkkkkk.....",
      ];

      const RAINBOW = ["#ff0000", "#ff9900", "#ffff00", "#33ff00", "#0099ff", "#6633ff"];

      const startTime = performance.now();
      const stars = Array.from({ length: 28 }, (_, i) => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        phase: i % 6,
        speed: 1.8 + (i % 3) * 0.7,
      }));

      const drawStar = (x, y, phase, px) => {
        ctx.fillStyle = "#ffffff";
        const f = Math.floor(phase) % 6;
        const p = Math.max(3, Math.floor(px * 0.55));
        if (f === 0) {
          ctx.fillRect(x, y, p, p);
        } else if (f === 1 || f === 5) {
          ctx.fillRect(x - p, y, p, p);
          ctx.fillRect(x + p, y, p, p);
          ctx.fillRect(x, y - p, p, p);
          ctx.fillRect(x, y + p, p, p);
        } else if (f === 2 || f === 4) {
          ctx.fillRect(x - 2 * p, y, p, p);
          ctx.fillRect(x + 2 * p, y, p, p);
          ctx.fillRect(x, y - 2 * p, p, p);
          ctx.fillRect(x, y + 2 * p, p, p);
          ctx.fillRect(x, y, p, p);
        } else {
          ctx.fillRect(x - 2 * p, y, p, p);
          ctx.fillRect(x + 2 * p, y, p, p);
          ctx.fillRect(x, y - 2 * p, p, p);
          ctx.fillRect(x, y + 2 * p, p, p);
          ctx.fillRect(x - p, y - p, p, p);
          ctx.fillRect(x + p, y + p, p, p);
          ctx.fillRect(x - p, y + p, p, p);
          ctx.fillRect(x + p, y - p, p, p);
        }
      };

      const draw = (now) => {
        if (!this.matrixRunning) return;
        const elapsed = (now - startTime) / 1000;
        const frame = Math.floor(elapsed * 8);
        const px = Math.max(5, Math.min(11, Math.floor(Math.min(canvas.width / 54, canvas.height / 32))));

        // Deep Nyan space blue
        ctx.fillStyle = "#0f3870";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Scrolling twinkling stars
        for (const st of stars) {
          st.x -= st.speed * (px * 0.35);
          if (st.x < -20) {
            st.x = canvas.width + 20;
            st.y = Math.random() * (canvas.height - 40);
          }
          drawStar(Math.round(st.x), Math.round(st.y), st.phase + frame * 0.45, px);
        }

        const spriteW = BODY_SPRITE[0].length * px;
        const spriteH = BODY_SPRITE.length * px;
        const bobY = (frame % 2 === 0 ? 0 : -1) * px;
        const catX = Math.floor(canvas.width * 0.5 - spriteW * 0.45);
        const catY = Math.floor(canvas.height * 0.5 - spriteH * 0.5) + bobY;

        // Animated wavy 6-band rainbow trail behind cat
        const bandH = Math.floor(px * 2.1);
        const segW = px * 5;
        const trailEndX = catX + 6 * px;
        const trailTopBase = Math.floor(canvas.height * 0.5 - (bandH * RAINBOW.length) / 2);
        const phaseOffset = frame % 2;

        for (let sx = trailEndX - segW, idx = 0; sx > -segW; sx -= segW, idx++) {
          const wave = ((idx + phaseOffset) % 2 === 0 ? -1 : 1) * Math.floor(px * 0.65);
          for (let b = 0; b < RAINBOW.length; b++) {
            ctx.fillStyle = RAINBOW[b];
            ctx.fillRect(sx, trailTopBase + b * bandH + wave, segW + 1, bandH + 1);
          }
        }

        // Animated wagging tail (left of Pop-Tart)
        const tailLift = frame % 4 < 2 ? 0 : -px;
        const tailCoords = [
          [1, 10], [2, 10], [3, 11], [4, 11], [5, 11],
        ];
        for (const [tx, ty] of tailCoords) {
          ctx.fillStyle = "#111111";
          ctx.fillRect(catX + tx * px - px, catY + (ty - 1) * px + tailLift, px * 3, px * 3);
        }
        for (const [tx, ty] of tailCoords) {
          ctx.fillStyle = "#999999";
          ctx.fillRect(catX + tx * px, catY + ty * px + tailLift, px, px);
        }

        // Animated paws beneath body
        const legShift = frame % 2 === 0 ? 0 : px;
        const paws = [8, 12, 19, 23];
        for (const lx of paws) {
          ctx.fillStyle = "#111111";
          ctx.fillRect(catX + (lx + (frame % 2)) * px - px, catY + 15 * px, px * 3, px * 3);
          ctx.fillStyle = "#999999";
          ctx.fillRect(catX + (lx + (frame % 2)) * px, catY + 16 * px, px, px + (legShift ? 0 : 0));
        }

        // Draw Pop-Tart & Cat Head pixel sprite
        for (let r = 0; r < BODY_SPRITE.length; r++) {
          const row = BODY_SPRITE[r];
          for (let c = 0; c < row.length; c++) {
            const col = PAL[row[c]];
            if (col) {
              ctx.fillStyle = col;
              ctx.fillRect(catX + c * px, catY + r * px, px, px);
            }
          }
        }

        // Classic nyancat timer footer
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 14px "JetBrains Mono", monospace`;
        const msg = `You have nyaned for ${elapsed.toFixed(1)} seconds!`;
        const tw = ctx.measureText(msg).width;
        ctx.fillText(msg, Math.max(16, (canvas.width - tw) / 2), canvas.height - 34);

        ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
        ctx.font = `12px "JetBrains Mono", monospace`;
        const hint = "press any key or click to return to zsh";
        const hw = ctx.measureText(hint).width;
        ctx.fillText(hint, Math.max(16, (canvas.width - hw) / 2), canvas.height - 14);

        this._matrixRaf = requestAnimationFrame(draw);
      };
      this._matrixRaf = requestAnimationFrame(draw);
    }

    stopMatrix() {
      this.matrixRunning = false;
      if (this._matrixRaf) cancelAnimationFrame(this._matrixRaf);
      this.elFxCanvas.classList.add("hidden");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.TermApp = new TerminalApp();
  });
})();
