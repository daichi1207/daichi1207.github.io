/* ==========================================================================
   Read-Only Git Client backed by GitHub API (term-git.js)
   Supports remote log/show/diff/branch/ls-tree, local diff/status/restore,
   and portfolio VFS time-travel via `git checkout <sha|HEAD~N|master>`.
   ========================================================================== */

(function () {
  "use strict";

  const CACHE_PREFIX = "daichi_term_git_cache_v1:";
  const MUTABLE_TTL_MS = 5 * 60 * 1000;
  const DEFAULT_BRANCH = "master";

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripHtml(s) {
    return String(s || "")
      .replace(/<[^>]+>/g, "")
      .replace(/&ldquo;|&rdquo;/g, '"')
      .replace(/&lsquo;|&rsquo;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatGitDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toUTCString().replace("GMT", "+0000");
  }

  function firstLine(msg) {
    return String(msg || "").split(/\r?\n/)[0].trim();
  }

  // ---- Lightweight YAML Frontmatter & Historical Content Parsers ----

  function parsePublicationMarkdown(slug, rawText) {
    const text = String(rawText || "").replace(/\r\n/g, "\n");
    const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    const fmRaw = m ? m[1] : "";
    const body = (m ? m[2] : text).trim();
    const meta = {};

    const lines = fmRaw.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1];
      let val = kv[2].trim();

      if (val.startsWith("'") || val.startsWith('"')) {
        const q = val[0];
        let acc = val.slice(1);
        while (!acc.endsWith(q) && i + 1 < lines.length) {
          i++;
          acc += " " + lines[i].trim();
        }
        if (acc.endsWith(q)) acc = acc.slice(0, -1);
        val = q === "'" ? acc.replace(/''/g, "'") : acc.replace(/\\"/g, '"');
      } else {
        // Strip trailing inline YAML comment for unquoted values
        val = val.replace(/\s+#.*$/, "").trim();
      }

      if (val === "true") meta[key] = true;
      else if (val === "false") meta[key] = false;
      else meta[key] = val;
    }

    const dateStr = String(meta.date || "").slice(0, 10);
    const yearStr = dateStr.slice(0, 4) || "Other";

    return {
      slug,
      title: stripHtml(meta.title || slug),
      authors: stripHtml(meta.authors || ""),
      date: dateStr,
      year: yearStr,
      venue: String(meta.venue || ""),
      venue_info: meta.venue_info ? String(meta.venue_info) : null,
      selected: !!meta.selected,
      excerpt: stripHtml(meta.excerpt || ""),
      abstract: stripHtml(body),
      paperurl: meta.paperurl || null,
      projecturl: meta.projecturl || null,
      codeurl: meta.codeurl || null,
      dataseturl: meta.dataseturl || null,
      citation: meta.citation ? String(meta.citation) : "",
    };
  }

  function parseAboutMarkdown(rawText) {
    const text = String(rawText || "").replace(/\r\n/g, "\n");
    const stripped = text.replace(/^---\n[\s\S]*?\n---\n?/, "");
    const newsIdx = stripped.search(/<h2[^>]*id=["']news["'][^>]*>/i);
    const introHtml = newsIdx >= 0 ? stripped.slice(0, newsIdx) : stripped.slice(0, 2000);

    const aboutParagraphs = [];
    const pRe = /<p>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(introHtml)) !== null) {
      const cleaned = stripHtml(
        pm[1].replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
      );
      if (cleaned) aboutParagraphs.push(cleaned);
    }

    const newsItems = [];
    const newsMatch = stripped.match(/<div\s+class=["']news["'][^>]*>([\s\S]*?)<\/div>/i);
    if (newsMatch) {
      const liRe = /<li>([\s\S]*?)<\/li>/gi;
      let lm;
      while ((lm = liRe.exec(newsMatch[1])) !== null) {
        const itemHtml = lm[1];
        const dateM = itemHtml.match(/<span\s+class=["']date["'][^>]*>([\s\S]*?)<\/span>/i);
        const dateLabel = dateM ? stripHtml(dateM[1]).replace("/", "-") : "";
        const restHtml = dateM ? itemHtml.replace(dateM[0], "") : itemHtml;
        const restText = stripHtml(
          restHtml.replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
        );
        if (dateLabel) newsItems.push(`[${dateLabel}]  ${restText}`);
        else if (restText) newsItems.push(restText);
      }
    }

    return { aboutParagraphs, newsItems };
  }

  // ---- Unified Diff (LCS) ----

  function computeUnifiedDiff(relPath, oldStr, newStr) {
    if (oldStr === newStr) return "";
    const oldLines = oldStr === null ? [] : oldStr.split("\n");
    const newLines = newStr === null ? [] : newStr.split("\n");

    const header = [
      `diff --git a/${relPath} b/${relPath}`,
      `--- ${oldStr === null ? "/dev/null" : "a/" + relPath}`,
      `+++ ${newStr === null ? "/dev/null" : "b/" + relPath}`,
    ];

    if (oldLines.length * newLines.length > 400000) {
      return [
        ...header,
        `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
        `(diff truncated: file too large for inline LCS)`,
      ].join("\n");
    }

    const n = oldLines.length;
    const m = newLines.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (oldLines[i] === newLines[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (oldLines[i] === newLines[j]) {
        ops.push({ type: " ", line: oldLines[i], oldNo: i + 1, newNo: j + 1 });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: "-", line: oldLines[i], oldNo: i + 1, newNo: j + 1 });
        i++;
      } else {
        ops.push({ type: "+", line: newLines[j], oldNo: i + 1, newNo: j + 1 });
        j++;
      }
    }
    while (i < n) {
      ops.push({ type: "-", line: oldLines[i], oldNo: i + 1, newNo: j + 1 });
      i++;
    }
    while (j < m) {
      ops.push({ type: "+", line: newLines[j], oldNo: i + 1, newNo: j + 1 });
      j++;
    }

    // Group changes into hunks with 3 lines of context
    const ctx = 3;
    const changeIdxs = [];
    ops.forEach((op, idx) => {
      if (op.type !== " ") changeIdxs.push(idx);
    });
    if (!changeIdxs.length) return "";

    const hunks = [];
    let hStart = Math.max(0, changeIdxs[0] - ctx);
    let hEnd = Math.min(ops.length - 1, changeIdxs[0] + ctx);
    for (let k = 1; k < changeIdxs.length; k++) {
      const s = Math.max(0, changeIdxs[k] - ctx);
      const e = Math.min(ops.length - 1, changeIdxs[k] + ctx);
      if (s <= hEnd + 1) {
        hEnd = Math.max(hEnd, e);
      } else {
        hunks.push([hStart, hEnd]);
        hStart = s;
        hEnd = e;
      }
    }
    hunks.push([hStart, hEnd]);

    const out = [...header];
    for (const [s, e] of hunks) {
      const slice = ops.slice(s, e + 1);
      let oldStart = 0;
      let oldCount = 0;
      let newStart = 0;
      let newCount = 0;
      for (const op of slice) {
        if (op.type !== "+") {
          if (!oldStart) oldStart = op.oldNo;
          oldCount++;
        }
        if (op.type !== "-") {
          if (!newStart) newStart = op.newNo;
          newCount++;
        }
      }
      if (!oldStart) oldStart = slice[0] ? slice[0].oldNo : 0;
      if (!newStart) newStart = slice[0] ? slice[0].newNo : 0;
      out.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
      for (const op of slice) {
        out.push(op.type + op.line);
      }
    }

    return out.join("\n");
  }

  function colorizePatchHtml(patchText) {
    return String(patchText || "")
      .split("\n")
      .map((line) => {
        const esc = escapeHtml(line);
        if (line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ")) {
          return `<span class="c-bold">${esc}</span>`;
        }
        if (line.startsWith("@@")) {
          return `<span class="c-cyan">${esc}</span>`;
        }
        if (line.startsWith("+")) {
          return `<span class="c-green">${esc}</span>`;
        }
        if (line.startsWith("-")) {
          return `<span class="c-red">${esc}</span>`;
        }
        return `<span class="c-dim">${esc}</span>`;
      })
      .join("\n");
  }

  // ---- Git Engine Class ----

  class ReadOnlyGit {
    constructor(vfs, callbacks) {
      this.vfs = vfs;
      this.cb = callbacks || {};
      this.repo = (vfs.data && vfs.data.repository) || "daichi1207/daichi1207.github.io";
      this.apiBase = `https://api.github.com/repos/${this.repo}`;
      this.rawBase = `https://raw.githubusercontent.com/${this.repo}`;
      this.memCache = new Map();
      this.latestMasterSha = null;
    }

    async fetchJson(url, immutable) {
      const now = Date.now();
      const mem = this.memCache.get(url);
      if (mem && (immutable || now - mem.ts < MUTABLE_TTL_MS)) {
        return mem.data;
      }

      try {
        const raw = sessionStorage.getItem(CACHE_PREFIX + url);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && (immutable || now - parsed.ts < MUTABLE_TTL_MS)) {
            this.memCache.set(url, parsed);
            return parsed.data;
          }
        }
      } catch (_) {}

      const resp = await fetch(url, {
        headers: { Accept: "application/vnd.github+json" },
      });

      if (!resp.ok) {
        if (resp.status === 403 && resp.headers.get("X-RateLimit-Remaining") === "0") {
          throw new Error("GitHub API rate limit exceeded (60 req/hr unauthenticated). Try again later.");
        }
        if (resp.status === 404 || resp.status === 422) {
          throw new Error(`Not found on remote (${this.repo}): ${resp.status}`);
        }
        throw new Error(`GitHub API request failed (HTTP ${resp.status})`);
      }

      const data = await resp.json();
      const entry = { ts: now, data };
      this.memCache.set(url, entry);
      try {
        sessionStorage.setItem(CACHE_PREFIX + url, JSON.stringify(entry));
      } catch (_) {}
      return data;
    }

    async fetchRawText(sha, repoPath) {
      const cleanPath = String(repoPath || "").replace(/^\/+/, "");
      const url = `${this.rawBase}/${encodeURIComponent(sha)}/${cleanPath}`;
      const mem = this.memCache.get("raw:" + url);
      if (mem) return mem.data;

      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`path '${cleanPath}' does not exist in '${sha.slice(0, 7)}'`);
      }
      const text = await resp.text();
      this.memCache.set("raw:" + url, { ts: Date.now(), data: text });
      return text;
    }

    clearMutableCache() {
      this.memCache.clear();
      try {
        const toDelete = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(CACHE_PREFIX)) toDelete.push(k);
        }
        toDelete.forEach((k) => sessionStorage.removeItem(k));
      } catch (_) {}
    }

    async getCommits(ref, limit, pathFilter) {
      const sha = ref || DEFAULT_BRANCH;
      const perPage = Math.max(1, Math.min(100, limit || 20));
      let url = `${this.apiBase}/commits?sha=${encodeURIComponent(sha)}&per_page=${perPage}`;
      if (pathFilter) url += `&path=${encodeURIComponent(pathFilter)}`;
      const isFullSha = /^[0-9a-f]{40}$/i.test(sha);
      const list = await this.fetchJson(url, isFullSha);
      if (sha === DEFAULT_BRANCH && !pathFilter && Array.isArray(list) && list.length) {
        this.latestMasterSha = list[0].sha;
      }
      return Array.isArray(list) ? list : [];
    }

    async getCommitDetail(ref) {
      const isFullSha = /^[0-9a-f]{40}$/i.test(ref);
      const url = `${this.apiBase}/commits/${encodeURIComponent(ref)}`;
      return this.fetchJson(url, isFullSha);
    }

    async resolveRef(rawRef) {
      const ref = (rawRef || "HEAD").trim();

      // Parse ~N and ^ suffixes (e.g. HEAD~2, master^, 6c81062~1)
      const relMatch = ref.match(/^([^~^]+)((?:~\d*|\^)+)$/);
      if (relMatch) {
        const baseRef = relMatch[1];
        const ops = relMatch[2];
        let steps = 0;
        const tokenRe = /~(\d*)|\^/g;
        let tm;
        while ((tm = tokenRe.exec(ops)) !== null) {
          if (tm[0] === "^") steps += 1;
          else steps += tm[1] ? parseInt(tm[1], 10) : 1;
        }
        const baseSha = await this.resolveRef(baseRef);
        if (steps === 0) return baseSha;
        const commits = await this.getCommits(baseSha, steps + 1);
        if (commits.length <= steps) {
          throw new Error(`ambiguous argument '${ref}': unknown revision`);
        }
        return commits[steps].sha;
      }

      if (ref === "HEAD") {
        if (this.vfs.gitState.detached && this.vfs.gitState.headSha) {
          return this.vfs.gitState.headSha;
        }
        if (this.latestMasterSha) return this.latestMasterSha;
        const commits = await this.getCommits(DEFAULT_BRANCH, 1);
        if (!commits.length) throw new Error("Unable to resolve HEAD on origin/master");
        return commits[0].sha;
      }

      if (ref === DEFAULT_BRANCH || ref === `origin/${DEFAULT_BRANCH}` || ref === `refs/heads/${DEFAULT_BRANCH}`) {
        if (this.latestMasterSha) return this.latestMasterSha;
        const commits = await this.getCommits(DEFAULT_BRANCH, 1);
        if (!commits.length) throw new Error("Unable to resolve master");
        return commits[0].sha;
      }

      const detail = await this.getCommitDetail(ref);
      return detail.sha;
    }

    // ---- Command Router ----

    async exec(args, cwd, capture) {
      if (!args.length) {
        return this.cmdHelp();
      }

      const sub = args[0];
      const rest = args.slice(1);

      try {
        switch (sub) {
          case "help":
          case "-h":
          case "--help":
            return this.cmdHelp();
          case "status":
            return this.cmdStatus(rest);
          case "log":
            return await this.cmdLog(rest, capture);
          case "show":
            return await this.cmdShow(rest, capture);
          case "diff":
            return await this.cmdDiff(rest, cwd, capture);
          case "checkout":
            return await this.cmdCheckout(rest, cwd);
          case "switch":
            return await this.cmdSwitch(rest);
          case "restore":
            return this.cmdRestore(rest, cwd);
          case "reset":
            return await this.cmdReset(rest);
          case "branch":
            return await this.cmdBranch(rest, capture);
          case "remote":
            return this.cmdRemote(rest);
          case "rev-parse":
            return await this.cmdRevParse(rest);
          case "ls-tree":
            return await this.cmdLsTree(rest, capture);
          case "ls-files":
            return this.cmdLsFiles(cwd);
          case "fetch":
            return await this.cmdFetch();
          case "pull":
            return await this.cmdPull();
          case "revert":
            return this.cmdRevertReadOnly(rest);
          case "add":
          case "commit":
          case "push":
          case "merge":
          case "rebase":
          case "cherry-pick":
          case "stash":
          case "tag":
            return {
              text:
                `fatal: repository is read-only (remote: origin/${DEFAULT_BRANCH}).\n` +
                `hint: use 'git log', 'git show', 'git diff', 'git checkout <sha>', or 'git restore <file>'.`,
              cls: "c-red",
            };
          default:
            return {
              text: `git: '${sub}' is not a git command. See 'git --help'.`,
              cls: "c-red",
            };
        }
      } catch (err) {
        return {
          text: `fatal: ${err && err.message ? err.message : String(err)}`,
          cls: "c-red",
        };
      }
    }

    cmdHelp() {
      const lines = [
        `usage: git <command> [<args>]  (read-only remote: ${this.repo}, branch: ${DEFAULT_BRANCH})`,
        ``,
        `inspect remote history:`,
        `   log [-n N] [--oneline] [--graph] [<ref>] [-- <path>]`,
        `   show [<ref> | <ref>:<path>]`,
        `   diff [<ref1> [<ref2>]] [-- <file>]`,
        `   branch [-a]`,
        `   remote [-v]`,
        `   ls-tree [<ref>] [<path>]`,
        `   rev-parse [--short] [--abbrev-ref] [<ref>]`,
        `   fetch / pull`,
        ``,
        `local working tree & time-travel:`,
        `   status`,
        `   checkout <sha | HEAD~N | master>    time-travel portfolio VFS to commit`,
        `   checkout -- <file>                  discard local edits to file`,
        `   restore <file | .>                  restore tracked file(s) to HEAD`,
        `   reset --hard [HEAD | master | sha]  discard local edits / switch HEAD`,
      ];
      return { text: lines.join("\n"), cls: "c-dim" };
    }

    cmdStatus(args) {
      const shortFmt = args.includes("-s") || args.includes("--short");
      const st = this.vfs.getStatus();
      const gs = this.vfs.gitState;
      const toRel = (p) => this.vfs.relativeFromHome(p);

      if (shortFmt) {
        const out = [];
        st.modified.forEach((p) => out.push(` M ${toRel(p)}`));
        st.deleted.forEach((p) => out.push(` D ${toRel(p)}`));
        st.untracked.forEach((p) => out.push(`?? ${toRel(p)}`));
        return { text: out.join("\n") };
      }

      const plain = [];
      const html = [];

      if (gs.detached) {
        const line = `HEAD detached at ${gs.headShort}`;
        plain.push(line);
        html.push(`<div class="shell-line"><span class="c-red c-bold">HEAD detached at ${escapeHtml(gs.headShort)}</span> <span class="c-muted">(${escapeHtml(gs.headSubject || "")})</span></div>`);
      } else {
        plain.push(`On branch ${DEFAULT_BRANCH}`);
        plain.push(`Your branch is up to date with 'origin/${DEFAULT_BRANCH}' (read-only).`);
        html.push(`<div class="shell-line">On branch <span class="c-green c-bold">${DEFAULT_BRANCH}</span></div>`);
        html.push(`<div class="shell-line c-dim">Your branch is up to date with 'origin/${DEFAULT_BRANCH}' (read-only).</div>`);
      }

      const hasTrackedChanges = st.modified.length > 0 || st.deleted.length > 0;
      if (hasTrackedChanges) {
        plain.push(``, `Changes not staged for commit:`, `  (use "git restore <file>..." to discard changes in working directory)`);
        html.push(`<div class="shell-line" style="margin-top:6px;">Changes not staged for commit:</div>`);
        html.push(`<div class="shell-line c-muted">  (use "git restore &lt;file&gt;..." to discard changes in working directory)</div>`);
        st.modified.forEach((p) => {
          const r = toRel(p);
          plain.push(`\tmodified:   ${r}`);
          html.push(`<div class="shell-line c-red">        modified:   <span class="sh-clickable" data-cmd="git diff ${escapeHtml(r)}">${escapeHtml(r)}</span></div>`);
        });
        st.deleted.forEach((p) => {
          const r = toRel(p);
          plain.push(`\tdeleted:    ${r}`);
          html.push(`<div class="shell-line c-red">        deleted:    ${escapeHtml(r)}</div>`);
        });
      }

      if (st.untracked.length > 0) {
        plain.push(``, `Untracked files:`);
        html.push(`<div class="shell-line" style="margin-top:6px;">Untracked files:</div>`);
        st.untracked.forEach((p) => {
          const r = toRel(p);
          plain.push(`\t${r}`);
          html.push(`<div class="shell-line c-red">        ${escapeHtml(r)}</div>`);
        });
      }

      if (!hasTrackedChanges && st.untracked.length === 0) {
        plain.push(``, `nothing to commit, working tree clean`);
        html.push(`<div class="shell-line c-dim" style="margin-top:6px;">nothing to commit, working tree clean</div>`);
      }

      return { text: plain.join("\n"), html: html.join("") };
    }

    async cmdLog(args, capture) {
      let limit = 15;
      let oneline = false;
      let graph = false;
      let ref = null;
      let pathFilter = null;
      let afterDashDash = false;

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--") {
          afterDashDash = true;
        } else if (afterDashDash) {
          pathFilter = a;
        } else if (a === "--oneline") {
          oneline = true;
        } else if (a === "--graph") {
          graph = true;
        } else if (a === "-n" && args[i + 1]) {
          limit = parseInt(args[++i], 10) || 15;
        } else if (/^-\d+$/.test(a)) {
          limit = parseInt(a.slice(1), 10) || 15;
        } else if (!a.startsWith("-")) {
          if (!ref) ref = a;
          else pathFilter = a;
        }
      }

      const startRef = ref
        ? await this.resolveRef(ref)
        : this.vfs.gitState.detached && this.vfs.gitState.headSha
        ? this.vfs.gitState.headSha
        : DEFAULT_BRANCH;

      // Ensure we know latest master SHA for decorations
      if (!this.latestMasterSha) {
        try {
          await this.getCommits(DEFAULT_BRANCH, 1);
        } catch (_) {}
      }

      const commits = await this.getCommits(startRef, limit, pathFilter);
      if (!commits.length) {
        return { text: "(no commits found)", cls: "c-muted" };
      }

      const headSha = this.vfs.gitState.detached
        ? this.vfs.gitState.headSha
        : this.latestMasterSha || commits[0].sha;

      const plainLines = [];
      const htmlLines = [];

      for (const c of commits) {
        const sha = c.sha;
        const shortSha = sha.slice(0, 7);
        const msg = (c.commit && c.commit.message) || "";
        const subj = firstLine(msg);
        const authorName = (c.commit && c.commit.author && c.commit.author.name) || "unknown";
        const authorEmail = (c.commit && c.commit.author && c.commit.author.email) || "";
        const dateStr = formatGitDate(c.commit && c.commit.author && c.commit.author.date);

        const decs = [];
        if (sha === headSha) {
          decs.push(this.vfs.gitState.detached ? "HEAD" : `HEAD -> ${DEFAULT_BRANCH}`);
        }
        if (sha === this.latestMasterSha) {
          decs.push(`origin/${DEFAULT_BRANCH}`);
        }
        const decPlain = decs.length ? ` (${decs.join(", ")})` : "";
        const decHtml = decs.length
          ? ` <span class="c-yellow">(</span><span class="c-cyan c-bold">${escapeHtml(decs.join(", "))}</span><span class="c-yellow">)</span>`
          : "";
        const gPrefix = graph ? "* " : "";
        const gHtml = graph ? `<span class="c-red">* </span>` : "";

        if (oneline) {
          plainLines.push(`${gPrefix}${shortSha}${decPlain} ${subj}`);
          htmlLines.push(
            `<div class="shell-line">${gHtml}<span class="c-yellow sh-clickable" data-cmd="git show ${shortSha}">${shortSha}</span>${decHtml} ${escapeHtml(subj)}</div>`
          );
        } else {
          plainLines.push(
            `${gPrefix}commit ${sha}${decPlain}`,
            `Author: ${authorName}${authorEmail ? " <" + authorEmail + ">" : ""}`,
            `Date:   ${dateStr}`,
            ``,
            `    ${subj}`,
            ``
          );
          htmlLines.push(
            `<div class="shell-line">${gHtml}<span class="c-yellow sh-clickable" data-cmd="git show ${shortSha}">commit ${sha}</span>${decHtml}</div>`,
            `<div class="shell-line">Author: ${escapeHtml(authorName)}${authorEmail ? " &lt;" + escapeHtml(authorEmail) + "&gt;" : ""}</div>`,
            `<div class="shell-line">Date:   ${escapeHtml(dateStr)}</div>`,
            `<div class="shell-line">&nbsp;</div>`,
            `<div class="shell-line">    ${escapeHtml(subj)}</div>`,
            `<div class="shell-line">&nbsp;</div>`
          );
        }
      }

      if (capture) return { text: plainLines.join("\n") };
      return { text: plainLines.join("\n"), html: htmlLines.join("") };
    }

    async cmdShow(args, capture) {
      const statOnly = args.includes("--stat");
      const positional = args.filter((a) => !a.startsWith("-"));
      const target = positional[0] || "HEAD";

      // Support git show <ref>:<path>
      const colonIdx = target.indexOf(":");
      if (colonIdx > 0) {
        const refPart = target.slice(0, colonIdx);
        const pathPart = target.slice(colonIdx + 1);
        const sha = await this.resolveRef(refPart);
        const text = await this.fetchRawText(sha, pathPart);
        return { text };
      }

      const sha = await this.resolveRef(target);
      const detail = await this.getCommitDetail(sha);
      const authorName = (detail.commit && detail.commit.author && detail.commit.author.name) || "unknown";
      const authorEmail = (detail.commit && detail.commit.author && detail.commit.author.email) || "";
      const dateStr = formatGitDate(detail.commit && detail.commit.author && detail.commit.author.date);
      const msg = (detail.commit && detail.commit.message) || "";
      const files = Array.isArray(detail.files) ? detail.files : [];

      const plain = [
        `commit ${detail.sha}`,
        `Author: ${authorName}${authorEmail ? " <" + authorEmail + ">" : ""}`,
        `Date:   ${dateStr}`,
        ``,
        ...msg.split(/\r?\n/).map((l) => "    " + l),
        ``,
      ];

      const html = [
        `<div class="shell-line"><span class="c-yellow">commit ${escapeHtml(detail.sha)}</span></div>`,
        `<div class="shell-line">Author: ${escapeHtml(authorName)}${authorEmail ? " &lt;" + escapeHtml(authorEmail) + "&gt;" : ""}</div>`,
        `<div class="shell-line">Date:   ${escapeHtml(dateStr)}</div>`,
        `<div class="shell-line">&nbsp;</div>`,
        ...msg.split(/\r?\n/).map((l) => `<div class="shell-line">    ${escapeHtml(l)}</div>`),
        `<div class="shell-line">&nbsp;</div>`,
      ];

      // Diffstat summary
      let totalAdd = 0;
      let totalDel = 0;
      for (const f of files) {
        totalAdd += f.additions || 0;
        totalDel += f.deletions || 0;
        const barPlus = "+".repeat(Math.min(20, f.additions || 0));
        const barMinus = "-".repeat(Math.min(20, f.deletions || 0));
        const statLine = ` ${f.filename} | ${f.changes || 0} ${barPlus}${barMinus}`;
        plain.push(statLine);
        html.push(
          `<div class="shell-line"> ${escapeHtml(f.filename)} | ${f.changes || 0} <span class="c-green">${barPlus}</span><span class="c-red">${barMinus}</span></div>`
        );
      }
      const summary = ` ${files.length} file${files.length === 1 ? "" : "s"} changed, ${totalAdd} insertions(+), ${totalDel} deletions(-)`;
      plain.push(summary);
      html.push(`<div class="shell-line c-dim">${escapeHtml(summary)}</div>`);

      if (!statOnly) {
        for (const f of files) {
          const patchHeader = `diff --git a/${f.filename} b/${f.filename}\n--- a/${f.filename}\n+++ b/${f.filename}`;
          const patchBody = f.patch || `(binary or large diff omitted)`;
          const fullPatch = `\n${patchHeader}\n${patchBody}`;
          plain.push(fullPatch);
          html.push(`<div class="shell-line" style="margin-top:8px;">${colorizePatchHtml(patchHeader + "\n" + patchBody)}</div>`);
        }
      }

      if (capture) return { text: plain.join("\n") };
      return { text: plain.join("\n"), html: html.join("") };
    }

    async cmdDiff(args, cwd, capture) {
      // Split on `--` if present
      const dashIdx = args.indexOf("--");
      const beforeDash = dashIdx >= 0 ? args.slice(0, dashIdx) : args;
      const afterDash = dashIdx >= 0 ? args.slice(dashIdx + 1) : [];

      const nonFlags = beforeDash.filter((a) => !a.startsWith("-"));
      const statOnly = beforeDash.includes("--stat");

      // Check if arguments refer to local VFS files or remote commit refs
      const isLocalPath = (arg) => {
        const abs = this.vfs.normalizePath(arg, cwd);
        return this.vfs.isFile(abs) || this.vfs.getBaselineFile(abs) !== null;
      };

      if (nonFlags.length === 0 || (nonFlags.length === 1 && isLocalPath(nonFlags[0])) || afterDash.length > 0 && nonFlags.length === 0) {
        // Local working tree diff against active HEAD baseline
        const targets = afterDash.length ? afterDash : nonFlags;
        const st = this.vfs.getStatus();
        let candidatePaths = [...new Set([...st.modified, ...st.deleted])];
        if (targets.length) {
          const wanted = new Set(targets.map((t) => this.vfs.normalizePath(t, cwd)));
          candidatePaths = candidatePaths.filter((p) => wanted.has(p));
        }

        if (!candidatePaths.length) {
          return { text: "" };
        }

        const patches = [];
        for (const abs of candidatePaths) {
          const baseText = this.vfs.getBaselineFile(abs);
          const curText = this.vfs.readFile(abs);
          const rel = this.vfs.relativeFromHome(abs);
          const diff = computeUnifiedDiff(rel, baseText, curText);
          if (diff) patches.push(diff);
        }

        const full = patches.join("\n");
        if (capture) return { text: full };
        return { text: full, html: `<div class="shell-line">${colorizePatchHtml(full)}</div>` };
      }

      // Remote diff via GitHub compare API
      let baseRef;
      let headRef;
      if (nonFlags.length === 1 && nonFlags[0].includes("..")) {
        const parts = nonFlags[0].split(/\.{2,3}/);
        baseRef = parts[0] || "HEAD~1";
        headRef = parts[1] || "HEAD";
      } else if (nonFlags.length === 1) {
        baseRef = nonFlags[0];
        headRef = "HEAD";
      } else {
        baseRef = nonFlags[0];
        headRef = nonFlags[1];
      }

      const baseSha = await this.resolveRef(baseRef);
      const headSha = await this.resolveRef(headRef);
      if (baseSha === headSha) return { text: "" };

      const cmpUrl = `${this.apiBase}/compare/${encodeURIComponent(baseSha)}...${encodeURIComponent(headSha)}`;
      const cmp = await this.fetchJson(cmpUrl, true);
      let files = Array.isArray(cmp.files) ? cmp.files : [];
      if (afterDash.length) {
        files = files.filter((f) => afterDash.some((p) => f.filename === p || f.filename.startsWith(p)));
      }
      if (!files.length) return { text: "" };

      const plain = [];
      const html = [];
      for (const f of files) {
        if (statOnly) {
          const line = ` ${f.filename} | ${f.changes || 0} (+${f.additions || 0}/-${f.deletions || 0})`;
          plain.push(line);
          html.push(`<div class="shell-line">${escapeHtml(line)}</div>`);
        } else {
          const patchHeader = `diff --git a/${f.filename} b/${f.filename}\n--- a/${f.filename}\n+++ b/${f.filename}`;
          const patchBody = f.patch || `(binary or large diff omitted)`;
          plain.push(patchHeader + "\n" + patchBody);
          html.push(`<div class="shell-line" style="margin-bottom:8px;">${colorizePatchHtml(patchHeader + "\n" + patchBody)}</div>`);
        }
      }

      if (capture) return { text: plain.join("\n") };
      return { text: plain.join("\n"), html: html.join("") };
    }

    async cmdCheckout(args, cwd) {
      if (!args.length) {
        return { text: `usage: git checkout <commit | master>  or  git checkout -- <file>`, cls: "c-yellow" };
      }

      // `git checkout -- <file...>` restores local files
      const dashIdx = args.indexOf("--");
      if (dashIdx >= 0) {
        const files = args.slice(dashIdx + 1);
        return this.cmdRestore(files, cwd);
      }

      const force = args.includes("-f") || args.includes("--force");
      const positional = args.filter((a) => !a.startsWith("-"));
      const target = positional[0];
      if (!target) {
        return { text: `usage: git checkout <commit | master>`, cls: "c-yellow" };
      }

      // Check if target is a local tracked file (e.g. `git checkout README.md`)
      if (target !== DEFAULT_BRANCH && target !== `origin/${DEFAULT_BRANCH}` && target !== "HEAD") {
        const abs = this.vfs.normalizePath(target, cwd);
        if (this.vfs.getBaselineFile(abs) !== null) {
          return this.cmdRestore([target], cwd);
        }
      }

      // Returning to master
      if (target === DEFAULT_BRANCH || target === `origin/${DEFAULT_BRANCH}`) {
        const wasDetached = this.vfs.gitState.detached;
        this.vfs.checkoutMaster(force);
        if (this.cb.onVfsChanged) this.cb.onVfsChanged();
        return {
          text: wasDetached
            ? `Switched to branch '${DEFAULT_BRANCH}'\nYour branch is up to date with 'origin/${DEFAULT_BRANCH}'.`
            : `Already on '${DEFAULT_BRANCH}'`,
          cls: "c-green",
        };
      }

      // Time-travel to a historical commit from remote
      const sha = await this.resolveRef(target);
      if (!this.latestMasterSha) {
        try {
          await this.getCommits(DEFAULT_BRANCH, 1);
        } catch (_) {}
      }

      const detail = await this.getCommitDetail(sha);
      const subject = firstLine(detail.commit && detail.commit.message);
      const dateStr = ((detail.commit && detail.commit.author && detail.commit.author.date) || "").slice(0, 10);

      // Fetch recursive tree at this commit to rebuild portfolio publications & about/news
      const treeUrl = `${this.apiBase}/git/trees/${encodeURIComponent(sha)}?recursive=1`;
      const treeData = await this.fetchJson(treeUrl, true);
      const treeEntries = Array.isArray(treeData.tree) ? treeData.tree : [];

      const pubEntries = treeEntries.filter(
        (e) => e.type === "blob" && /^_publications\/[^/]+\.md$/i.test(e.path)
      );
      const aboutEntry = treeEntries.find(
        (e) => e.type === "blob" && e.path === "_pages/about.md"
      );

      const pubPromises = pubEntries.map(async (entry) => {
        try {
          const raw = await this.fetchRawText(sha, entry.path);
          const slug = entry.path.split("/").pop().replace(/\.md$/i, "");
          return parsePublicationMarkdown(slug, raw);
        } catch (_) {
          return null;
        }
      });

      const aboutPromise = aboutEntry
        ? this.fetchRawText(sha, aboutEntry.path)
            .then((raw) => parseAboutMarkdown(raw))
            .catch(() => ({}))
        : Promise.resolve({});

      const [rawPubs, aboutOpts] = await Promise.all([
        Promise.all(pubPromises),
        aboutPromise,
      ]);

      const parsedPubs = rawPubs
        .filter(Boolean)
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

      this.vfs.checkoutSnapshot(
        { sha, subject, date: dateStr },
        parsedPubs,
        aboutOpts
      );
      if (this.cb.onVfsChanged) this.cb.onVfsChanged();

      const shortSha = sha.slice(0, 7);
      const msg = [
        `Note: switching to '${target}'.`,
        ``,
        `You are in 'detached HEAD' state. Portfolio files have been rebuilt from`,
        `origin/${DEFAULT_BRANCH} at ${shortSha} (${dateStr || "unknown date"}, ${parsedPubs.length} publications).`,
        `Run 'git checkout ${DEFAULT_BRANCH}' to return to the latest site.`,
        ``,
        `HEAD is now at ${shortSha} ${subject}`,
      ].join("\n");

      return { text: msg, cls: "c-cyan" };
    }

    async cmdSwitch(args) {
      const target = args.find((a) => !a.startsWith("-"));
      if (!target) {
        return { text: `usage: git switch ${DEFAULT_BRANCH}`, cls: "c-yellow" };
      }
      if (target === DEFAULT_BRANCH) {
        return await this.cmdCheckout([DEFAULT_BRANCH], this.vfs.HOME);
      }
      return {
        text: `fatal: invalid reference: ${target} (use 'git checkout <sha>' for detached HEAD)`,
        cls: "c-red",
      };
    }

    cmdRestore(args, cwd) {
      const targets = args.filter((a) => !a.startsWith("-"));
      if (!targets.length) {
        return { text: "usage: git restore <file | .>", cls: "c-yellow" };
      }

      let restored = 0;
      for (const t of targets) {
        if (t === "." || t === "--all") {
          restored += this.vfs.restoreAll();
        } else {
          const abs = this.vfs.normalizePath(t, cwd);
          if (!this.vfs.restoreFile(abs)) {
            return {
              text: `error: pathspec '${t}' did not match any tracked file(s)`,
              cls: "c-red",
            };
          }
          restored++;
        }
      }

      if (this.cb.onVfsChanged) this.cb.onVfsChanged();
      return {
        text: restored > 0
          ? `Restored ${restored} file${restored === 1 ? "" : "s"} to HEAD.`
          : "Working tree already matches HEAD.",
        cls: "c-green",
      };
    }

    async cmdReset(args) {
      const isHard = args.includes("--hard");
      const target = args.find((a) => !a.startsWith("-")) || "HEAD";

      if (!isHard) {
        return {
          text:
            `No staged changes (read-only index).\n` +
            `hint: use 'git reset --hard' or 'git restore <file>' to revert local edits.`,
          cls: "c-dim",
        };
      }

      if (target === "HEAD") {
        if (this.vfs.gitState.detached) {
          this.vfs.restoreAll();
          if (this.cb.onVfsChanged) this.cb.onVfsChanged();
          return {
            text: `HEAD is now at ${this.vfs.gitState.headShort} ${this.vfs.gitState.headSubject || ""}`,
            cls: "c-green",
          };
        }
        this.vfs.checkoutMaster(true);
        if (this.cb.onVfsChanged) this.cb.onVfsChanged();
        return {
          text: `HEAD is now at ${DEFAULT_BRANCH} (working tree reset).`,
          cls: "c-green",
        };
      }

      if (target === DEFAULT_BRANCH || target === `origin/${DEFAULT_BRANCH}`) {
        this.vfs.checkoutMaster(true);
        if (this.cb.onVfsChanged) this.cb.onVfsChanged();
        return {
          text: `HEAD is now at ${DEFAULT_BRANCH} (working tree reset).`,
          cls: "c-green",
        };
      }

      return await this.cmdCheckout(["-f", target], this.vfs.HOME);
    }

    async cmdBranch(args, capture) {
      const showAll = args.includes("-a") || args.includes("--all");
      const showRemote = args.includes("-r") || args.includes("--remotes");
      const gs = this.vfs.gitState;

      let remoteBranches = [DEFAULT_BRANCH];
      try {
        const data = await this.fetchJson(`${this.apiBase}/branches`, false);
        if (Array.isArray(data) && data.length) {
          remoteBranches = data.map((b) => b.name);
        }
      } catch (_) {}

      const plain = [];
      const html = [];

      if (!showRemote) {
        if (gs.detached) {
          plain.push(`* (HEAD detached at ${gs.headShort})`);
          plain.push(`  ${DEFAULT_BRANCH}`);
          html.push(`<div class="shell-line"><span class="c-green c-bold">* (HEAD detached at ${escapeHtml(gs.headShort)})</span></div>`);
          html.push(`<div class="shell-line">  ${DEFAULT_BRANCH}</div>`);
        } else {
          plain.push(`* ${DEFAULT_BRANCH}`);
          html.push(`<div class="shell-line"><span class="c-green c-bold">* ${DEFAULT_BRANCH}</span></div>`);
        }
      }

      if (showAll || showRemote) {
        for (const b of remoteBranches) {
          plain.push(`  remotes/origin/${b}`);
          html.push(`<div class="shell-line c-red">  remotes/origin/${escapeHtml(b)}</div>`);
        }
      }

      if (capture) return { text: plain.join("\n") };
      return { text: plain.join("\n"), html: html.join("") };
    }

    cmdRemote(args) {
      const verbose = args.includes("-v") || args.includes("--verbose");
      if (!verbose) return { text: "origin" };
      return {
        text: [
          `origin\thttps://github.com/${this.repo}.git (fetch)`,
          `origin\thttps://github.com/${this.repo}.git (push) [read-only]`,
        ].join("\n"),
      };
    }

    async cmdRevParse(args) {
      const short = args.includes("--short");
      const abbrevRef = args.includes("--abbrev-ref");
      const ref = args.find((a) => !a.startsWith("-")) || "HEAD";

      if (abbrevRef && ref === "HEAD") {
        return { text: this.vfs.gitState.detached ? "HEAD" : DEFAULT_BRANCH };
      }
      const sha = await this.resolveRef(ref);
      return { text: short ? sha.slice(0, 7) : sha };
    }

    async cmdLsTree(args, capture) {
      const nameOnly = args.includes("--name-only");
      const positional = args.filter((a) => !a.startsWith("-"));
      const ref = positional[0] || "HEAD";
      const prefix = (positional[1] || "").replace(/^\/+|\/+$/g, "");

      const sha = await this.resolveRef(ref);
      const treeUrl = `${this.apiBase}/git/trees/${encodeURIComponent(sha)}?recursive=1`;
      const treeData = await this.fetchJson(treeUrl, true);
      let entries = Array.isArray(treeData.tree) ? treeData.tree : [];

      if (prefix) {
        entries = entries.filter((e) => e.path === prefix || e.path.startsWith(prefix + "/"));
      } else {
        // Show top-level entries if no subpath given
        entries = entries.filter((e) => !e.path.includes("/"));
      }

      const plain = entries.map((e) =>
        nameOnly ? e.path : `${e.mode} ${e.type} ${e.sha.slice(0, 7)}\t${e.path}`
      );
      if (capture) return { text: plain.join("\n") };

      const html = entries.map((e) => {
        if (nameOnly) {
          return `<div class="shell-line">${escapeHtml(e.path)}</div>`;
        }
        const cmd =
          e.type === "blob"
            ? `git show ${sha.slice(0, 7)}:${e.path}`
            : `git ls-tree ${sha.slice(0, 7)} ${e.path}`;
        const cls = e.type === "tree" ? "c-blue c-bold" : "c-cyan";
        return `<div class="shell-line"><span class="c-muted">${escapeHtml(e.mode)} ${escapeHtml(e.type)} ${escapeHtml(e.sha.slice(0, 7))}</span>  <span class="${cls} sh-clickable" data-cmd="${escapeHtml(cmd)}">${escapeHtml(e.path)}</span></div>`;
      });
      return { text: plain.join("\n"), html: html.join("") };
    }

    cmdLsFiles(cwd) {
      const files = this.vfs.listAllFiles(false).map((f) => this.vfs.relativeFromHome(f));
      return { text: files.join("\n") };
    }

    async cmdFetch() {
      this.clearMutableCache();
      const commits = await this.getCommits(DEFAULT_BRANCH, 1);
      if (!commits.length) return { text: `From https://github.com/${this.repo}` };
      const top = commits[0];
      return {
        text: [
          `From https://github.com/${this.repo}`,
          `   ${top.sha.slice(0, 7)}  ${DEFAULT_BRANCH}     -> origin/${DEFAULT_BRANCH}`,
        ].join("\n"),
        cls: "c-dim",
      };
    }

    async cmdPull() {
      this.clearMutableCache();
      await this.getCommits(DEFAULT_BRANCH, 1);
      if (this.vfs.gitState.detached) {
        return {
          text:
            `You are not currently on a branch.\n` +
            `Run 'git checkout ${DEFAULT_BRANCH}' to switch back to ${DEFAULT_BRANCH}.`,
          cls: "c-yellow",
        };
      }
      return { text: "Already up to date.", cls: "c-green" };
    }

    cmdRevertReadOnly(args) {
      const target = args.find((a) => !a.startsWith("-"));
      const lines = [
        `fatal: repository is read-only — cannot create a revert commit on origin/${DEFAULT_BRANCH}.`,
        `hint: to revert local file edits, run 'git restore <file>' or 'git reset --hard'.`,
        target
          ? `hint: to inspect or time-travel before '${target}', run 'git checkout ${target}~1'.`
          : `hint: to time-travel to an older commit, run 'git checkout <sha>' (or 'git checkout HEAD~1').`,
      ];
      return { text: lines.join("\n"), cls: "c-red" };
    }
  }

  window.TermGit = ReadOnlyGit;
})();
