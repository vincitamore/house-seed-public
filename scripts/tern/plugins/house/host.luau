-- host.luau — Daemon-side entry for the House Tern plugin (`plugin.house`).
-- Full 8-Member Vitrum + Iris GPU TSP surface (`house.vitrum`) + 4 Regula command lenses:
--   [1] Dashboard   — 6-card Bento grid, domain distribution bars, blocked/review spotlight, peers, cron
--   [2] Tasks       — Status filters, windowed table, inline Markdown/link inspector, live Regula mutations (c/p/a/v)
--   [3] Inbox       — Folder filters, triage table, inline Markdown reader, live Regula triage (x/t/d)
--   [4] Knowledge   — Domain filters, collapsible domain/subfolder TreeView, 1,716 articles, backlink/semantic reader
--   [5] Graph       — Vector SVG neighborhood canvas (Vinculum + wikilinks), interactive graph walk (g), 1,243 semantic edges, 72 candidates, hubs, relation matrix
--   [6] Forge       — Reconstructed dream review queue, pending proposals, 249 operator pipelines, light dreams, recipes, review actions (m)
--   [7] Mercury     — Daemon console (wake/dream/halt), hook-exec activity log, cron freight, Reminders CRUD (c/s/x)
--   [8] Iris        — OMP session ledger, live WORKING/IDLE pane state, tool-mix bars, Speculum probes, Turn Microscope

local ui = tern.ui

local function resolve_house_root(): string
	local env_root = tern.getenv("OPUS_ROOT") or tern.getenv("HOUSE_ROOT")
	if env_root and env_root ~= "" then
		return (string.gsub(env_root, "\\", "/"))
	end
	local cfg = tern.getenv("TERN_CONFIG_DIR")
	local up = (string.gsub(tern.getenv("USERPROFILE") or tern.getenv("HOME") or "", "\\", "/"))
	if not cfg or cfg == "" then
		local appdata = tern.getenv("APPDATA")
		if appdata and appdata ~= "" then
			cfg = appdata .. "/Tern"
		elseif up ~= "" and tern.fs.exists(up .. "/Library/Application Support/Tern") then
			cfg = up .. "/Library/Application Support/Tern"
		elseif up ~= "" then
			cfg = up .. "/.config/tern"
		end
	end
	if cfg and cfg ~= "" then
		local link_file = (string.gsub(cfg, "\\", "/")) .. "/plugins/house.path"
		if tern.fs.exists(link_file) then
			local ok_r, raw = pcall(tern.fs.read, link_file, 4096)
			if ok_r and raw then
				local p = (string.gsub((string.gsub(raw, "[\r\n]+$", "")), "\\", "/"))
				local root = string.match(p, "^(.+)/scripts/tern/plugins/house/?$")
				if root and root ~= "" and tern.fs.exists(root .. "/CLAUDE.md") then
					return root
				end
			end
		end
	end
	return up
end

-- A kv store Tern cannot parse must not break the block; the values read here are caches and one-shot flags.
local function kv_get(key: string): any
	local ok, value = pcall(tern.kv.get, key)
	return if ok then value else nil
end

local OPUS_ROOT = resolve_house_root()
local SNAPSHOT_SCRIPT = OPUS_ROOT .. "/scripts/tern/vitrum-snapshot.mjs"

local function fmt_int(n: number?): string
	local v = math.floor(tonumber(n) or 0)
	if v >= 1000000 then
		return string.format("%.1fM", v / 1000000)
	elseif v >= 1000 then
		return string.format("%.1fK", v / 1000)
	end
	return tostring(v)
end

local function status_tone(st: string?): string
	if st == "active" or st == "ok" or st == "clean" or st == "complete" or st == "reviewed" or st == "applied" or st == "WORKING" then
		return "ok"
	elseif st == "blocked" or st == "overdue" or st == "bad" or st == "error" then
		return "bad"
	elseif st == "review" or st == "soon" or st == "warn" or st == "pending" or st == "unreviewed" then
		return "warn"
	elseif st == "info" or st == "IDLE" then
		return "info"
	end
	return "muted"
end

local cached_snapshot: any = nil

local function load_cached_snapshot(): any
	if cached_snapshot then
		return cached_snapshot
	end
	local la = tern.getenv("LOCALAPPDATA") or ((tern.getenv("USERPROFILE") or tern.getenv("HOME") or "") .. "/AppData/Local")
	local cache_file = (string.gsub(la, "\\", "/")) .. "/Tern/plugin-data/house/snapshot-cache.json"
	if tern.fs.exists(cache_file) then
		local ok_r, raw = pcall(tern.fs.read, cache_file, 2000000)
		if ok_r and raw and #raw > 0 then
			local ok_d, decoded = pcall(tern.json.decode, raw)
			if ok_d and type(decoded) == "table" and decoded.ok then
				cached_snapshot = decoded
				return decoded
			end
		end
	end
	return nil
end

local function update_status_bar_kv(snap: any)
	if type(snap) ~= "table" then
		return
	end
	if type(snap.statusBar) == "table" then
		tern.kv.set("status_bar", snap.statusBar)
		return
	end
	local t_counts = (snap.tasks and snap.tasks.counts) or {}
	local i_counts = (snap.inbox and snap.inbox.counts) or {}
	local r_counts = (snap.reminders and snap.reminders.counts) or {}
	local merc = snap.mercury or {}
	local peers = snap.peers or {}
	local iris = (snap.iris and snap.iris.totals) or {}
	local kb_tot = (snap.knowledge and snap.knowledge.totalArticles) or 0
	local g_stats = (snap.graph and snap.graph.stats) or {}

	tern.kv.set("status_bar", {
		updatedAt = snap.generatedAt or "",
		opusRoot = snap.opusRoot or OPUS_ROOT,
		activeTasks = t_counts.active or 0,
		blockedTasks = t_counts.blocked or 0,
		reviewTasks = t_counts.review or 0,
		backlogTasks = t_counts.backlog or 0,
		inboxTotal = i_counts.total or 0,
		inboxDecisions = i_counts.decisions or 0,
		inboxInvestigations = i_counts.investigations or 0,
		inboxCaptures = i_counts.captures or 0,
		kbTotal = kb_tot,
		vinculumEdges = g_stats.vinculumEdges or 0,
		remindersActive = r_counts.active or 0,
		remindersOverdue = r_counts.overdue or 0,
		mercuryProposals = merc.pendingProposals or 0,
		mercuryDreams = merc.pendingDreams or 0,
		peersCount = #peers,
		irisSessions = iris.sessionsScanned or 0,
	})
end

local function fetch_snapshot_async(state: any, cx: BlockCx?, opts: { focus: string?, iris_session: string? }?)
	if state.loading then
		return
	end
	state.loading = true
	if opts and opts.focus then
		state.focus_path = opts.focus
	end
	if opts and opts.iris_session then
		state.iris_session_path = opts.iris_session
	end
	if cx then
		cx:render()
	end

	local argv = { "node", SNAPSHOT_SCRIPT }
	if state.focus_path and state.focus_path ~= "" then
		table.insert(argv, "--focus")
		table.insert(argv, state.focus_path)
	end
	if state.iris_session_path and state.iris_session_path ~= "" then
		table.insert(argv, "--iris-session")
		table.insert(argv, state.iris_session_path)
	end

	tern.process.run(argv, { cwd = OPUS_ROOT, timeout_ms = 20000 }, function(res)
		state.loading = false
		if res.status == 0 and res.stdout and #res.stdout > 0 then
			local ok, decoded = pcall(tern.json.decode, res.stdout)
			if ok and type(decoded) == "table" and decoded.ok then
				cached_snapshot = decoded
				state.snap = decoded
				state.error = nil
				update_status_bar_kv(decoded)
			else
				state.error = "Failed to decode snapshot JSON"
			end
		else
			state.error = (res.stderr and #res.stderr > 0 and res.stderr) or ("Snapshot exit " .. tostring(res.status))
		end
		if cx then
			cx:render()
		end
	end)
end

-- ============================================================================
-- List Filtering Helpers per Member
-- ============================================================================

local function filtered_tasks(snap: any, filter: string): { any }
	local all_items = (snap and snap.tasks and snap.tasks.items) or {}
	local out = {}
	for _, item in ipairs(all_items) do
		if filter == "all" or item.status == filter then
			table.insert(out, item)
		end
	end
	return out
end

local function filtered_inbox(snap: any, filter: string): { any }
	local all_items = (snap and snap.inbox and snap.inbox.items) or {}
	local out = {}
	for _, item in ipairs(all_items) do
		if filter == "all" or item.folder == filter then
			table.insert(out, item)
		end
	end
	return out
end

local function filtered_knowledge(snap: any, domain: string): { any }
	local all_items = (snap and snap.knowledge and snap.knowledge.items) or {}
	local out = {}
	for _, item in ipairs(all_items) do
		if domain == "all" or item.domain == domain then
			table.insert(out, item)
		end
	end
	return out
end

local function current_items_for_state(state: any): { any }
	local snap = state.snap
	if not snap then
		return {}
	end
	local tab = state.tab
	if tab == "tasks" then
		return filtered_tasks(snap, state.task_filter or "active")
	elseif tab == "inbox" then
		return filtered_inbox(snap, state.inbox_filter or "all")
	elseif tab == "knowledge" then
		return filtered_knowledge(snap, state.kb_filter or "all")
	elseif tab == "graph" then
		local gmode = state.graph_mode or "neighborhood"
		local g = snap.graph or {}
		if gmode == "neighborhood" then
			return (g.neighborhood and g.neighborhood.neighbors) or {}
		elseif gmode == "edges" then
			local out = {}
			for _, e in ipairs(g.edges or {}) do
				table.insert(out, {
					path = e.target,
					source = e.source,
					target = e.target,
					title = e.sourceTitle .. " → " .. e.targetTitle,
					type = e.type,
					confidence = e.confidence,
					mapping = e.mapping,
					quote = e.quote,
				})
			end
			return out
		elseif gmode == "candidates" then
			local out = {}
			for _, c in ipairs(g.candidates or {}) do
				table.insert(out, {
					path = c.target,
					source = c.source,
					target = c.target,
					title = c.sourceTitle .. " → " .. c.targetTitle,
					type = c.type,
					confidence = c.confidence,
					rationale = c.rationale,
				})
			end
			return out
		else
			return g.hubs or {}
		end
	elseif tab == "forge" then
		local fmode = state.forge_mode or "dreams"
		local fg = snap.forge or {}
		if fmode == "dreams" then
			return fg.dreamReviewQueue or {}
		elseif fmode == "proposals" then
			return fg.proposals or {}
		elseif fmode == "pipelines" then
			return fg.operatorPipelines or {}
		elseif fmode == "light" then
			return fg.lightDreams or {}
		else
			return fg.recipes or {}
		end
	elseif tab == "mercury" then
		return (snap.reminders and snap.reminders.items) or {}
	elseif tab == "iris" then
		return (snap.iris and snap.iris.sessions) or {}
	else
		return filtered_tasks(snap, "blocked")
	end
end

-- ============================================================================
-- Shared Header, Bento Stat Cards, and Inline Document Inspector
-- ============================================================================

local NAV_TABS = {
	{ id = "dashboard", key = "1", label = "1 · Dashboard" },
	{ id = "tasks", key = "2", label = "2 · Tasks" },
	{ id = "inbox", key = "3", label = "3 · Inbox" },
	{ id = "knowledge", key = "4", label = "4 · Knowledge" },
	{ id = "graph", key = "5", label = "5 · Graph" },
	{ id = "forge", key = "6", label = "6 · Forge" },
	{ id = "mercury", key = "7", label = "7 · Mercury" },
	{ id = "iris", key = "8", label = "8 · Iris" },
	{ id = "agora", key = "9", label = "9 · Agora ↗" },
}

local function interactive_table(
	cols: { { id: string, head: string?, align: string?, priority: number?, grow: number? } },
	rows: { { any } },
	selected_idx: number?,
	opts: {
		row_actions: { [number]: { click: string?, dblclick: string? } }?,
		click_prefix: string?,
		dblclick_prefix: string?,
	}?
): Node
	local ths = {}
	for ci, col in ipairs(cols) do
		local th_cls = (col.align == "end") and "v-th align-end" or "v-th"
		table.insert(ths, ui.el("th", { key = "th" .. tostring(ci), class = th_cls, text = tostring(col.head or "") }))
	end
	local thead = ui.el("thead", { key = "thead" }, {
		ui.el("tr", { key = "hr", class = "v-thead-tr" }, ths),
	})

	local trs = {}
	local c_prefix = (opts and opts.click_prefix) or "row="
	local d_prefix = (opts and opts.dblclick_prefix) or "open="
	for ri, r in ipairs(rows) do
		local tds = {}
		for ci, col in ipairs(cols) do
			local cell = r[ci]
			local td_cls = (col.align == "end") and "v-td align-end" or "v-td"
			local cell_node: Node
			if type(cell) == "table" and cell.meter ~= nil then
				local mv = tonumber(cell.meter.value) or 0
				cell_node = ui.meter(mv, string.format("%.0f%%", mv * 100))
			elseif cell ~= nil then
				cell_node = ui.text(cell)
			else
				cell_node = ui.text("")
			end
			table.insert(tds, ui.el("td", { key = "c" .. tostring(ci), class = td_cls }, { cell_node }))
		end
		local acts = (opts and opts.row_actions and opts.row_actions[ri]) or {
			click = c_prefix .. tostring(ri),
			dblclick = d_prefix .. tostring(ri),
		}
		local is_sel = (selected_idx ~= nil and selected_idx == ri)
		table.insert(
			trs,
			ui.el("tr", {
				key = "r" .. tostring(ri),
				class = is_sel and "v-tr active" or "v-tr",
				actions = acts,
			}, tds)
		)
	end
	local tbody = ui.el("tbody", { key = "tbody" }, trs)
	return ui.el("table", { class = "v-table" }, { thead, tbody })
end

local function render_header_shell(state: any, snap: any): Node
	local nav_buttons = {}
	for _, t in ipairs(NAV_TABS) do
		local is_active = (state.tab == t.id)
		table.insert(
			nav_buttons,
			ui.el("button", {
				key = t.id,
				class = is_active and "v-nav-btn active" or "v-nav-btn",
				actions = { click = "tab=" .. t.id },
				text = t.label,
			})
		)
	end

	local status_str = state.loading and "⟳ syncing…" or ("updated " .. tostring(snap.generatedAt or ""))
	if state.flash and state.flash ~= "" then
		status_str = "◆ " .. state.flash .. "  ·  " .. status_str
	end

	return ui.el("div", { key = "hdr", class = "v-header-shell" }, {
		ui.el("div", { key = "brand", class = "v-brand-row" }, {
			ui.el("span", { key = "title", class = "v-brand-title", text = "◆ HOUSE · VITRUM & IRIS" }),
			ui.el("div", { key = "meta_row", class = "v-pill-group" }, {
				ui.el("span", { key = "meta", class = "v-brand-meta", text = status_str }),
				ui.el("button", {
					key = "sync_btn",
					class = "v-act-btn",
					actions = { click = "mut=refresh" },
					text = "↻ Sync [r]",
				}),
				ui.el("button", {
					key = "close_btn",
					class = "v-act-btn warn",
					actions = { click = "mut=close_block" },
					text = "✕ Close [q]",
				}),
			}),
		}),
		ui.el("div", { key = "nav", class = "v-nav-bar" }, nav_buttons),
	})
end

local function make_stat_card(k: string, v: string, sub: string, tone: string?, target_tab: string): Node
	local cls = "v-stat-card"
	if tone and tone ~= "" then
		cls = cls .. " tone-" .. tone
	end
	return ui.el("div", {
		key = "bento_" .. target_tab,
		class = cls,
		actions = { click = "tab=" .. target_tab },
	}, {
		ui.el("div", { class = "v-stat-k", text = k }),
		ui.el("div", { class = "v-stat-v", text = v }),
		ui.el("div", { class = "v-stat-sub", text = sub }),
	})
end

local function render_sub_bar(pills: { { id: string, label: string, active: boolean } }, actions: { { act: string, label: string, tone: string? } }): Node
	local pill_els = {}
	for idx, p in ipairs(pills) do
		table.insert(
			pill_els,
			ui.el("button", {
				key = "p" .. tostring(idx) .. "_" .. p.id,
				class = p.active and "v-filter-pill active" or "v-filter-pill",
				actions = { click = p.id },
				text = p.label,
			})
		)
	end
	local act_els = {}
	for idx, a in ipairs(actions) do
		local cls = "v-act-btn"
		if a.tone and a.tone ~= "" then
			cls = cls .. " " .. a.tone
		end
		table.insert(
			act_els,
			ui.el("button", {
				key = "a" .. tostring(idx) .. "_" .. a.act,
				class = cls,
				actions = { click = a.act },
				text = a.label,
			})
		)
	end
	return ui.el("div", { key = "sub", class = "v-sub-bar" }, {
		ui.el("div", { key = "pills", class = "v-pill-group" }, pill_els),
		ui.el("div", { key = "acts", class = "v-pill-group" }, act_els),
	})
end

local function render_inspector_card(state: any, snap: any, chosen: any): Node
	local doc = snap.selectedDoc
	-- Prefer live inspector payload if it matches the selected row's path
	local target_path = (chosen and chosen.path) or (doc and doc.path) or ""
	if target_path == "" then
		return ui.text(ui.span("Click any row or press j/k to inspect.", "muted"))
	end

	local is_loaded_doc = (doc and doc.path == target_path)
	local title = (is_loaded_doc and doc.title) or (chosen and chosen.title) or target_path
	local dtype = (is_loaded_doc and doc.type) or (chosen and (chosen.status or chosen.folder or chosen.domain or chosen.type)) or "doc"
	local tags = (is_loaded_doc and doc.tags) or (chosen and chosen.tags) or {}
	local tags_str = (type(tags) == "table" and #tags > 0) and table.concat(tags, ", ") or "none"

	local head_btns = {
		ui.el("button", {
			key = "insp_open",
			class = "v-act-btn primary",
			actions = { click = "open_path=" .. target_path },
			text = "↵ Open File",
		}),
		ui.el("button", {
			key = "insp_load",
			class = "v-act-btn",
			actions = { click = "inspect_path=" .. target_path },
			text = is_loaded_doc and "↻ Reload Doc [g]" or "◎ Load Full Doc & Links [g]",
		}),
		ui.el("button", {
			key = "insp_graph",
			class = "v-act-btn",
			actions = { click = "gfocus=" .. target_path },
			text = "⬡ Center in Graph [v]",
		}),
		ui.el("button", {
			key = "insp_reader",
			class = "v-act-btn",
			actions = { click = "mut=toggle_reader" },
			text = state.show_reader and "▤ Hide Reader [i]" or "▤ Show Reader [i]",
		}),
	}

	local children: { Node } = {
		ui.el("div", { key = "ihead", class = "v-inspector-head" }, {
			ui.row({
				ui.badge(tostring(dtype), "accent"),
				ui.text({
					ui.path(target_path, OPUS_ROOT),
					ui.span("  " .. tostring(title), "strong"),
				}),
			}),
			ui.el("div", { key = "ibtns", class = "v-pill-group" }, head_btns),
		}),
	}

	local meta_items = {
		{ ui.span("Tags", "muted"), ui.span(tags_str) },
	}
	if chosen and chosen.blockedBy and chosen.blockedBy ~= "" then
		table.insert(meta_items, { ui.span("Blocked By", "muted"), ui.span(chosen.blockedBy, "bad") })
	end
	if chosen and chosen.reviewNeeded and chosen.reviewNeeded ~= "" then
		table.insert(meta_items, { ui.span("Review Needed", "muted"), ui.span(chosen.reviewNeeded, "warn") })
	end
	if is_loaded_doc then
		local out_links = doc.outbound or {}
		local back_links = doc.backlinks or {}
		local sem_links = doc.semantic or {}
		table.insert(
			meta_items,
			{
				ui.span("Graph Links", "muted"),
				ui.span(
					string.format("%d outbound · %d backlinks · %d Vinculum semantic edges  (click any link row below to inspect, double-click to open)", #out_links, #back_links, #sem_links),
					"muted"
				),
			}
		)
	else
		table.insert(
			meta_items,
			{
				ui.span("Inspector", "muted"),
				ui.span(
					(chosen and chosen.excerpt and chosen.excerpt ~= "") and chosen.excerpt or "Click [◎ Load Full Doc & Links] or press [g] to load full Markdown body, backlinks & Vinculum edges.",
					"muted"
				),
			}
		)
	end
	table.insert(children, ui.kv(meta_items))

	if is_loaded_doc then
		local sem_list = doc.semantic or {}
		if #sem_list > 0 then
			local sem_rows = {}
			local sem_acts = {}
			for i = 1, math.min(#sem_list, 8) do
				local s = sem_list[i]
				local peer = tostring(s.peer or "")
				table.insert(sem_rows, {
					ui.span(tostring(s.dir or "→") .. " " .. tostring(s.type or ""), "accent"),
					ui.path(peer, OPUS_ROOT),
					ui.span(tostring(s.peerTitle or "")),
					ui.span(tostring(s.mapping or ""), "muted"),
				})
				sem_acts[i] = {
					click = "inspect_path=" .. peer,
					dblclick = "open_path=" .. peer,
				}
			end
			table.insert(children, ui.section(ui.span("Vinculum Semantic Edges (" .. tostring(#sem_list) .. ")", "strong"), {
				interactive_table({
					{ id = "rel", head = "Relation", priority = 4 },
					{ id = "peer", head = "Peer Path", grow = 1, priority = 3 },
					{ id = "title", head = "Peer Title", grow = 1, priority = 3 },
					{ id = "map", head = "Evidence / Mapping", grow = 2, priority = 2 },
				}, sem_rows, nil, { row_actions = sem_acts }),
			}))
		end

		local back_list = doc.backlinks or {}
		local out_list = doc.outbound or {}
		if #back_list > 0 or #out_list > 0 then
			local link_rows = {}
			local link_acts = {}
			for i = 1, math.min(#back_list, 6) do
				local b = back_list[i]
				local p = tostring(b.path or "")
				table.insert(link_rows, {
					ui.span("← backlink", "info"),
					ui.path(p, OPUS_ROOT),
					ui.span(tostring(b.title or "")),
				})
				link_acts[#link_rows] = {
					click = "inspect_path=" .. p,
					dblclick = "open_path=" .. p,
				}
			end
			for i = 1, math.min(#out_list, 6) do
				local o = out_list[i]
				local p = tostring(o.path or "")
				table.insert(link_rows, {
					ui.span("→ outbound", "muted"),
					ui.path(p, OPUS_ROOT),
					ui.span(tostring(o.title or "")),
				})
				link_acts[#link_rows] = {
					click = "inspect_path=" .. p,
					dblclick = "open_path=" .. p,
				}
			end
			table.insert(children, ui.section(ui.span("Resolved Wikilinks & Backlinks (" .. tostring(#back_list + #out_list) .. ")", "strong"), {
				interactive_table({
					{ id = "dir", head = "Direction", priority = 4 },
					{ id = "path", head = "Path", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
				}, link_rows, nil, { row_actions = link_acts }),
			}))
		end

		if state.show_reader and doc.body and doc.body ~= "" then
			table.insert(children, ui.rule("Document Reader"))
			table.insert(children, ui.md(doc.body))
		end
	end

	return ui.el("div", { key = "inspector", class = "v-inspector" }, children)
end

-- ============================================================================
-- Member 1: Dashboard (Overview & Operations Bento)
-- ============================================================================

local function render_dashboard_tab(state: any, snap: any): Node
	local tc = (snap.tasks and snap.tasks.counts) or {}
	local ic = (snap.inbox and snap.inbox.counts) or {}
	local kb = snap.knowledge or {}
	local gs = (snap.graph and snap.graph.stats) or {}
	local fg = (snap.forge and snap.forge.counts) or {}
	local rc = (snap.reminders and snap.reminders.counts) or {}
	local merc = snap.mercury or {}
	local peers = snap.peers or {}
	local iris_tot = (snap.iris and snap.iris.totals) or {}

	local tot_in = tonumber(iris_tot.inputTokens) or 0
	local tot_cache = tonumber(iris_tot.cacheReadTokens) or 0
	local cache_pct = (tot_in + tot_cache > 0) and math.floor((tot_cache / (tot_in + tot_cache)) * 100) or 0

	local bento = ui.el("div", { class = "v-bento-grid" }, {
		make_stat_card(
			"◆ Tasks",
			tostring(tc.active or 0) .. " active",
			string.format("%d blocked · %d review · %d backlog", tc.blocked or 0, tc.review or 0, tc.backlog or 0),
			(tc.blocked or 0) > 0 and "warn" or "ok",
			"tasks"
		),
		make_stat_card(
			"▤ Inbox Queue",
			tostring(ic.total or 0) .. " open",
			string.format("%d dec · %d inv · %d idea · %d cap", ic.decisions or 0, ic.investigations or 0, ic.ideas or 0, ic.captures or 0),
			"warn",
			"inbox"
		),
		make_stat_card(
			"◇ Knowledge Base",
			fmt_int(kb.totalArticles or 0) .. " docs",
			string.format("%d domains indexed · click to browse", #(kb.domains or {})),
			"info",
			"knowledge"
		),
		make_stat_card(
			"⬡ Graph & Vinculum",
			fmt_int(gs.vinculumEdges or 0) .. " typed",
			string.format("%s wikilinks · %d staged · %d docs", fmt_int(gs.wikiEdges or 0), gs.stagedCandidates or 0, gs.totalDocs or 0),
			"info",
			"graph"
		),
		make_stat_card(
			"⎔ Forge & Dreams",
			tostring((fg.pendingDreams or 0) + (fg.pendingProposals or 0)) .. " review",
			string.format("%d dreams · %d proposals · %d runs", fg.pendingDreams or 0, fg.pendingProposals or 0, fg.operatorPipelines or 0),
			((fg.pendingDreams or 0) + (fg.pendingProposals or 0)) > 0 and "warn" or "ok",
			"forge"
		),
		make_stat_card(
			"● Iris & Peers",
			tostring(#peers) .. " live peers",
			string.format("%d OMP sessions · %d%% cache hit", iris_tot.sessionsScanned or 0, cache_pct),
			"ok",
			"iris"
		),
	})

	-- Domain distribution bar chart
	local domain_bars = {}
	local domains = kb.domains or {}
	for i = 1, math.min(#domains, 8) do
		local d = domains[i]
		table.insert(domain_bars, { d.domain, d.count })
	end

	-- Blocked & Review Tasks spotlight
	local blocked_rows = {}
	local blocked_acts = {}
	local blocked_list = filtered_tasks(snap, "blocked")
	local review_list = filtered_tasks(snap, "review")
	for i, item in ipairs(blocked_list) do
		if i <= 10 then
			local mark = (state.cursor == i) and "▸ " or "  "
			local p = tostring(item.path or "")
			table.insert(blocked_rows, {
				ui.span(mark .. "● blocked", "bad"),
				ui.path(p, OPUS_ROOT),
				ui.span(item.title, state.cursor == i and "strong" or nil),
				ui.span(item.blockedOn ~= "" and item.blockedOn or item.blockedBy, "muted"),
			})
			blocked_acts[#blocked_rows] = {
				click = "dash_task=blocked:" .. p,
				dblclick = "open_path=" .. p,
			}
		end
	end
	for _, item in ipairs(review_list) do
		if #blocked_rows < 16 then
			local p = tostring(item.path or "")
			table.insert(blocked_rows, {
				ui.span("  ◆ review", "warn"),
				ui.path(p, OPUS_ROOT),
				ui.span(item.title),
				ui.span(item.reviewNeeded, "muted"),
			})
			blocked_acts[#blocked_rows] = {
				click = "dash_task=review:" .. p,
				dblclick = "open_path=" .. p,
			}
		end
	end

	local attention_card = ui.card(
		{
			ui.span("◆ Blocked & Review Action Queue (" .. tostring(#blocked_list + #review_list) .. ")", "strong"),
			ui.span("  [click any row to inspect in Tasks · double-click to open file]", "muted"),
		},
		{
			#blocked_rows > 0 and interactive_table({
				{ id = "state", head = "State", priority = 4 },
				{ id = "file", head = "File", priority = 3 },
				{ id = "title", head = "Title", grow = 2, priority = 4 },
				{ id = "note", head = "Blocker / Review", grow = 1, priority = 2 },
			}, blocked_rows, state.cursor, { row_actions = blocked_acts }) or ui.text(ui.span("No blocked or review tasks.", "muted")),
		}
	)

	-- Live Coordination Roster (Peers)
	local peer_rows = {}
	local peer_acts = {}
	for i, p in ipairs(peers) do
		table.insert(peer_rows, {
			ui.span("● " .. tostring(p.harness or "?"), "strong"),
			ui.span(tostring(p.model or "default")),
			ui.span(tostring(p.pid or 0), "muted"),
			ui.span(tostring(p.tree or "house")),
			ui.span(tostring(p.started or ""), "muted"),
		})
		peer_acts[i] = { click = "tab=iris" }
	end
	local peers_card = ui.card(
		{ ui.span("● Sovereign Coordination Plane (" .. tostring(#peers) .. " Live Peers)", "strong") },
		{
			#peer_rows > 0 and interactive_table({
				{ id = "harness", head = "Harness", priority = 4 },
				{ id = "model", head = "Model", grow = 1, priority = 3 },
				{ id = "pid", head = "PID", align = "end", priority = 2 },
				{ id = "tree", head = "Tree", priority = 2 },
				{ id = "started", head = "Started", priority = 1 },
			}, peer_rows, nil, { row_actions = peer_acts }) or ui.text(ui.span("No active peer entries found.", "muted")),
		}
	)

	-- Cron & Domain Distribution
	local cron_rows = {}
	local cron_acts = {}
	for i, c in ipairs(merc.cron or {}) do
		table.insert(cron_rows, {
			ui.span(c.job, "strong"),
			ui.span(c.ok and "✓ ok" or "▲ ALERT", c.ok and "ok" or "bad"),
			ui.span(c.ts or "", "muted"),
			ui.span(c.summary or "", c.ok and "muted" or "warn"),
		})
		cron_acts[i] = { click = "tab=mercury" }
	end
	local cron_card = ui.card(
		{
			ui.span("↻ Recurring Freight & Reminders (" .. tostring(rc.overdue or 0) .. " overdue)", "strong"),
		},
		{
			#cron_rows > 0 and interactive_table({
				{ id = "job", head = "Job", priority = 4 },
				{ id = "status", head = "State", priority = 4 },
				{ id = "ts", head = "Last Run", priority = 2 },
				{ id = "summary", head = "Detail", grow = 2, priority = 3 },
			}, cron_rows, nil, { row_actions = cron_acts }) or ui.text(ui.span("No cron log entries found.", "muted")),
		}
	)

	local dom_chips = {}
	for i = 1, math.min(#domains, 14) do
		local d = domains[i]
		table.insert(
			dom_chips,
			ui.el("button", {
				key = "dkb_" .. d.domain,
				class = "v-node-pill",
				actions = { click = "dash_kb=" .. d.domain },
				text = string.format("◇ %s (%d)", d.domain, d.count),
			})
		)
	end

	local kb_bars_card = ui.card(
		{
			ui.span("◇ Knowledge Corpus Distribution (" .. tostring(kb.totalArticles or 0) .. " articles)", "strong"),
			ui.span("  [click any domain chip below to browse]", "muted"),
		},
		{
			#domain_bars > 0 and ui.bars(domain_bars) or ui.text(ui.span("No knowledge domains.", "muted")),
			ui.el("div", { key = "dkb_strip", class = "v-node-strip" }, dom_chips),
		}
	)

	return ui.col({
		render_header_shell(state, snap),
		bento,
		attention_card,
		ui.el("div", { class = "v-split-grid" }, {
			peers_card,
			cron_card,
		}),
		kb_bars_card,
	})
end

-- ============================================================================
-- Member 2: Tasks (Grouped Browser + Master-Detail Inspector + Regula Writes)
-- ============================================================================

local TASK_FILTERS = { "active", "blocked", "review", "backlog", "paused", "all" }

local function render_tasks_tab(state: any, snap: any): Node
	local filter = state.task_filter or "active"
	local tc = (snap.tasks and snap.tasks.counts) or {}
	local list = filtered_tasks(snap, filter)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #list))
	local chosen = list[cursor]

	local pills = {}
	for _, f in ipairs(TASK_FILTERS) do
		local cnt = (f == "all") and #(snap.tasks.items or {}) or (tc[f] or 0)
		table.insert(pills, {
			id = "tfilter=" .. f,
			label = string.format("%s (%d)", f, cnt),
			active = (filter == f),
		})
	end

	local actions = {
		{ act = "mut=task_complete", label = "✓ Complete [c]", tone = "ok" },
		{ act = "mut=task_pause", label = "⏸ Pause [p]", tone = "" },
		{ act = "mut=task_activate", label = "▸ Activate [a]", tone = "primary" },
		{ act = "mut=focus_selected", label = "◎ Inspect & Graph [g]", tone = "" },
		{ act = "mut=toggle_reader", label = state.show_reader and "▤ Hide Body [i]" or "▤ Read Body [i]", tone = "" },
	}

	local rows = {}
	local limit = math.min(#list, 55)
	for i = 1, limit do
		local t = list[i]
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		local tags_str = (t.tags and #t.tags > 0) and table.concat(t.tags, ", ") or ""
		local links_str = string.format("←%d →%d", t.backlinkCount or 0, t.outboundCount or 0)
		table.insert(rows, {
			ui.span(prefix .. t.status, status_tone(t.status)),
			ui.path(t.path, OPUS_ROOT),
			ui.span(t.title, selected and "strong" or nil),
			ui.span(tags_str, "muted"),
			ui.span(links_str, "muted"),
			ui.span(t.created or "", "muted"),
		})
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		render_inspector_card(state, snap, chosen),
		ui.card(
			{
				ui.span("◆ Tasks · " .. filter .. " (" .. tostring(#list) .. ")", "strong"),
				ui.span("  [click row to select & inspect · double-click or Enter to open file · c complete · p pause · a activate]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "status", head = "Status", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "tags", head = "Tags", grow = 1, priority = 2 },
					{ id = "links", head = "Links", align = "end", priority = 2 },
					{ id = "created", head = "Created", priority = 1 },
				}, rows, cursor) or ui.text(ui.span("No tasks matching filter '" .. filter .. "'.", "muted")),
				(#list > limit) and ui.overflow(#list - limit) or ui.text(""),
			}
		),
	})
end

-- ============================================================================
-- Member 3: Inbox (Triage Queue + Inline Reader + Regula Triage Actions)
-- ============================================================================

local INBOX_FILTERS = { "all", "decisions", "investigations", "ideas", "captures", "emails" }

local function render_inbox_tab(state: any, snap: any): Node
	local filter = state.inbox_filter or "all"
	local ic = (snap.inbox and snap.inbox.counts) or {}
	local list = filtered_inbox(snap, filter)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #list))
	local chosen = list[cursor]

	local pills = {}
	for _, f in ipairs(INBOX_FILTERS) do
		local cnt = (f == "all") and (ic.total or 0) or (ic[f] or 0)
		table.insert(pills, {
			id = "ifilter=" .. f,
			label = string.format("%s (%d)", f, cnt),
			active = (filter == f),
		})
	end

	local actions = {
		{ act = "mut=inbox_promote_task", label = "↑ Promote → Task [t]", tone = "primary" },
		{ act = "mut=inbox_archive", label = "✓ Archive Capture [x]", tone = "ok" },
		{ act = "mut=inbox_drop", label = "✕ Drop Item [d]", tone = "warn" },
		{ act = "mut=focus_selected", label = "◎ Load Full Reader [g]", tone = "" },
		{ act = "mut=toggle_reader", label = state.show_reader and "▤ Hide Body [i]" or "▤ Read Body [i]", tone = "" },
	}

	local rows = {}
	local limit = math.min(#list, 55)
	for i = 1, limit do
		local item = list[i]
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		local tags_str = (item.tags and #item.tags > 0) and table.concat(item.tags, ", ") or ""
		table.insert(rows, {
			ui.span(prefix .. (item.folder or ""), "warn"),
			ui.path(item.path, OPUS_ROOT),
			ui.span(item.title, selected and "strong" or nil),
			ui.span(tags_str, "muted"),
			ui.span(item.created or "", "muted"),
		})
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		render_inspector_card(state, snap, chosen),
		ui.card(
			{
				ui.span("▤ Inbox Triage Queue · " .. filter .. " (" .. tostring(#list) .. ")", "strong"),
				ui.span("  [click row to select & inspect · double-click or Enter to open · t promote→task · x archive · d drop]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "folder", head = "Folder", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "tags", head = "Tags", grow = 1, priority = 2 },
					{ id = "created", head = "Created", priority = 1 },
				}, rows, cursor) or ui.text(ui.span("No inbox items in '" .. filter .. "'.", "muted")),
				(#list > limit) and ui.overflow(#list - limit) or ui.text(""),
			}
		),
	})
end

-- ============================================================================
-- Member 4: Knowledge Base (TreeView + 1,716 Articles + Backlinks & Vinculum)
-- ============================================================================

local function render_knowledge_tab(state: any, snap: any): Node
	local kb = snap.knowledge or {}
	local domains = kb.domains or {}
	local domain_filter = state.kb_filter or "all"
	local list = filtered_knowledge(snap, domain_filter)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #list))
	local chosen = list[cursor]

	local pills = {
		{
			id = "kfilter=all",
			label = string.format("all (%d)", kb.totalArticles or 0),
			active = (domain_filter == "all"),
		},
	}
	for i = 1, math.min(#domains, 9) do
		local d = domains[i]
		table.insert(pills, {
			id = "kfilter=" .. d.domain,
			label = string.format("%s (%d)", d.domain, d.count),
			active = (domain_filter == d.domain),
		})
	end

	local actions = {
		{ act = "mut=focus_selected", label = "◎ Read & Load Links [g]", tone = "primary" },
		{ act = "mut=graph_walk", label = "⬡ Open in Graph [v]", tone = "" },
		{ act = "mut=toggle_reader", label = state.show_reader and "▤ Hide Reader [i]" or "▤ Show Reader [i]", tone = "" },
	}

	-- Clickable 38-domain directory chips + hierarchical domain/subfolder tree
	local all_dom_chips = {}
	for _, d in ipairs(domains) do
		local is_active = (domain_filter == d.domain)
		table.insert(
			all_dom_chips,
			ui.el("button", {
				key = "domchip_" .. d.domain,
				class = is_active and "v-filter-pill active" or "v-node-pill",
				actions = { click = "kfilter=" .. d.domain },
				text = string.format("%s (%d)", d.domain, d.count),
			})
		)
	end

	local tree_nodes: { TreeNode } = {}
	for i = 1, math.min(#domains, 12) do
		local d = domains[i]
		local child_nodes: { TreeNode } = {}
		for _, sub in ipairs(d.subfolders or {}) do
			table.insert(child_nodes, {
				label = { ui.span(sub.name, "strong"), ui.span(" (" .. tostring(sub.count) .. ")", "muted") },
				icon = "folder",
				open = false,
			})
		end
		table.insert(tree_nodes, {
			label = { ui.span(d.domain, "strong"), ui.span(" · " .. tostring(d.count) .. " articles", "muted") },
			icon = "compass",
			open = (domain_filter == d.domain),
			children = #child_nodes > 0 and child_nodes or nil,
		})
	end

	local rows = {}
	local limit = math.min(#list, 60)
	for i = 1, limit do
		local item = list[i]
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		local dom_label = item.subfolder ~= "" and (item.domain .. "/" .. item.subfolder) or item.domain
		local deg_label = string.format("←%d · ⬡%d", item.backlinkCount or 0, item.semanticCount or 0)
		table.insert(rows, {
			ui.span(prefix .. dom_label, "info"),
			ui.path(item.path, OPUS_ROOT),
			ui.span(item.title, selected and "strong" or nil),
			ui.span(deg_label, (item.semanticCount or 0) > 0 and "accent" or "muted"),
			ui.span(item.updated or "", "muted"),
		})
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		render_inspector_card(state, snap, chosen),
		ui.card(
			{
				ui.span("◇ Knowledge Articles · " .. domain_filter .. " (" .. tostring(#list) .. ")", "strong"),
				ui.span("  [click row to select & read · double-click or Enter to open in editor · v jump to Graph]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "domain", head = "Domain", priority = 4 },
					{ id = "path", head = "Article Path", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "links", head = "Backlinks / Vinculum", align = "end", priority = 3 },
					{ id = "updated", head = "Updated", priority = 1 },
				}, rows, cursor) or ui.text(ui.span("No articles in domain '" .. domain_filter .. "'.", "muted")),
				(#list > limit) and ui.overflow(#list - limit) or ui.text(""),
			}
		),
		ui.section(ui.span("◇ All Knowledge Domains & Subfolder Tree (" .. tostring(#domains) .. " domains · click any domain chip to filter)", "strong"), {
			ui.el("div", { key = "all_doms", class = "v-node-strip" }, all_dom_chips),
			ui.tree(tree_nodes),
		}),
	})
end

-- ============================================================================
-- Member 5: Graph (Vector SVG Neighborhood + Vinculum Typed Edges + Hubs)
-- ============================================================================

local GRAPH_MODES = { "neighborhood", "edges", "candidates", "hubs" }

local function render_graph_tab(state: any, snap: any): Node
	local g = snap.graph or {}
	local stats = g.stats or {}
	local nb = g.neighborhood or {}
	local gmode = state.graph_mode or "neighborhood"
	local list = current_items_for_state(state)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #list))
	local chosen = list[cursor]

	local pills = {
		{
			id = "gmode=neighborhood",
			label = string.format("Neighborhood (%d)", #(nb.neighbors or {})),
			active = (gmode == "neighborhood"),
		},
		{
			id = "gmode=edges",
			label = string.format("Vinculum Edges (%d)", stats.vinculumEdges or 0),
			active = (gmode == "edges"),
		},
		{
			id = "gmode=candidates",
			label = string.format("Staged Candidates (%d)", stats.stagedCandidates or 0),
			active = (gmode == "candidates"),
		},
		{
			id = "gmode=hubs",
			label = string.format("Top Corpus Hubs (%d)", #(g.hubs or {})),
			active = (gmode == "hubs"),
		},
	}

	local actions = {
		{ act = "mut=focus_selected", label = "◎ Walk Graph to Selected [g]", tone = "primary" },
		{ act = "gfocus=context/principle-lattice.md", label = "↺ Center: Principle Lattice", tone = "" },
		{ act = "mut=toggle_reader", label = state.show_reader and "▤ Hide Doc Preview [i]" or "▤ Show Doc Preview [i]", tone = "" },
	}

	-- 1-Click Graph Walk Strip right below the Vector SVG Neighborhood Canvas
	local walk_pills = {}
	for i, n in ipairs(nb.neighbors or {}) do
		if i <= 14 and n.path then
			local short_title = tostring(n.title or n.path)
			if #short_title > 28 then
				short_title = string.sub(short_title, 1, 27) .. "…"
			end
			local glyph = (n.edgeKind == "semantic") and "⬡ " or "↳ "
			table.insert(
				walk_pills,
				ui.el("button", {
					key = "gwalk_pill_" .. tostring(i),
					class = "v-node-pill",
					actions = { click = "gfocus=" .. tostring(n.path) },
					text = glyph .. short_title,
				})
			)
		end
	end

	local svg_card = ui.card(
		{
			ui.span("⬡ Vector Neighborhood Graph · Focus: " .. tostring(nb.centerTitle or nb.centerPath or ""), "strong"),
			ui.span(
				string.format(
					"  (%d docs · %d wikilinks · %d Vinculum semantic edges · click any neighbor chip below to walk)",
					stats.totalDocs or 0,
					stats.wikiEdges or 0,
					stats.vinculumEdges or 0
				),
				"muted"
			),
		},
		{
			nb.svgMarkdown and ui.md(nb.svgMarkdown) or ui.text(ui.span("No SVG graph available.", "muted")),
			#walk_pills > 0 and ui.el("div", { key = "gwalk_strip", class = "v-node-strip" }, walk_pills) or ui.text(""),
		}
	)

	-- Relation family breakdown bars
	local rel_bars = {}
	local rel_counts = stats.relationCounts or {}
	for rel, cnt in pairs(rel_counts) do
		table.insert(rel_bars, { rel, cnt })
	end
	table.sort(rel_bars, function(a, b)
		return a[2] > b[2]
	end)

	local table_node: Node
	if gmode == "neighborhood" then
		local rows = {}
		for i, n in ipairs(list) do
			local selected = (cursor == i)
			local prefix = selected and "▸ " or "  "
			table.insert(rows, {
				ui.span(prefix .. (n.edgeKind == "semantic" and ("⬡ " .. tostring(n.relLabel)) or ("↳ " .. tostring(n.relLabel))), n.edgeKind == "semantic" and "accent" or "muted"),
				ui.span(tostring(n.type or "doc"), "info"),
				ui.path(tostring(n.path or ""), OPUS_ROOT),
				ui.span(tostring(n.title or ""), selected and "strong" or nil),
				ui.span(tostring(n.degree or 0), "muted"),
			})
		end
		table_node = ui.card(
			{
				ui.span("⬡ Connected Neighbors of " .. tostring(nb.centerPath or ""), "strong"),
				ui.span("  [click any neighbor to inspect · double-click or press g to walk the SVG graph center to it]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "edge", head = "Edge / Relation", priority = 4 },
					{ id = "type", head = "Type", priority = 2 },
					{ id = "path", head = "Path", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "deg", head = "Degree", align = "end", priority = 1 },
				}, rows, cursor, { dblclick_prefix = "gwalk=" }) or ui.text(ui.span("No connected neighbors for this node.", "muted")),
			}
		)
	elseif gmode == "edges" then
		local rows = {}
		for i = 1, math.min(#list, 50) do
			local e = list[i]
			local selected = (cursor == i)
			local prefix = selected and "▸ " or "  "
			table.insert(rows, {
				ui.span(prefix .. tostring(e.type or ""), "accent"),
				ui.span(tostring(e.confidence or "asserted"), e.confidence == "asserted" and "ok" or "warn"),
				ui.path(tostring(e.source or ""), OPUS_ROOT),
				ui.path(tostring(e.target or ""), OPUS_ROOT),
				ui.span(tostring(e.mapping ~= "" and e.mapping or e.quote or ""), "muted"),
			})
		end
		table_node = ui.card(
			{
				ui.span("⬡ Vinculum Typed Semantic Edges (graph/edges.jsonl · " .. tostring(stats.vinculumEdges or 0) .. " total)", "strong"),
				ui.span("  [click any row to inspect · double-click or press g to focus the SVG neighborhood on its target]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "rel", head = "Relation", priority = 4 },
					{ id = "conf", head = "Tier", priority = 2 },
					{ id = "src", head = "Source", grow = 1, priority = 3 },
					{ id = "tgt", head = "Target", grow = 1, priority = 3 },
					{ id = "map", head = "Structural Mapping / Evidence", grow = 2, priority = 4 },
				}, rows, cursor, { dblclick_prefix = "gwalk=" }) or ui.text(ui.span("No Vinculum edges found.", "muted")),
			}
		)
	elseif gmode == "candidates" then
		local rows = {}
		for i = 1, math.min(#list, 50) do
			local c = list[i]
			local selected = (cursor == i)
			local prefix = selected and "▸ " or "  "
			table.insert(rows, {
				ui.span(prefix .. tostring(c.type or ""), "warn"),
				ui.path(tostring(c.source or ""), OPUS_ROOT),
				ui.path(tostring(c.target or ""), OPUS_ROOT),
				ui.span(tostring(c.rationale or ""), "muted"),
			})
		end
		table_node = ui.card(
			{ ui.span("◇ Staged Vinculum Candidates (graph/candidates.jsonl · " .. tostring(stats.stagedCandidates or 0) .. ")", "strong") },
			{
				#rows > 0 and interactive_table({
					{ id = "rel", head = "Proposed Relation", priority = 4 },
					{ id = "src", head = "Source", grow = 1, priority = 3 },
					{ id = "tgt", head = "Target", grow = 1, priority = 3 },
					{ id = "rat", head = "Rationale", grow = 2, priority = 4 },
				}, rows, cursor, { dblclick_prefix = "gwalk=" }) or ui.text(ui.span("No staged candidates.", "muted")),
			}
		)
	else
		local rows = {}
		for i = 1, math.min(#list, 50) do
			local h = list[i]
			local selected = (cursor == i)
			local prefix = selected and "▸ " or "  "
			table.insert(rows, {
				ui.span(prefix .. tostring(h.type or "doc"), "info"),
				ui.path(tostring(h.path or ""), OPUS_ROOT),
				ui.span(tostring(h.title or ""), selected and "strong" or nil),
				ui.span(string.format("←%d · →%d · ⬡%d", h.inDegree or 0, h.outDegree or 0, h.semanticDegree or 0), "accent"),
			})
		end
		table_node = ui.card(
			{
				ui.span("◆ Top Corpus Hubs by Combined Wikilink + Vinculum Centrality", "strong"),
				ui.span("  [click any hub to inspect · double-click or press g to center the Vector SVG Graph on it]", "muted"),
			},
			{
				interactive_table({
					{ id = "type", head = "Type", priority = 3 },
					{ id = "path", head = "Path", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "deg", head = "In / Out / Semantic", align = "end", priority = 4 },
				}, rows, cursor, { dblclick_prefix = "gwalk=" }),
			}
		)
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		svg_card,
		table_node,
		render_inspector_card(state, snap, chosen),
		ui.card(
			{ ui.span("⬡ Vinculum Semantic Relation Distribution (" .. tostring(stats.vinculumEdges or 0) .. " edges)", "strong") },
			{
				#rel_bars > 0 and ui.bars(rel_bars) or ui.text(""),
			}
		),
	})
end

-- ============================================================================
-- Member 6: Forge & Dreams (Reconstructed Pipelines, Dreams, Proposals, Recipes)
-- ============================================================================

local FORGE_MODES = { "dreams", "proposals", "pipelines", "light", "recipes" }

local function render_forge_tab(state: any, snap: any): Node
	local fg = snap.forge or {}
	local fc = fg.counts or {}
	local fmode = state.forge_mode or "dreams"
	local list = current_items_for_state(state)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #list))
	local chosen = list[cursor]

	local pills = {
		{
			id = "fmode=dreams",
			label = string.format("Dream Queue (%d pending / %d)", fc.pendingDreams or 0, fc.totalDreams or 0),
			active = (fmode == "dreams"),
		},
		{
			id = "fmode=proposals",
			label = string.format("Proposals (%d pending / %d)", fc.pendingProposals or 0, fc.totalProposals or 0),
			active = (fmode == "proposals"),
		},
		{
			id = "fmode=pipelines",
			label = string.format("Operator Pipelines (%d)", fc.operatorPipelines or 0),
			active = (fmode == "pipelines"),
		},
		{
			id = "fmode=light",
			label = string.format("Light Dreams (%d)", fc.lightDreams or 0),
			active = (fmode == "light"),
		},
		{
			id = "fmode=recipes",
			label = string.format("Recipes (%d)", fc.recipes or 0),
			active = (fmode == "recipes"),
		},
	}

	local actions = {
		{ act = "mut=dream_reviewed", label = "✓ Mark Dream Reviewed [m]", tone = "ok" },
		{ act = "mut=focus_selected", label = "◎ Load Manifest / Proposal [g]", tone = "primary" },
		{ act = "mut=toggle_reader", label = state.show_reader and "▤ Hide Reader [i]" or "▤ Show Reader [i]", tone = "" },
	}

	local rows = {}
	local limit = math.min(#list, 55)
	for i = 1, limit do
		local item = list[i]
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		if fmode == "dreams" then
			table.insert(rows, {
				ui.span(prefix .. tostring(item.reviewStatus or "pending"), status_tone(item.reviewStatus)),
				ui.span(tostring(item.recipe or "dream"), "info"),
				ui.path(tostring(item.path or ""), OPUS_ROOT),
				ui.span(tostring(item.title or item.slug), selected and "strong" or nil),
				ui.span(tostring(item.created or ""), "muted"),
			})
		elseif fmode == "proposals" then
			table.insert(rows, {
				ui.span(prefix .. tostring(item.status or "pending"), status_tone(item.status)),
				ui.path(tostring(item.path or ""), OPUS_ROOT),
				ui.span(tostring(item.title or item.slug), selected and "strong" or nil),
				ui.span(tostring(item.target or ""), "muted"),
				ui.span(tostring(item.created or ""), "muted"),
			})
		elseif fmode == "pipelines" then
			local shape_str = (item.totalAgents and item.totalAgents > 0)
				and string.format("%d agents · L%d", item.totalAgents, item.depth or 0)
				or (item.hasLocalArtifacts and "local artifacts" or "manifest-only")
			table.insert(rows, {
				ui.span(prefix .. tostring(item.status or "complete"), status_tone(item.status)),
				ui.span(tostring(item.recipe or "custom"), "info"),
				ui.path(tostring(item.path or ""), OPUS_ROOT),
				ui.span(tostring(item.title or item.slug), selected and "strong" or nil),
				ui.span(shape_str, "muted"),
				ui.span(tostring(item.created or ""), "muted"),
			})
		elseif fmode == "light" then
			table.insert(rows, {
				ui.span(prefix .. tostring(item.reviewStatus or "dream"), status_tone(item.reviewStatus)),
				ui.path(tostring(item.path or ""), OPUS_ROOT),
				ui.span(tostring(item.title or item.slug), selected and "strong" or nil),
				ui.span(tostring(item.created or ""), "muted"),
			})
		else
			table.insert(rows, {
				ui.span(prefix .. tostring(item.name or ""), "strong"),
				ui.path(tostring(item.path or ""), OPUS_ROOT),
				ui.span(tostring(item.description or ""), "muted"),
			})
		end
	end

	local cols
	if fmode == "dreams" then
		cols = {
			{ id = "rev", head = "Review", priority = 4 },
			{ id = "recipe", head = "Recipe", priority = 3 },
			{ id = "path", head = "Manifest", grow = 1, priority = 3 },
			{ id = "title", head = "Goal", grow = 2, priority = 4 },
			{ id = "created", head = "Created", priority = 2 },
		}
	elseif fmode == "proposals" then
		cols = {
			{ id = "st", head = "Status", priority = 4 },
			{ id = "path", head = "Proposal", grow = 1, priority = 3 },
			{ id = "title", head = "Title", grow = 2, priority = 4 },
			{ id = "target", head = "Target", grow = 1, priority = 2 },
			{ id = "created", head = "Created", priority = 1 },
		}
	elseif fmode == "pipelines" then
		cols = {
			{ id = "st", head = "State", priority = 3 },
			{ id = "recipe", head = "Recipe", priority = 2 },
			{ id = "path", head = "Manifest", grow = 1, priority = 3 },
			{ id = "title", head = "Goal", grow = 2, priority = 4 },
			{ id = "shape", head = "Shape", priority = 2 },
			{ id = "created", head = "Date", priority = 1 },
		}
	elseif fmode == "light" then
		cols = {
			{ id = "st", head = "Status", priority = 3 },
			{ id = "path", head = "Path", grow = 1, priority = 3 },
			{ id = "title", head = "Title", grow = 2, priority = 4 },
			{ id = "created", head = "Created", priority = 2 },
		}
	else
		cols = {
			{ id = "name", head = "Recipe", priority = 4 },
			{ id = "path", head = "File", grow = 1, priority = 3 },
			{ id = "desc", head = "Description", grow = 2, priority = 4 },
		}
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		render_inspector_card(state, snap, chosen),
		ui.card(
			{
				ui.span("⎔ Forge & Dreams · " .. fmode .. " (" .. tostring(#list) .. ")", "strong"),
				ui.span("  [click row to select & inspect · double-click or Enter to open file · m mark dream reviewed]", "muted"),
			},
			{
				#rows > 0 and interactive_table(cols, rows, cursor) or ui.text(ui.span("No items in '" .. fmode .. "'.", "muted")),
				(#list > limit) and ui.overflow(#list - limit) or ui.text(""),
			}
		),
	})
end

-- ============================================================================
-- Member 7: Mercury & Reminders (Operations Console + Reminders CRUD)
-- ============================================================================

local function render_mercury_tab(state: any, snap: any): Node
	local merc = snap.mercury or {}
	local rc = (snap.reminders and snap.reminders.counts) or {}
	local reminders = (snap.reminders and snap.reminders.items) or {}
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #reminders))

	local pills = {
		{
			id = "tab=mercury",
			label = string.format("Reminders (%d active · %d overdue)", rc.active or 0, rc.overdue or 0),
			active = true,
		},
		{
			id = "tab=forge",
			label = string.format("Review Queue (%d dreams · %d proposals)", merc.pendingDreams or 0, merc.pendingProposals or 0),
			active = false,
		},
	}
	local actions = {
		{ act = "mut=rem_complete", label = "✓ Complete Reminder [c]", tone = "ok" },
		{ act = "mut=rem_snooze", label = "+1d Snooze [s]", tone = "primary" },
		{ act = "mut=rem_dismiss", label = "✕ Dismiss [x]", tone = "warn" },
		{ act = "mut=merc_wake", label = "⚡ Wake Mercury [w]", tone = "primary" },
		{ act = "mut=merc_dream", label = "☽ Force Dream [d]", tone = "" },
	}

	local rem_rows = {}
	for i = 1, math.min(#reminders, 45) do
		local r = reminders[i]
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		table.insert(rem_rows, {
			ui.span(prefix .. (r.status or "pending"), status_tone(r.status)),
			ui.path(r.path, OPUS_ROOT),
			ui.span(r.title or r.slug, selected and "strong" or nil),
			ui.span(r.remindAt or "", "muted"),
		})
	end

	local log_rows = {}
	for _, l in ipairs(merc.logs or {}) do
		table.insert(log_rows, {
			ui.span(l.ts or "", "muted"),
			ui.span(l.runtime or "omp", "info"),
			ui.span(l.hook or "", "strong"),
			ui.span(l.event or ""),
			ui.span(tostring(l.exit or 0), (l.exit == 0 or l.exit == 2) and "ok" or "bad"),
		})
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		ui.card(
			{ ui.span("☽ Mercury Governance & Daemon Console", "strong") },
			{
				ui.kv({
					{
						ui.span("Autonomy Knobs", "muted"),
						{
							ui.span(merc.dreamsEnabled and "● dreams: ON" or "○ dreams: OFF", merc.dreamsEnabled and "ok" or "muted"),
							"  ·  ",
							ui.span(merc.autoCommitLive and "● autoCommit: LIVE" or "◇ autoCommit: DRY-RUN", merc.autoCommitLive and "warn" or "muted"),
						},
					},
					{ ui.span("Last Wake Stimulus", "muted"), ui.span(merc.lastWake ~= "" and merc.lastWake or "none", "strong") },
					{
						ui.span("Review Queue", "muted"),
						{
							ui.span(tostring(merc.pendingDreams or 0) .. " dream manifests", (merc.pendingDreams or 0) > 0 and "warn" or "muted"),
							" · ",
							ui.span(tostring(merc.pendingProposals or 0) .. " proposals", (merc.pendingProposals or 0) > 0 and "warn" or "muted"),
							ui.span("  [click Review Queue pill above or press 6 to review in Forge]", "muted"),
						},
					},
				}),
			}
		),
		ui.card(
			{
				ui.span("● Active & Overdue Reminders (" .. tostring(#reminders) .. ")", "strong"),
				ui.span("  [click row to select · double-click or Enter to open · c complete · s snooze +1d · x dismiss]", "muted"),
			},
			{
				#rem_rows > 0 and interactive_table({
					{ id = "status", head = "State", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 2 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "due", head = "Remind At", priority = 3 },
				}, rem_rows, cursor) or ui.text(ui.span("No active reminders.", "muted")),
			}
		),
		ui.card(
			{ ui.span("▤ Recent Hook & Sensorium Activity (hook-exec.jsonl)", "strong") },
			{
				#log_rows > 0 and interactive_table({
					{ id = "ts", head = "Timestamp", priority = 3 },
					{ id = "rt", head = "Harness", priority = 3 },
					{ id = "hook", head = "Hook", grow = 1, priority = 4 },
					{ id = "ev", head = "Event", priority = 2 },
					{ id = "exit", head = "Exit", align = "end", priority = 2 },
				}, log_rows, nil, { click_prefix = "noop=" }) or ui.text(ui.span("No recent hook-exec log entries.", "muted")),
			}
		),
	})
end

-- ============================================================================
-- Member 8: Iris (OMP Session Ledger + Speculum Probes + Turn Microscope)
-- ============================================================================

local IRIS_MODES = { "sessions", "microscope", "probes" }

local function render_iris_tab(state: any, snap: any): Node
	local iris = snap.iris or {}
	local totals = iris.totals or {}
	local sessions = iris.sessions or {}
	local imode = state.iris_mode or "sessions"
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #sessions))
	local chosen = sessions[cursor]

	local total_in = tonumber(totals.inputTokens) or 0
	local total_cache = tonumber(totals.cacheReadTokens) or 0
	local cache_ratio = (total_in + total_cache > 0) and (total_cache / (total_in + total_cache)) or 0

	local pills = {
		{
			id = "imode=sessions",
			label = string.format("OMP Sessions (%d)", #sessions),
			active = (imode == "sessions"),
		},
		{
			id = "imode=microscope",
			label = "Turn Microscope (" .. tostring((iris.microscope and iris.microscope.id) or "latest") .. ")",
			active = (imode == "microscope"),
		},
		{
			id = "imode=probes",
			label = string.format("Speculum Probes & Tool Mix (%d)", #(iris.probes or {})),
			active = (imode == "probes"),
		},
	}

	local actions = {
		{ act = "mut=iris_inspect", label = "◎ Load Selected Session into Microscope [g]", tone = "primary" },
		{ act = "mut=open_selected", label = "↵ Open JSONL Log", tone = "" },
	}

	local summary_card = ui.card(
		{ ui.span("● Iris · OMP & Speculum Session Telemetry", "strong") },
		{
			ui.kv({
				{ ui.span("Input / Output Tokens", "muted"), ui.span(fmt_int(totals.inputTokens) .. " in  ·  " .. fmt_int(totals.outputTokens) .. " out", "strong") },
				{ ui.span("Prompt Cache Read", "muted"), ui.span(fmt_int(totals.cacheReadTokens), "strong") },
			}),
			ui.meter(cache_ratio, string.format("Corpus Cache Hit Share: %.1f%%", cache_ratio * 100)),
		}
	)

	if imode == "microscope" then
		local ms = iris.microscope or {}
		local turns = ms.turnsList or {}
		local turn_rows = {}
		for _, t in ipairs(turns) do
			table.insert(turn_rows, {
				ui.span("#" .. tostring(t.idx or 0), "muted"),
				ui.span(tostring(t.role or ""), t.role == "user" and "accent" or "info"),
				ui.span(tostring(t.model or ""), "muted"),
				ui.span(tostring(t.tools or ""), "warn"),
				ui.span(tostring(t.tokens or ""), "muted"),
				ui.span(tostring(t.preview or "")),
			})
		end
		return ui.col({
			render_header_shell(state, snap),
			render_sub_bar(pills, actions),
			summary_card,
			ui.card(
				{
					ui.span("◎ Turn Microscope · Session " .. tostring(ms.id or "") .. " (" .. tostring(ms.model or "") .. ")", "strong"),
					ui.span("  [" .. tostring(#turns) .. " turns shown]", "muted"),
				},
				{
					#turn_rows > 0 and interactive_table({
						{ id = "idx", head = "#", align = "end", priority = 3 },
						{ id = "role", head = "Role", priority = 4 },
						{ id = "model", head = "Model", priority = 2 },
						{ id = "tools", head = "Tools Executed", grow = 1, priority = 3 },
						{ id = "tok", head = "Tokens", align = "end", priority = 2 },
						{ id = "prev", head = "Turn Content / Preview", grow = 2, priority = 4 },
					}, turn_rows, nil, { click_prefix = "noop=" }) or ui.text(ui.span("No turns decoded for this session.", "muted")),
				}
			),
		})
	elseif imode == "probes" then
		local tbars = {}
		for _, tm in ipairs(iris.toolMix or {}) do
			table.insert(tbars, { tm.tool, tm.count })
		end
		local mbars = {}
		for _, mm in ipairs(iris.modelMix or {}) do
			table.insert(mbars, { mm.model, mm.count })
		end
		local probe_rows = {}
		local probe_acts = {}
		for i, p in ipairs(iris.probes or {}) do
			local ppath = tostring(p.path or "")
			table.insert(probe_rows, {
				ui.span(tostring(p.probe or ""), "warn"),
				ui.span(tostring(p.session or ""), "strong"),
				ui.path(ppath, OPUS_ROOT),
				ui.span(tostring(p.detail or ""), "muted"),
			})
			probe_acts[i] = {
				click = "iris_path=" .. ppath,
				dblclick = "open_path=" .. ppath,
			}
		end
		return ui.col({
			render_header_shell(state, snap),
			render_sub_bar(pills, actions),
			summary_card,
			ui.el("div", { class = "v-split-grid" }, {
				ui.card(ui.span("◆ Tool-Mix Distribution (Top Tools)", "strong"), {
					#tbars > 0 and ui.bars(tbars) or ui.text(ui.span("No tool calls recorded.", "muted")),
				}),
				ui.card(ui.span("◆ Model Turn Distribution", "strong"), {
					#mbars > 0 and ui.bars(mbars) or ui.text(ui.span("No model turns recorded.", "muted")),
				}),
			}),
			ui.card(
				{
					ui.span("▲ Speculum Programmatic Probe Hits (" .. tostring(#probe_rows) .. ")", "strong"),
					ui.span("  [click any probe hit to inspect session in Turn Microscope]", "muted"),
				},
				{
					#probe_rows > 0 and interactive_table({
						{ id = "probe", head = "Probe", priority = 4 },
						{ id = "sess", head = "Session", priority = 3 },
						{ id = "path", head = "Log Path", grow = 1, priority = 2 },
						{ id = "detail", head = "Finding", grow = 2, priority = 4 },
					}, probe_rows, nil, { row_actions = probe_acts }) or ui.text(ui.span("Zero repetition/stuck-loop probe anomalies across recent sessions.", "ok")),
				}
			),
		})
	end

	local rows = {}
	for i, s in ipairs(sessions) do
		local selected = (cursor == i)
		local prefix = selected and "▸ " or "  "
		local s_in = tonumber(s.inputTokens) or 0
		local s_cache = tonumber(s.cacheRead) or 0
		local s_ratio = (s_in + s_cache > 0) and (s_cache / (s_in + s_cache)) or 0
		local live_badge = s.liveState == "WORKING" and "● WORKING" or (s.liveState == "IDLE" and "◇ IDLE" or "archived")
		table.insert(rows, {
			ui.span(prefix .. live_badge, status_tone(s.liveState)),
			ui.span(tostring(s.model or "?"), selected and "strong" or nil),
			ui.span(tostring(s.turns or 0) .. "t / " .. tostring(s.toolCalls or 0) .. "c", "muted"),
			ui.span(fmt_int(s.inputTokens) .. " / " .. fmt_int(s.outputTokens)),
			ui.meter_cell(s_ratio),
			ui.span(tostring(s.updated or ""), "muted"),
			ui.path(s.path, OPUS_ROOT),
		})
	end

	return ui.col({
		render_header_shell(state, snap),
		render_sub_bar(pills, actions),
		summary_card,
		ui.card(
			{
				ui.span("● Recent OMP Sessions (" .. tostring(#sessions) .. ")", "strong"),
				ui.span("  [click row to select · double-click or press g to open in Turn Microscope · Enter to open JSONL log]", "muted"),
			},
			{
				#rows > 0 and interactive_table({
					{ id = "state", head = "Pane State", priority = 4 },
					{ id = "model", head = "Model", priority = 4 },
					{ id = "turns", head = "Turns / Tools", align = "end", priority = 3 },
					{ id = "io", head = "In / Out", align = "end", priority = 3 },
					{ id = "cache", head = "Cache Hit", priority = 2 },
					{ id = "updated", head = "Updated", priority = 2 },
					{ id = "path", head = "Session Log", grow = 1, priority = 2 },
				}, rows, cursor, { dblclick_prefix = "iris_open=" }) or ui.text(ui.span("No OMP session logs found.", "muted")),
			}
		),
	})
end

local function render_dock(state: any): Node
	return ui.col({
		ui.row({
			ui.badge("◆ " .. string.upper(tostring(state.tab or "dashboard")), "accent"),
			ui.text(
				ui.span(
					"  [click/1-8/Tab] member · [click/j/k] select row · [dblclick/Enter] open · [g] inspect/graph/microscope · [i] reader · [f] filter · [r] sync",
					"muted"
				)
			),
		}),
	})
end

-- ============================================================================
-- Mutation Executor (Regula CLI + Forge Review + Mercury Sentinels)
-- ============================================================================

local TABS_ORDER = { "dashboard", "tasks", "inbox", "knowledge", "graph", "forge", "mercury", "iris" }

-- The Agora pane is the agora plugin's (block `agora.room`); the vitrum tab and key 9 open it through
-- its `agora://` link route.
local function open_agora_pane(cx: BlockCx)
	cx:open("agora://room/")
end

local function cycle_list(list: { string }, current: string, delta: number): string
	for i, v in ipairs(list) do
		if v == current then
			local next_idx = ((i - 1 + delta) % #list) + 1
			return list[next_idx]
		end
	end
	return list[1]
end

local function open_path_in_editor(raw_path: string, cx: BlockCx)
	if not raw_path or raw_path == "" then
		return
	end
	local p = raw_path
	if not string.match(p, "^[A-Za-z]:") and not string.match(p, "^/") then
		p = OPUS_ROOT .. "/" .. p
	end
	cx:open(p)
end

local function run_regula_mutation(state: any, cx: BlockCx, argv: { string }, label: string)
	state.flash = label .. "…"
	cx:render()
	tern.process.run(argv, { cwd = OPUS_ROOT, timeout_ms = 12000 }, function(res)
		if res.status == 0 then
			state.flash = label .. " ✓"
			cx:toast("success", label)
		else
			state.flash = label .. " failed"
			cx:toast("error", label .. " failed", res.stderr or res.stdout)
		end
		fetch_snapshot_async(state, cx)
	end)
end

local function execute_action(state: any, act_name: string, cx: BlockCx)
	local items = current_items_for_state(state)
	local cursor = math.min(math.max(1, state.cursor or 1), math.max(1, #items))
	local chosen = items[cursor]

	if act_name == "close_block" then
		cx:exit(0)
		return
	elseif act_name == "refresh" then
		fetch_snapshot_async(state, cx)
		cx:toast("info", "Refreshing Vitrum & Iris snapshot...")
		return
	elseif act_name == "open_selected" then
		if chosen and chosen.path then
			open_path_in_editor(chosen.path, cx)
		end
		return
	elseif act_name == "toggle_reader" then
		state.show_reader = not state.show_reader
		cx:render()
		return
	elseif act_name == "focus_selected" then
		if chosen and chosen.path then
			if state.tab == "iris" then
				state.iris_mode = "microscope"
				fetch_snapshot_async(state, cx, { iris_session = chosen.path })
			else
				state.show_reader = true
				fetch_snapshot_async(state, cx, { focus = chosen.path })
			end
		end
		return
	elseif act_name == "graph_walk" then
		if chosen and chosen.path then
			state.tab = "graph"
			state.graph_mode = "neighborhood"
			state.cursor = 1
			fetch_snapshot_async(state, cx, { focus = chosen.path })
		end
		return
	elseif act_name == "iris_inspect" then
		if chosen and chosen.path then
			state.iris_mode = "microscope"
			fetch_snapshot_async(state, cx, { iris_session = chosen.path })
		end
		return
	elseif act_name == "task_complete" and chosen and chosen.slug then
		run_regula_mutation(state, cx, { "regula", "task", "complete", chosen.slug, "--json" }, "Completed task " .. chosen.slug)
	elseif act_name == "task_pause" and chosen and chosen.slug then
		run_regula_mutation(state, cx, { "regula", "task", "pause", chosen.slug, "--json" }, "Paused task " .. chosen.slug)
	elseif act_name == "task_activate" and chosen and chosen.slug then
		run_regula_mutation(state, cx, { "regula", "task", "status", chosen.slug, "--to", "active", "--json" }, "Activated task " .. chosen.slug)
	elseif act_name == "inbox_archive" and chosen and chosen.path then
		run_regula_mutation(state, cx, { "regula", "inbox", "archive", chosen.path, "--json" }, "Archived " .. chosen.slug)
	elseif act_name == "inbox_drop" and chosen and chosen.path then
		run_regula_mutation(
			state,
			cx,
			{ "regula", "inbox", "resolve", chosen.path, "--status", "dropped", "--resolution", "Dropped from Tern Vitrum", "--json" },
			"Dropped " .. chosen.slug
		)
	elseif act_name == "inbox_promote_task" and chosen and chosen.path then
		run_regula_mutation(state, cx, { "regula", "inbox", "promote", chosen.path, "--to", "task", "--json" }, "Promoted " .. chosen.slug .. " to task")
	elseif act_name == "rem_complete" and chosen and chosen.slug then
		run_regula_mutation(state, cx, { "regula", "reminder", "complete", chosen.slug, "--json" }, "Completed reminder " .. chosen.slug)
	elseif act_name == "rem_dismiss" and chosen and chosen.slug then
		run_regula_mutation(state, cx, { "regula", "reminder", "dismiss", chosen.slug, "--json" }, "Dismissed reminder " .. chosen.slug)
	elseif act_name == "rem_snooze" and chosen and chosen.slug then
		local tomorrow = os.date("!%Y-%m-%dT09:00", os.time() + 86400)
		run_regula_mutation(state, cx, { "regula", "reminder", "snooze", chosen.slug, "--until", tomorrow, "--json" }, "Snoozed reminder " .. chosen.slug .. " to " .. tomorrow)
	elseif act_name == "merc_wake" then
		pcall(function()
			tern.fs.write(OPUS_ROOT .. "/instruments/mercury/mercury.wake", os.date("!%Y-%m-%dT%H:%M:%SZ"))
		end)
		state.flash = "Mercury wake sentinel written"
		cx:toast("success", "Mercury wake sentinel written")
		fetch_snapshot_async(state, cx)
	elseif act_name == "merc_dream" then
		pcall(function()
			tern.fs.write(OPUS_ROOT .. "/instruments/mercury/mercury.dream", os.date("!%Y-%m-%dT%H:%M:%SZ"))
		end)
		state.flash = "Mercury dream sentinel written"
		cx:toast("info", "Mercury dream sentinel written")
		fetch_snapshot_async(state, cx)
	elseif act_name == "dream_reviewed" and chosen and chosen.path then
		local full = OPUS_ROOT .. "/" .. chosen.path
		if tern.fs.exists(full) then
			local raw = tern.fs.read(full)
			local updated = string.gsub(raw, "review%-status:%s*pending", "review-status: reviewed", 1)
			if updated ~= raw then
				tern.fs.write(full, updated)
				state.flash = "Marked dream reviewed: " .. tostring(chosen.slug)
				cx:toast("success", "Marked dream reviewed", tostring(chosen.slug))
				fetch_snapshot_async(state, cx)
			end
		end
	end
end
-- ============================================================================
-- Block Registration: `opus.vitrum` (8 Members; Agora opens the agora plugin's pane)
-- ============================================================================

tern.block.define("vitrum", {
	init = function(cx: BlockCx, args: { string }, saved: any)
		local target_tab = kv_get("vitrum_target_tab")
		if target_tab then
			tern.kv.set("vitrum_target_tab", nil)
		end
		local initial_tab = target_tab
			or (args and args[1])
			or (type(saved) == "table" and saved.tab)
			or "dashboard"
		if initial_tab == "overview" or initial_tab == "agora" then
			initial_tab = "dashboard"
		end

		local state = {
			tab = initial_tab,
			task_filter = (type(saved) == "table" and saved.task_filter) or "active",
			inbox_filter = (type(saved) == "table" and saved.inbox_filter) or "all",
			kb_filter = (type(saved) == "table" and saved.kb_filter) or "all",
			graph_mode = (type(saved) == "table" and saved.graph_mode) or "neighborhood",
			forge_mode = (type(saved) == "table" and saved.forge_mode) or "dreams",
			iris_mode = (type(saved) == "table" and saved.iris_mode) or "sessions",
			show_reader = true,
			focus_path = nil,
			iris_session_path = nil,
			flash = nil,
			cursor = 1,
			loading = false,
			error = nil,
			snap = load_cached_snapshot(),
		}
		fetch_snapshot_async(state, cx)
		return state
	end,

	title = function(state: any): string
		local labels = {
			dashboard = "Vitrum · Dashboard",
			tasks = "Vitrum · Tasks (" .. tostring(state.task_filter or "active") .. ")",
			inbox = "Vitrum · Inbox (" .. tostring(state.inbox_filter or "all") .. ")",
			knowledge = "Vitrum · Knowledge (" .. tostring(state.kb_filter or "all") .. ")",
			graph = "Vitrum · Graph (" .. tostring(state.graph_mode or "neighborhood") .. ")",
			forge = "Vitrum · Forge (" .. tostring(state.forge_mode or "dreams") .. ")",
			mercury = "Vitrum · Mercury & Reminders",
			iris = "Iris · OMP (" .. tostring(state.iris_mode or "sessions") .. ")",
		}
		return labels[state.tab] or "Vitrum & Iris"
	end,

	view = function(state: any, _cx: BlockCx): BlockView
		if state.error then
			return {
				main = ui.col({
					ui.card(ui.span("Vitrum Snapshot Error", "bad"), { ui.text(ui.span(tostring(state.error), "bad")) }),
				}),
				dock = render_dock(state),
			}
		end

		if not state.snap then
			return {
				main = ui.col({
					ui.progress(nil, "Indexing House, Knowledge Graph & Iris Telemetry..."),
				}),
				dock = render_dock(state),
			}
		end

		local main_node: Node
		if state.tab == "tasks" then
			main_node = render_tasks_tab(state, state.snap)
		elseif state.tab == "inbox" then
			main_node = render_inbox_tab(state, state.snap)
		elseif state.tab == "knowledge" then
			main_node = render_knowledge_tab(state, state.snap)
		elseif state.tab == "graph" then
			main_node = render_graph_tab(state, state.snap)
		elseif state.tab == "forge" then
			main_node = render_forge_tab(state, state.snap)
		elseif state.tab == "mercury" then
			main_node = render_mercury_tab(state, state.snap)
		elseif state.tab == "iris" then
			main_node = render_iris_tab(state, state.snap)
		else
			main_node = render_dashboard_tab(state, state.snap)
		end

		return {
			main = main_node,
			dock = render_dock(state),
		}
	end,

	event = function(state: any, ev: UiEvent, cx: BlockCx)
		if ev.ev ~= "action" then
			return
		end
		local act = tostring(ev.act or "")
		local val = tostring(ev.value or "")
		if act == "noop" then
			return
		elseif act == "tab" and val == "agora" then
			open_agora_pane(cx)
		elseif act == "tab" and val ~= "" then
			if val == "overview" then
				val = "dashboard"
			end
			state.tab = val
			state.cursor = 1
			cx:render()
		elseif act == "tfilter" and val ~= "" then
			state.task_filter = val
			state.cursor = 1
			cx:render()
		elseif act == "ifilter" and val ~= "" then
			state.inbox_filter = val
			state.cursor = 1
			cx:render()
		elseif act == "kfilter" and val ~= "" then
			state.kb_filter = val
			state.cursor = 1
			cx:render()
		elseif act == "gmode" and val ~= "" then
			state.graph_mode = val
			state.cursor = 1
			cx:render()
		elseif act == "fmode" and val ~= "" then
			state.forge_mode = val
			state.cursor = 1
			cx:render()
		elseif act == "imode" and val ~= "" then
			state.iris_mode = val
			state.cursor = 1
			cx:render()
		elseif act == "row" and val ~= "" then
			local idx = tonumber(val) or 1
			state.cursor = idx
			cx:render()
			local items = current_items_for_state(state)
			local chosen = items[idx]
			if chosen and chosen.path and state.tab ~= "iris" and state.tab ~= "mercury" then
				fetch_snapshot_async(state, cx, { focus = chosen.path })
			end
		elseif act == "open" and val ~= "" then
			local idx = tonumber(val) or 1
			state.cursor = idx
			local items = current_items_for_state(state)
			local chosen = items[idx]
			if chosen and chosen.path then
				open_path_in_editor(chosen.path, cx)
			end
			cx:render()
		elseif act == "open_path" and val ~= "" then
			open_path_in_editor(val, cx)
		elseif act == "inspect_path" and val ~= "" then
			state.show_reader = true
			fetch_snapshot_async(state, cx, { focus = val })
		elseif act == "gfocus" and val ~= "" then
			state.tab = "graph"
			state.graph_mode = "neighborhood"
			state.cursor = 1
			fetch_snapshot_async(state, cx, { focus = val })
		elseif act == "gwalk" and val ~= "" then
			local idx = tonumber(val) or 1
			state.cursor = idx
			local items = current_items_for_state(state)
			local chosen = items[idx]
			if chosen and chosen.path then
				state.graph_mode = "neighborhood"
				state.cursor = 1
				fetch_snapshot_async(state, cx, { focus = chosen.path })
			else
				cx:render()
			end
		elseif act == "iris_open" and val ~= "" then
			local idx = tonumber(val) or 1
			state.cursor = idx
			local items = current_items_for_state(state)
			local chosen = items[idx]
			if chosen and chosen.path then
				state.iris_mode = "microscope"
				fetch_snapshot_async(state, cx, { iris_session = chosen.path })
			end
		elseif act == "iris_path" and val ~= "" then
			state.iris_mode = "microscope"
			fetch_snapshot_async(state, cx, { iris_session = val })
		elseif act == "dash_task" and val ~= "" then
			local st, p = string.match(val, "^([^:]+):(.+)$")
			if st and p then
				state.tab = "tasks"
				state.task_filter = st
				local list = filtered_tasks(state.snap, st)
				state.cursor = 1
				for i, item in ipairs(list) do
					if item.path == p then
						state.cursor = i
						break
					end
				end
				fetch_snapshot_async(state, cx, { focus = p })
			end
		elseif act == "dash_kb" and val ~= "" then
			state.tab = "knowledge"
			state.kb_filter = val
			state.cursor = 1
			cx:render()
		elseif act == "mut" and val ~= "" then
			execute_action(state, val, cx)
		end
	end,

	key = function(state: any, k: Key, cx: BlockCx): boolean?
		if k.name == "9" then
			open_agora_pane(cx)
			return false
		end
		local num_map = {
			["1"] = "dashboard",
			["2"] = "tasks",
			["3"] = "inbox",
			["4"] = "knowledge",
			["5"] = "graph",
			["6"] = "forge",
			["7"] = "mercury",
			["8"] = "iris",
		}
		if num_map[k.name] then
			state.tab = num_map[k.name]
			state.cursor = 1
			return true
		elseif k.name == "tab" then
			state.tab = cycle_list(TABS_ORDER, state.tab, k.shift and -1 or 1)
			state.cursor = 1
			return true
		end
		if k.name == "i" then
			state.show_reader = not state.show_reader
			return true
		elseif k.name == "g" then
			execute_action(state, "focus_selected", cx)
			return true
		elseif k.name == "v" and state.tab == "knowledge" then
			execute_action(state, "graph_walk", cx)
			return true
		elseif k.name == "c" then
			if state.tab == "tasks" then
				execute_action(state, "task_complete", cx)
				return true
			elseif state.tab == "mercury" then
				execute_action(state, "rem_complete", cx)
				return true
			end
			return false
		elseif k.name == "p" and state.tab == "tasks" then
			execute_action(state, "task_pause", cx)
			return true
		elseif k.name == "a" and state.tab == "tasks" then
			execute_action(state, "task_activate", cx)
			return true
		elseif k.name == "x" then
			if state.tab == "inbox" then
				execute_action(state, "inbox_archive", cx)
				return true
			elseif state.tab == "mercury" then
				execute_action(state, "rem_dismiss", cx)
				return true
			end
			return false
		elseif k.name == "t" and state.tab == "inbox" then
			execute_action(state, "inbox_promote_task", cx)
			return true
		elseif k.name == "d" then
			if state.tab == "inbox" then
				execute_action(state, "inbox_drop", cx)
				return true
			elseif state.tab == "mercury" then
				execute_action(state, "merc_dream", cx)
				return true
			end
			return false
		elseif k.name == "s" and state.tab == "mercury" then
			execute_action(state, "rem_snooze", cx)
			return true
		elseif k.name == "w" and state.tab == "mercury" then
			execute_action(state, "merc_wake", cx)
			return true
		elseif k.name == "m" and state.tab == "forge" then
			execute_action(state, "dream_reviewed", cx)
			return true
		elseif k.name == "f" then
			if state.tab == "tasks" then
				state.task_filter = cycle_list(TASK_FILTERS, state.task_filter or "active", k.shift and -1 or 1)
				state.cursor = 1
				return true
			elseif state.tab == "inbox" then
				state.inbox_filter = cycle_list(INBOX_FILTERS, state.inbox_filter or "all", k.shift and -1 or 1)
				state.cursor = 1
				return true
			elseif state.tab == "knowledge" then
				local doms = { "all" }
				for _, d in ipairs((state.snap and state.snap.knowledge and state.snap.knowledge.domains) or {}) do
					table.insert(doms, d.domain)
				end
				state.kb_filter = cycle_list(doms, state.kb_filter or "all", k.shift and -1 or 1)
				state.cursor = 1
				return true
			elseif state.tab == "graph" then
				state.graph_mode = cycle_list(GRAPH_MODES, state.graph_mode or "neighborhood", k.shift and -1 or 1)
				state.cursor = 1
				return true
			elseif state.tab == "forge" then
				state.forge_mode = cycle_list(FORGE_MODES, state.forge_mode or "dreams", k.shift and -1 or 1)
				state.cursor = 1
				return true
			elseif state.tab == "iris" then
				state.iris_mode = cycle_list(IRIS_MODES, state.iris_mode or "sessions", k.shift and -1 or 1)
				state.cursor = 1
				return true
			end
			return false
		elseif k.name == "q" then
			cx:exit(0)
			return false
		elseif k.name == "r" then
			fetch_snapshot_async(state, cx)
			cx:toast("info", "Refreshing Vitrum & Iris snapshot...")
			return true
		elseif k.name == "j" or k.name == "down" then
			local items = current_items_for_state(state)
			if #items > 0 then
				state.cursor = math.min(#items, (state.cursor or 1) + 1)
				return true
			end
			return false
		elseif k.name == "k" or k.name == "up" then
			local items = current_items_for_state(state)
			if #items > 0 then
				state.cursor = math.max(1, (state.cursor or 1) - 1)
				return true
			end
			return false
		elseif k.name == "enter" then
			local items = current_items_for_state(state)
			local chosen = items[state.cursor or 1]
			if chosen and chosen.path then
				local p = chosen.path
				if not string.match(p, "^[A-Za-z]:") and not string.match(p, "^/") then
					p = OPUS_ROOT .. "/" .. p
				end
				cx:open(p)
				return false
			end
			return false
		end
		return false
	end,

	save = function(state: any)
		return {
			tab = state.tab,
			task_filter = state.task_filter,
			inbox_filter = state.inbox_filter,
			kb_filter = state.kb_filter,
			graph_mode = state.graph_mode,
			forge_mode = state.forge_mode,
			iris_mode = state.iris_mode,
		}
	end,
})

-- ============================================================================
-- Command Lenses (`regula-status`, `regula-tasks`, `regula-inbox`, `regula-reminders`)
-- ============================================================================

local function new_lens_buffer(run: LensRun)
	return {
		cwd = run.cwd or OPUS_ROOT,
		lines = {},
		status = nil,
	}
end

local function append_lens_line(state: any, l: LensLine)
	table.insert(state.lines, l.text)
end

local function finish_lens(state: any, status: number)
	state.status = status
end

tern.lens.define("regula-status", {
	open = function(run: LensRun, _cx: EffectCx)
		return new_lens_buffer(run)
	end,
	line = append_lens_line,
	finish = finish_lens,
	view = function(state: any): Node?
		if not state.status or state.status ~= 0 or #state.lines == 0 then
			return nil
		end
		local raw = table.concat(state.lines, "\n")
		if string.sub(raw, 1, 1) == "{" then
			local ok, data = pcall(tern.json.decode, raw)
			if ok and type(data) == "table" and data.tasks then
				local tc = data.tasks or {}
				local ic = data.inbox or {}
				local rc = data.reminders or {}
				local mc = data.mercury or {}
				return ui.card(ui.span("◆ House Status (Regula)", "strong"), {
					ui.kv({
						{ ui.span("Tasks", "muted"), ui.span(string.format("%d active · %d blocked · %d review · %d backlog", tc.active or 0, tc.blocked or 0, tc.review or 0, tc.backlog or 0), "strong") },
						{ ui.span("Inbox", "muted"), ui.span(string.format("%d open (%d decisions, %d investigations, %d ideas, %d captures)", ic.total or 0, ic.decisions or 0, ic.investigations or 0, ic.ideas or 0, ic.captures or 0)) },
						{ ui.span("Reminders", "muted"), ui.span(string.format("%d active · %d overdue · %d within 7d", rc.active or 0, rc.overdue or 0, rc.dueWithin7d or 0)) },
						{ ui.span("Mercury", "muted"), ui.span(string.format("%d proposals · %d dreams pending review", mc.pendingProposals or 0, mc.pendingDreams or 0)) },
					}),
				})
			end
		end

		local kv_rows = {}
		for _, ln in ipairs(state.lines) do
			local k, v = string.match(ln, "^([^:]+):%s*(.+)$")
			if k and v then
				table.insert(kv_rows, { ui.span(k, "muted"), ui.span(v, "strong") })
			end
		end
		if #kv_rows == 0 then
			return nil
		end
		return ui.card(ui.span("◆ House Status", "strong"), { ui.kv(kv_rows) })
	end,
})

tern.lens.define("regula-tasks", {
	open = function(run: LensRun, _cx: EffectCx)
		return new_lens_buffer(run)
	end,
	line = append_lens_line,
	finish = finish_lens,
	view = function(state: any): Node?
		if not state.status or state.status ~= 0 or #state.lines == 0 then
			return nil
		end
		local ok, data = pcall(tern.json.decode, table.concat(state.lines, "\n"))
		if not ok or type(data) ~= "table" or type(data.tasks) ~= "table" then
			return nil
		end
		local tasks = data.tasks
		local rows = {}
		local limit = math.min(#tasks, 50)
		for i = 1, limit do
			local t = tasks[i]
			local tags_str = (type(t.tags) == "table" and #t.tags > 0) and table.concat(t.tags, ", ") or ""
			table.insert(rows, {
				ui.span(tostring(t.status or "active"), status_tone(t.status)),
				ui.path(tostring(t.path or ""), state.cwd),
				ui.span(tostring(t.title or "")),
				ui.span(tags_str, "muted"),
			})
		end
		return ui.card(
			ui.span("◆ Regula Tasks (" .. tostring(data.count or #tasks) .. ")", "strong"),
			{
				ui.table({
					{ id = "status", head = "Status", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "tags", head = "Tags", grow = 1, priority = 2 },
				}, rows),
				(#tasks > limit) and ui.overflow(#tasks - limit) or ui.text(""),
			}
		)
	end,
})

tern.lens.define("regula-inbox", {
	open = function(run: LensRun, _cx: EffectCx)
		return new_lens_buffer(run)
	end,
	line = append_lens_line,
	finish = finish_lens,
	view = function(state: any): Node?
		if not state.status or state.status ~= 0 or #state.lines == 0 then
			return nil
		end
		local ok, data = pcall(tern.json.decode, table.concat(state.lines, "\n"))
		if not ok or type(data) ~= "table" or type(data.items) ~= "table" then
			return nil
		end
		local items = data.items
		local rows = {}
		local limit = math.min(#items, 50)
		for i = 1, limit do
			local item = items[i]
			table.insert(rows, {
				ui.span(tostring(item.type or ""), "warn"),
				ui.path(tostring(item.path or ""), state.cwd),
				ui.span(tostring(item.title or "")),
				ui.span(tostring(item.created or ""), "muted"),
			})
		end
		return ui.card(
			ui.span("▤ Regula Inbox (" .. tostring(data.count or #items) .. ")", "strong"),
			{
				ui.table({
					{ id = "type", head = "Folder", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "created", head = "Created", priority = 2 },
				}, rows),
				(#items > limit) and ui.overflow(#items - limit) or ui.text(""),
			}
		)
	end,
})

tern.lens.define("regula-reminders", {
	open = function(run: LensRun, _cx: EffectCx)
		return new_lens_buffer(run)
	end,
	line = append_lens_line,
	finish = finish_lens,
	view = function(state: any): Node?
		if not state.status or state.status ~= 0 or #state.lines == 0 then
			return nil
		end
		local ok, data = pcall(tern.json.decode, table.concat(state.lines, "\n"))
		if not ok or type(data) ~= "table" or type(data.reminders) ~= "table" then
			return nil
		end
		local rems = data.reminders
		local rows = {}
		local limit = math.min(#rems, 50)
		for i = 1, limit do
			local r = rems[i]
			table.insert(rows, {
				ui.span(tostring(r.status or "pending"), status_tone(r.status)),
				ui.path(tostring(r.path or ""), state.cwd),
				ui.span(tostring(r.title or "")),
				ui.span(tostring(r.remindAt or ""), "muted"),
			})
		end
		return ui.card(
			ui.span("● Regula Reminders (" .. tostring(data.count or #rems) .. ")", "strong"),
			{
				ui.table({
					{ id = "status", head = "Status", priority = 4 },
					{ id = "path", head = "File", grow = 1, priority = 3 },
					{ id = "title", head = "Title", grow = 2, priority = 4 },
					{ id = "remindAt", head = "Remind At", priority = 3 },
				}, rows),
				(#rems > limit) and ui.overflow(#rems - limit) or ui.text(""),
			}
		)
	end,
})

local function count_tsp_nodes(n: any): number
	if type(n) ~= "table" then
		return 0
	end
	local total = 1
	if type(n.c) == "table" then
		for _, child in ipairs(n.c) do
			total = total + count_tsp_nodes(child)
		end
	end
	return total
end

-- Seed the status_bar kv cache on daemon plugin load & run the 8-member self-test when requested
tern.process.run({ "node", SNAPSHOT_SCRIPT }, { cwd = OPUS_ROOT, timeout_ms = 20000 }, function(res)
	if res.status == 0 and res.stdout and #res.stdout > 0 then
		local ok, decoded = pcall(tern.json.decode, res.stdout)
		if ok and type(decoded) == "table" and decoded.ok then
			cached_snapshot = decoded
			tern.kv.set("vitrum_snapshot", nil)
			update_status_bar_kv(decoded)
			if kv_get("run_host_smoke") == true then
				tern.kv.set("run_host_smoke", nil)
				local state = {
					tab = "dashboard",
					task_filter = "active",
					inbox_filter = "all",
					kb_filter = "all",
					graph_mode = "neighborhood",
					forge_mode = "dreams",
					iris_mode = "sessions",
					show_reader = true,
					cursor = 1,
					snap = decoded,
				}
				local db_ok, db_node = pcall(render_dashboard_tab, state, decoded)
				local tk_ok, tk_node = pcall(render_tasks_tab, state, decoded)
				local ib_ok, ib_node = pcall(render_inbox_tab, state, decoded)
				local kb_ok, kb_node = pcall(render_knowledge_tab, state, decoded)
				local gr_ok, gr_node = pcall(render_graph_tab, state, decoded)
				local fg_ok, fg_node = pcall(render_forge_tab, state, decoded)
				local mc_ok, mc_node = pcall(render_mercury_tab, state, decoded)
				local ir_ok, ir_node = pcall(render_iris_tab, state, decoded)
				local dk_ok, dk_node = pcall(render_dock, state)
				tern.kv.set("vitrum_host_smoke_result", {
					ok = db_ok and tk_ok and ib_ok and kb_ok and gr_ok and fg_ok and mc_ok and ir_ok and dk_ok,
					views = {
						dashboard = { ok = db_ok, nodes = db_ok and count_tsp_nodes(db_node) or tostring(db_node) },
						tasks = { ok = tk_ok, nodes = tk_ok and count_tsp_nodes(tk_node) or tostring(tk_node) },
						inbox = { ok = ib_ok, nodes = ib_ok and count_tsp_nodes(ib_node) or tostring(ib_node) },
						knowledge = { ok = kb_ok, nodes = kb_ok and count_tsp_nodes(kb_node) or tostring(kb_node) },
						graph = { ok = gr_ok, nodes = gr_ok and count_tsp_nodes(gr_node) or tostring(gr_node) },
						forge = { ok = fg_ok, nodes = fg_ok and count_tsp_nodes(fg_node) or tostring(fg_node) },
						mercury = { ok = mc_ok, nodes = mc_ok and count_tsp_nodes(mc_node) or tostring(mc_node) },
						iris = { ok = ir_ok, nodes = ir_ok and count_tsp_nodes(ir_node) or tostring(ir_node) },
						dock = { ok = dk_ok, nodes = dk_ok and count_tsp_nodes(dk_node) or tostring(dk_node) },
					},
				})
			end
		end
	end
end)
