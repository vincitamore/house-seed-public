-- host.luau: live Antigravity /swarm monitor block (`agy-swarm.board`).
--
-- Reads Antigravity's on-disk swarm state via `reader.py` (strictly read-only):
--   1 Overview   goal, outcome threads, live roster, recent activity, screenshots
--   2 Board      live-tailing board.jsonl feed with author/live filter and fold toggle
--   3 Worker     selected member's live transcript.jsonl tail, brief, worktree & posts
--   4 Swarms     every discovered swarm on disk; click to switch
--
-- Polls every 2.5s while any worker is working, 8s when idle, and ends its timer
-- chain cleanly when the pane closes.

local ui = tern.ui

local READER = tern.plugin.dir .. "/reader.py"
local PYTHON = tern.getenv("AGY_SWARM_PYTHON") or ((tern.getenv("OS") == "Windows_NT") and "python" or "python3")
local READER_TIMEOUT_MS = 10000
local POLL_LIVE_MS = 2500
local POLL_IDLE_MS = 8000
local BOARD_PAGE = 30
local FOLD_CHARS = 900

local MODES = { "overview", "board", "worker", "swarms" }
local MODE_TABS = {
	{ id = "overview", key = "1", label = "Overview" },
	{ id = "board", key = "2", label = "Board" },
	{ id = "worker", key = "3", label = "Worker" },
	{ id = "swarms", key = "4", label = "Swarms" },
}

-- ---------------------------------------------------------------------------------------------
-- Reader invocation
-- ---------------------------------------------------------------------------------------------

local function run_reader(args: { string }, cb: (any) -> ())
	local argv = { PYTHON, "-I", READER }
	for _, a in ipairs(args) do
		table.insert(argv, a)
	end
	local started = pcall(tern.process.run, argv, { timeout_ms = READER_TIMEOUT_MS }, function(res)
		if res.timed_out then
			cb({ ok = false, error = "swarm reader timed out" })
			return
		end
		if res.status ~= 0 then
			local said = string.match(res.stderr or "", "([^\r\n]+)%s*$") or ("exit " .. tostring(res.status))
			cb({ ok = false, error = "swarm reader failed: " .. string.sub(said, 1, 240) })
			return
		end
		local ok, decoded = pcall(tern.json.decode, res.stdout or "")
		if ok and type(decoded) == "table" then
			cb(decoded)
		else
			cb({ ok = false, error = "swarm reader returned invalid JSON" })
		end
	end)
	if not started then
		cb({ ok = false, error = "could not start `" .. PYTHON .. "` (set AGY_SWARM_PYTHON)" })
	end
end

-- ---------------------------------------------------------------------------------------------
-- State & helpers
-- ---------------------------------------------------------------------------------------------

local function new_state(swarm_id: string?, mode: string?): any
	return {
		swarm_id = swarm_id,
		mode = mode or "overview",
		view = nil,
		loading = false,
		again = false,
		error = nil,
		read_at = nil,
		show_killed = false,
		board_agent = "", -- "" all, "__live__" active members, or agent name
		board_order = "newest", -- "newest" | "oldest"
		board_limit = BOARD_PAGE,
		expanded = {}, -- [seq] = true for expanded long posts
		worker = nil, -- selected worker name
		brief_open = false,
		tail = 25,
		poll_on = false,
		poll_dead = false,
	}
end

local function set_mode(state: any, mode: string)
	for _, m in ipairs(MODES) do
		if m == mode then
			state.mode = mode
			return
		end
	end
end

local function cycle_mode(state: any, delta: number)
	for i, m in ipairs(MODES) do
		if m == state.mode then
			state.mode = MODES[((i - 1 + delta) % #MODES) + 1]
			return
		end
	end
	state.mode = "overview"
end

local function short_time(ts: any): string
	local s = tostring(ts or "")
	-- "2026-12-09 16:03:46" -> "16:03:46" or "2026-12-10T06:05:27Z" -> "06:05:27Z"
	local t1 = string.match(s, "%d%d%d%d%-%d%d%-%d%d[ T](%d%d:%d%d:%d%d)")
	if t1 then
		return t1
	end
	return s
end

local function read_age(ms: number?): string
	if ms == nil then
		return "loading..."
	end
	local s = math.max(0, math.floor((tern.now() - ms) / 1000))
	if s < 2 then
		return "just now"
	end
	if s < 90 then
		return tostring(s) .. "s ago"
	end
	return tostring(math.floor(s / 60)) .. "m ago"
end

local function member_list(state: any): { any }
	return (state.view and state.view.members) or {}
end

local function find_member(state: any, name: string?): any
	if not name then
		return nil
	end
	for _, m in ipairs(member_list(state)) do
		if m.name == name then
			return m
		end
	end
	return nil
end

local function default_worker(state: any): string?
	local ms = member_list(state)
	for _, m in ipairs(ms) do
		if m.role ~= "coordinator" and m.state == "working" then
			return m.name
		end
	end
	for _, m in ipairs(ms) do
		if m.role ~= "coordinator" and m.state ~= "killed" then
			return m.name
		end
	end
	if ms[1] then
		return ms[1].name
	end
	return nil
end

local function state_dot(st: string): string
	if st == "working" then
		return "● "
	elseif st == "waiting" then
		return "○ "
	elseif st == "stopped" then
		return "▲ "
	end
	return "× "
end

local function publish_status(view: any)
	if type(view) ~= "table" or not view.ok then
		return
	end
	if view.empty then
		pcall(tern.kv.set, "status", { has_swarm = false, swarm_count = 0 })
		return
	end
	local sw = view.swarm or {}
	local c = view.counts or {}
	pcall(tern.kv.set, "status", {
		has_swarm = true,
		swarm_count = #(view.swarms or {}),
		swarm_id = sw.id,
		title = sw.title,
		active = sw.active == true,
		working = tonumber(c.working) or 0,
		waiting = tonumber(c.waiting) or 0,
		stopped = tonumber(c.stopped) or 0,
		killed = tonumber(c.killed) or 0,
		posts = tonumber(c.posts) or 0,
		updated_at = sw.updated_at,
	})
end

-- ---------------------------------------------------------------------------------------------
-- Refresh & polling
-- ---------------------------------------------------------------------------------------------

local function refresh(state: any, cx: BlockCx, quiet: boolean?)
	if state.loading then
		state.again = true
		return
	end
	state.loading = true
	local args = { "view", "--mode", state.mode, "--board-limit", tostring(state.board_limit), "--board-order", state.board_order, "--tail", tostring(state.tail) }
	if state.swarm_id and state.swarm_id ~= "" then
		table.insert(args, "--swarm")
		table.insert(args, state.swarm_id)
	end
	if state.board_agent and state.board_agent ~= "" then
		table.insert(args, "--board-agent")
		table.insert(args, state.board_agent)
	end
	local want_worker = state.worker
	if state.mode == "worker" and want_worker and want_worker ~= "" then
		table.insert(args, "--worker")
		table.insert(args, want_worker)
	end
	run_reader(args, function(res)
		state.loading = false
		if res.ok then
			state.view = res
			state.read_at = tern.now()
			state.error = nil
			if not res.empty and res.swarm and res.swarm.id then
				state.swarm_id = res.swarm.id
				pcall(tern.kv.set, "last_swarm", res.swarm.id)
			end
			if state.mode == "worker" then
				if state.worker == nil or find_member(state, state.worker) == nil then
					local dw = default_worker(state)
					if dw ~= nil and dw ~= state.worker then
						state.worker = dw
						state.again = true
					end
				elseif res.worker_detail == nil and state.worker ~= nil then
					state.again = true
				end
			end
			publish_status(res)
		else
			state.error = tostring(res.error or "could not read swarm state")
		end
		local again = state.again
		state.again = false
		if again then
			refresh(state, cx, true)
		end
		pcall(function()
			cx:render()
		end)
	end)
	if not quiet then
		pcall(function()
			cx:render()
		end)
	end
end

local function block_alive(cx: BlockCx): boolean
	local ok_c, closed = pcall(tern.kv.get, "closed")
	if ok_c and type(closed) == "table" and closed[tostring(cx.pane)] then
		closed[tostring(cx.pane)] = nil
		pcall(tern.kv.set, "closed", closed)
		return false
	end
	if not pcall(function()
		cx:render()
	end) then
		return false
	end
	local ok, panes = pcall(tern.pane.list)
	if ok and type(panes) == "table" then
		for _, p in ipairs(panes) do
			if p.pane == cx.pane then
				return true
			end
		end
		return false
	end
	return true
end

local function poll_interval(state: any): number
	local c = state.view and state.view.counts
	if type(c) == "table" and (tonumber(c.working) or 0) > 0 then
		return POLL_LIVE_MS
	end
	return POLL_IDLE_MS
end

local function poll_tick(state: any, cx: BlockCx)
	if state.poll_dead then
		return
	end
	if not block_alive(cx) then
		state.poll_dead = true
		return
	end
	refresh(state, cx, true)
	tern.timer(poll_interval(state), function()
		poll_tick(state, cx)
	end)
end

local function poll_start(state: any, cx: BlockCx)
	if state.poll_on then
		return
	end
	state.poll_on = true
	tern.timer(poll_interval(state), function()
		poll_tick(state, cx)
	end)
end

-- ---------------------------------------------------------------------------------------------
-- UI building helpers
-- ---------------------------------------------------------------------------------------------

local function btn(key: string, label: string, action: string, cls: string?): Node
	return ui.el("button", {
		key = key,
		class = "sw-btn" .. (cls and (" " .. cls) or ""),
		actions = { click = action },
		text = label,
	})
end

local function chip(key: string, label: string, action: string, cls: string?): Node
	return ui.el("button", {
		key = key,
		class = "sw-chip" .. (cls and (" " .. cls) or ""),
		actions = { click = action },
		text = label,
	})
end

local function pill(key: string, label: string, cls: string?): Node
	return ui.el("span", {
		key = key,
		class = "sw-pill" .. (cls and (" " .. cls) or ""),
		text = label,
	})
end

local function section(key: string, title: string, right: string?, body: { Node }): Node
	local head_kids: { Node } = { ui.el("span", { key = "t", class = "sw-label", text = title }) }
	if right and right ~= "" then
		table.insert(head_kids, ui.el("span", { key = "s", class = "sw-caption", text = right }))
	end
	local kids: { Node } = { ui.el("div", { key = "h", class = "sw-section-head" }, head_kids) }
	for _, n in ipairs(body) do
		table.insert(kids, n)
	end
	return ui.el("div", { key = key, class = "sw-section" }, kids)
end

local function render_header(state: any): Node
	local view = state.view
	local sw = (view and not view.empty and view.swarm) or nil
	local counts = (view and not view.empty and view.counts) or {}
	local heading = (sw and sw.title) or "Antigravity Swarm"
	local working = tonumber(counts.working) or 0
	local status_text = state.loading and "updating..." or read_age(state.read_at)

	local tabs: { Node } = {}
	for _, t in ipairs(MODE_TABS) do
		local label = t.key .. " " .. t.label
		if t.id == "board" and counts.posts then
			label = label .. " (" .. tostring(counts.posts) .. ")"
		elseif t.id == "swarms" and view and view.swarms and #view.swarms > 1 then
			label = label .. " (" .. tostring(#view.swarms) .. ")"
		end
		table.insert(tabs, ui.el("button", {
			key = "tab_" .. t.id,
			class = (state.mode == t.id) and "sw-tab on" or "sw-tab",
			actions = { click = "mode=" .. t.id },
			text = label,
		}))
	end

	local right_kids: { Node } = {}
	if sw then
		table.insert(right_kids, pill("live_badge", working > 0 and (tostring(working) .. " working") or (sw.active and "waiting" or "idle"), working > 0 and "working" or (sw.active and "waiting" or "killed")))
	end
	table.insert(right_kids, ui.el("span", { key = "age", class = "sw-caption", text = status_text }))
	table.insert(right_kids, btn("refresh", "Refresh", "refresh", "quiet sm"))

	return ui.el("div", { key = "head", class = "sw-head" }, {
		ui.el("div", { key = "brand", class = "sw-brand" }, {
			ui.el("span", { key = "title", class = "sw-heading", text = heading }),
			ui.el("div", { key = "right", class = "sw-row" }, right_kids),
		}),
		ui.el("div", { key = "tabs", class = "sw-tabs" }, tabs),
	})
end

local function render_post_card(state: any, post: any, key_prefix: string): Node
	local seq = tonumber(post.seq) or 0
	local agent = tostring(post.agent or "")
	local kind = tostring(post.kind or "")
	local text = tostring(post.text or "")
	local cls = "sw-post"
	if agent == "coordinator" then
		cls = cls .. " coord"
	elseif agent == "monitor" then
		cls = cls .. " monitor"
	end

	local head_kids: { Node } = {
		ui.el("span", { key = "seq", class = "sw-seq", text = "#" .. tostring(seq) }),
		ui.el("button", {
			key = "ag",
			class = (agent == "coordinator") and "sw-author coord" or "sw-author",
			actions = { click = "worker=" .. agent },
			text = agent,
		}),
	}
	if kind ~= "" and kind ~= "post" then
		table.insert(head_kids, pill("kind", kind, kind == "brief" and "accent" or nil))
	end
	table.insert(head_kids, ui.el("span", { key = "ts", class = "sw-caption", text = short_time(post.time) }))

	local is_long = #text > FOLD_CHARS
	local is_open = state.expanded[seq] == true
	local shown = text
	if is_long and not is_open then
		shown = string.sub(text, 1, FOLD_CHARS) .. "\n\n... (" .. tostring(#text - FOLD_CHARS) .. " more chars)"
	end

	local kids: { Node } = {
		ui.el("div", { key = "h", class = "sw-post-head" }, head_kids),
		ui.el("div", { key = "b", class = "sw-post-body" }, {
			ui.md(shown, { run = false }),
		}),
	}
	if is_long then
		table.insert(kids, ui.el("div", { key = "f", class = "sw-row" }, {
			btn("fold", is_open and "Collapse" or "Expand full post", "toggle_post=" .. tostring(seq), "quiet sm"),
		}))
	end
	return ui.el("div", { key = key_prefix .. "_" .. tostring(seq), class = cls }, kids)
end

-- ---------------------------------------------------------------------------------------------
-- Views per tab
-- ---------------------------------------------------------------------------------------------

local function render_overview(state: any): { Node }
	local view = state.view
	local out: { Node } = {}
	local plan = view.plan or {}
	local goal = plan.goal or {}
	local counts = view.counts or {}
	local members = view.members or {}
	local by_name: { [string]: any } = {}
	for _, m in ipairs(members) do
		by_name[m.name] = m
	end

	if goal.title and goal.title ~= "" then
		local gkids: { Node } = { ui.el("div", { key = "gt", class = "sw-title", text = goal.title }) }
		if goal.line and goal.line ~= "" then
			table.insert(gkids, ui.el("div", { key = "gl", class = "sw-caption", text = goal.line }))
		end
		table.insert(out, ui.el("div", { key = "goal", class = "sw-goal" }, gkids))
	end

	local working = tonumber(counts.working) or 0
	local waiting = tonumber(counts.waiting) or 0
	local killed = tonumber(counts.killed) or 0
	local posts_n = tonumber(counts.posts) or 0

	table.insert(out, ui.stats({
		{ label = "Working", value = tostring(working), tone = working > 0 and "success" or "muted" },
		{ label = "Waiting", value = tostring(waiting), tone = waiting > 0 and "warning" or "muted" },
		{ label = "Retired", value = tostring(killed), tone = "muted" },
		{ label = "Posts", value = tostring(posts_n), tone = "accent" },
	}))

	-- Threads from plan.json
	local threads = plan.threads or {}
	if #threads > 0 then
		local tnodes: { Node } = {}
		for ti, th in ipairs(threads) do
			local wchips: { Node } = {}
			for _, wname in ipairs(th.tasks or {}) do
				local m = by_name[wname]
				local st = m and m.state or "stopped"
				table.insert(wchips, chip("tw_" .. wname, state_dot(st) .. wname, "worker=" .. wname, st))
			end
			local tkids: { Node } = {
				ui.el("div", { key = "tt", class = "sw-title", text = tostring(th.title or th.id or ("Thread " .. tostring(ti))) }),
			}
			if th.goal and th.goal ~= "" then
				table.insert(tkids, ui.el("div", { key = "tg", class = "sw-caption", text = th.goal }))
			end
			if #wchips > 0 then
				table.insert(tkids, ui.el("div", { key = "tc", class = "sw-chips" }, wchips))
			end
			table.insert(tnodes, ui.el("div", { key = "th_" .. tostring(ti), class = "sw-thread" }, tkids))
		end
		table.insert(out, section("threads", "Threads", tostring(#threads) .. " groups", tnodes))
	end

	-- Roster table
	local has_live = (tonumber(counts.live) or 0) > 0
	local show_k = state.show_killed or (not has_live)
	local visible_members: { any } = {}
	for _, m in ipairs(members) do
		if show_k or m.state ~= "killed" then
			table.insert(visible_members, m)
		end
	end

	local roster_controls: { Node } = {}
	if killed > 0 and has_live then
		table.insert(roster_controls, chip("toggle_killed", (show_k and "Hide retired (" or "Show retired (") .. tostring(killed) .. ")", "toggle_killed", show_k and "on" or nil))
	end

	local trs: { Node } = {}
	for _, m in ipairs(visible_members) do
		local name_text = (m.role == "coordinator") and (m.name .. " (coord)") or m.name
		local task_text = (m.task and m.task ~= "") and m.task or (m.workspace_mode == "share" and "share worktree" or m.workspace_mode)
		local ws_cell: { Node } = {}
		if m.workspace_exists then
			table.insert(ws_cell, btn("ws_" .. m.name, "Worktree", "open_path=" .. m.workspace, "quiet sm"))
		else
			table.insert(ws_cell, ui.el("span", { key = "ws", class = "sw-caption", text = m.workspace_mode }))
		end
		table.insert(trs, ui.el("tr", { key = "m_" .. m.name, class = "sw-tr" }, {
			ui.el("td", { key = "c1", class = "sw-td nowrap" }, {
				ui.el("button", {
					key = "n",
					class = (m.role == "coordinator") and "sw-author coord" or "sw-author",
					actions = { click = "worker=" .. m.name },
					text = name_text,
				}),
			}),
			ui.el("td", { key = "c2", class = "sw-td nowrap" }, {
				pill("st", state_dot(m.state) .. m.state, m.state),
			}),
			ui.el("td", { key = "c3", class = "sw-td nowrap" }, {
				ui.el("span", { key = "mod", class = "sw-caption mono", text = m.model_short or "" }),
			}),
			ui.el("td", { key = "c4", class = "sw-td" }, {
				ui.el("span", { key = "tk", class = "sw-caption", text = task_text }),
			}),
			ui.el("td", { key = "c5", class = "sw-td end nowrap" }, {
				ui.el("span", { key = "pc", class = "sw-caption", text = tostring(m.post_count or 0) }),
			}),
			ui.el("td", { key = "c6", class = "sw-td end nowrap" }, ws_cell),
		}))
	end

	local roster_body: { Node } = {}
	if #roster_controls > 0 then
		table.insert(roster_body, ui.el("div", { key = "rc", class = "sw-chips" }, roster_controls))
	end
	table.insert(roster_body, ui.el("table", { key = "rtbl", class = "sw-table" }, {
		ui.el("thead", { key = "rh" }, {
			ui.el("tr", { key = "rhr" }, {
				ui.el("th", { key = "h1", class = "sw-th", text = "Member" }),
				ui.el("th", { key = "h2", class = "sw-th", text = "State" }),
				ui.el("th", { key = "h3", class = "sw-th", text = "Model" }),
				ui.el("th", { key = "h4", class = "sw-th", text = "Focus" }),
				ui.el("th", { key = "h5", class = "sw-th end", text = "Posts" }),
				ui.el("th", { key = "h6", class = "sw-th end", text = "Space" }),
			}),
		}),
		ui.el("tbody", { key = "rb" }, trs),
	}))
	table.insert(out, section("roster", "Roster", tostring(#visible_members) .. " of " .. tostring(#members), roster_body))

	-- Screenshots timeline (if any)
	local shots = view.screenshots or {}
	if #shots > 0 then
		local snodes: { Node } = {}
		for si, sh in ipairs(shots) do
			local skids: { Node } = {
				ui.el("span", { key = "sq", class = "sw-seq", text = "#" .. tostring(sh.seq) }),
				ui.el("span", { key = "ag", class = "sw-author", text = tostring(sh.agent) }),
				ui.el("span", { key = "cp", class = "sw-caption", text = tostring(sh.caption) }),
			}
			if sh.exists then
				table.insert(skids, btn("open_sh_" .. tostring(si), "Open image", "open_path=" .. sh.path, "sm"))
			else
				table.insert(skids, ui.el("span", { key = "miss", class = "sw-caption warn", text = "(missing)" }))
			end
			table.insert(snodes, ui.el("div", { key = "sh_" .. tostring(si), class = "sw-row wrap" }, skids))
		end
		table.insert(out, section("shots", "Screenshots", tostring(#shots), snodes))
	end

	-- Recent activity preview (latest 5 posts)
	local recent = view.posts or {}
	if #recent > 0 then
		local rnodes: { Node } = {}
		for _, p in ipairs(recent) do
			table.insert(rnodes, render_post_card(state, p, "ovp"))
		end
		table.insert(rnodes, ui.el("div", { key = "all_row", class = "sw-row" }, {
			btn("open_board", "Open full board (" .. tostring(posts_n) .. " posts)", "mode=board", "primary"),
		}))
		table.insert(out, section("recent", "Latest board posts", "newest 5", rnodes))
	end

	return out
end

local function render_board(state: any): { Node }
	local view = state.view
	local out: { Node } = {}
	local counts = view.counts or {}
	local members = view.members or {}

	-- Filter chips
	local filters: { Node } = {
		chip("f_all", "All (" .. tostring(counts.posts or 0) .. ")", "filter=", state.board_agent == "" and "on" or nil),
		chip("f_live", "Live members", "filter=__live__", state.board_agent == "__live__" and "on" or nil),
	}
	for _, m in ipairs(members) do
		if m.state ~= "killed" or state.board_agent == m.name then
			local cls = (state.board_agent == m.name) and "on" or m.state
			table.insert(filters, chip("f_" .. m.name, m.name, "filter=" .. m.name, cls))
		end
	end

	local order_label = (state.board_order == "newest") and "Order: Newest first" or "Order: Oldest first"
	table.insert(out, ui.el("div", { key = "bbar", class = "sw-col" }, {
		ui.el("div", { key = "fchips", class = "sw-chips" }, filters),
		ui.el("div", { key = "bmeta", class = "sw-row between" }, {
			ui.el("span", { key = "cnt", class = "sw-caption", text = "Showing " .. tostring(#(view.posts or {})) .. " of " .. tostring(counts.filtered_posts or counts.posts or 0) .. " posts" }),
			btn("ord", order_label, "toggle_order", "quiet sm"),
		}),
	}))

	local posts = view.posts or {}
	if #posts == 0 then
		table.insert(out, ui.el("div", { key = "empty_b", class = "sw-caption", text = "No posts match this filter." }))
	else
		for _, p in ipairs(posts) do
			table.insert(out, render_post_card(state, p, "bp"))
		end
		local total_f = tonumber(counts.filtered_posts) or #posts
		if #posts < total_f then
			table.insert(out, ui.el("div", { key = "more_row", class = "sw-row" }, {
				btn("more", "Load " .. tostring(BOARD_PAGE) .. " more (" .. tostring(total_f - #posts) .. " remaining)", "more_board", "primary"),
			}))
		end
	end
	return out
end

local function render_worker(state: any): { Node }
	local view = state.view
	local out: { Node } = {}
	local members = view.members or {}
	local counts = view.counts or {}
	local has_live = (tonumber(counts.live) or 0) > 0
	local show_k = state.show_killed or (not has_live)

	-- Member selector chips
	local mchips: { Node } = {}
	for _, m in ipairs(members) do
		if show_k or m.state ~= "killed" or m.name == state.worker then
			local cls = (m.name == state.worker) and "on" or m.state
			table.insert(mchips, chip("w_" .. m.name, state_dot(m.state) .. m.name, "worker=" .. m.name, cls))
		end
	end
	if (tonumber(counts.killed) or 0) > 0 and has_live then
		table.insert(mchips, chip("wk_tog", show_k and "Hide retired" or ("+" .. tostring(counts.killed) .. " retired"), "toggle_killed", nil))
	end
	table.insert(out, ui.el("div", { key = "wchips", class = "sw-chips" }, mchips))

	local wd = view.worker_detail
	if not wd or not wd.member then
		table.insert(out, ui.el("div", { key = "wload", class = "sw-caption", text = state.loading and "Loading worker transcript..." or "Select a worker above." }))
		return out
	end

	local m = wd.member
	local action_btns: { Node } = {
		btn("w_board", "Filter board", "worker_board=" .. m.name, "sm"),
		btn("w_copy", "Copy conv ID", "copy=" .. tostring(m.conversation_id or ""), "quiet sm"),
	}
	if m.workspace_exists then
		table.insert(action_btns, btn("w_open", "Open worktree", "open_path=" .. m.workspace, "primary sm"))
	end

	local card_kids: { Node } = {
		ui.el("div", { key = "wh", class = "sw-row between wrap" }, {
			ui.el("div", { key = "wl", class = "sw-row" }, {
				ui.el("span", { key = "wn", class = "sw-heading", text = m.name }),
				pill("wst", state_dot(m.state) .. m.state, m.state),
				pill("wmod", m.model_short ~= "" and m.model_short or "default", nil),
			}),
			ui.el("div", { key = "wa", class = "sw-row" }, action_btns),
		}),
	}
	if m.task and m.task ~= "" then
		table.insert(card_kids, ui.el("div", { key = "wt", class = "sw-body", text = m.task }))
	end
	local meta_line = "role: " .. tostring(m.role) .. " · workspace: " .. tostring(m.workspace_mode) .. " · posts: " .. tostring(m.post_count) .. " · read seq: #" .. tostring(m.last_read_seq)
	table.insert(card_kids, ui.el("div", { key = "wm", class = "sw-caption mono", text = meta_line }))
	if m.workspace and m.workspace ~= "" then
		table.insert(card_kids, ui.el("div", { key = "ww", class = "sw-caption mono", text = m.workspace .. (m.workspace_exists and "" or " (cleaned up)") }))
	end
	table.insert(out, ui.el("div", { key = "wcard", class = "sw-card" }, card_kids))

	-- Live transcript tail (newest first so active work is at the top)
	local steps = wd.transcript or {}
	local step_nodes: { Node } = {}
	if #steps == 0 then
		table.insert(step_nodes, ui.el("div", { key = "st_none", class = "sw-caption", text = "No transcript steps found yet." }))
	else
		for i = #steps, 1, -1 do
			local st = steps[i]
			local st_cls = "sw-step"
			if st.type == "PLANNER_RESPONSE" then
				st_cls = st_cls .. " planner"
			elseif st.status == "ERROR" then
				st_cls = st_cls .. " err"
			end
			local sh_kids: { Node } = {
				ui.el("span", { key = "idx", class = "sw-seq", text = "step " .. tostring(st.index) }),
				pill("tp", tostring(st.type), st.type == "PLANNER_RESPONSE" and "accent" or nil),
			}
			if st.status and st.status ~= "" and st.status ~= "DONE" then
				table.insert(sh_kids, pill("ss", tostring(st.status), st.status == "ERROR" and "stopped" or "waiting"))
			end
			table.insert(sh_kids, ui.el("span", { key = "tm", class = "sw-caption", text = short_time(st.time) }))

			local skids: { Node } = {
				ui.el("div", { key = "sh", class = "sw-row wrap" }, sh_kids),
			}
			local tools = st.tools or {}
			if #tools > 0 then
				local tchips: { Node } = {}
				for ti, tlabel in ipairs(tools) do
					table.insert(tchips, pill("tl_" .. tostring(ti), tlabel, "accent"))
				end
				table.insert(skids, ui.el("div", { key = "tls", class = "sw-chips" }, tchips))
			end
			if st.text and st.text ~= "" then
				table.insert(skids, ui.el("div", { key = "tx", class = "sw-step-text", text = st.text }))
			end
			table.insert(step_nodes, ui.el("div", { key = "step_" .. tostring(st.index) .. "_" .. tostring(i), class = st_cls }, skids))
		end
	end
	table.insert(out, section("transcript", "Live transcript tail", "newest " .. tostring(#steps) .. " steps", step_nodes))

	-- Brief
	if wd.brief then
		local brief_body: { Node } = {
			ui.el("div", { key = "btog", class = "sw-row" }, {
				btn("brief_btn", state.brief_open and "Hide brief" or "Show assignment brief (#" .. tostring(wd.brief.seq) .. ")", "toggle_brief", "quiet sm"),
			}),
		}
		if state.brief_open then
			table.insert(brief_body, render_post_card(state, wd.brief, "wbrief"))
		end
		table.insert(out, section("brief", "Assignment brief", nil, brief_body))
	end

	-- Recent posts by or mentioning this worker
	local wposts = wd.recent_posts or {}
	if #wposts > 0 then
		local pnodes: { Node } = {}
		for _, p in ipairs(wposts) do
			table.insert(pnodes, render_post_card(state, p, "wp"))
		end
		table.insert(out, section("wposts", "Board posts mentioning / by " .. m.name, tostring(#wposts) .. " recent", pnodes))
	end

	return out
end

local function render_swarms(state: any): { Node }
	local view = state.view
	local swarms = (view and view.swarms) or {}
	if #swarms == 0 then
		return { ui.el("div", { key = "nosw", class = "sw-caption", text = "No Antigravity swarms found under " .. tostring(view and view.brain_dir or "~/.gemini/antigravity-cli/brain") }) }
	end

	local trs: { Node } = {}
	for _, sw in ipairs(swarms) do
		local is_cur = (sw.id == state.swarm_id)
		local st_label = (sw.working > 0) and (tostring(sw.working) .. " working") or (sw.active and (tostring(sw.waiting) .. " waiting") or "idle")
		local st_cls = (sw.working > 0) and "working" or (sw.active and "waiting" or "killed")
		table.insert(trs, ui.el("tr", {
			key = "sw_" .. sw.id,
			class = is_cur and "sw-tr click active-row" or "sw-tr click",
			actions = { click = "swarm=" .. sw.id },
		}, {
			ui.el("td", { key = "c1", class = "sw-td" }, {
				ui.el("div", { key = "t", class = "sw-title", text = sw.title }),
				ui.el("div", { key = "id", class = "sw-caption mono", text = string.sub(sw.id, 1, 8) }),
			}),
			ui.el("td", { key = "c2", class = "sw-td nowrap" }, {
				pill("st", st_label, st_cls),
			}),
			ui.el("td", { key = "c3", class = "sw-td end nowrap" }, {
				ui.el("span", { key = "mb", class = "sw-caption", text = tostring(sw.live_members) .. " live / " .. tostring(sw.killed) .. " ret" }),
			}),
			ui.el("td", { key = "c4", class = "sw-td end nowrap" }, {
				ui.el("span", { key = "ps", class = "sw-caption", text = tostring(sw.posts) }),
			}),
			ui.el("td", { key = "c5", class = "sw-td end nowrap" }, {
				ui.el("span", { key = "up", class = "sw-caption", text = short_time(sw.updated_at) }),
			}),
		}))
	end

	return {
		section("swlist", "Swarms on disk", tostring(#swarms) .. " total", {
			ui.el("table", { key = "stbl", class = "sw-table" }, {
				ui.el("thead", { key = "sh" }, {
					ui.el("tr", { key = "shr" }, {
						ui.el("th", { key = "h1", class = "sw-th", text = "Swarm" }),
						ui.el("th", { key = "h2", class = "sw-th", text = "State" }),
						ui.el("th", { key = "h3", class = "sw-th end", text = "Members" }),
						ui.el("th", { key = "h4", class = "sw-th end", text = "Posts" }),
						ui.el("th", { key = "h5", class = "sw-th end", text = "Updated" }),
					}),
				}),
				ui.el("tbody", { key = "sb" }, trs),
			}),
		}),
	}
end

local function render_main(state: any): Node
	local kids: { Node } = { render_header(state) }

	if state.error then
		table.insert(kids, ui.el("div", { key = "err", class = "sw-alert bad" }, {
			ui.el("span", { key = "t", text = state.error }),
			btn("retry", "Retry", "refresh", "sm"),
		}))
	end

	local view = state.view
	if view == nil then
		table.insert(kids, ui.el("div", { key = "init", class = "sw-caption", text = "Reading Antigravity swarms..." }))
		return ui.col(kids)
	end
	if view.empty then
		table.insert(kids, ui.el("div", { key = "empty", class = "sw-card" }, {
			ui.el("div", { key = "et", class = "sw-title", text = "No Antigravity swarms found" }),
			ui.el("div", { key = "ed", class = "sw-caption", text = "Start a /swarm session in Antigravity (ACP or CLI) and it will appear here automatically." }),
			ui.el("div", { key = "ep", class = "sw-caption mono", text = "Watching: " .. tostring(view.brain_dir or "") }),
		}))
		return ui.col(kids)
	end

	local body: { Node }
	if state.mode == "board" then
		body = render_board(state)
	elseif state.mode == "worker" then
		body = render_worker(state)
	elseif state.mode == "swarms" then
		body = render_swarms(state)
	else
		body = render_overview(state)
	end
	for _, n in ipairs(body) do
		table.insert(kids, n)
	end
	return ui.col(kids)
end

local function render_dock(state: any): Node
	local poll_label = (poll_interval(state) == POLL_LIVE_MS) and "live 2.5s" or "idle 8s"
	return ui.el("div", { key = "dock", class = "sw-row between wrap" }, {
		ui.el("span", { key = "keys", class = "sw-caption", text = "1-4 tabs · Tab cycle · r refresh · k retired · n order · q close" }),
		ui.el("span", { key = "poll", class = "sw-caption mono", text = poll_label }),
	})
end

-- ---------------------------------------------------------------------------------------------
-- Block definition. Launch args: { swarm_id?, mode? }
-- ---------------------------------------------------------------------------------------------

tern.block.define("board", {
	init = function(cx: BlockCx, args: { string }, saved: any)
		local sid = (args and args[1] and args[1] ~= "" and args[1]) or (type(saved) == "table" and saved.swarm_id) or nil
		local mode = (args and args[2] and args[2] ~= "" and args[2]) or (type(saved) == "table" and saved.mode) or "overview"
		if sid == nil then
			local ok, last = pcall(tern.kv.get, "last_swarm")
			if ok and type(last) == "string" and last ~= "" then
				sid = last
			end
		end
		local state = new_state(sid, nil)
		set_mode(state, mode)
		refresh(state, cx, true)
		poll_start(state, cx)
		return state
	end,

	title = function(state: any): string
		local view = state.view
		if view and not view.empty and view.swarm then
			local w = tonumber(view.counts and view.counts.working) or 0
			local p = tonumber(view.counts and view.counts.posts) or 0
			local t = tostring(view.swarm.title or "Swarm")
			if #t > 28 then
				t = string.sub(t, 1, 25) .. "..."
			end
			if w > 0 then
				return "Swarm · " .. t .. " (" .. tostring(w) .. "w · " .. tostring(p) .. ")"
			end
			return "Swarm · " .. t .. " (" .. tostring(p) .. ")"
		end
		return "Swarm"
	end,

	view = function(state: any, _cx: BlockCx): BlockView
		return { main = render_main(state), dock = render_dock(state) }
	end,

	event = function(state: any, ev: UiEvent, cx: BlockCx)
		if ev.ev ~= "action" then
			return
		end
		local act = tostring(ev.act or "")
		local val = tostring(ev.value or "")
		if act == "mode" and val ~= "" then
			set_mode(state, val)
			if state.mode == "worker" and state.worker == nil then
				state.worker = default_worker(state)
			end
			refresh(state, cx, false)
			return
		elseif act == "swarm" and val ~= "" then
			state.swarm_id = val
			state.worker = nil
			state.board_agent = ""
			state.board_limit = BOARD_PAGE
			state.expanded = {}
			set_mode(state, "overview")
			refresh(state, cx, false)
			return
		elseif act == "worker" and val ~= "" then
			state.worker = val
			state.brief_open = false
			set_mode(state, "worker")
			refresh(state, cx, false)
			return
		elseif act == "worker_board" and val ~= "" then
			state.board_agent = val
			state.board_limit = BOARD_PAGE
			set_mode(state, "board")
			refresh(state, cx, false)
			return
		elseif act == "filter" then
			state.board_agent = val
			state.board_limit = BOARD_PAGE
			refresh(state, cx, false)
			return
		elseif act == "toggle_order" then
			state.board_order = (state.board_order == "newest") and "oldest" or "newest"
			refresh(state, cx, false)
			return
		elseif act == "more_board" then
			state.board_limit += BOARD_PAGE
			refresh(state, cx, false)
			return
		elseif act == "toggle_post" then
			local seq = tonumber(val)
			if seq then
				state.expanded[seq] = not state.expanded[seq]
			end
		elseif act == "toggle_killed" then
			state.show_killed = not state.show_killed
		elseif act == "toggle_brief" then
			state.brief_open = not state.brief_open
		elseif act == "open_path" and val ~= "" then
			cx:open(val)
		elseif act == "copy" and val ~= "" then
			cx:copy(val)
			cx:toast("success", "Copied", val)
		elseif act == "refresh" then
			refresh(state, cx, false)
			return
		elseif act == "close" then
			state.poll_dead = true
			cx:exit(0)
			return
		end
		cx:render()
	end,

	key = function(state: any, k: Key, cx: BlockCx): boolean
		local digit = tonumber(k.name)
		if digit ~= nil and digit >= 1 and digit <= #MODES and not k.ctrl and not k.alt then
			set_mode(state, MODES[digit])
			if state.mode == "worker" and state.worker == nil then
				state.worker = default_worker(state)
			end
			refresh(state, cx, false)
			return true
		elseif k.name == "tab" then
			cycle_mode(state, k.shift and -1 or 1)
			if state.mode == "worker" and state.worker == nil then
				state.worker = default_worker(state)
			end
			refresh(state, cx, false)
			return true
		elseif k.name == "r" and not k.ctrl and not k.alt then
			refresh(state, cx, false)
			return true
		elseif k.name == "k" and not k.ctrl and not k.alt then
			state.show_killed = not state.show_killed
			return true
		elseif k.name == "n" and not k.ctrl and not k.alt and state.mode == "board" then
			state.board_order = (state.board_order == "newest") and "oldest" or "newest"
			refresh(state, cx, false)
			return true
		elseif k.name == "q" and not k.ctrl and not k.alt then
			state.poll_dead = true
			cx:exit(0)
			return false
		end
		return false
	end,

	save = function(state: any)
		return { swarm_id = state.swarm_id, mode = state.mode }
	end,
})
