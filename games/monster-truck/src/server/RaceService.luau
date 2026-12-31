-- Corrida: espera na largada, robôs completam o grid, voltas por checkpoints e prêmios.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage.Shared.Config)
local Course = require(ReplicatedStorage.Shared.Course)
local Profile = require(script.Parent.Profile)
local TruckService = require(script.Parent.TruckService)
local Notify = ReplicatedStorage.Remotes.Notify

type Entrant = {
	player: Player?, truck: Model, name: string, checkpoint: number, lap: number,
	progress: number, finish: number?, gone: boolean?, movedAt: number, lastPosition: Vector3,
}

local RaceService = {}
local phase = "idle"
local queue: { Player } = {}
local entrants: { Entrant } = {}
local RACE = Config.Race

local function clear(player: Player)
	for _, name in { "Activity", "Lap", "Position", "Racers", "EndsAt", "Target", "Score" } do
		player:SetAttribute(name, nil)
	end
end
RaceService.clear = clear

local function entrantOf(player: Player): Entrant?
	for _, e in entrants do
		if e.player == player and not e.gone and not e.finish then
			return e
		end
	end
	return nil
end

function RaceService.leave(player: Player)
	local index = table.find(queue, player)
	if index then
		table.remove(queue, index)
	end
	local e = entrantOf(player)
	if e then
		e.gone = true
		e.truck:SetAttribute("Locked", nil)
	end
	clear(player)
end

-- Último checkpoint vencido, para reposicionar quem capotou.
function RaceService.resetPose(player: Player): CFrame?
	local e = entrantOf(player)
	if not e then
		return nil
	end
	local last = (e.checkpoint - 2) % #Course.points + 1
	return Course.pose(Course.checkpointDistance[last] + 4, 0, 7)
end

local function living(): number
	local count = 0
	for _, e in entrants do
		if e.player and not e.gone and not e.finish then
			count += 1
		end
	end
	return count
end

local function rank(): { Entrant }
	local order = {}
	for _, e in entrants do
		if not e.gone then
			table.insert(order, e)
		end
	end
	table.sort(order, function(a, b)
		if a.finish and b.finish then
			return a.finish < b.finish
		elseif a.finish or b.finish then
			return a.finish ~= nil
		end
		return a.progress > b.progress
	end)
	return order
end

local function advance(e: Entrant, now: number, startedAt: number)
	local chassis = e.truck.PrimaryPart
	if not chassis then
		e.gone = true
		return
	end
	local position = chassis.Position
	local distance = Course.checkpointDistance[e.checkpoint]
	local gate = Course.pose(distance, 0, 0):PointToObjectSpace(position)
	if gate.Z <= 0 and Vector3.new(gate.X, 0, gate.Z).Magnitude < 48 then
		if e.checkpoint == 1 then
			e.lap += 1
			if e.lap > RACE.laps then
				local elapsed = now - startedAt
				-- Ninguém completa mais rápido que o turbo permite.
				if elapsed < RACE.laps * Course.length / 175 then
					e.gone = true
					if e.player then
						clear(e.player)
					end
					return
				end
				e.finish = elapsed
				return
			end
		end
		e.checkpoint = e.checkpoint % #Course.points + 1
	end
	local nextDistance = Course.checkpointDistance[e.checkpoint]
	if e.checkpoint == 1 then
		nextDistance = Course.length
	end
	local target = Course.points[e.checkpoint]
	local remaining = (Vector3.new(position.X, 0, position.Z) - target).Magnitude
	e.progress = (e.lap - 1) * Course.length + nextDistance - remaining

	if not e.player then
		if (position - e.lastPosition).Magnitude > 6 then
			e.lastPosition, e.movedAt = position, now
		elseif now - e.movedAt > 3 then
			e.movedAt = now
			local last = (e.checkpoint - 2) % #Course.points + 1
			TruckService.warp(e.truck, Course.pose(Course.checkpointDistance[last] + 4, 0, 7), nil)
		end
	end
end

local function run()
	phase = "racing"
	entrants = {}
	local slot = 0
	local function pose(): CFrame
		slot += 1
		local row = math.floor((slot - 1) / 2)
		return Course.pose(-16 - row * 24, if slot % 2 == 1 then -9 else 9, 6.5)
	end
	local function enter(player: Player?, truck: Model, name: string)
		truck:SetAttribute("Locked", true)
		table.insert(entrants, {
			player = player, truck = truck, name = name, checkpoint = 2, lap = 1, progress = 0,
			movedAt = os.clock(), lastPosition = Vector3.zero,
		})
	end
	for _, player in queue do
		local truck = TruckService.get(player)
		if truck then
			player:SetAttribute("Activity", "race")
			TruckService.warp(truck, pose(), player)
			enter(player, truck, player.DisplayName)
		else
			clear(player)
		end
	end
	queue = {}
	local bots = {}
	for i = 1, RACE.grid - #entrants do
		local id = Config.TruckOrder[math.random(#Config.TruckOrder)]
		-- Robô de caminhão mais forte pilota com mais calma; assim o Trovão também pode vencer.
		local skill = (0.98 - i * 0.05) * Config.Trucks.Trovao.speed / Config.Trucks[id].speed
		local bot = TruckService.spawnBot(id, pose(), RACE.botNames[i], skill, (i - 2) * 9)
		table.insert(bots, bot)
		enter(nil, bot, RACE.botNames[i])
	end

	local function tell(kind: string, value: any)
		for _, e in entrants do
			if e.player and not e.gone and e.player.Parent then
				Notify:FireClient(e.player, kind, value)
			end
		end
	end
	task.wait(1)
	for n = 3, 1, -1 do
		tell("count", tostring(n))
		task.wait(1)
	end
	tell("count", "VAI!")
	local startedAt = os.clock()
	local deadline = startedAt + RACE.timeout
	for _, e in entrants do
		e.truck:SetAttribute("Locked", nil)
		e.movedAt = startedAt
	end

	local results: { [Entrant]: boolean } = {}
	local function finish(e: Entrant, place: number)
		results[e] = true
		local player = e.player
		if not player or not player.Parent then
			return
		end
		local medal = if e.finish and place <= 3 then 4 - place else 0
		local coins, best = 0, false
		if e.finish then
			best = select(2, Profile.record(player, "race", math.floor(e.finish * 100) / 100, medal, true))
			coins = RACE.rewards[place] or 30
			Profile.addCoins(player, coins)
		end
		Notify:FireClient(player, "result", {
			title = if e.finish then `{place}º lugar!` else "Tempo esgotado",
			detail = if e.finish then string.format("Tempo: %.2f s", e.finish) else "Tente de novo!",
			medal = medal, coins = coins, best = best, again = "race",
		})
		clear(player)
	end

	while living() > 0 and os.clock() < deadline do
		task.wait(0.05)
		local now = os.clock()
		for _, e in entrants do
			if not e.gone and not e.finish then
				advance(e, now, startedAt)
				if e.finish then
					deadline = math.min(deadline, now + RACE.afterFirst)
				end
			end
		end
		local order = rank()
		for place, e in order do
			if e.finish and not results[e] then
				finish(e, place)
			elseif e.player and not e.finish then
				e.player:SetAttribute("Position", place)
				e.player:SetAttribute("Racers", #order)
				e.player:SetAttribute("Lap", e.lap)
				e.player:SetAttribute("Target", Course.points[e.checkpoint])
				e.player:SetAttribute("EndsAt", Workspace:GetServerTimeNow() + deadline - now)
			end
		end
	end
	for place, e in rank() do
		if not results[e] then
			finish(e, place)
		end
	end
	for _, bot in bots do
		TruckService.removeBot(bot)
	end
	entrants = {}
	phase = "idle"
end

function RaceService.join(player: Player)
	if phase == "racing" then
		Notify:FireClient(player, "toast", "Corrida em andamento. Já já tem outra!")
		return
	end
	if #queue >= RACE.grid or table.find(queue, player) then
		return
	end
	table.insert(queue, player)
	player:SetAttribute("Activity", "lobby")
	if phase == "lobby" then
		return
	end
	phase = "lobby"
	local starts = Workspace:GetServerTimeNow() + RACE.lobbySeconds
	for _, other in Players:GetPlayers() do
		if other ~= player and not other:GetAttribute("Activity") then
			Notify:FireClient(other, "toast", `{player.DisplayName} vai correr! Toque em Corrida para entrar.`)
		end
	end
	task.spawn(function()
		while Workspace:GetServerTimeNow() < starts and #queue > 0 do
			for _, waiting in queue do
				waiting:SetAttribute("EndsAt", starts)
			end
			task.wait(0.2)
		end
		if #queue == 0 then
			phase = "idle"
			return
		end
		local ok, err = pcall(run)
		if not ok then
			warn("Corrida interrompida:", err)
			for _, e in entrants do
				if e.player then
					e.truck:SetAttribute("Locked", nil)
					clear(e.player)
				else
					TruckService.removeBot(e.truck)
				end
			end
			entrants = {}
			phase = "idle"
		end
	end)
end

return RaceService
