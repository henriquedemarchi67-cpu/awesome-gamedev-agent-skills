-- Desafios individuais: esmagar carros, salto longo e manobras.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage.Shared.Config)
local Tricks = require(ReplicatedStorage.Shared.Tricks)
local CarService = require(script.Parent.CarService)
local Profile = require(script.Parent.Profile)
local RaceService = require(script.Parent.RaceService)
local TruckService = require(script.Parent.TruckService)
local Notify = ReplicatedStorage.Remotes.Notify

local ChallengeService = {}
type Run = { key: string, score: number, over: boolean }
local running: { [Player]: Run } = {}

local STUNT = Config.StuntCenter
local STARTS = {
	crush = CFrame.lookAt(Vector3.new(0, 7, 95), Vector3.new(0, 7, 0)),
	jump = CFrame.lookAt(Vector3.new(Config.JumpStartX, 7, Config.LaneZ), Vector3.new(0, 7, Config.LaneZ)),
	stunt = CFrame.lookAt(STUNT + Vector3.new(-190, 7, -28), STUNT + Vector3.new(0, 7, -28)),
}

local function addScore(player: Player, run: Run, amount: number)
	run.score += amount
	player:SetAttribute("Score", run.score)
end

CarService.crushed.Event:Connect(function(player: Player)
	Profile.addCoins(player, Config.CrushCoins)
	local run = running[player]
	if run and run.key == "crush" and not run.over then
		addScore(player, run, 1)
	end
end)

local function onGround(cf: CFrame): boolean
	return TruckService.raycast(cf.Position, cf.UpVector * -7.6) ~= nil or TruckService.raycast(cf.Position, Vector3.yAxis * -3.5) ~= nil
end

local watchers: { [string]: (Player, Run, Model) -> (number) -> () } = {}

function watchers.crush()
	return function() end
end

function watchers.jump(player, run, truck)
	local flying = false
	local lastX = truck:GetPivot().Position.X
	return function()
		local cf = truck:GetPivot()
		local p = cf.Position
		local lip = Config.JumpLipX
		if not flying and lastX <= lip and p.X > lip then
			if p.Y > Config.JumpHeight and math.abs(p.Z - Config.LaneZ) < 24 then
				flying = true
			else
				Notify:FireClient(player, "toast", "Suba pela rampa! Aperte R para voltar.")
			end
		end
		lastX = p.X
		if flying then
			run.score = math.clamp(math.floor((p.X - lip) / 3 * 10) / 10, 0, 130)
			player:SetAttribute("Score", run.score)
			if p.X > lip + 12 and onGround(cf) then
				run.over = true
			end
		end
	end
end

function watchers.stunt(player, run, truck)
	local tricks, warp = Tricks.new(), truck:GetAttribute("Warp")
	return function(dt)
		if truck:GetAttribute("Warp") ~= warp then
			tricks, warp = Tricks.new(), truck:GetAttribute("Warp")
		end
		local chassis = truck.PrimaryPart
		if not chassis then
			return
		end
		local points, name = tricks:update(dt, onGround(chassis.CFrame), chassis.CFrame, chassis.AssemblyAngularVelocity)
		if points then
			addScore(player, run, math.min(points, 6000))
			Notify:FireClient(player, "trick", if points > 0 then `{name}  +{points}` else name)
		end
	end
end

function ChallengeService.cancel(player: Player)
	local run = running[player]
	if run then
		running[player] = nil
		run.over = true
		local truck = TruckService.get(player)
		if truck then
			truck:SetAttribute("Locked", nil)
		end
		RaceService.clear(player)
	end
end

-- No salto, "R" recomeça do início da pista; nos outros, desvira no lugar.
function ChallengeService.resetPose(player: Player): CFrame?
	local run = running[player]
	return if run and run.key == "jump" then STARTS.jump else nil
end

function ChallengeService.start(player: Player, key: string)
	local info, truck = Config.Challenges[key], TruckService.get(player)
	if not info or not truck or running[player] then
		return
	end
	local run: Run = { key = key, score = 0, over = false }
	running[player] = run
	player:SetAttribute("Activity", key)
	player:SetAttribute("Score", 0)
	truck:SetAttribute("Locked", true)
	TruckService.warp(truck, STARTS[key], player)
	Notify:FireClient(player, "toast", info.hint)

	task.spawn(function()
		task.wait(1)
		for n = 3, 1, -1 do
			if running[player] ~= run then
				return
			end
			Notify:FireClient(player, "count", tostring(n))
			task.wait(0.8)
		end
		if running[player] ~= run then
			return
		end
		Notify:FireClient(player, "count", "VAI!")
		truck:SetAttribute("Locked", nil)
		local ends = os.clock() + info.seconds
		player:SetAttribute("EndsAt", Workspace:GetServerTimeNow() + info.seconds)
		local watch = watchers[key](player, run, truck)
		while os.clock() < ends and not run.over and truck.Parent do
			watch(RunService.PostSimulation:Wait())
		end
		if running[player] ~= run then
			return
		end
		running[player] = nil
		run.over = true
		local medal = 0
		for level, goal in info.goals do
			if run.score >= goal then
				medal = level
			end
		end
		local coins, best = Profile.record(player, key, run.score, medal)
		coins += if run.score > 0 then 15 else 0
		Profile.addCoins(player, coins)
		Notify:FireClient(player, "result", {
			title = if medal > 0 then `Medalha de {Config.MedalNames[medal]}!` else info.label,
			detail = `{run.score} {info.unit}` .. (if medal < 3 then `  •  próxima meta: {info.goals[medal + 1]}` else ""),
			medal = medal, coins = coins, best = best, again = key,
		})
		RaceService.clear(player)
	end)
end

return ChallengeService
