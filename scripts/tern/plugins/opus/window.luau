-- window.luau — UI-side entry for the Opus House Tern plugin (`plugin.opus`).
-- Provides:
--   1. Native Tern status-bar chrome (`tern.chrome.status`)
--   2. Wikilink and org-path routing (`tern.route.link`, `tern.route.open`)
--   3. Palette commands & pickers for Vitrum, Iris, Quick Capture, and Tasks
--   4. Multi-agent `cx.agents` orchestration (live agent roster picker, split launcher, Concilium tab)
--   5. Carly context provider & exports (`tern.carly`)

local function resolve_opus_root(): string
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
		local link_file = (string.gsub(cfg, "\\", "/")) .. "/plugins/opus.path"
		if tern.fs.exists(link_file) then
			local ok_r, raw = pcall(tern.fs.read, link_file, 4096)
			if ok_r and raw then
				local p = (string.gsub((string.gsub(raw, "[\r\n]+$", "")), "\\", "/"))
				local root = string.match(p, "^(.+)/scripts/tern/plugins/opus/?$")
				if root and root ~= "" and tern.fs.exists(root .. "/CLAUDE.md") then
					return root
				end
			end
		end
	end
	return up
end

local OPUS_ROOT = resolve_opus_root()
local SNAPSHOT_SCRIPT = OPUS_ROOT .. "/scripts/tern/vitrum-snapshot.mjs"

local refresh_in_flight = false
local last_refresh_ms = 0
local cached_status_bar: any = tern.kv.get("status_bar")

local function refresh_house_snapshot(force: boolean?)
	local now = tern.now()
	if refresh_in_flight then
		return
	end
	if not force and last_refresh_ms > 0 and (now - last_refresh_ms) < 45000 then
		return
	end
	refresh_in_flight = true
	last_refresh_ms = now
	tern.process.run({ "node", SNAPSHOT_SCRIPT, "--status-only" }, { cwd = OPUS_ROOT, timeout_ms = 15000 }, function(res)
		refresh_in_flight = false
		if res.status == 0 and res.stdout and #res.stdout > 0 then
			local ok, decoded = pcall(tern.json.decode, res.stdout)
			if ok and type(decoded) == "table" and decoded.ok and type(decoded.statusBar) == "table" then
				cached_status_bar = decoded.statusBar
				tern.kv.set("status_bar", decoded.statusBar)
				pcall(tern.chrome.refresh)
			end
		end
	end)
end

local function open_or_focus_vitrum(cx: WindowCx, tab_name: string?, how: How?): number?
	local target = tab_name
	if not target or target == "" or target == "overview" then
		target = "dashboard"
	end
	tern.kv.set("vitrum_target_tab", target)
	-- Check if an `opus.vitrum` block is already open in this window
	for _, p in ipairs(cx.session:panes()) do
		if (p.block == "opus.vitrum" or p.block == "vitrum") and not p.parked then
			cx.layout:focus(p.pane)
			pcall(function()
				cx.session:event(p.pane, {
					ev = "action",
					id = "main.hdr.nav." .. target,
					act = "tab",
					value = target,
				})
			end)
			return p.pane
		end
	end
	return cx:new_block("opus.vitrum", { target }, how or "beside")
end

-- ============================================================================
-- 1. Window Chrome (`tern.chrome.status`) — <0.1ms synchronous KV read
-- ============================================================================

tern.chrome.status(function(_pane: StatusPaneInfo): { StatusSegment }?
	local sb = cached_status_bar
	if type(sb) ~= "table" then
		return {
			{
				text = "Opus",
				icon = "compass",
				tone = "muted",
				command = "plugin.opus.open_vitrum",
			},
		}
	end
	local segments: { StatusSegment } = {}

	local active = tonumber(sb.activeTasks) or 0
	local blocked = tonumber(sb.blockedTasks) or 0
	local review = tonumber(sb.reviewTasks) or 0
	local tasks_label = tostring(active) .. " active"
	if blocked > 0 then
		tasks_label = tasks_label .. " · " .. tostring(blocked) .. " blk"
	end
	if review > 0 then
		tasks_label = tasks_label .. " · " .. tostring(review) .. " rev"
	end
	table.insert(segments, {
		text = tasks_label,
		icon = "compass",
		tone = blocked > 0 and "warn" or nil,
		command = "plugin.opus.open_vitrum_tasks",
	})

	local inbox_tot = tonumber(sb.inboxTotal) or 0
	table.insert(segments, {
		text = "Inbox " .. tostring(inbox_tot),
		icon = "inbox",
		tone = "muted",
		command = "plugin.opus.open_vitrum_inbox",
	})

	local kb_tot = tonumber(sb.kbTotal) or 0
	local vinc_tot = tonumber(sb.vinculumEdges) or 0
	if kb_tot > 0 then
		table.insert(segments, {
			text = string.format("KB %d · ⬡%d", kb_tot, vinc_tot),
			icon = "compass",
			tone = "muted",
			command = "plugin.opus.open_vitrum_graph",
		})
	end

	local m_prop = tonumber(sb.mercuryProposals) or 0
	local m_dream = tonumber(sb.mercuryDreams) or 0
	if m_prop > 0 or m_dream > 0 then
		table.insert(segments, {
			text = string.format("Merc %dp/%dd", m_prop, m_dream),
			icon = "sparkles",
			tone = "warn",
			command = "plugin.opus.open_vitrum_mercury",
		})
	end

	local peers_n = tonumber(sb.peersCount) or 0
	table.insert(segments, {
		text = tostring(peers_n) .. " peers",
		icon = "users",
		tone = "muted",
		command = "plugin.opus.agent_roster",
	})
	return segments
end)

-- ============================================================================
-- 2. Wikilink & Org Path Routing (`tern.route.link`, `tern.route.open`)
-- ============================================================================

local ORG_PREFIXES = {
	"tasks/",
	"knowledge/",
	"inbox/",
	"context/",
	"forge/",
	"reminders/",
	"residents/",
	"instruments/",
	"projects/",
	"scripts/",
	".claude/",
}

local function resolve_org_candidate(raw_target: string): string?
	local clean = string.gsub(raw_target, "\\", "/")
	clean = string.gsub(clean, "^%[%[", "")
	clean = string.gsub(clean, "%]%]$", "")
	clean = string.gsub(clean, "|.*$", "")
	clean = string.gsub(clean, "#.*$", "")

	for _, prefix in ipairs(ORG_PREFIXES) do
		if string.sub(clean, 1, #prefix) == prefix then
			local full = OPUS_ROOT .. "/" .. clean
			if tern.fs.exists(full) then
				return full
			elseif tern.fs.exists(full .. ".md") then
				return full .. ".md"
			end
		end
	end
	return nil
end

tern.route.link(function(req: LinkRequest, _cx: WindowCx): RouteDecision?
	local resolved = resolve_org_candidate(req.url)
	if resolved then
		return {
			path = resolved,
			how = req.mods.shift and "tab" or "beside",
		}
	end
	return nil
end)

-- ============================================================================
-- 3. Palette Commands & Keybinds (Vitrum + Iris + Tasks + Inbox + Agents)
-- ============================================================================

tern.command({
	id = "open_vitrum",
	title = "Opus: Open Vitrum & Iris Dashboard",
	icon = "compass",
	group = "Opus House",
	keys = { "ctrl+alt+v" },
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "dashboard", "beside")
	end,
})

tern.command({
	id = "open_vitrum_tasks",
	title = "Opus: Open Vitrum Tasks",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "tasks", "beside")
	end,
})

tern.command({
	id = "open_vitrum_inbox",
	title = "Opus: Open Vitrum Inbox Queue",
	icon = "inbox",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "inbox", "beside")
	end,
})

tern.command({
	id = "open_vitrum_knowledge",
	title = "Opus: Open Vitrum Knowledge Base",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "knowledge", "beside")
	end,
})

tern.command({
	id = "open_vitrum_graph",
	title = "Opus: Open Vitrum Knowledge Graph & Vinculum",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "graph", "beside")
	end,
})

tern.command({
	id = "open_vitrum_forge",
	title = "Opus: Open Vitrum Forge & Dream Queue",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "forge", "beside")
	end,
})

tern.command({
	id = "search_knowledge",
	title = "Opus: Search & Open Knowledge Article...",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		local snap = tern.kv.get("vitrum_snapshot")
		local items = (type(snap) == "table" and snap.knowledge and snap.knowledge.items) or {}
		if #items == 0 then
			cx:toast("info", "Snapshot not loaded yet; refreshing now...")
			refresh_house_snapshot(true)
			return
		end
		local pick_items: { PickItem } = {}
		for _, k in ipairs(items) do
			local sub = (k.subfolder and k.subfolder ~= "") and (k.domain .. "/" .. k.subfolder) or tostring(k.domain or "")
			table.insert(pick_items, {
				label = tostring(k.title or k.slug),
				detail = string.format("%s · ←%d ⬡%d", sub, k.backlinkCount or 0, k.semanticCount or 0),
				group = tostring(k.domain or "knowledge"),
				icon = "file",
				kb_path = OPUS_ROOT .. "/" .. tostring(k.path),
			})
		end
		cx:pick({
			items = pick_items,
			placeholder = "Search knowledge articles by title, domain, or subfolder...",
			icon = "compass",
			action = "open article",
		}):next(function(chosen, _err, inner_cx)
			if chosen and chosen.kb_path and inner_cx then
				inner_cx:open(chosen.kb_path, "beside")
			end
		end)
	end,
})

tern.command({
	id = "open_vitrum_iris",
	title = "Opus: Open Iris Session Telemetry",
	icon = "eye",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "iris", "beside")
	end,
})

tern.command({
	id = "open_vitrum_mercury",
	title = "Opus: Open Vitrum Mercury & Reminders",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		open_or_focus_vitrum(cx, "mercury", "beside")
	end,
})

tern.command({
	id = "float_vitrum",
	title = "Opus: Float Vitrum & Iris as Corner PiP",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		local p = open_or_focus_vitrum(cx, "overview", "beside")
		if p then
			cx.layout:float(p, nil, "tr")
		end
	end,
})

tern.command({
	id = "refresh_status",
	title = "Opus: Refresh House Snapshot",
	icon = "redo",
	group = "Opus House",
	run = function(cx: WindowCx)
		refresh_house_snapshot(true)
		cx:toast("info", "Refreshing Opus House & Iris snapshot...")
	end,
})

tern.command({
	id = "open_task",
	title = "Opus: Pick & Open Task...",
	icon = "compass",
	group = "Opus House",
	run = function(cx: WindowCx)
		local snap = tern.kv.get("vitrum_snapshot")
		local items = (type(snap) == "table" and snap.tasks and snap.tasks.items) or {}
		if #items == 0 then
			cx:toast("info", "Snapshot not loaded yet; refreshing now...")
			refresh_house_snapshot(true)
			return
		end
		local pick_items: { PickItem } = {}
		for _, t in ipairs(items) do
			table.insert(pick_items, {
				label = tostring(t.title or t.slug),
				detail = tostring(t.slug) .. " [" .. tostring(t.status) .. "]",
				group = tostring(t.status or "active"),
				icon = "file",
				task_path = OPUS_ROOT .. "/" .. tostring(t.path),
			})
		end
		cx:pick({
			items = pick_items,
			placeholder = "Filter active, blocked, review, and backlog tasks...",
			icon = "compass",
			action = "open task",
		}):next(function(chosen, _err, inner_cx)
			if chosen and chosen.task_path and inner_cx then
				inner_cx:open(chosen.task_path, "beside")
			end
		end)
	end,
})

tern.command({
	id = "quick_capture",
	title = "Opus: Quick Inbox Capture...",
	icon = "inbox",
	group = "Opus House",
	run = function(cx: WindowCx)
		cx:prompt({
			placeholder = "Capture thought or note into inbox/captures/...",
			icon = "inbox",
			action = "capture",
		}):next(function(text, _err, inner_cx)
			if not text or text == "" or not inner_cx then
				return
			end
			tern.process.run(
				{ "regula", "inbox", "capture", "--content", text, "--source", "capture", "--json" },
				{ cwd = OPUS_ROOT, timeout_ms = 10000 },
				function(res, done_cx)
					refresh_house_snapshot(true)
					if done_cx then
						if res.status == 0 then
							done_cx:toast("success", "Captured to Opus inbox", text)
						else
							done_cx:toast("error", "Capture failed", res.stderr or res.stdout)
						end
					end
				end
			)
		end)
	end,
})

-- ============================================================================
-- 4. Multi-Agent Orchestration (`cx.agents` + `cx.layout`) — Phase 4
-- ============================================================================

tern.command({
	id = "agent_roster",
	title = "Opus: Inspect Live OMP Agents...",
	icon = "users",
	group = "Opus House",
	run = function(cx: WindowCx)
		local agents = cx.agents:list()
		if #agents == 0 then
			cx:toast("info", "No active OMP agent blocks found in this window.")
			return
		end
		local items: { PickItem } = {}
		for _, a in ipairs(agents) do
			local model_str = (type(a.model) == "string" and a.model ~= "") and a.model or "omp"
			local state_str = tostring(a.state or "idle")
			local preview = (type(a.last_message) == "string" and #a.last_message > 0)
				and string.sub(string.gsub(a.last_message, "\n", " "), 1, 72)
				or tostring(a.cwd or "")
			table.insert(items, {
				label = string.format("#%d · %s [%s]", a.pane, model_str, state_str),
				detail = preview,
				group = state_str,
				icon = state_str == "working" and "sparkles" or "users",
				target_pane = a.pane,
			})
		end
		cx:pick({
			items = items,
			placeholder = "Select an OMP agent pane to focus...",
			icon = "users",
			action = "focus agent",
		}):next(function(chosen, _err, inner_cx)
			if chosen and chosen.target_pane and inner_cx then
				inner_cx.layout:focus(chosen.target_pane)
			end
		end)
	end,
})

tern.command({
	id = "spawn_agent_split",
	title = "Opus: Spawn OMP Agent in Split...",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		cx:prompt({
			placeholder = "Task prompt for new OMP agent split...",
			icon = "sparkles",
			action = "spawn agent",
		}):next(function(prompt_text, _err, inner_cx)
			if not prompt_text or prompt_text == "" or not inner_cx then
				return
			end
			local ok, pane_or_err = pcall(function()
				return inner_cx.agents:start({
					prompt = prompt_text,
					cwd = OPUS_ROOT,
					how = "split",
				})
			end)
			if ok and pane_or_err then
				inner_cx:toast("success", "Spawned OMP agent in pane #" .. tostring(pane_or_err))
			else
				inner_cx:toast("error", "Failed to spawn OMP agent", tostring(pane_or_err))
			end
		end)
	end,
})

tern.command({
	id = "spawn_concilium_tab",
	title = "Opus: Open Concilium Workspace Tab (OMP + Vitrum)",
	icon = "users",
	group = "Opus House",
	run = function(cx: WindowCx)
		local tab_id, err = cx.layout:tab({
			name = "Concilium",
			cwd = OPUS_ROOT,
			split = "right",
			ratio = 0.62,
			[1] = {
				cwd = OPUS_ROOT,
				launch = {
					cwd = OPUS_ROOT,
					command = "omp",
				},
			},
			[2] = {
				cwd = OPUS_ROOT,
				launch = {
					cwd = OPUS_ROOT,
					block = "opus.vitrum",
					args = { "overview" },
				},
			},
		})
		if tab_id then
			cx.layout:color_tab(tab_id, "purple")
			cx:toast("success", "Opened Concilium workspace tab")
		else
			cx:toast("error", "Failed to open Concilium tab", tostring(err))
		end
	end,
})

local function launch_resident_tab(cx: WindowCx, slug: string, room_alias: string, model: string?, role: string?): (number?, any)
	local norm_slug = (slug == "cube") and "slopcannon-dev" or slug
	local norm_room = (room_alias == "cube") and "slopcannon-dev" or room_alias
	local has_model = type(model) == "string" and model ~= ""
	local has_role = type(role) == "string" and role ~= ""
	local cmd: string
	local tab_label: string
	if norm_slug == "slopcannon-dev" or tern.fs.exists(OPUS_ROOT .. "/residents/" .. norm_slug .. "/residents.json") then
		local r = has_role and tostring(role) or "orchestrator"
		local pos = norm_slug .. "." .. r
		cmd = string.format('node "%s/projects/agora/bin/agora.mjs" resident start %s --host none', OPUS_ROOT, pos)
		if has_model and r ~= "messenger" then
			cmd = cmd .. string.format(' --model "%s"', tostring(model))
		end
		tab_label = pos .. (has_model and (" · " .. tostring(model)) or "")
	else
		local launcher = OPUS_ROOT .. "/residents/" .. norm_slug .. "/launch.ps1"
		cmd = string.format('pwsh -NoLogo -File "%s"', launcher)
		if has_role then
			cmd = cmd .. string.format(' -Role "%s"', tostring(role))
		end
		if has_model then
			cmd = cmd .. string.format(' -Model "%s"', tostring(model))
		end
		tab_label = "Resident: " .. norm_slug
	end
	local tab_id, err = cx.layout:tab({
		name = tab_label,
		cwd = OPUS_ROOT,
		split = "right",
		ratio = 0.62,
		[1] = {
			cwd = OPUS_ROOT,
			launch = {
				cwd = OPUS_ROOT,
				command = cmd,
			},
		},
		[2] = {
			cwd = OPUS_ROOT,
			launch = {
				cwd = OPUS_ROOT,
				block = "agora.room",
				args = { norm_room, "room" },
			},
		},
	})
	if tab_id then
		cx.layout:color_tab(tab_id, role == "messenger" and "green" or "teal")
	end
	return tab_id, err
end

-- Standing roster for `slopcannon-dev` (messenger in code, orchestrator/Opus, coding/Sonnet, review/Argon).
local SLOPCANNON_RESIDENT_ITEMS: { PickItem } = {
	{ label = "orchestrator/Opus", detail = "standing task queue & bar-applying assignment · slopcannon-dev", group = "standing", icon = "sparkles", role = "orchestrator", model = "opus" },
	{ label = "coding/Sonnet", detail = "standing maker & triage · worktree per unit · slopcannon-dev", group = "standing", icon = "sparkles", role = "coding", model = "sonnet" },
	{ label = "review/Argon", detail = "standing cross-lineage reviewer (gemini) · slopcannon-dev", group = "standing", icon = "sparkles", role = "review", model = "argon" },
	{ label = "messenger/Code", detail = "supervision in code: clocks, notices, routing on slopcannon-dev", group = "standing", icon = "compass", role = "messenger", model = "" },
	{ label = "coding/Opus", detail = "maker on Opus · slopcannon-dev", group = "variants", icon = "sparkles", role = "coding", model = "opus" },
	{ label = "orchestrator/Sonnet", detail = "orchestrator on Sonnet · slopcannon-dev", group = "variants", icon = "sparkles", role = "orchestrator", model = "sonnet" },
}

tern.command({
	id = "spawn_cube_resident_tab",
	title = "Opus: Launch slopcannon-dev Resident (Role + Model)...",
	icon = "sparkles",
	group = "Opus House",
	keys = { "ctrl+alt+r" },
	run = function(cx: WindowCx)
		cx:pick({
			items = SLOPCANNON_RESIDENT_ITEMS,
			placeholder = "slopcannon-dev resident: select role and model...",
			icon = "sparkles",
			action = "launch slopcannon-dev resident",
		}):next(function(chosen, _err, inner_cx)
			if not chosen or not inner_cx then
				return
			end
			local tab_id, err = launch_resident_tab(inner_cx, "slopcannon-dev", "slopcannon-dev", tostring(chosen.model or ""), tostring(chosen.role))
			if tab_id then
				inner_cx:toast("success", "Opened " .. tostring(chosen.label))
			else
				inner_cx:toast("error", "Failed to open slopcannon-dev resident tab", tostring(err))
			end
		end)
	end,
})

tern.command({
	id = "spawn_resident_picker",
	title = "Opus: Launch House Resident Tab (OMP + Agora)...",
	icon = "users",
	group = "Opus House",
	run = function(cx: WindowCx)
		local res_items: { PickItem } = {
			{ label = "slopcannon-dev · native (orchestrator/Opus)", detail = "SLOPCANNON development room resident (slopcannon-dev)", group = "primary", icon = "sparkles", slug = "slopcannon-dev", room = "slopcannon-dev", role = "orchestrator", model = "opus" },
			{ label = "advisor · all rooms (--wake mine)", detail = "Second-opinion counsel & design arbitration", group = "house", icon = "compass", slug = "advisor", room = "house" },
		}
		cx:pick({
			items = res_items,
			placeholder = "Select a standing resident to launch in a Tern OMP + Agora split tab...",
			icon = "users",
			action = "launch resident tab",
		}):next(function(chosen, _err, inner_cx)
			if chosen and chosen.slug and inner_cx then
				local tab_id, err = launch_resident_tab(inner_cx, tostring(chosen.slug), tostring(chosen.room or "house"), chosen.model and tostring(chosen.model) or nil, chosen.role and tostring(chosen.role) or nil)
				if tab_id then
					inner_cx:toast("success", "Opened Resident: " .. tostring(chosen.slug) .. " workspace tab")
				else
					inner_cx:toast("error", "Failed to launch resident tab", tostring(err))
				end
			end
		end)
	end,
})

tern.command({
	id = "open_hermes_split",
	title = "Opus: Open Hermes Agent (ACP-TSP) in Split",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		local target = cx.session:focused()
		local pane_id: number?
		if target then
			pane_id = cx.layout:split(target, "right", {
				cwd = OPUS_ROOT,
				command = "tern acp hermes",
			})
		else
			pane_id = cx.layout:new_tab({
				cwd = OPUS_ROOT,
				command = "tern acp hermes",
			})
		end
		if pane_id then
			cx:toast("success", "Opened Hermes (ACP-TSP) in pane #" .. tostring(pane_id))
		else
			cx:toast("error", "Failed to open Hermes ACP-TSP pane")
		end
	end,
})

tern.command({
	id = "spawn_hermes_split",
	title = "Opus: Spawn Hermes Agent (ACP-TSP) in Split...",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		cx:prompt({
			placeholder = "Task prompt for Hermes (ACP-TSP) split...",
			icon = "sparkles",
			action = "spawn hermes",
		}):next(function(prompt_text, _err, inner_cx)
			if not prompt_text or prompt_text == "" or not inner_cx then
				return
			end
			local ok, pane_or_err = pcall(function()
				return inner_cx.agents:start({
					prompt = prompt_text,
					cwd = OPUS_ROOT,
					command = "tern acp hermes",
					how = "split",
				})
			end)
			if ok and pane_or_err then
				inner_cx:toast("success", "Spawned Hermes (ACP-TSP) in pane #" .. tostring(pane_or_err))
			else
				inner_cx:toast("error", "Failed to spawn Hermes agent", tostring(pane_or_err))
			end
		end)
	end,
})

tern.command({
	id = "spawn_amore_split",
	title = "Opus: Spawn Amore Build Agent in Split...",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		cx:prompt({
			placeholder = "Task prompt for Amore Build split...",
			icon = "sparkles",
			action = "spawn amore",
		}):next(function(prompt_text, _err, inner_cx)
			if not prompt_text or prompt_text == "" or not inner_cx then
				return
			end
			local ok, pane_or_err = pcall(function()
				return inner_cx.agents:start({
					prompt = prompt_text,
					cwd = OPUS_ROOT,
					command = "tern acp amore-build",
					how = "split",
				})
			end)
			if ok and pane_or_err then
				inner_cx:toast("success", "Spawned Amore Build agent in pane #" .. tostring(pane_or_err))
			else
				inner_cx:toast("error", "Failed to spawn Amore Build agent", tostring(pane_or_err))
			end
		end)
	end,
})

tern.command({
	id = "open_antigravity_split",
	title = "Opus: Open Antigravity Agent (ACP-TSP) in Split",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		local target = cx.session:focused()
		local pane_id: number?
		if target then
			pane_id = cx.layout:split(target, "right", {
				cwd = OPUS_ROOT,
				command = "tern acp antigravity",
			})
		else
			pane_id = cx.layout:new_tab({
				cwd = OPUS_ROOT,
				command = "tern acp antigravity",
			})
		end
		if pane_id then
			cx:toast("success", "Opened Antigravity (ACP-TSP) in pane #" .. tostring(pane_id))
		else
			cx:toast("error", "Failed to open Antigravity ACP-TSP pane")
		end
	end,
})

tern.command({
	id = "spawn_antigravity_split",
	title = "Opus: Spawn Antigravity Agent (ACP-TSP) in Split...",
	icon = "sparkles",
	group = "Opus House",
	run = function(cx: WindowCx)
		cx:prompt({
			placeholder = "Task prompt for Antigravity (ACP-TSP) split...",
			icon = "sparkles",
			action = "spawn antigravity",
		}):next(function(prompt_text, _err, inner_cx)
			if not prompt_text or prompt_text == "" or not inner_cx then
				return
			end
			local ok, pane_or_err = pcall(function()
				return inner_cx.agents:start({
					prompt = prompt_text,
					cwd = OPUS_ROOT,
					command = "tern acp antigravity",
					how = "split",
				})
			end)
			if ok and pane_or_err then
				inner_cx:toast("success", "Spawned Antigravity (ACP-TSP) in pane #" .. tostring(pane_or_err))
			else
				inner_cx:toast("error", "Failed to spawn Antigravity agent", tostring(pane_or_err))
			end
		end)
	end,
})

tern.command({
	id = "harvest_agent_transcript",
	title = "Opus: Copy OMP Agent Transcript to Clipboard...",
	icon = "clipboard",
	group = "Opus House",
	run = function(cx: WindowCx)
		local agents = cx.agents:list()
		if #agents == 0 then
			cx:toast("info", "No active OMP agent blocks found in this window.")
			return
		end
		local items: { PickItem } = {}
		for _, a in ipairs(agents) do
			local model_str = (type(a.model) == "string" and a.model ~= "") and a.model or "omp"
			local state_str = tostring(a.state or "idle")
			table.insert(items, {
				label = string.format("#%d · %s [%s]", a.pane, model_str, state_str),
				detail = tostring(a.cwd or ""),
				group = state_str,
				icon = "clipboard",
				target_pane = a.pane,
			})
		end
		cx:pick({
			items = items,
			placeholder = "Select an OMP agent pane to harvest transcript...",
			icon = "clipboard",
			action = "copy transcript",
		}):next(function(chosen, _err, inner_cx)
			if not chosen or not chosen.target_pane or not inner_cx then
				return
			end
			local ok, msgs = pcall(function()
				return inner_cx.agents:transcript(chosen.target_pane, { last = 50 })
			end)
			if not ok or type(msgs) ~= "table" or #msgs == 0 then
				inner_cx:toast("info", "No TSP chat transcript available for pane #" .. tostring(chosen.target_pane))
				return
			end
			local parts = {}
			for _, m in ipairs(msgs) do
				table.insert(parts, "### " .. tostring(m.role or "message") .. "\n\n" .. tostring(m.text or ""))
			end
			local out = table.concat(parts, "\n\n---\n\n")
			inner_cx:copy(out)
			inner_cx:toast("success", "Copied " .. tostring(#msgs) .. " messages from pane #" .. tostring(chosen.target_pane))
		end)
	end,
})

-- ============================================================================
-- 5. Carly Context & Exports (`tern.carly`)
-- ============================================================================

tern.carly.context(function(cx: WindowCx): string?
	local sb = cached_status_bar or tern.kv.get("status_bar")
	local agents = cx.agents:list()
	local working = 0
	for _, a in ipairs(agents) do
		if a.state == "working" then
			working = working + 1
		end
	end
	if type(sb) ~= "table" then
		return string.format("Opus House (%s): %d OMP agent panes (%d working).", OPUS_ROOT, #agents, working)
	end
	return string.format(
		"Opus House (%s): Tasks %d active / %d blocked / %d review; Inbox %d open; Mercury %d proposals / %d dreams; Peers %d; Tern OMP panes %d (%d working).",
		OPUS_ROOT,
		tonumber(sb.activeTasks) or 0,
		tonumber(sb.blockedTasks) or 0,
		tonumber(sb.reviewTasks) or 0,
		tonumber(sb.inboxTotal) or 0,
		tonumber(sb.mercuryProposals) or 0,
		tonumber(sb.mercuryDreams) or 0,
		tonumber(sb.peersCount) or 0,
		#agents,
		working
	)
end)

tern.carly.export(
	"house_status",
	{
		sig = "() -> { [string]: any }",
		doc = "Returns the current Opus House status snapshot (tasks, inbox, reminders, mercury, peers, iris).",
	},
	function(cx: WindowCx, call: ExportCall)
		local sb = cached_status_bar or tern.kv.get("status_bar")
		local agents = cx.agents:list()
		call:reply({
			status = sb,
			omp_agents = agents,
		})
	end
)

tern.carly.export(
	"open_vitrum",
	{
		sig = "(tab: string?) -> number?",
		doc = "Opens or focuses the native Vitrum & Iris TSP block on the given tab (overview, tasks, inbox, iris, mercury).",
	},
	function(tab: any, cx: WindowCx, call: ExportCall)
		local target = (type(tab) == "string" and tab ~= "") and tab or "overview"
		local pane_id = open_or_focus_vitrum(cx, target, "beside")
		call:reply(pane_id)
	end
)

tern.carly.export(
	"dispatch_agent",
	{
		sig = "(prompt: string, how: string?) -> number",
		doc = "Spawns an OMP agent pane in the Opus house with the given prompt (how: split | tab | replace_if_alone).",
	},
	function(prompt: any, how: any, cx: WindowCx, call: ExportCall)
		if type(prompt) ~= "string" or prompt == "" then
			call:fail("prompt must be a non-empty string")
			return
		end
		local placement = (how == "tab" or how == "replace_if_alone") and how or "split"
		local ok, res = pcall(function()
			return cx.agents:start({
				prompt = prompt,
				cwd = OPUS_ROOT,
				how = placement,
			})
		end)
		if ok and res then
			call:reply(res)
		else
			call:fail(tostring(res))
		end
	end
)

tern.carly.export(
	"launch_resident",
	{
		sig = "(slug: string?, room: string?, model: string?, role: string?) -> number",
		doc = "Opens a Tern split tab running the named OMP resident (default 'slopcannon-dev') beside its Agora room block; model is haiku|sonnet|opus|argon or a provider id, role is the resident's role (messenger|orchestrator|coding|review).",
	},
	function(slug: any, room: any, model: any, role: any, cx: WindowCx, call: ExportCall)
		local s = (type(slug) == "string" and slug ~= "") and slug or "slopcannon-dev"
		local r = (type(room) == "string" and room ~= "") and room or ((s == "slopcannon-dev" or s == "cube") and "slopcannon-dev" or "house")
		local m = (type(model) == "string" and model ~= "") and model or nil
		local rl = (type(role) == "string" and role ~= "") and role or nil
		local tab_id, err = launch_resident_tab(cx, s, r, m, rl)
		if tab_id then
			call:reply(tab_id)
		else
			call:fail(tostring(err))
		end
	end
)

tern.carly.export(
	"harvest_transcript",
	{
		sig = "(pane: number, last: number?) -> { [number]: any }",
		doc = "Reads the structured TSP chat transcript from an OMP agent pane.",
	},
	function(pane: any, last: any, cx: WindowCx, call: ExportCall)
		local pane_id = tonumber(pane)
		if not pane_id then
			call:fail("pane must be a numeric pane id")
			return
		end
		local n = tonumber(last) or 25
		local ok, msgs = pcall(function()
			return cx.agents:transcript(pane_id, { last = n })
		end)
		if ok and type(msgs) == "table" then
			call:reply(msgs)
		else
			call:fail(tostring(msgs))
		end
	end
)

-- ============================================================================
-- 6. Lifecycle Hooks (refresh status bar on window_start, command_finished, agent_finished)
-- ============================================================================

local bootstrapped = false

local function bootstrap_window(cx: WindowCx?)
	if not cx or bootstrapped then
		return
	end
	bootstrapped = true
	pcall(function()
		if cx.settings:get("status_bar") == false then
			cx.settings:set("status_bar", true)
		end
	end)
	refresh_house_snapshot(true)

	-- Immediately re-render any already-open `opus.vitrum` panes in this window on plugin reload
	pcall(function()
		for _, p in ipairs(cx.session:panes()) do
			if (p.block == "opus.vitrum" or p.block == "vitrum") and not p.parked then
				cx.session:event(p.pane, {
					ev = "action",
					act = "mut",
					value = "refresh",
				})
			end
		end
	end)

	if tern.kv.get("run_vitrum_smoke") == true then
		tern.kv.set("run_vitrum_smoke", nil)
		local ok, pane_id = pcall(function()
			return cx:new_block("opus.vitrum", { "dashboard" }, "tab", { focus = false })
		end)
		if ok and pane_id then
			tern.timer(600, function(t_cx: WindowCx?)
				if not t_cx then
					return
				end
				local _, dash_read = pcall(function()
					return t_cx.session:read(pane_id, { as = "text", max_chars = 600 })
				end)
				local _, surf_tree = pcall(function()
					return t_cx.session:surface(pane_id, { depth = 4, nodes = 40 })
				end)
				-- 1. Click the Tasks nav tab button
				pcall(function()
					t_cx.session:event(pane_id, {
						ev = "action",
						id = "main.hdr.nav.tasks",
						act = "tab",
						value = "tasks",
					})
				end)
				tern.timer(250, function(t_cx2: WindowCx?)
					if not t_cx2 then
						return
					end
					local _, tasks_read = pcall(function()
						return t_cx2.session:read(pane_id, { as = "text", max_chars = 600 })
					end)
					-- 2. Click the "blocked" filter pill
					pcall(function()
						t_cx2.session:event(pane_id, {
							ev = "action",
							id = "main.sub.pills.p2_tfilter=blocked",
							act = "tfilter",
							value = "blocked",
						})
					end)
					-- 3. Click row 2 in the interactive table
					pcall(function()
						t_cx2.session:event(pane_id, {
							ev = "action",
							act = "row",
							value = "2",
						})
					end)
					tern.timer(250, function(t_cx3: WindowCx?)
						if not t_cx3 then
							return
						end
						local _, blocked_row2_read = pcall(function()
							return t_cx3.session:read(pane_id, { as = "text", max_chars = 900 })
						end)
						tern.kv.set("vitrum_smoke_result", {
							ok = true,
							pane = pane_id,
							dash_read = dash_read,
							tasks_read = tasks_read,
							blocked_row2_read = blocked_row2_read,
							surface = surf_tree,
						})
						pcall(function()
							t_cx3.layout:close(pane_id)
						end)
					end)
				end)
			end)
		else
			tern.kv.set("vitrum_smoke_result", { ok = false, error = tostring(pane_id) })
		end
	end

	local function schedule_tick()
		tern.timer(60000, function(_timer_cx: WindowCx?)
			refresh_house_snapshot(false)
			schedule_tick()
		end)
	end
	schedule_tick()
end

tern.on("window_start", function(cx: WindowCx)
	bootstrap_window(cx)
end)

tern.timer(50, function(cx: WindowCx?)
	bootstrap_window(cx)
end)

tern.on("command_finished", function(ev: CommandFinishedEvent, _cx: WindowCx)
	if string.find(ev.line or "", "regula", 1, true) or string.find(ev.line or "", "git commit", 1, true) then
		refresh_house_snapshot(true)
	end
end)

tern.on("agent_finished", function(_ev: AgentFinishedEvent, _cx: WindowCx)
	refresh_house_snapshot(false)
end)
