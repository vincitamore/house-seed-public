-- window.luau: window-side chrome, commands, status-bar badge, and lifecycle
-- for the Antigravity Swarm Tern plugin (`agy-swarm.board`).

local KIND = "agy-swarm.board"
local READER = tern.plugin.dir .. "/reader.py"
local PYTHON = tern.getenv("AGY_SWARM_PYTHON") or ((tern.getenv("OS") == "Windows_NT") and "python" or "python3")
local MODES = { overview = true, board = true, worker = true, swarms = true }

local function run_reader(args: { string }, cb: (any, WindowCx?) -> ())
	local argv = { PYTHON, "-I", READER }
	for _, a in ipairs(args) do
		table.insert(argv, a)
	end
	local started = pcall(tern.process.run, argv, { timeout_ms = 10000 }, function(res, cx: WindowCx?)
		local ok, decoded = pcall(tern.json.decode, res.stdout or "")
		if res.status == 0 and ok and type(decoded) == "table" then
			cb(decoded, cx)
		else
			cb({ ok = false, error = string.match(res.stderr or "", "([^\r\n]+)%s*$") or ("exit " .. tostring(res.status)) }, cx)
		end
	end)
	if not started then
		cb({ ok = false, error = "could not start `" .. PYTHON .. "`" }, nil)
	end
end

local function open_or_focus(cx: WindowCx, swarm_id: string?, mode: string?, how: How?): number?
	local sid = (swarm_id and swarm_id ~= "") and swarm_id or ""
	local m = (mode and MODES[mode]) and mode or ""
	for _, p in ipairs(cx.session:panes()) do
		if p.block == KIND and not p.parked then
			cx.layout:focus(p.pane)
			if sid ~= "" then
				pcall(function()
					cx.session:event(p.pane, { ev = "action", act = "swarm", value = sid })
				end)
			end
			if m ~= "" then
				pcall(function()
					cx.session:event(p.pane, { ev = "action", act = "mode", value = m })
				end)
			end
			return p.pane
		end
	end
	return cx:new_block(KIND, { sid, m }, how or "beside")
end

-- ---------------------------------------------------------------------------------------------
-- Palette commands
-- ---------------------------------------------------------------------------------------------

tern.command({
	id = "open",
	title = "Antigravity Swarm: open pane",
	icon = "layers",
	group = "Antigravity Swarm",
	keys = { "ctrl+alt+w" },
	run = function(cx: WindowCx)
		open_or_focus(cx, nil, nil, "beside")
	end,
})

tern.command({
	id = "board",
	title = "Antigravity Swarm: open board feed",
	icon = "layers",
	group = "Antigravity Swarm",
	run = function(cx: WindowCx)
		open_or_focus(cx, nil, "board", "beside")
	end,
})

tern.command({
	id = "switch",
	title = "Antigravity Swarm: switch swarm…",
	icon = "layers",
	group = "Antigravity Swarm",
	run = function(cx: WindowCx)
		run_reader({ "list" }, function(res, tcx)
			if not tcx then
				return
			end
			if not res.ok then
				tcx:toast("error", "Could not list swarms", tostring(res.error or ""))
				return
			end
			local swarms = res.swarms or {}
			if #swarms == 0 then
				tcx:toast("info", "No Antigravity swarms found on disk")
				return
			end
			local items = {}
			for _, sw in ipairs(swarms) do
				local badge = (sw.working > 0) and (tostring(sw.working) .. " working") or (sw.active and (tostring(sw.waiting) .. " waiting") or "idle")
				table.insert(items, {
					id = sw.id,
					label = tostring(sw.title or sw.id),
					detail = badge .. " · " .. tostring(sw.posts) .. " posts · " .. string.sub(tostring(sw.id), 1, 8),
				})
			end
			tcx:pick({ title = "Swarms", items = items }):next(function(item, _err, inner)
				if item and item.id and inner then
					open_or_focus(inner, item.id, "overview", "beside")
				end
			end)
		end)
	end,
})

tern.command({
	id = "float",
	title = "Antigravity Swarm: float pane in a corner",
	icon = "pip",
	group = "Antigravity Swarm",
	run = function(cx: WindowCx)
		local pane = open_or_focus(cx, nil, nil, "beside")
		if pane then
			cx.layout:float(pane, nil, "br")
		end
	end,
})

-- ---------------------------------------------------------------------------------------------
-- agy-swarm:// links
-- ---------------------------------------------------------------------------------------------

tern.route.link(function(req: LinkRequest, cx: WindowCx): RouteDecision?
	local rest = string.match(req.url, "^agy%-swarm://(.*)$")
	if rest == nil then
		return nil
	end
	local sid, mode = string.match(rest, "^open/([^/?#]*)/?([%a]*)")
	open_or_focus(cx, sid, mode, req.mods.shift and "tab" or "beside")
	return { handled = true }
end)

-- ---------------------------------------------------------------------------------------------
-- Track open Swarm panes so host.luau stops its poll loop on close
-- ---------------------------------------------------------------------------------------------

local swarm_panes: { [number]: boolean } = {}

local function note_pane(cx: WindowCx, pane: number)
	local ok, info = pcall(function()
		return cx.session:pane(pane)
	end)
	if ok and info and info.block == KIND then
		swarm_panes[pane] = true
	end
end

tern.on("pane_created", function(ev: PaneEvent, cx: WindowCx)
	note_pane(cx, ev.pane)
end)

tern.on("pane_closed", function(ev: PaneEvent, _cx: WindowCx)
	if not swarm_panes[ev.pane] then
		return
	end
	swarm_panes[ev.pane] = nil
	local ok, v = pcall(tern.kv.get, "closed")
	local closed = (ok and type(v) == "table") and v or {}
	closed[tostring(ev.pane)] = true
	pcall(tern.kv.set, "closed", closed)
end)

-- ---------------------------------------------------------------------------------------------
-- Status bar segment (live even before the Swarm pane is opened)
-- ---------------------------------------------------------------------------------------------

local status: any = nil
local status_in_flight = false

local function apply_status(nv: any)
	if type(nv) ~= "table" then
		return
	end
	local changed = (status == nil)
		or (nv.has_swarm ~= status.has_swarm)
		or (nv.swarm_id ~= status.swarm_id)
		or (nv.working ~= status.working)
		or (nv.waiting ~= status.waiting)
		or (nv.posts ~= status.posts)
	status = nv
	if changed then
		pcall(tern.chrome.refresh)
	end
end

local function poll_status()
	-- Prefer fresh kv written by an open host pane; also run lightweight status probe
	local ok_kv, kv = pcall(tern.kv.get, "status")
	if ok_kv and type(kv) == "table" then
		apply_status(kv)
	end
	if not status_in_flight then
		status_in_flight = true
		run_reader({ "status" }, function(res)
			status_in_flight = false
			if res.ok then
				pcall(tern.kv.set, "status", res)
				apply_status(res)
			end
		end)
	end
end

tern.chrome.status(function(_pane: StatusPaneInfo): { StatusSegment }?
	if type(status) ~= "table" or not status.has_swarm then
		return nil
	end
	local w = tonumber(status.working) or 0
	local wait = tonumber(status.waiting) or 0
	local posts = tonumber(status.posts) or 0
	local text: string
	local tone: string
	if w > 0 then
		text = string.format("Swarm · %d working · %d", w, posts)
		tone = "accent"
	elseif wait > 0 then
		text = string.format("Swarm · %d waiting · %d", wait, posts)
		tone = "muted"
	else
		text = string.format("Swarm · %d", posts)
		tone = "muted"
	end
	return {
		{
			text = text,
			icon = "layers",
			tone = tone,
			command = "plugin.agy-swarm.open",
		},
	}
end)

local ticking = false
local function start_tick(cx: WindowCx?)
	if cx then
		for _, p in ipairs(cx.session:panes()) do
			if p.block == KIND then
				swarm_panes[p.pane] = true
			end
		end
	end
	if not ticking then
		ticking = true
		local function tick()
			poll_status()
			tern.timer(10000, function()
				tick()
			end)
		end
		tick()
	end
end

tern.on("window_start", function(cx: WindowCx)
	start_tick(cx)
end)

tern.timer(100, function(cx: WindowCx?)
	start_tick(cx)
end)

-- ---------------------------------------------------------------------------------------------
-- Carly integration
-- ---------------------------------------------------------------------------------------------

tern.carly.context(function(_cx: WindowCx): string?
	if type(status) ~= "table" or not status.has_swarm then
		return nil
	end
	return string.format(
		"Antigravity Swarm: %s (%d working, %d waiting, %d posts; plugins.agy_swarm.open_swarm opens the pane).",
		tostring(status.title or status.swarm_id or ""),
		tonumber(status.working) or 0,
		tonumber(status.waiting) or 0,
		tonumber(status.posts) or 0
	)
end)

tern.carly.export(
	"open_swarm",
	{
		sig = "(swarm_id: string?, mode: string?) -> number?",
		doc = "Opens or focuses the Antigravity Swarm pane (block agy-swarm.board) on a swarm and tab (overview, board, worker, swarms).",
	},
	function(swarm_id: any, mode: any, cx: WindowCx, call: ExportCall)
		local s = (type(swarm_id) == "string" and swarm_id ~= "") and swarm_id or nil
		local m = (type(mode) == "string" and mode ~= "") and mode or nil
		call:reply(open_or_focus(cx, s, m, "beside"))
	end
)
